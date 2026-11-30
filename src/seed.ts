import {
  defaultProfile,
  deviceTypes,
  type Device,
  type Port,
  type State,
} from "./domain";

export const epoch = Date.UTC(2026, 10, 30, 0, 0);
export const defaultSeed = 7401;
export const siteNames = [
  "Headquarters",
  "San Fernando Branch",
  "Angeles Branch",
  "Clark Data Center",
  "Remote Office",
  "Central Warehouse",
];
export const siteCodes = ["HQ", "SFB", "ANG", "CDC", "REM", "WH"];
const layout = [
  ["wan-01", 0, 0, "Router"],
  ["wan-02", 0, 1, "Router"],
  ["fw-01", 1, 0, "Firewall"],
  ["core-01", 2, 0, "Layer 3 switch"],
  ["core-02", 2, 1, "Layer 3 switch"],
  ["access-01", 3, 0, "Layer 2 switch"],
  ["access-02", 3, 1, "Layer 2 switch"],
  ["ap-01", 4, 0, "Wireless access point"],
  ["wlc-01", 4, 1, "Wireless controller"],
  ["srv-01", 4, 2, "Physical server"],
  ["vm-01", 4, 3, "Virtual server"],
  ["nas-01", 4, 4, "NAS"],
  ["desk-01", 4, 5, "Desktop"],
  ["laptop-01", 4, 6, "Laptop"],
  ["voice-01", 4, 7, "IP phone"],
  ["print-01", 4, 8, "Printer"],
  ["cam-01", 4, 9, "CCTV"],
  ["ups-01", 4, 10, "UPS"],
  ["iot-01", 4, 11, "IoT"],
  ["isp-01", 0, 2, "Internet gateway"],
] satisfies [string, number, number, Device["type"]][];
const purposes = [
  "Management",
  "Servers",
  "Staff wireless",
  "Voice",
  "Administration",
  "Human resources",
  "Finance",
  "Guest wireless",
  "IT department",
  "CCTV",
  "IoT",
  "Storage",
];
const localEdges = [
  [19, 0],
  [19, 1],
  [0, 2],
  [1, 2],
  [2, 3],
  [2, 4],
  [3, 4],
  [3, 5],
  [4, 5],
  [4, 6],
  [3, 6],
];
export const macAddress = (site: number, device: number, port: number) =>
  [2, 41, site, device >> 8, device & 255, port]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join(":");

export function bareSeed(seed = defaultSeed): State {
  const state: State = {
    version: 1,
    seed,
    at: epoch,
    tick: 0,
    seq: 0,
    random: false,
    sites: [],
    devices: [],
    ports: [],
    links: [],
    subnets: [],
    vlans: [],
    assignments: [],
    faults: [],
    metrics: [],
    traffic: [],
    alerts: [],
    incidents: [],
    events: [],
    maintenance: [],
    configs: [],
    conditions: {},
    profile: { ...defaultProfile },
    overrides: { CDC: { ...defaultProfile, utilWarning: 70 } },
    retention: 120,
    eventLimit: 500,
    completed: {},
    bookmarks: [],
    read: [],
  };
  function wire(x: string, y: string, label: string) {
    const a = state.ports.find(
      (p) =>
        p.device === x &&
        !state.links.some((l) => l.a === p.id || l.b === p.id),
    );
    const b = state.ports.find(
      (p) =>
        p.device === y &&
        !state.links.some((l) => l.a === p.id || l.b === p.id),
    );
    if (!a || !b) throw Error("Seed link exceeds available ports");
    state.links.push({ id: "link-" + x + "-" + y, a: a.id, b: b.id, label });
    if (label === "WAN") {
      a.mode = "routed";
      b.mode = "routed";
    } else if (
      !["wan", "isp"].some(
        (role) => x.includes("-" + role) || y.includes("-" + role),
      )
    ) {
      const end = [a, b].find(
        (p) => !forwarding(state.devices.find((d) => d.id === p.device)!),
      );
      if (end) {
        const vlan = state.vlans.find(
          (v) =>
            v.subnet === state.devices.find((d) => d.id === end.device)?.subnet,
        )!;
        for (const p of [a, b])
          Object.assign(p, { mode: "access", vlan: vlan.number, allowed: [] });
      }
    }
  }
  siteCodes.forEach((site, s) => {
    const root = site + "-isp-01";
    state.sites.push({
      id: site,
      name: siteNames[s],
      code: site,
      description: "Fictional " + siteNames[s].toLowerCase() + " facility",
      engineer: ["Mia Santos", "Alex Rivera", "Sam Reyes"][s % 3],
      root,
    });
    Array.from({ length: 12 }, (_, v) => {
      const prefix = "10." + (s + 10) + "." + v * 10;
      const id = site + "-net-" + v;
      state.subnets.push({
        id,
        site,
        cidr: prefix + ".0/24",
        name: purposes[v],
        gateway: prefix + ".1",
        poolStart: prefix + ".100",
        poolEnd: prefix + ".199",
      });
      const ip6 = "2001:db8:" + s + ":" + v.toString(16) + ":";
      state.subnets.push({
        id: id + "-v6",
        site,
        cidr: ip6 + ":/64",
        name: purposes[v] + " IPv6",
        gateway: ip6 + ":1",
        poolStart: "",
        poolEnd: "",
      });
      state.vlans.push({
        id: site + "-vlan-" + v,
        site,
        number: (v + 1) * 10,
        name: purposes[v],
        subnet: id,
        description: purposes[v] + " segment",
      });
    });
    layout.forEach(([name, col, row, type], i) => {
      const segment = i < 7 || i === 19 ? 0 : 1 + ((i - 7) % 11);
      const subnet = state.subnets.find(
        (n) => n.id === site + "-net-" + segment,
      )!;
      const id = site + "-" + name;
      const device: Device = {
        id,
        hostname: id.toLowerCase(),
        ip: subnet.gateway.replace(/\.1$/, "." + (i + 10)),
        mac: macAddress(s, i, 0),
        type,
        site,
        subnet: subnet.id,
        gateway: subnet.gateway,
        monitored: true,
        enabled: true,
        interval: 60,
        manufacturer: "Nexus Demo Systems",
        model: deviceTypes.indexOf(type) + "-NX",
        serial: "DEMO-" + id,
        os: "Nexus Lab OS",
        firmware: "1.4",
        building: "Building A",
        floor: String(1 + (row % 3)),
        rack: col < 4 ? "R" + (row + 1) : "—",
        tags: [col < 4 ? "Infrastructure" : "Endpoint"],
        notes: "",
        x: col === 4 ? 880 + Math.floor(row / 6) * 185 : col * 207,
        y: (col === 4 ? (row % 6) * 72 : 95 + row * 130) + s * 510,
      };
      state.devices.push(device);
      const count = [4, 4, 6, 8, 8, 12, 12][i] ?? (i === 19 ? 16 : 2);
      for (let p = 1; p <= count; p++) {
        const port: Port = {
          id: id + ":" + p,
          device: id,
          name: "Gi0/" + p,
          description: p === 1 ? "Primary interface" : "Available interface",
          mac: macAddress(s, i, p),
          ip: "",
          speed: col < 4 ? 10000 : 1000,
          enabled: true,
          duplex: "full",
          mtu: 1500,
          kind: col < 4 ? "Ten Gigabit Ethernet" : "Gigabit Ethernet",
          mode: col < 4 ? "trunk" : "access",
          vlan: (segment + 1) * 10,
          allowed:
            col < 4 ? Array.from({ length: 12 }, (_, v) => (v + 1) * 10) : [],
        };
        state.ports.push(port);
      }
    });
    for (const [a, b] of localEdges)
      wire(
        site + "-" + layout[a][0],
        site + "-" + layout[b][0],
        a === 19 ? "ISP handoff" : "Uplink",
      );
    for (let i = 7; i < 19; i++)
      wire(
        site + "-" + layout[i % 2 === 0 ? 5 : 6][0],
        site + "-" + layout[i][0],
        "Access",
      );
  });
  for (const site of siteCodes.slice(1)) {
    wire("HQ-isp-01", site + "-wan-01", "WAN");
    wire("HQ-isp-01", site + "-wan-02", "WAN");
  }
  state.maintenance.push({
    id: "planned-cdc",
    title: "Storage firmware review",
    site: "CDC",
    devices: ["CDC-nas-01"],
    start: epoch + 240 * 60000,
    end: epoch + 270 * 60000,
    engineer: "Mia Santos",
    description: "Inspect NAS firmware and verify connectivity after restart.",
  });
  const sample = state.ports.find((p) => p.id === "CDC-nas-01:2")!;
  state.configs.push({
    id: "CFG-seed-1",
    port: sample.id,
    at: epoch,
    status: "Approved",
    before: { ...sample, description: "Unassigned storage port" },
    after: { ...sample },
    reason: "Baseline storage port inventory",
  });
  return state;
}

export const forwarding = (d: Device) =>
  [
    "Router",
    "Layer 2 switch",
    "Layer 3 switch",
    "Firewall",
    "Internet gateway",
  ].includes(d.type);
