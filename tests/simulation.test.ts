import { beforeEach, describe, expect, it } from "vitest";
import {
  advance,
  availability,
  current,
  diagnostic,
  inject,
  network,
  reconcile,
  recover,
  seedState,
} from "../src/simulation";
import { type State } from "../src/domain";
import {
  connect,
  configure,
  applyConfig,
  saveDevice,
  csv,
} from "../src/actions";
import { createBackup, restoreBackup, validateState } from "../src/repository";
import { monitoringHistory, selectScope } from "../src/selectors";
import { aggregate, describeCIDR, parseIP, planVLSM } from "../src/ip";
let s: State;
beforeEach(() => {
  s = seedState();
});
describe("simulation integration", () => {
  it("creates and updates devices, validates connections and makes the new endpoint reachable", () => {
    const existing = s.devices.find((d) => d.id === "HQ-desk-01")!;
    const d = {
      ...existing,
      id: "TEST",
      hostname: "test-noc",
      ip: "10.10.60.250",
      mac: "02:00:00:00:00:02",
    };
    saveDevice(s, d);
    saveDevice(s, { ...d, hostname: "test-noc-2" });
    expect(s.devices.find((x) => x.id === "TEST")?.hostname).toBe("test-noc-2");
    const access = s.ports.find(
      (p) =>
        p.device === "HQ-access-02" &&
        !s.links.some((l) => l.a === p.id || l.b === p.id),
    )!;
    configure(
      s,
      access.id,
      { mode: "access", vlan: s.ports.find((p) => p.id === "TEST:1")!.vlan },
      "Test VLAN",
      true,
    );
    connect(s, access.id, "TEST:1", "Test link");
    expect(network(s).monitorPaths.has("TEST")).toBe(true);
  });
  it("retains redundant WAN connectivity and opens one alert and incident for a router failure", () => {
    inject(s, "Router failure", "SFB-wan-01");
    expect(network(s).monitorPaths.get("SFB-desk-01")).toContain("SFB-wan-02");
    expect(current(s).metrics.find((m) => m.id === "SFB-wan-01")?.status).toBe(
      "offline",
    );
    const active = () =>
      s.alerts.filter(
        (a) => a.state !== "Resolved" && a.target === "SFB-wan-01",
      );
    expect(active()).toHaveLength(1);
    const id = active()[0].id;
    expect(s.incidents.some((i) => i.alerts.includes(id))).toBe(true);
    advance(s, 5);
    expect(active()).toHaveLength(1);
    recover(s, s.faults[0].id);
    expect(active()).toHaveLength(0);
    const a = s.alerts.find((a) => a.id === id)!;
    expect(a.recovered! - a.first).toBe(300000);
    expect(s.incidents.find((i) => i.alerts.includes(id))?.state).toBe(
      "Monitoring",
    );
  });
  it("isolates downstream endpoints without duplicate symptom alerts", () => {
    const a = availability(s.metrics);
    inject(s, "Switch failure", "HQ-access-01");
    advance(s, 3);
    expect(network(s).monitorPaths.has("HQ-desk-01")).toBe(false);
    expect(network(s).monitorPaths.has("HQ-laptop-01")).toBe(true);
    expect(s.alerts.some((a) => a.target === "HQ-desk-01")).toBe(false);
    expect(availability(s.metrics).value!).toBeLessThan(a.value!);
    expect(diagnostic(s, "HQ-isp-01", "hq-desk-01", "Ping")).toBe(
      "Destination unreachable.",
    );
    recover(s, s.faults[0].id);
    expect(diagnostic(s, "HQ-isp-01", "hq-desk-01", "Traceroute")).toContain(
      "hq-access-01",
    );
  });
  it("updates circuit and traffic history during sustained congestion", () => {
    const id = "HQ-desk-01:1";
    inject(s, "Network congestion", id);
    advance(s);
    expect(current(s).traffic.find((p) => p.id === id)?.util).toBe(96);
    expect(
      s.alerts.some((a) => a.target === id && a.severity === "critical"),
    ).toBe(true);
    const { ids } = selectScope(s, "HQ");
    expect(monitoringHistory(s, ids, new Set([id])).at(-1)?.util).toBe(96);
  });
  it("applies an incompatible VLAN and rolls back to restore path", () => {
    const id = "HQ-desk-01:1";
    configure(s, id, { vlan: 10 }, "Test mismatch", false);
    const c = s.configs.at(-1)!;
    expect(network(s).monitorPaths.has("HQ-desk-01")).toBe(true);
    applyConfig(s, c.id);
    expect(network(s).monitorPaths.has("HQ-desk-01")).toBe(false);
    applyConfig(s, c.id, true);
    expect(network(s).monitorPaths.has("HQ-desk-01")).toBe(true);
  });
  it("suppresses maintenance outage alerts and excludes maintenance from availability", () => {
    s.maintenance.push({
      id: "test",
      title: "Test window",
      start: s.at,
      end: s.at + 120000,
      engineer: "Operator",
      description: "Test",
      site: "HQ",
      devices: ["HQ-access-01"],
    });
    inject(s, "Switch failure", "HQ-access-01");
    const a = s.alerts.find((a) => a.target === "HQ-access-01")!;
    expect(a.state).toBe("Suppressed");
    expect(
      availability(current(s).metrics.filter((m) => m.id === "HQ-access-01")),
    ).toMatchObject({ value: null, planned: 1, down: 0 });
    advance(s, 2);
    expect(a.state).toBe("New");
    expect(s.incidents.some((i) => i.alerts.includes(a.id))).toBe(true);
  });
  it("simulates DNS separately from forwarding", () => {
    inject(s, "DNS outage", "HQ");
    expect(diagnostic(s, "HQ-isp-01", "hq-desk-01", "Ping")).toContain(
      "Name resolution unavailable",
    );
    expect(
      diagnostic(
        s,
        "HQ-isp-01",
        s.devices.find((d) => d.id === "HQ-desk-01")!.ip,
        "Ping",
      ),
    ).toContain("4/4 replies");
  });
  it("bounds telemetry retention and round trips a versioned backup", () => {
    s.retention = 5;
    advance(s, 7);
    reconcile(s);
    expect(new Set(s.metrics.map((m) => m.at)).size).toBe(5);
    expect(new Set(s.traffic.map((m) => m.at)).size).toBe(5);
    const raw = JSON.parse(JSON.stringify(createBackup(s)));
    expect(restoreBackup(raw)).toEqual(s);
    expect(() => restoreBackup({ ...raw, version: 2 })).toThrow();
  });
  it("defuses potentially executable CSV cells", () => {
    expect(csv([["=1+1", "@SUM(1)", " normal", -10, 'say "hi"']])).toBe(
      '"\'=1+1","\'@SUM(1)"," normal","-10","say ""hi"""',
    );
  });
});
describe("IPAM calculations and consistency", () => {
  it("handles IPv4 edge prefixes, masks and broadcast", () => {
    expect(describeCIDR("192.0.2.1/31")).toMatchObject({
      Network: "192.0.2.0/31",
      "First address": "192.0.2.0",
      "Last address": "192.0.2.1",
      "Usable hosts": "2",
      Broadcast: "—",
    });
    expect(describeCIDR("192.0.2.1/32")).toMatchObject({
      "Usable hosts": "1",
      "Subnet mask": "255.255.255.255",
    });
    expect(describeCIDR("192.0.2.200/25")).toMatchObject({
      Network: "192.0.2.128/25",
      Broadcast: "192.0.2.255",
      "Wildcard mask": "0.0.0.127",
    });
  });
  it("handles IPv6 compression, embedded IPv4 and huge address counts", () => {
    expect(parseIP("2001:db8::1")).toEqual(parseIP("2001:0db8:0:0:0:0:0:1"));
    expect(parseIP("::ffff:192.0.2.1")).toEqual(parseIP("::ffff:c000:201"));
    expect(describeCIDR("2001:db8::ab/64")).toMatchObject({
      "Address count": "18446744073709551616",
    });
    expect(describeCIDR("::/0")).not.toHaveProperty("Broadcast");
    for (const x of [
      "::1::2",
      "2001:db8:",
      "1:2:3:4:5:6:7:8::",
      "::ffff:192.0.2.256",
      "192.0.02.2",
    ])
      expect(() => parseIP(x)).toThrow();
  });
  it("plans and summarizes CIDR blocks", () => {
    expect(planVLSM("10.0.0.0/24", [12, 60]).map((x) => x.network)).toEqual([
      "10.0.0.0/26",
      "10.0.0.64/28",
    ]);
    expect(aggregate(["10.0.0.0/25", "10.0.0.128/25"])).toEqual([
      "10.0.0.0/24",
    ]);
    expect(() => planVLSM("10.0.0.0/30", [3])).toThrow();
  });
  it("rejects duplicate assignments and overlapping subnets", () => {
    const d = s.devices[0];
    s.assignments.push({
      id: "dup",
      site: d.site,
      subnet: d.subnet,
      ip: d.ip,
      hostname: "dup",
      mac: "",
      kind: "Static",
      at: s.at,
    });
    expect(() => validateState(s)).toThrow("Duplicate IP");
    s.assignments = [];
    s.subnets.push({
      ...s.subnets[0],
      id: "overlap",
      cidr: "10.10.0.0/25",
      poolEnd: "",
    });
    expect(() => validateState(s)).toThrow("Overlapping subnet");
  });
});
