import { describe, expect, it } from "vitest";
import { articles, labs } from "../src/content";
import { faultTargets, network, seedState } from "../src/simulation";
import { validateState } from "../src/repository";
describe("deterministic content", () => {
  it("validates the complete enterprise inventory and training content", () => {
    const s = validateState(seedState());
    expect(s.sites).toHaveLength(6);
    expect(s.devices.length).toBeGreaterThanOrEqual(100);
    expect(s.ports.length).toBeGreaterThanOrEqual(300);
    expect(s.vlans.length).toBeGreaterThanOrEqual(12);
    expect(s.subnets.length).toBeGreaterThanOrEqual(20);
    expect(articles.length).toBeGreaterThanOrEqual(80);
    expect(labs).toHaveLength(30);
    expect(network(s).monitorPaths.size).toBe(s.devices.length);
    for (const l of labs) {
      expect(
        faultTargets(s, l[1]).some((t) => t.id === l[2]),
        l[0],
      ).toBe(true);
      expect(
        s.devices.some((d) => d.hostname === l[3]),
        l[0],
      ).toBe(true);
    }
  });
  it("reproduces history for a fixed seed and varies telemetry across seeds", () => {
    const a = seedState(5),
      b = seedState(5),
      c = seedState(6);
    expect(a).toEqual(b);
    expect(a.metrics[0]).not.toEqual(c.metrics[0]);
  });
});
