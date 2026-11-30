import { useState } from "react";
import { aggregate, describeCIDR, parseIP, planVLSM } from "../ip";
import { diagnostic, identifier, network, log, reconcile } from "../simulation";
import { configure } from "../actions";
import { validateState } from "../repository";
import {
  Field,
  Page,
  Panel,
  Pill,
  Table,
  View,
  useData,
  useSite,
  useViewer,
  useWrite,
  inSite,
} from "../ui";
import { utc, type Port } from "../domain";

function Calculator() {
  const [value, setValue] = useState("10.10.0.0/24"),
    [mode, setMode] = useState("Prefix"),
    [extra, setExtra] = useState("50,25,10"),
    [out, setOut] = useState("");
  return (
    <form
      className="pad stack"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const v =
            mode === "Prefix"
              ? describeCIDR(value)
              : mode === "VLSM"
                ? planVLSM(value, extra.split(",").map(Number))
                : aggregate(value.split(/[\s,]+/));
          setOut(JSON.stringify(v, null, 2));
        } catch (e) {
          setOut(String(e));
        }
      }}
    >
      <Field label="Calculation">
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option>Prefix</option>
          <option>VLSM</option>
          <option>Aggregate</option>
        </select>
      </Field>
      <Field
        label={mode === "Aggregate" ? "CIDRs separated by spaces" : "CIDR"}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
      </Field>
      {mode === "VLSM" && (
        <Field label="Requested hosts (comma separated)">
          <input value={extra} onChange={(e) => setExtra(e.target.value)} />
        </Field>
      )}
      <button className="primary">Calculate</button>
      {out && <pre aria-live="polite">{out}</pre>}
    </form>
  );
}
export function IPAM() {
  const s = useData(),
    site = useSite(),
    write = useWrite(),
    viewer = useViewer();
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState(""),
    [mode, setMode] = useState("");
  const subnets = s.subnets.filter((n) => inSite(site, n.site)),
    subnet = subnets.find((n) => n.id === selected) ?? subnets[0];
  const rows = [
    ...s.devices.map((d) => ({
      site: d.site,
      subnet: d.subnet,
      ip: d.ip,
      hostname: d.hostname,
      mac: d.mac,
      kind: "Device",
      at: null,
    })),
    ...s.assignments,
  ].filter(
    (a) =>
      inSite(site, a.site) &&
      (!selected || a.subnet === selected) &&
      [a.ip, a.hostname, a.mac]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <Page
      label="IP Address Management"
      subtitle="Browse IPv4 and IPv6 prefixes, track allocations and check overlap."
      actions={
        <>
          <button
            disabled={viewer}
            onClick={() => setMode(mode === "subnet" ? "" : "subnet")}
          >
            Add subnet
          </button>
          <button
            disabled={viewer}
            onClick={() => setMode(mode === "assignment" ? "" : "assignment")}
          >
            Allocate address
          </button>
        </>
      }
    >
      {mode && (
        <Panel
          title={mode === "subnet" ? "New Subnet" : "New Address Assignment"}
        >
          <form
            className="pad form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                val = (key: string) => String(f.get(key) ?? "").trim();
              if (
                write((d) => {
                  if (mode === "subnet")
                    d.subnets.push({
                      id: identifier(d, "NET"),
                      site: val("site"),
                      cidr: val("cidr"),
                      name: val("name"),
                      gateway: val("gateway"),
                      poolStart: val("poolStart"),
                      poolEnd: val("poolEnd"),
                    });
                  else {
                    const n = d.subnets.find((n) => n.id === val("subnet"))!;
                    d.assignments.push({
                      id: identifier(d, "IP"),
                      site: n.site,
                      subnet: n.id,
                      ip: val("ip"),
                      hostname: val("hostname"),
                      mac: val("mac"),
                      kind: val("kind") as "Static" | "DHCP" | "Reserved",
                      at: d.at,
                    });
                  }
                  validateState(d);
                  log(
                    d,
                    val("site") || subnet.site,
                    "Configuration",
                    "informational",
                    "IPAM record added",
                  );
                })
              )
                setMode("");
            }}
          >
            {mode === "subnet" ? (
              <>
                <Field label="Site">
                  <select name="site">
                    {s.sites.map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {["name", "cidr", "gateway", "poolStart", "poolEnd"].map(
                  (k) => (
                    <Field label={k} key={k}>
                      <input name={k} required={["name", "cidr"].includes(k)} />
                    </Field>
                  ),
                )}
              </>
            ) : (
              <>
                <Field label="Subnet">
                  <select name="subnet" defaultValue={subnet?.id}>
                    {subnets.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.cidr} · {n.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {["ip", "hostname", "mac"].map((k) => (
                  <Field label={k} key={k}>
                    <input name={k} required={k === "ip"} />
                  </Field>
                ))}
                <Field label="Assignment type">
                  <select name="kind">
                    <option>Static</option>
                    <option>Reserved</option>
                    <option>DHCP</option>
                  </select>
                </Field>
              </>
            )}
            <div className="actions">
              <button className="primary">Save record</button>
            </div>
          </form>
        </Panel>
      )}
      <div className="cols">
        <Panel title="Subnets and Utilization">
          <Table
            columns={["Prefix", "Site", "Gateway", "Allocated"]}
            rows={subnets.map((n) => {
              const count =
                s.devices.filter((d) => d.subnet === n.id).length +
                s.assignments.filter((a) => a.subnet === n.id).length;
              const hosts = Number(Object.values(describeCIDR(n.cidr))[3]);
              return [
                <button onClick={() => setSelected(n.id)}>{n.cidr}</button>,
                n.site,
                n.gateway,
                <div className="stack">
                  {count.toString()}
                  <div
                    className="progress-bar"
                    aria-label={count + " assigned"}
                  >
                    <span
                      style={{
                        width: Math.min(100, (count / hosts) * 100) + "%",
                      }}
                    />
                  </div>
                </div>,
              ];
            })}
          />
        </Panel>
        <Panel title="Subnet Calculator">
          <Calculator />
        </Panel>
      </div>
      <Panel title="Address Allocations">
        <div className="toolbar">
          <Field label="Search IP, hostname or MAC">
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <Field label="Prefix filter">
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">All prefixes</option>
              {subnets.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.cidr}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Table
          columns={["IP", "Hostname", "MAC", "Site", "Type", "Allocated at"]}
          rows={rows.map((r) => [
            r.ip,
            r.hostname,
            r.mac,
            r.site,
            r.kind,
            r.at === null ? "Inventory record" : utc(r.at),
          ])}
        />
      </Panel>
    </Page>
  );
}
export function VLANs() {
  const s = useData(),
    site = useSite(),
    viewer = useViewer(),
    write = useWrite(),
    g = network(s);
  const [p, setP] = useState(""),
    [v, setV] = useState(""),
    [edit, setEdit] = useState(false);
  const port = s.ports.find((x) => x.id === p),
    vlan = s.vlans.find((x) => x.id === v),
    choices = s.ports.filter((p) =>
      inSite(site, g.devices.get(p.device)?.site),
    );
  return (
    <Page
      label="VLAN Management"
      subtitle="Inspect segment assignments and simulate access and trunk configuration."
      actions={
        <button
          disabled={viewer}
          onClick={() => {
            setEdit(!edit);
            setV("");
          }}
        >
          Add VLAN
        </button>
      }
    >
      {edit && (
        <Panel title={vlan ? "Edit VLAN" : "New VLAN"}>
          <form
            className="pad form-grid"
            key={v}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                write((d) => {
                  const subnet = d.subnets.find(
                    (x) => x.id === f.get("subnet"),
                  )!;
                  const next = {
                    id: vlan?.id ?? identifier(d, "VLAN"),
                    site: subnet.site,
                    number: Number(f.get("number")),
                    name: String(f.get("name")),
                    subnet: subnet.id,
                    description: String(f.get("description")),
                  };
                  d.vlans = vlan
                    ? d.vlans.map((x) => (x.id === v ? next : x))
                    : [...d.vlans, next];
                  validateState(d);
                  log(
                    d,
                    subnet.site,
                    "Configuration",
                    "informational",
                    "VLAN " + next.number + " saved",
                  );
                  reconcile(d);
                })
              )
                setEdit(false);
            }}
          >
            <Field label="VLAN ID">
              <input
                type="number"
                name="number"
                min="1"
                max="4094"
                defaultValue={vlan?.number}
                required
              />
            </Field>
            <Field label="Name">
              <input name="name" defaultValue={vlan?.name} required />
            </Field>
            <Field label="Subnet">
              <select name="subnet" defaultValue={vlan?.subnet}>
                {s.subnets
                  .filter((n) => inSite(site, n.site))
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.site} · {n.cidr}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Description">
              <input name="description" defaultValue={vlan?.description} />
            </Field>
            <div className="actions">
              <button className="primary">Save VLAN</button>
            </div>
          </form>
        </Panel>
      )}
      <Panel title="VLAN Inventory">
        <Table
          columns={[
            "ID",
            "Name",
            "Site",
            "CIDR",
            "Gateway",
            "Access ports",
            "Trunks",
            "Edit",
          ]}
          rows={s.vlans
            .filter((v) => inSite(site, v.site))
            .map((v) => {
              const n = s.subnets.find((n) => n.id === v.subnet),
                ports = s.ports.filter(
                  (p) => g.devices.get(p.device)?.site === v.site,
                );
              return [
                v.number,
                v.name,
                v.site,
                n?.cidr,
                n?.gateway,
                ports.filter((p) => p.mode === "access" && p.vlan === v.number)
                  .length,
                ports.filter(
                  (p) => p.mode === "trunk" && p.allowed.includes(v.number),
                ).length,
                <button
                  disabled={viewer}
                  onClick={() => {
                    setV(v.id);
                    setEdit(true);
                  }}
                >
                  Edit
                </button>,
              ];
            })}
        />
      </Panel>
      <Panel title="Port Configuration">
        <div className="toolbar">
          <Field label="Interface">
            <select value={p} onChange={(e) => setP(e.target.value)}>
              <option value="">Select interface</option>
              {choices.map((x) => (
                <option key={x.id}>{x.id}</option>
              ))}
            </select>
          </Field>
        </div>
        {port && (
          <form
            key={p + port.mode + port.vlan + port.allowed.join(",")}
            className="pad form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const allowed = String(f.get("allowed")).trim();
              write((d) =>
                configure(
                  d,
                  p,
                  {
                    mode: String(f.get("mode")) as Port["mode"],
                    vlan: Number(f.get("vlan")),
                    allowed: allowed ? allowed.split(",").map(Number) : [],
                  },
                  String(f.get("reason")),
                  f.get("apply") === "on",
                ),
              );
            }}
          >
            <Field label="Port mode">
              <select name="mode" defaultValue={port.mode}>
                <option>access</option>
                <option>trunk</option>
                <option>routed</option>
              </select>
            </Field>
            <Field label="Access or native VLAN">
              <input
                name="vlan"
                type="number"
                min="1"
                max="4094"
                defaultValue={port.vlan}
                required
              />
            </Field>
            <Field label="Allowed VLAN IDs">
              <input name="allowed" defaultValue={port.allowed.join(",")} />
            </Field>
            <Field label="Reason">
              <input
                name="reason"
                defaultValue="VLAN configuration change"
                required
              />
            </Field>
            <Field label="Apply immediately">
              <input name="apply" type="checkbox" defaultChecked />
            </Field>
            <div className="actions">
              <button className="primary" disabled={viewer}>
                Save port configuration
              </button>
              <View to="/configuration">Review change requests</View>
            </div>
          </form>
        )}
      </Panel>
      <Panel title="Circuit Consistency">
        <Table
          columns={["Source", "Destination", "State"]}
          rows={s.links
            .filter((l) => g.linkState.get(l.id) === "down")
            .map((l) => [l.a, l.b, <Pill value="down" />])}
        />
      </Panel>
    </Page>
  );
}
export function Diagnostics() {
  const state = useData(),
    [method, setMethod] = useState("Ping"),
    [source, setSource] = useState("HQ-isp-01"),
    [target, setTarget] = useState("hq-desk-01"),
    [out, setOut] = useState(""),
    [utility, setUtility] = useState("Validate IP"),
    [value, setValue] = useState(""),
    [result, setResult] = useState("");
  const graph = network(state),
    device = graph.devices.get(source),
    service = device?.site ?? "HQ";
  function run() {
    if (["Ping", "Traceroute", "DNS lookup", "Reverse DNS"].includes(method))
      return diagnostic(state, source, target, method);
    if (method === "Interface status")
      return state.ports
        .filter((p) => p.device === source)
        .map(
          (p) =>
            p.name.padEnd(9) +
            (graph.upPorts.has(p.id) ? "UP" : "DOWN") +
            "  " +
            p.mode +
            " VLAN " +
            p.vlan,
        )
        .join("\n");
    if (method === "Routing table")
      return state.subnets
        .filter((n) => n.site === service)
        .map((n) => n.cidr + " via " + n.gateway)
        .join("\n");
    if (method === "DHCP leases")
      return graph.fault(service, "DHCP exhaustion")
        ? "DHCP pool exhausted at " + service
        : state.subnets
            .filter((n) => n.site === service && n.poolStart)
            .map(
              (n) =>
                n.cidr +
                " · pool " +
                n.poolStart +
                " — " +
                n.poolEnd +
                " · " +
                state.assignments.filter(
                  (a) => a.subnet === n.id && a.kind === "DHCP",
                ).length +
                " leases",
            )
            .join("\n");
    return (
      state.devices
        .filter(
          (d) =>
            d.id !== source &&
            graph.path(source, d.id) &&
            (method === "MAC table"
              ? graph.devices.get(source)?.site === d.site
              : d.subnet === device?.subnet),
        )
        .map(
          (d) => (method === "ARP table" ? d.ip : d.hostname) + "   " + d.mac,
        )
        .join("\n") || "No reachable entries."
    );
  }
  function calculate() {
    try {
      if (utility === "Validate IP") {
        setResult(
          "Valid IPv" +
            (parseIP(value.trim()).bits === 32 ? 4 : 6) +
            " address",
        );
        return;
      }
      if (utility === "Format MAC") {
        const h = value.replace(/[.:-]/g, "");
        if (!/^[a-f0-9]{12}$/i.test(h))
          throw Error("Enter 12 hexadecimal digits");
        setResult(h.toLowerCase().match(/../g)!.join(":"));
        return;
      }
      const [a, b] = value.split(",").map(Number);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0)
        throw Error("Enter two positive numbers separated by a comma");
      setResult(
        utility === "Transfer time"
          ? ((a * 8) / b).toFixed(2) + " seconds"
          : ((a * 8) / b).toFixed(2) + " Mbps",
      );
    } catch (e) {
      setResult(String(e));
    }
  }
  return (
    <Page
      label="Network Diagnostics"
      subtitle="Run synthetic checks against the current topology and service state."
    >
      <div className="callout">All diagnostic output is simulated.</div>
      <div className="cols">
        <Panel title="Diagnostic Console">
          <form
            className="pad stack"
            onSubmit={(e) => {
              e.preventDefault();
              setOut(run());
            }}
          >
            <Field label="Diagnostic">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {[
                  "Ping",
                  "Traceroute",
                  "DNS lookup",
                  "Reverse DNS",
                  "Interface status",
                  "ARP table",
                  "Routing table",
                  "MAC table",
                  "DHCP leases",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="Source device">
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                {state.devices.map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.hostname}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Target address or hostname">
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </Field>
            <button className="primary">Run diagnostic</button>
            <pre aria-live="polite">
              SIMULATED OUTPUT{"\n"}
              {out || "Ready."}
            </pre>
          </form>
        </Panel>
        <Panel title="Prefix Calculator">
          <Calculator />
        </Panel>
      </div>
      <div className="cols equal">
        <Panel title="Network Utilities">
          <form
            className="pad stack"
            onSubmit={(e) => {
              e.preventDefault();
              calculate();
            }}
          >
            <Field label="Utility">
              <select
                value={utility}
                onChange={(e) => setUtility(e.target.value)}
              >
                {[
                  "Validate IP",
                  "Format MAC",
                  "Transfer time",
                  "Required bandwidth",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field
              label={
                utility === "Transfer time"
                  ? "Size (MB), rate (Mbps)"
                  : utility === "Required bandwidth"
                    ? "Size (MB), time (seconds)"
                    : "Input"
              }
            >
              <input value={value} onChange={(e) => setValue(e.target.value)} />
            </Field>
            <button>Evaluate</button>
            <p aria-live="polite">{result}</p>
          </form>
        </Panel>
        <Panel title="Protocol and Command Reference">
          <Table
            columns={["Protocol", "Typical transport", "Check"]}
            rows={[
              ["DNS", "53 UDP/TCP", "Lookup and compare resolver"],
              ["DHCP", "67/68 UDP", "Inspect leases and scope"],
              ["HTTPS", "443 TCP", "Check service path"],
              ["SNMP", "161 UDP", "Inspect poll history"],
              ["Syslog", "6514 TCP/TLS", "Inspect normalized events"],
              ["IOS", "show interfaces", "Review port errors and state"],
              [
                "OSI / TCP-IP",
                "Layer models",
                <View to="/knowledge">Read references</View>,
              ],
            ]}
          />
        </Panel>
      </div>
    </Page>
  );
}
