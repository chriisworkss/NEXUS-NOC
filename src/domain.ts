import { z } from "zod";

export const deviceTypes = [
  "Router",
  "Layer 2 switch",
  "Layer 3 switch",
  "Firewall",
  "Wireless access point",
  "Wireless controller",
  "Physical server",
  "Virtual server",
  "NAS",
  "Desktop",
  "Laptop",
  "IP phone",
  "Printer",
  "CCTV",
  "UPS",
  "IoT",
  "Internet gateway",
] as const;
export const faultTypes = [
  "Router failure",
  "Switch failure",
  "Firewall failure",
  "WAN outage",
  "ISP outage",
  "Interface failure",
  "Network congestion",
  "Excessive latency",
  "Packet loss",
  "DNS outage",
  "DHCP exhaustion",
  "IP address conflict",
  "VLAN mismatch",
  "High CPU utilization",
  "High memory utilization",
  "Link flapping",
  "Power outage",
  "Redundant link failure",
  "Routing misconfiguration",
] as const;
export const roles = [
  "NOC Administrator",
  "NOC Technician L1",
  "NOC Technician L2",
  "Network Engineer",
  "Security Analyst",
  "IT Manager",
  "Read-only Viewer",
] as const;
export const statuses = [
  "online",
  "warning",
  "critical",
  "offline",
  "unreachable",
  "maintenance",
  "unknown",
] as const;
export const severities = [
  "informational",
  "warning",
  "major",
  "critical",
] as const;
export const alertStates = [
  "New",
  "Acknowledged",
  "Investigating",
  "Suppressed",
  "Resolved",
] as const;
export const incidentStates = [
  "Open",
  "Acknowledged",
  "Investigating",
  "Identified",
  "Monitoring",
  "Resolved",
  "Closed",
] as const;
const text = z.string();
const id = text.min(1);
const time = z.number().int().nonnegative();
const vlanId = z.number().int().min(1).max(4094);
const percent = z.number().min(0).max(100);
export const deviceSchema = z.object({
  id,
  hostname: text.trim().min(1).max(64),
  ip: text,
  mac: text,
  type: z.enum(deviceTypes),
  site: id,
  subnet: id,
  gateway: text,
  monitored: z.boolean(),
  enabled: z.boolean(),
  interval: z.number().int().positive(),
  manufacturer: text,
  model: text,
  serial: text,
  os: text,
  firmware: text,
  building: text,
  floor: text,
  rack: text,
  tags: z.array(text),
  notes: text,
  x: z.number(),
  y: z.number(),
});
export const portSchema = z.object({
  id,
  device: id,
  name: id,
  description: text,
  mac: text,
  ip: text,
  speed: z.number().positive(),
  enabled: z.boolean(),
  kind: z.enum([
    "Ethernet",
    "Gigabit Ethernet",
    "Ten Gigabit Ethernet",
    "Fiber",
    "Wireless",
    "Loopback",
    "VLAN",
    "Virtual",
  ]),
  duplex: z.enum(["full", "half", "auto"]),
  mtu: z.number().int().min(576),
  mode: z.enum(["access", "trunk", "routed"]),
  vlan: vlanId,
  allowed: z.array(vlanId),
});
const subnetSchema = z.object({
  id,
  site: id,
  cidr: id,
  name: id,
  gateway: text,
  poolStart: text,
  poolEnd: text,
});
const vlanSchema = z.object({
  id,
  site: id,
  number: vlanId,
  name: id,
  subnet: id,
  description: text,
});
const linkSchema = z.object({ id, a: id, b: id, label: id });
const siteSchema = z.object({
  id,
  name: id,
  code: id,
  description: text,
  engineer: id,
  root: id,
});
const faultSchema = z.object({
  id,
  type: z.enum(faultTypes),
  target: id,
  at: time,
});
const metricSchema = z.object({
  at: time,
  id,
  status: z.enum(statuses),
  cpu: percent,
  memory: percent,
  temperature: z.number(),
  latency: z.number().nonnegative(),
  jitter: z.number().nonnegative(),
  loss: percent,
});
const trafficSchema = z.object({
  at: time,
  id,
  up: z.boolean(),
  rx: z.number().nonnegative(),
  tx: z.number().nonnegative(),
  util: percent,
  errors: z.number().nonnegative(),
  discards: z.number().nonnegative(),
});
const alertSchema = z.object({
  id,
  key: id,
  target: id,
  category: id,
  severity: z.enum(severities),
  state: z.enum(alertStates),
  first: time,
  opened: time,
  recovered: time.nullable(),
  assigned: text,
  notes: z.array(text),
});
const incidentSchema = z.object({
  id,
  title: id,
  description: text,
  device: id,
  severity: z.enum(severities),
  state: z.enum(incidentStates),
  first: time.nullable(),
  opened: time,
  ack: time.nullable(),
  investigating: time.nullable(),
  resolved: time.nullable(),
  assigned: text,
  root: text,
  resolution: text,
  alerts: z.array(id),
  timeline: z.array(z.object({ at: time, message: text })),
});
const eventSchema = z.object({
  id,
  at: time,
  target: id,
  category: id,
  severity: z.enum(severities),
  message: id,
  reference: text,
});
const maintenanceSchema = z.object({
  id,
  title: id,
  site: id,
  devices: z.array(id),
  start: time,
  end: time,
  engineer: text,
  description: text,
});
const profileSchema = z.object({
  cpuWarning: percent,
  cpuCritical: percent,
  utilWarning: percent,
  utilCritical: percent,
  lossWarning: percent,
  lossCritical: percent,
  persistence: z.number().int().min(1).max(10),
});
const configSchema = z.object({
  id,
  port: id,
  at: time,
  status: z.enum(["Proposed", "Approved", "Rolled back"]),
  before: portSchema,
  after: portSchema,
  reason: id,
});
const assignmentSchema = z.object({
  id,
  site: id,
  subnet: id,
  ip: id,
  hostname: text,
  mac: text,
  kind: z.enum(["Reserved", "Static", "DHCP"]),
  at: time,
});
export const stateSchema = z.object({
  version: z.literal(1),
  seed: z.number().int(),
  at: time,
  tick: time,
  seq: time,
  random: z.boolean(),
  sites: z.array(siteSchema),
  devices: z.array(deviceSchema),
  ports: z.array(portSchema),
  links: z.array(linkSchema),
  subnets: z.array(subnetSchema),
  vlans: z.array(vlanSchema),
  assignments: z.array(assignmentSchema),
  faults: z.array(faultSchema),
  metrics: z.array(metricSchema),
  traffic: z.array(trafficSchema),
  alerts: z.array(alertSchema),
  incidents: z.array(incidentSchema),
  events: z.array(eventSchema),
  maintenance: z.array(maintenanceSchema),
  configs: z.array(configSchema),
  conditions: z.record(text, z.object({ first: time, count: time })),
  profile: profileSchema,
  overrides: z.record(text, profileSchema),
  retention: z.number().int().min(5).max(240),
  eventLimit: z.number().int().min(20).max(2000),
  completed: z.record(text, z.number()),
  bookmarks: z.array(id),
  read: z.array(id),
});
export type Device = z.infer<typeof deviceSchema>;
export type Port = z.infer<typeof portSchema>;
export type FaultType = (typeof faultTypes)[number];
export type State = z.infer<typeof stateSchema>;
export type Alert = State["alerts"][number];
export type Incident = State["incidents"][number];
export type Status = (typeof statuses)[number];
export type Severity = (typeof severities)[number];
export type Role = (typeof roles)[number];
export type Profile = State["profile"];
export const stepMs = 60_000;
export const defaultProfile: Profile = {
  cpuWarning: 80,
  cpuCritical: 95,
  utilWarning: 75,
  utilCritical: 90,
  lossWarning: 2,
  lossCritical: 5,
  persistence: 2,
};
export const utc = (at: number) =>
  new Date(at).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export const clock = (at: number) => new Date(at).toISOString().slice(11, 16);
export const round = (n: number) => Math.round(n * 100) / 100;
