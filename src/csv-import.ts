import { deviceTypes, type State } from "./domain";
import { identifier } from "./simulation";
import { saveDevice } from "./actions";

export function parseInventoryCSV(input: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    closed = false;
  const flush = () => {
    row.push(value);
    value = "";
    closed = false;
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        value += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else value += ch;
    } else if (ch === ",") flush();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      flush();
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else if (closed)
      throw Error("Unexpected character after a closing quote");
    else if (ch === '"' && !value) quoted = true;
    else if (ch === '"') throw Error("Unexpected quote inside a field");
    else value += ch;
  }
  if (quoted) throw Error("CSV has an unclosed quoted field");
  flush();
  if (row.some(Boolean)) rows.push(row);
  const headers = rows.shift()?.map((h) => h.replace(/^\uFEFF/, "").trim());
  const expected = [
    "Hostname",
    "IP",
    "Device type",
    "Site",
    "Subnet",
    "Gateway",
  ];
  if (headers?.join("|") !== expected.join("|"))
    throw Error("Use the six columns from a Device Inventory CSV export");
  if (!rows.length || rows.length > 100)
    throw Error("Import between 1 and 100 devices at a time");
  return rows.map((values, index) => {
    if (values.length !== 6)
      throw Error("Row " + (index + 2) + " must contain six columns");
    const [hostname, ip, type, site, subnet, gateway] = values.map((x) =>
      x.trim(),
    );
    if (!deviceTypes.some((t) => t === type))
      throw Error("Unknown device type on row " + (index + 2));
    return {
      hostname,
      ip,
      type: type as (typeof deviceTypes)[number],
      site,
      subnet,
      gateway,
    };
  });
}
export function importInventory(s: State, raw: string) {
  const rows = parseInventoryCSV(raw);
  for (const [index, row] of rows.entries()) {
    const gateway =
      row.gateway || s.subnets.find((n) => n.id === row.subnet)?.gateway || "";
    saveDevice(s, {
      ...row,
      gateway,
      id: identifier(s, "DEV"),
      mac: "",
      monitored: true,
      enabled: true,
      interval: 60,
      manufacturer: "",
      model: "",
      serial: "",
      os: "",
      firmware: "",
      building: "",
      floor: "",
      rack: "",
      tags: ["Imported"],
      notes: "",
      x: 1090,
      y: index * 80,
    });
  }
  return rows.length;
}
