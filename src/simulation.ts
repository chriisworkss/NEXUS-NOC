import {
  stepMs,
  round,
  type Alert,
  type FaultType,
  type Incident,
  type Port,
  type Severity,
  type State,
  type Status,
} from "./domain";
import { bareSeed, defaultSeed, forwarding } from "./seed";

export const activeAlert = (a: Alert) => a.state !== "Resolved";
export const openIncident = (i: Incident) =>
  i.state !== "Resolved" && i.state !== "Closed";
export const identifier = (s: State, prefix: string) => prefix + "-" + ++s.seq;
export function log(
  s: State,
  target: string,
  category: string,
  severity: Severity,
  message: string,
  reference = "",
) {
  s.events.push({
    id: identifier(s, "EVT"),
    at: s.at,
    target,
    category,
    severity,
    message,
    reference,
  });
  s.events = s.events.slice(-s.eventLimit);
}

export function noise(seed: number, tick: number, id: string) {
  let value = seed ^ Math.imul(tick + 1, 0x9e3779b9);
  for (const char of id)
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function portCompatibility(a: Port, b: Port) {
  if (a.mode === "routed" && b.mode === "routed") return true;
  if (a.mode !== b.mode || a.vlan !== b.vlan) return false;
  return (
    a.mode === "access" ||
    (a.allowed.includes(a.vlan) && b.allowed.includes(b.vlan))
  );
}

const failedDeviceTypes: FaultType[] = [
  "Router failure",
  "Switch failure",
  "Firewall failure",
  "ISP outage",
  "Power outage",
];
export function network(s: State) {
  const devices = new Map(s.devices.map((d) => [d.id, d]));
  const ports = new Map(s.ports.map((p) => [p.id, p]));
  const attached = new Set<string>();
  const lookup = new Map<string, Set<FaultType>>();
  for (const f of s.faults) {
    if (!lookup.has(f.target)) lookup.set(f.target, new Set());
    lookup.get(f.target)!.add(f.type);
  }
  const fault = (id: string, ...types: FaultType[]) =>
    types.some((t) => lookup.get(id)?.has(t));
  const powered = (id: string) =>
    Boolean(devices.get(id)?.enabled) && !fault(id, ...failedDeviceTypes);
  const portEnabled = (p: Port) =>
    p.enabled &&
    powered(p.device) &&
    !fault(p.id, "Interface failure") &&
    !(s.tick % 2 === 0 && fault(p.id, "Link flapping"));
  const linkState = new Map<string, "up" | "down" | "warning">();
  const graph = new Map<string, Set<string>>();
  const upPorts = new Set<string>();
  for (const l of s.links) {
    attached.add(l.a);
    attached.add(l.b);
    const a = ports.get(l.a),
      b = ports.get(l.b);
    if (
      !a ||
      !b ||
      !portEnabled(a) ||
      !portEnabled(b) ||
      !portCompatibility(a, b) ||
      fault(l.id, "WAN outage", "Redundant link failure") ||
      fault(a.id, "VLAN mismatch") ||
      fault(b.id, "VLAN mismatch")
    ) {
      linkState.set(l.id, "down");
      continue;
    }
    const bad =
      fault(a.id, "Network congestion", "Excessive latency", "Packet loss") ||
      fault(b.id, "Network congestion", "Excessive latency", "Packet loss");
    linkState.set(l.id, bad ? "warning" : "up");
    upPorts.add(l.a);
    upPorts.add(l.b);
    if (!graph.has(a.device)) graph.set(a.device, new Set());
    if (!graph.has(b.device)) graph.set(b.device, new Set());
    graph.get(a.device)!.add(b.device);
    graph.get(b.device)!.add(a.device);
  }
  function traverse(from: string) {
    const paths = new Map<string, string[]>();
    if (!powered(from)) return paths;
    paths.set(from, [from]);
    const queue = [from];
    for (const id of queue) {
      if (
        (id !== from && !forwarding(devices.get(id)!)) ||
        fault(id, "Routing misconfiguration")
      )
        continue;
      for (const neighbor of graph.get(id) ?? []) {
        if (paths.has(neighbor)) continue;
        paths.set(neighbor, [...paths.get(id)!, neighbor]);
        queue.push(neighbor);
      }
    }
    return paths;
  }
  const root = s.sites[0]?.root;
  const monitorPaths = root ? traverse(root) : new Map<string, string[]>();
  const maintenance = new Set(
    s.maintenance
      .filter((w) => w.start <= s.at && s.at < w.end)
      .flatMap((w) =>
        w.devices.length
          ? w.devices
          : s.devices.filter((d) => d.site === w.site).map((d) => d.id),
      ),
  );
  const subnets = new Map(s.subnets.map((n) => [n.id, n]));
  const gatewayValid = (id: string) =>
    devices.get(id)?.gateway ===
    subnets.get(devices.get(id)?.subnet ?? "")?.gateway;
  function path(from: string, to: string) {
    const a = devices.get(from),
      b = devices.get(to);
    if (
      !a ||
      !b ||
      fault(from, "IP address conflict") ||
      fault(to, "IP address conflict")
    )
      return;
    if (
      a.subnet !== b.subnet &&
      (!gatewayValid(from) ||
        !gatewayValid(to) ||
        fault(from, "Routing misconfiguration") ||
        fault(to, "Routing misconfiguration"))
    )
      return;
    return traverse(from).get(to);
  }
  return {
    devices,
    ports,
    attached,
    upPorts,
    linkState,
    monitorPaths,
    maintenance,
    fault,
    path,
    powered,
    gatewayValid,
  };
}

type Condition = {
  target: string;
  category: string;
  severity: Severity;
  persistence: number;
};
function threshold(
  value: number,
  warning: number,
  critical: number,
): Severity | undefined {
  if (value > critical) return "critical";
  if (value > warning) return "warning";
}
export function raiseIncident(
  s: State,
  title: string,
  device: string,
  severity: Severity,
  alert?: Alert,
) {
  const incident: Incident = {
    id: identifier(s, "INC"),
    title,
    description: "",
    device,
    severity,
    state: "Open",
    first: alert?.first ?? null,
    opened: s.at,
    ack: null,
    investigating: null,
    resolved: null,
    assigned: "",
    root: "",
    resolution: "",
    alerts: alert ? [alert.id] : [],
    timeline: [{ at: s.at, message: "Incident opened" }],
  };
  s.incidents.push(incident);
  log(s, device, "Incident", severity, title, incident.id);
  return incident;
}
function processAlerts(
  s: State,
  conditions: Map<string, Condition>,
  g: ReturnType<typeof network>,
  countSample: boolean,
) {
  const active = new Map(s.alerts.filter(activeAlert).map((a) => [a.key, a]));
  for (const [key, c] of conditions) {
    const previous = s.conditions[key];
    s.conditions[key] = {
      first: previous?.first ?? s.at,
      count: (previous?.count ?? 0) + Number(countSample),
    };
    const device = g.ports.get(c.target)?.device ?? c.target;
    const link = s.links.find((l) => l.id === c.target);
    const planned =
      g.maintenance.has(device) ||
      (link &&
        [link.a, link.b].some((p) =>
          g.maintenance.has(g.ports.get(p)?.device ?? ""),
        ));
    const current = active.get(key);
    if (current) {
      if (planned && current.state !== "Suppressed") {
        current.state = "Suppressed";
        current.notes.push("Suppressed by maintenance");
      } else if (
        !planned &&
        current.state === "Suppressed" &&
        current.notes.at(-1) === "Suppressed by maintenance"
      ) {
        current.state = "New";
      }
      current.severity = c.severity;
      if (
        !planned &&
        current.state !== "Suppressed" &&
        ["critical", "major"].includes(c.severity) &&
        !s.incidents.some((i) => i.alerts.includes(current.id))
      ) {
        raiseIncident(s, c.category, device, c.severity, current);
      }
      continue;
    }
    if (s.conditions[key].count < c.persistence) continue;
    const a: Alert = {
      id: identifier(s, "ALT"),
      key,
      target: c.target,
      category: c.category,
      severity: c.severity,
      state: planned ? "Suppressed" : "New",
      first: s.conditions[key].first,
      opened: s.at,
      recovered: null,
      assigned: "",
      notes: planned ? ["Suppressed by maintenance"] : [],
    };
    s.alerts.push(a);
    log(s, c.target, "Alert", c.severity, c.category, a.id);
    if (!planned && ["critical", "major"].includes(c.severity))
      raiseIncident(s, c.category, device, c.severity, a);
  }
  for (const key of Object.keys(s.conditions))
    if (!conditions.has(key)) {
      delete s.conditions[key];
      const a = active.get(key);
      if (!a) continue;
      a.state = "Resolved";
      a.recovered = s.at;
      log(
        s,
        a.target,
        "Recovery",
        "informational",
        a.category +
          " cleared after " +
          Math.round((s.at - a.first) / stepMs) +
          " simulated min",
        a.id,
      );
      for (const incident of s.incidents.filter(
        (i) => openIncident(i) && i.alerts.includes(a.id),
      )) {
        incident.state = "Monitoring";
        incident.timeline.push({
          at: s.at,
          message: "Signal recovered. Verify service before resolution.",
        });
      }
    }
}

export function reconcile(s: State, countSample = false) {
  const g = network(s);
  const conditions = new Map<string, Condition>();
  const condition = (
    target: string,
    category: string,
    severity: Severity | undefined,
    persistence = 1,
  ) => {
    if (severity)
      conditions.set(target + "|" + category, {
        target,
        category,
        severity,
        persistence,
      });
  };
  const newMetrics: State["metrics"] = [];
  const newTraffic: State["traffic"] = [];
  const previous = new Map(
    s.metrics.filter((m) => m.at >= s.at - stepMs).map((m) => [m.id, m]),
  );
  for (const d of s.devices) {
    const profile = s.overrides[d.id] ?? s.overrides[d.site] ?? s.profile;
    const powered = g.powered(d.id);
    const connected =
      g.monitorPaths.has(d.id) &&
      g.gatewayValid(d.id) &&
      !g.fault(d.id, "IP address conflict", "Routing misconfiguration");
    const sampled = powered && connected && d.monitored;
    const n = noise(s.seed, s.tick, d.id);
    const cpu = sampled
      ? g.fault(d.id, "High CPU utilization")
        ? 98
        : Math.round(15 + 38 * n)
      : 0;
    const memory = sampled
      ? g.fault(d.id, "High memory utilization")
        ? 97
        : Math.round(28 + 36 * n)
      : 0;
    const servicePath = g.monitorPaths.get(d.id) ?? [];
    const onPath = new Set(servicePath);
    const degraded = (type: FaultType) =>
      g.fault(d.id, type) ||
      s.faults.some(
        (f) =>
          f.type === type &&
          onPath.has(g.ports.get(f.target)?.device ?? f.target),
      );
    const latency = sampled
      ? round(
          2 +
            servicePath.length * 2 +
            n * 4 +
            (degraded("Excessive latency") ? 190 : 0),
        )
      : 0;
    const loss = sampled ? (degraded("Packet loss") ? 8.5 : round(n * 0.6)) : 0;
    const temperature = sampled ? round(30 + cpu * 0.33) : 0;
    const cpuLevel = threshold(cpu, profile.cpuWarning, profile.cpuCritical);
    const lossLevel = threshold(
      loss,
      profile.lossWarning,
      profile.lossCritical,
    );
    const memLevel = threshold(memory, 85, 95);
    const status: Status = !d.monitored
      ? "unknown"
      : g.maintenance.has(d.id)
        ? "maintenance"
        : !powered
          ? "offline"
          : !connected
            ? "unreachable"
            : [cpuLevel, lossLevel, memLevel].includes("critical")
              ? "critical"
              : cpuLevel || lossLevel || memLevel || latency > 100
                ? "warning"
                : "online";
    newMetrics.push({
      at: s.at,
      id: d.id,
      status,
      cpu,
      memory,
      temperature,
      latency,
      jitter: sampled ? round(n * (latency / 8)) : 0,
      loss,
    });
    if (
      previous.has(d.id) &&
      (previous.get(d.id)?.status === "maintenance") !==
        (status === "maintenance")
    )
      log(
        s,
        d.id,
        "Maintenance",
        "informational",
        status === "maintenance" ? "Maintenance started" : "Maintenance ended",
      );
    if (!d.monitored) continue;
    if (!powered) condition(d.id, "Device offline", "critical");
    if (!powered || !connected) continue;
    condition(d.id, "High CPU usage", cpuLevel, profile.persistence);
    condition(d.id, "High memory usage", memLevel, profile.persistence);
    condition(d.id, "Packet loss", lossLevel, profile.persistence);
    if (latency > 100)
      condition(d.id, "High latency", "major", profile.persistence);
  }
  const lastTraffic = new Map(
    s.traffic.filter((m) => m.at >= s.at - stepMs).map((m) => [m.id, m]),
  );
  for (const p of s.ports) {
    const d = g.devices.get(p.device)!;
    const profile = s.overrides[d.id] ?? s.overrides[d.site] ?? s.profile;
    const up =
      g.upPorts.has(p.id) ||
      (!g.attached.has(p.id) &&
        ["Loopback", "VLAN", "Virtual"].includes(p.kind) &&
        p.enabled &&
        g.powered(d.id));
    const n = noise(s.seed, s.tick, p.id);
    const util = up
      ? round(g.fault(p.id, "Network congestion") ? 96 : 7 + 37 * n)
      : 0;
    const usage = (p.speed * util) / 100;
    const prior = lastTraffic.get(p.id);
    const errors =
      (prior?.errors ?? 0) +
      Number(countSample && up && g.fault(p.id, "Packet loss"));
    const discards =
      (prior?.discards ?? 0) +
      Number(countSample && up && (util > 90 || g.fault(p.id, "Packet loss")));
    newTraffic.push({
      at: s.at,
      id: p.id,
      up,
      rx: round(usage * (0.62 + 0.32 * n)),
      tx: round(usage * (0.4 + 0.22 * n)),
      util,
      errors,
      discards,
    });
    if (!d.monitored || !g.powered(d.id)) continue;
    condition(
      p.id,
      "High bandwidth utilization",
      threshold(util, profile.utilWarning, profile.utilCritical),
      profile.persistence,
    );
  }
  for (const f of s.faults) {
    const category: Partial<Record<FaultType, string>> = {
      "Interface failure": "Interface down",
      "WAN outage": "WAN circuit down",
      "Redundant link failure": "Redundant circuit down",
      "Link flapping": "Interface flapping",
      "DNS outage": "DNS failure",
      "DHCP exhaustion": "DHCP exhaustion",
      "IP address conflict": "IP conflict",
      "VLAN mismatch": "VLAN inconsistency",
      "Routing misconfiguration": "Routing issue",
    };
    const label = category[f.type];
    const owner = g.ports.get(f.target)?.device ?? f.target;
    if (
      label &&
      (!g.devices.has(owner) ||
        (g.devices.get(owner)?.monitored && g.powered(owner)))
    )
      condition(
        f.target,
        label,
        f.type === "DNS outage" || f.type === "WAN outage"
          ? "major"
          : "warning",
      );
  }
  for (const p of s.ports.filter(
    (p) =>
      g.attached.has(p.id) &&
      !p.enabled &&
      g.powered(p.device) &&
      g.devices.get(p.device)?.monitored,
  ))
    condition(p.id, "Interface administratively down", "warning");
  for (const l of s.links.filter(
    (l) => !portCompatibility(g.ports.get(l.a)!, g.ports.get(l.b)!),
  ))
    condition(l.id, "Incompatible VLAN configuration", "warning");
  s.metrics = [
    ...s.metrics.filter(
      (m) => m.at < s.at && m.at > s.at - s.retention * stepMs,
    ),
    ...newMetrics,
  ];
  s.traffic = [
    ...s.traffic.filter(
      (m) => m.at < s.at && m.at > s.at - s.retention * stepMs,
    ),
    ...newTraffic,
  ];
  processAlerts(s, conditions, g, countSample);
}

export function faultTargets(s: State, type: FaultType) {
  if (["WAN outage", "Redundant link failure"].includes(type)) {
    return s.links
      .filter((l) =>
        type === "WAN outage" ? l.label === "WAN" : l.label === "Uplink",
      )
      .map((l) => ({ id: l.id, label: l.id.replace("link-", "") }));
  }
  if (
    [
      "Interface failure",
      "Network congestion",
      "Link flapping",
      "VLAN mismatch",
    ].includes(type)
  ) {
    const wired = new Set(s.links.flatMap((l) => [l.a, l.b]));
    return s.ports
      .filter((p) => wired.has(p.id))
      .map((p) => ({ id: p.id, label: p.device + " / " + p.name }));
  }
  if (type === "DNS outage" || type === "DHCP exhaustion")
    return s.sites.map((site) => ({ id: site.id, label: site.name }));
  return s.devices
    .filter((d) => {
      const required: Partial<Record<FaultType, string>> = {
        "Router failure": "Router",
        "Switch failure": "switch",
        "Firewall failure": "Firewall",
        "ISP outage": "Internet gateway",
      };
      return !required[type] || d.type.includes(required[type]!);
    })
    .map((d) => ({ id: d.id, label: d.hostname }));
}

export function inject(s: State, type: FaultType, target: string) {
  if (!faultTargets(s, type).some((t) => t.id === target))
    throw Error("Select a compatible fault target");
  if (s.faults.some((f) => f.type === type && f.target === target)) return;
  const id = identifier(s, "FAULT");
  s.faults.push({ id, type, target, at: s.at });
  log(s, target, "Simulation", "warning", type + " injected", id);
  reconcile(s, true);
}
export function recover(s: State, id: string) {
  const f = s.faults.find((x) => x.id === id);
  if (!f) return;
  s.faults = s.faults.filter((x) => x.id !== id);
  log(s, f.target, "Simulation", "informational", f.type + " cleared", id);
  reconcile(s);
}
export function advance(s: State, minutes = 1) {
  for (let i = 0; i < minutes; i++) {
    s.at += stepMs;
    s.tick++;
    if (s.random && s.tick % 13 === 0) {
      const type =
        s.tick % 2 === 0 ? "Network congestion" : "High CPU utilization";
      const targets = faultTargets(s, type);
      const target =
        targets[Math.floor(noise(s.seed, s.tick, "fault") * targets.length)];
      if (
        target &&
        !s.faults.some((f) => f.type === type && f.target === target.id)
      ) {
        const id = identifier(s, "FAULT");
        s.faults.push({ id, type, target: target.id, at: s.at });
        log(
          s,
          target.id,
          "Simulation",
          "warning",
          type + " scheduled by seeded generator",
          id,
        );
      }
    }
    reconcile(s, true);
  }
}
export function seedState(seed = defaultSeed) {
  const s = bareSeed(seed);
  reconcile(s, true);
  advance(s, 10);
  inject(s, "Router failure", "SFB-wan-01");
  advance(s, 5);
  recover(s, s.faults[0].id);
  const incident = s.incidents[0];
  incident.ack = incident.opened;
  incident.resolved = s.at;
  incident.state = "Closed";
  incident.root = "Synthetic router power failure";
  incident.resolution =
    "Verified alternate WAN connectivity and restored primary router.";
  incident.timeline.push({ at: s.at, message: incident.resolution });
  advance(s, 14);
  log(
    s,
    "HQ-fw-01",
    "Security",
    "warning",
    "Policy denied a synthetic east-west connection",
  );
  log(
    s,
    "CDC-core-01",
    "Authentication",
    "major",
    "Repeated invalid administrative logins in synthetic fixture",
  );
  log(
    s,
    "HQ-isp-01",
    "System",
    "informational",
    "Enterprise monitoring baseline established",
  );
  return s;
}

export function diagnostic(
  s: State,
  source: string,
  target: string,
  method: string,
) {
  const g = network(s);
  const from = g.devices.get(source);
  if (!from) return "Select a source device.";
  const query = target.trim().toLowerCase();
  const byIP = s.devices.find((d) => d.ip === query);
  const byName = s.devices.find(
    (d) => d.hostname.toLowerCase() === query || d.id.toLowerCase() === query,
  );
  const needsDNS = method === "DNS lookup" || method === "Reverse DNS" || !byIP;
  if (needsDNS && g.fault(from.site, "DNS outage"))
    return "Name resolution unavailable at " + from.site + ".";
  const to = byIP ?? byName;
  if (!to) return "Target is absent from the simulated inventory.";
  if (method === "DNS lookup") return to.hostname + " → " + to.ip;
  if (method === "Reverse DNS") return to.ip + " → " + to.hostname;
  const path = g.path(from.id, to.id);
  if (!path) return "Destination unreachable.";
  if (method === "Traceroute")
    return path
      .map(
        (id, i) =>
          i +
          1 +
          "   " +
          g.devices.get(id)?.hostname +
          "   " +
          g.devices.get(id)?.ip,
      )
      .join("\n");
  const n = noise(s.seed, s.tick, to.id);
  const dropped = path.some((id) => g.fault(id, "Packet loss")) ? 1 : 0;
  const delay = path.some((id) => g.fault(id, "Excessive latency")) ? 190 : 0;
  return (
    4 -
    dropped +
    "/4 replies from " +
    to.ip +
    " · " +
    round(1 + 2 * path.length + n * 3 + delay) +
    " ms · " +
    dropped * 25 +
    "% loss\nPath: " +
    path.join(" → ")
  );
}

export function availability(samples: State["metrics"]) {
  const known = samples.filter(
    (m) => !["unknown", "maintenance"].includes(m.status),
  );
  const up = known.filter((m) =>
    ["online", "warning", "critical"].includes(m.status),
  ).length;
  return {
    value: known.length ? round((up / known.length) * 100) : null,
    up,
    down: known.length - up,
    planned: samples.filter((m) => m.status === "maintenance").length,
    unknown: samples.filter((m) => m.status === "unknown").length,
  };
}
export function current(s: State) {
  return {
    metrics: s.metrics.slice(-s.devices.length),
    traffic: s.traffic.slice(-s.ports.length),
  };
}
