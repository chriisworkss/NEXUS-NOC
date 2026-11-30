import { round, type State } from "./domain";
import { availability, current } from "./simulation";
export function selectScope(s: State, site: string) {
  const devices =
      site === "all" ? s.devices : s.devices.filter((d) => d.site === site),
    ids = new Set(devices.map((d) => d.id)),
    ports = s.ports.filter((p) => ids.has(p.device)),
    portIds = new Set(ports.map((p) => p.id)),
    linkIds = new Set(
      s.links
        .filter((l) => portIds.has(l.a) || portIds.has(l.b))
        .map((l) => l.id),
    );
  const matches = (target: string) =>
    site === "all" ||
    target === site ||
    ids.has(target) ||
    portIds.has(target) ||
    linkIds.has(target);
  const now = current(s);
  return {
    devices,
    ids,
    ports,
    portIds,
    matches,
    metrics: now.metrics.filter((m) => ids.has(m.id)),
    traffic: now.traffic.filter((m) => portIds.has(m.id)),
    alerts: s.alerts.filter((a) => matches(a.target)),
    incidents: s.incidents.filter((i) => matches(i.device)),
    events: s.events.filter((e) => matches(e.target)),
  };
}
export function monitoringHistory(
  s: State,
  ids: Set<string>,
  ports: Set<string>,
  start = 0,
  end = Infinity,
) {
  const points = new Map<
    number,
    {
      at: number;
      rx: number;
      tx: number;
      util: number;
      ports: number;
      known: number;
      online: number;
      latency: number;
      loss: number;
    }
  >();
  function at(t: number) {
    if (!points.has(t))
      points.set(t, {
        at: t,
        rx: 0,
        tx: 0,
        util: 0,
        ports: 0,
        known: 0,
        online: 0,
        latency: 0,
        loss: 0,
      });
    return points.get(t)!;
  }
  for (const m of s.metrics) {
    if (
      m.at < start ||
      m.at > end ||
      !ids.has(m.id) ||
      ["unknown", "maintenance"].includes(m.status)
    )
      continue;
    const p = at(m.at);
    p.known++;
    if (!["offline", "unreachable"].includes(m.status)) {
      p.online++;
      p.latency += m.latency;
      p.loss += m.loss;
    }
  }
  for (const m of s.traffic) {
    if (m.at < start || m.at > end || !ports.has(m.id)) continue;
    const p = at(m.at);
    if (!m.up) continue;
    p.rx += m.rx;
    p.tx += m.tx;
    p.util += m.util;
    p.ports++;
  }
  return [...points.values()]
    .sort((a, b) => a.at - b.at)
    .map((p) => ({
      at: p.at,
      rx: round(p.rx / 1000),
      tx: round(p.tx / 1000),
      util: round(p.util / (p.ports || 1)),
      available: p.known ? round((100 * p.online) / p.known) : null,
      latency: p.online ? round(p.latency / p.online) : null,
      loss: p.online ? round(p.loss / p.online) : null,
    }));
}
export const average = (n: number[]) =>
  n.length ? round(n.reduce((a, b) => a + b, 0) / n.length) : null;
export function sitesHealth(s: State) {
  const now = current(s).metrics;
  return s.sites.map((site) => {
    const ids = new Set(
      s.devices.filter((d) => d.site === site.id).map((d) => d.id),
    );
    return {
      ...site,
      count: ids.size,
      down: now.filter(
        (m) => ids.has(m.id) && ["offline", "unreachable"].includes(m.status),
      ).length,
      availability: availability(s.metrics.filter((m) => ids.has(m.id))).value,
    };
  });
}
