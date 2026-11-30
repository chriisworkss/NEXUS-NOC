import {
  Activity,
  AlarmClock,
  Bell,
  BookOpen,
  Cable,
  ClipboardList,
  Clock3,
  FileBarChart,
  Gauge,
  Globe,
  HardDrive,
  Layers,
  LayoutDashboard,
  MapPin,
  Network,
  Radio,
  ScrollText,
  Settings,
  Shield,
  Terminal,
  TriangleAlert,
  Wrench,
} from "lucide-react";
export const groups = [
  [
    "Monitor",
    [
      ["Overview", "/", LayoutDashboard],
      ["Network Topology", "/topology", Network],
      ["Device Inventory", "/devices", HardDrive],
      ["Interfaces", "/interfaces", Cable],
      ["Traffic Monitoring", "/traffic", Activity],
      ["Availability", "/availability", Gauge],
    ],
  ],
  [
    "Respond",
    [
      ["Alerts", "/alerts", Bell],
      ["Incidents", "/incidents", TriangleAlert],
      ["Event Logs", "/events", ScrollText],
      ["Security Monitoring", "/security", Shield],
    ],
  ],
  [
    "Manage",
    [
      ["IP Address Management", "/ipam", Globe],
      ["VLAN Management", "/vlans", Layers],
      ["Network Diagnostics", "/diagnostics", Terminal],
      ["Configuration Management", "/configuration", Wrench],
      ["Maintenance Windows", "/maintenance", Clock3],
      ["Sites and Locations", "/sites", MapPin],
    ],
  ],
  [
    "Operate",
    [
      ["Network Simulator", "/simulator", Radio],
      ["Troubleshooting Labs", "/labs", ClipboardList],
      ["NOC Shift", "/shift", AlarmClock],
      ["Reports", "/reports", FileBarChart],
      ["Knowledge Base", "/knowledge", BookOpen],
      ["Settings", "/settings", Settings],
    ],
  ],
] as const;
export const routes = groups.flatMap(([, items]) => [...items]);
