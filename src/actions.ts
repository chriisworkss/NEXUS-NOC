import {
  deviceSchema,
  portSchema,
  type Device,
  type Incident,
  type Port,
  type State,
} from "./domain";
import { identifier, log, reconcile } from "./simulation";
import { validateState } from "./repository";

export function saveDevice(s: State, input: Device) {
  const d = deviceSchema.parse(input);
  const existing = s.devices.some((x) => x.id === d.id);
  s.devices = existing
    ? s.devices.map((x) => (x.id === d.id ? d : x))
    : [...s.devices, d];
  if (!existing) {
    for (let p = 1; p <= 4; p++)
      s.ports.push({
        id: d.id + ":" + p,
        device: d.id,
        name: "Gi0/" + p,
        description: "Available interface",
        mac: "",
        ip: "",
        speed: 1000,
        enabled: true,
        kind: "Gigabit Ethernet",
        duplex: "full",
        mtu: 1500,
        mode: "access",
        vlan: s.vlans.find((v) => v.subnet === d.subnet)?.number ?? 10,
        allowed: [],
      });
  }
  validateState(s);
  log(
    s,
    d.id,
    "Configuration",
    "informational",
    existing ? "Inventory updated" : "Device added to inventory",
  );
  reconcile(s);
}
export function deleteDevice(s: State, id: string) {
  const ports = new Set(
    s.ports.filter((p) => p.device === id).map((p) => p.id),
  );
  if (
    s.sites.some((site) => site.root === id) ||
    s.links.some((l) => ports.has(l.a) || ports.has(l.b)) ||
    s.maintenance.some((m) => m.devices.includes(id)) ||
    s.incidents.some((i) => i.device === id) ||
    s.configs.some((c) => ports.has(c.port)) ||
    s.faults.some((f) => f.target === id || ports.has(f.target))
  )
    throw Error("Remove device dependencies before deletion");
  s.devices = s.devices.filter((d) => d.id !== id);
  s.ports = s.ports.filter((p) => !ports.has(p.id));
  s.metrics = s.metrics.filter((m) => m.id !== id);
  s.traffic = s.traffic.filter((m) => !ports.has(m.id));
  log(s, id, "Configuration", "informational", "Device removed from inventory");
  reconcile(s);
}
export function connect(s: State, a: string, b: string, label: string) {
  s.links.push({ id: identifier(s, "LINK"), a, b, label });
  validateState(s);
  log(s, a, "Interface", "informational", "Topology link added");
  reconcile(s);
}
export function configure(
  s: State,
  id: string,
  patch: Partial<Port>,
  reason: string,
  apply: boolean,
) {
  const before = s.ports.find((p) => p.id === id);
  if (!before) throw Error("Interface missing");
  const after = portSchema.parse({ ...before, ...patch });
  s.configs.push({
    id: identifier(s, "CFG"),
    port: id,
    at: s.at,
    status: apply ? "Approved" : "Proposed",
    before,
    after,
    reason,
  });
  if (apply) s.ports = s.ports.map((p) => (p.id === id ? after : p));
  log(s, id, "Configuration", "informational", reason);
  reconcile(s);
}
export function applyConfig(s: State, id: string, rollback = false) {
  const c = s.configs.find((x) => x.id === id);
  if (!c || c.status === (rollback ? "Rolled back" : "Approved")) return;
  const previous = rollback ? c.after : c.before;
  const current = s.ports.find((p) => p.id === c.port);
  if (JSON.stringify(previous) !== JSON.stringify(current))
    throw Error(
      "Interface changed since this snapshot. Review the current configuration before applying.",
    );
  c.status = rollback ? "Rolled back" : "Approved";
  s.ports = s.ports.map((p) =>
    p.id === c.port ? (rollback ? c.before : c.after) : p,
  );
  log(s, c.port, "Configuration", "informational", c.status + " " + c.id, c.id);
  reconcile(s);
}
export function updateIncident(
  s: State,
  id: string,
  state: Incident["state"],
  message: string,
) {
  const i = s.incidents.find((x) => x.id === id);
  if (!i) return;
  if (state === "Open" && (i.state === "Resolved" || i.state === "Closed"))
    i.resolved = null;
  i.state = state;
  if (state === "Acknowledged" && i.ack === null) i.ack = s.at;
  if (state === "Investigating" && i.investigating === null)
    i.investigating = s.at;
  if (state === "Resolved" || state === "Closed") i.resolved ??= s.at;
  i.timeline.push({ at: s.at, message: message || state });
  log(s, i.device, "Incident", i.severity, i.id + " " + state, i.id);
}
export function exportFile(
  name: string,
  body: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(rows: (string | number | null)[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const clean = String(value ?? "");
          return (
            '"' +
            (/^[\s]*[=+\-@\t\r\n]/.test(clean) && typeof value === "string"
              ? "'" + clean
              : clean
            ).replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
}
