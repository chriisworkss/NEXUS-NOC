import Dexie, { type Table } from "dexie";
import { z } from "zod";
import { stateSchema, type State } from "./domain";
import { contains, overlaps, parseIP } from "./ip";

export function validateState(value: unknown) {
  const s = stateSchema.parse(value);
  if (!s.sites.length || !s.devices.length || !s.subnets.length)
    throw Error("A workspace requires a site, devices and subnets");
  const map = <T extends { id: string }>(items: T[]) => {
    const result = new Map(items.map((x) => [x.id, x]));
    if (result.size !== items.length)
      throw Error("Duplicate record identifier");
    return result;
  };
  const sites = map(s.sites),
    devices = map(s.devices),
    ports = map(s.ports),
    subnets = map(s.subnets);
  for (const items of [
    s.links,
    s.vlans,
    s.assignments,
    s.faults,
    s.alerts,
    s.incidents,
    s.maintenance,
    s.configs,
    s.events,
  ])
    map<{ id: string }>(items);
  const ips = new Set<string>(),
    hostnames = new Set<string>(),
    usedPorts = new Set<string>(),
    vlanNumbers = new Set<string>();
  const reserve = (ip: string) => {
    const parsed = parseIP(ip);
    const key = parsed.bits + ":" + parsed.value;
    if (ips.has(key)) throw Error("Duplicate IP address: " + ip);
    ips.add(key);
  };
  s.sites.forEach((site) => {
    if (devices.get(site.root)?.site !== site.id)
      throw Error("Site root must be a device at that site");
  });
  s.subnets.forEach((n, i) => {
    if (
      !sites.has(n.site) ||
      [n.gateway, n.poolStart, n.poolEnd].some(
        (ip) => ip && !contains(n.cidr, ip),
      )
    )
      throw Error("Invalid subnet references or addresses");
    if (s.subnets.slice(0, i).some((a) => overlaps(a.cidr, n.cidr)))
      throw Error("Overlapping subnet: " + n.cidr);
  });
  for (const d of s.devices) {
    const n = subnets.get(d.subnet);
    if (!n || n.site !== d.site || !contains(n.cidr, d.ip))
      throw Error("Management IP must belong to the selected site subnet");
    if (d.gateway) parseIP(d.gateway);
    if (hostnames.has(d.hostname.toLowerCase()))
      throw Error("Duplicate hostname: " + d.hostname);
    hostnames.add(d.hostname.toLowerCase());
    reserve(d.ip);
  }
  for (const a of s.assignments) {
    const n = subnets.get(a.subnet);
    if (
      !n ||
      a.site !== n.site ||
      !contains(n.cidr, a.ip) ||
      a.ip === n.gateway
    )
      throw Error("Invalid address assignment");
    reserve(a.ip);
  }
  for (const v of s.vlans) {
    const key = v.site + ":" + v.number;
    if (subnets.get(v.subnet)?.site !== v.site || vlanNumbers.has(key))
      throw Error("Invalid or duplicate site VLAN");
    vlanNumbers.add(key);
  }
  for (const p of s.ports)
    if (!devices.has(p.device)) throw Error("Unknown interface device");
  for (const l of s.links) {
    const a = ports.get(l.a),
      b = ports.get(l.b);
    if (
      !a ||
      !b ||
      a.device === b.device ||
      usedPorts.has(l.a) ||
      usedPorts.has(l.b)
    )
      throw Error("Each link requires two free ports on different devices");
    usedPorts.add(l.a);
    usedPorts.add(l.b);
  }
  for (const m of s.maintenance) {
    if (
      !sites.has(m.site) ||
      m.end <= m.start ||
      m.devices.some((id) => devices.get(id)?.site !== m.site)
    )
      throw Error("Invalid maintenance targets or dates");
  }
  for (const m of s.metrics)
    if (!devices.has(m.id) || m.at > s.at) throw Error("Invalid device sample");
  for (const m of s.traffic)
    if (!ports.has(m.id) || m.at > s.at)
      throw Error("Invalid interface sample");
  for (const c of s.configs)
    if (
      !ports.has(c.port) ||
      c.before.id !== c.port ||
      c.after.id !== c.port ||
      c.before.device !== c.after.device
    )
      throw Error("Invalid configuration snapshot");
  return s;
}

export const backupSchema = z.object({
  format: z.literal("NEXUS-NOC"),
  version: z.literal(1),
  snapshot: stateSchema,
});
export const createBackup = (snapshot: State) => ({
  format: "NEXUS-NOC",
  version: 1,
  snapshot,
});
export function restoreBackup(raw: unknown) {
  return validateState(backupSchema.parse(raw).snapshot);
}
class LocalDatabase extends Dexie {
  snapshots!: Table<{ key: string; value: State }, string>;
  constructor() {
    super("nexus-noc");
    this.version(1).stores({ snapshots: "key" });
  }
}
export interface SimulationRepository {
  read(): Promise<State | undefined>;
  write(value: State): Promise<void>;
}
const db = new LocalDatabase();
export const repository: SimulationRepository = {
  async read() {
    const row = await db.snapshots.get("active");
    return row ? validateState(row.value) : undefined;
  },
  async write(value) {
    await db.transaction("rw", db.snapshots, async () => {
      await db.snapshots.put({ key: "active", value });
    });
  },
};
export const preferenceSchema = z.object({
  theme: z.enum(["dark", "light"]),
  role: z.string(),
  site: z.string(),
  collapsed: z.boolean(),
  speed: z.number(),
});
export type Preferences = z.infer<typeof preferenceSchema>;
export const defaultPreferences: Preferences = {
  theme: "dark",
  role: "NOC Administrator",
  site: "all",
  collapsed: false,
  speed: 1,
};
export const preferences = {
  read() {
    try {
      return preferenceSchema.parse(
        JSON.parse(window.localStorage.getItem("nexus-preferences") ?? "null"),
      );
    } catch {
      return defaultPreferences;
    }
  },
  write(value: Preferences) {
    window.localStorage.setItem("nexus-preferences", JSON.stringify(value));
  },
};
