import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import {
  alertStates,
  incidentStates,
  round,
  severities,
  stepMs,
  utc,
  type Incident,
  type Severity,
} from "../domain";
import { availability, log, openIncident, raiseIncident } from "../simulation";
import { average, monitoringHistory, selectScope } from "../selectors";
import { csv, exportFile, updateIncident } from "../actions";
import { Series } from "../charts";
import {
  Dialog,
  Field,
  Page,
  Panel,
  Pill,
  Stat,
  Table,
  View,
  dateInput,
  name,
  useData,
  useSite,
  useViewer,
  useWrite,
} from "../ui";

const trafficSeries = [
  { key: "rx", label: "Inbound Gbps" },
  { key: "tx", label: "Outbound Gbps" },
];
const ranges = [
  ["5", "Last 5 minutes"],
  ["15", "Last 15 minutes"],
  ["60", "Last hour"],
  ["1440", "Last 24 hours"],
  ["10080", "Last 7 days"],
  ["43200", "Last 30 days"],
  ["custom", "Custom range"],
];
function useRange(at: number) {
  const [range, setRange] = useState("60"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const start =
      range === "custom" ? dateInput(from) || 0 : at - Number(range) * stepMs,
    stop = range === "custom" ? dateInput(to) || at : at;
  return {
    start,
    stop,
    control: (
      <>
        <Field label="Time range">
          <select value={range} onChange={(e) => setRange(e.target.value)}>
            {ranges.map(([v, k]) => (
              <option value={v} key={v}>
                {k}
              </option>
            ))}
          </select>
        </Field>
        {range === "custom" && (
          <>
            <Field label="From (UTC)">
              <input
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                type="datetime-local"
              />
            </Field>
            <Field label="To (UTC)">
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                type="datetime-local"
              />
            </Field>
          </>
        )}
      </>
    ),
  };
}
const pct = (n: number | null) => (n === null ? "—" : n + "%");
export function Traffic() {
  const s = useData(),
    site = useSite(),
    scope = selectScope(s, site),
    range = useRange(s.at),
    [port, setPort] = useState("");
  const history = monitoringHistory(
      s,
      scope.ids,
      port ? new Set([port]) : scope.portIds,
      range.start,
      range.stop,
    ),
    last = history.at(-1);
  const active = scope.traffic.filter((x) => x.up && (!port || x.id === port));
  const top = [...active].sort((a, b) => b.rx + b.tx - a.rx - a.tx);
  const total = (last?.rx ?? 0) + (last?.tx ?? 0);
  return (
    <Page
      label="Traffic Monitoring"
      subtitle="Inspect synthetic traffic and utilization across the retained monitoring window."
      actions={
        <button
          onClick={() =>
            exportFile(
              "traffic.csv",
              csv([
                ["UTC", "Inbound Gbps", "Outbound Gbps", "Utilization %"],
                ...history.map((m) => [utc(m.at), m.rx, m.tx, m.util]),
              ]),
              "text/csv",
            )
          }
        >
          Export CSV
        </button>
      }
    >
      <div className="callout">
        Protocol distribution is modeled from synthetic interface counters.
        Directional totals sum monitored ports and can count the same logical
        connection at both ends.
      </div>
      <div className="stats">
        <Stat label="Inbound" value={last ? last.rx + " Gbps" : "—"} />
        <Stat label="Outbound" value={last ? last.tx + " Gbps" : "—"} />
        <Stat label="Total" value={last ? round(total) + " Gbps" : "—"} />
        <Stat
          label="Peak mean utilization"
          value={pct(
            history.length ? Math.max(...history.map((p) => p.util)) : null,
          )}
        />
      </div>
      <Panel title="Bandwidth History">
        <div className="toolbar">
          {range.control}
          <Field label="Interface">
            <select value={port} onChange={(e) => setPort(e.target.value)}>
              <option value="">All ports</option>
              {scope.ports.map((p) => (
                <option key={p.id}>{p.id}</option>
              ))}
            </select>
          </Field>
        </div>
        <Series data={history} series={trafficSeries} height={280} unit=" G" />
        <p className="pad muted">
          {history.length} retained samples in range · average utilization{" "}
          {pct(average(history.map((m) => m.util)))}
        </p>
      </Panel>
      <div className="cols">
        <Panel title="Top Talkers by Interface">
          <Table
            columns={[
              "Interface",
              "Inbound Mbps",
              "Outbound Mbps",
              "Utilization",
            ]}
            rows={top
              .slice(0, 15)
              .map((p) => [
                <View to={"/interfaces/" + encodeURIComponent(p.id)}>
                  {p.id}
                </View>,
                p.rx,
                p.tx,
                <Pill
                  value={
                    p.util > 90
                      ? "critical"
                      : p.util > 75
                        ? "warning"
                        : "online"
                  }
                />,
              ])}
          />
        </Panel>
        <Panel title="Synthetic Protocol Mix">
          <Table
            columns={["Protocol class", "Estimated Gbps"]}
            rows={[
              ["HTTPS", 0.61],
              ["DNS", 0.04],
              ["Voice", 0.1],
              ["Other", 0.25],
            ].map(([k, f]) => [k, round(total * Number(f))])}
          />
        </Panel>
      </div>
    </Page>
  );
}
export function Availability() {
  const s = useData(),
    scope = selectScope(s, useSite()),
    range = useRange(s.at),
    [id, setID] = useState("");
  const activeIds = id ? new Set([id]) : scope.ids,
    history = monitoringHistory(
      s,
      activeIds,
      scope.portIds,
      range.start,
      range.stop,
    ),
    samples = s.metrics.filter(
      (m) => activeIds.has(m.id) && m.at >= range.start && m.at <= range.stop,
    ),
    summary = availability(samples);
  return (
    <Page
      label="Availability"
      subtitle="Measure observed uptime and review unplanned and planned device-minutes."
      actions={<View to="/settings">Configure thresholds</View>}
    >
      <div className="stats">
        <Stat label="Sample availability" value={pct(summary.value)} />
        <Stat
          label="Unplanned device-minutes"
          value={summary.down}
          accent="red"
        />
        <Stat label="Planned device-minutes" value={summary.planned} />
        <Stat label="Unknown device-minutes" value={summary.unknown} />
      </div>
      <Panel title="Availability and Performance History">
        <div className="toolbar">
          {range.control}
          <Field label="Device">
            <select value={id} onChange={(e) => setID(e.target.value)}>
              <option value="">All devices</option>
              {scope.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.hostname}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Series
          data={history}
          series={[
            { key: "available", label: "Availability (%)" },
            { key: "latency", label: "Latency (ms)" },
            { key: "loss", label: "Loss (%)" },
          ]}
        />
      </Panel>
      <Panel title="Device Availability">
        <Table
          columns={[
            "Device",
            "Availability",
            "Down minutes",
            "Planned minutes",
            "Jitter",
            "Temperature",
            "Health",
          ]}
          rows={scope.devices
            .filter((d) => activeIds.has(d.id))
            .map((d) => {
              const a = availability(samples.filter((m) => m.id === d.id)),
                m = scope.metrics.find((m) => m.id === d.id);
              return [
                <View to={"/devices/" + d.id}>{d.hostname}</View>,
                pct(a.value),
                a.down,
                a.planned,
                (m?.jitter ?? 0) + " ms",
                (m?.temperature ?? 0) + " °C",
                <Pill value={m?.status ?? "unknown"} />,
              ];
            })}
        />
      </Panel>
    </Page>
  );
}
export function Alerts() {
  const s = useData(),
    scope = selectScope(s, useSite()),
    viewer = useViewer(),
    write = useWrite();
  const [query, setQuery] = useState(""),
    [severity, setSeverity] = useState(""),
    [state, setState] = useState(""),
    [selected, setSelected] = useState(""),
    [params] = useSearchParams();
  const rows = scope.alerts
      .filter(
        (a) =>
          (!severity || a.severity === severity) &&
          (!state || a.state === state) &&
          (a.category + " " + a.target + " " + a.id)
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .slice()
      .reverse(),
    a = s.alerts.find((x) => x.id === (selected || params.get("selected")));
  const target =
      a && (s.ports.find((p) => p.id === a.target)?.device ?? a.target),
    incident = a && s.incidents.find((i) => i.alerts.includes(a.id));
  return (
    <Page
      label="Alerts"
      subtitle="Triage correlated monitoring conditions and track recovery."
    >
      <Panel title={rows.length + " alerts"}>
        <div className="toolbar">
          <Field label="Search alerts">
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <Field label="Severity">
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="">All severities</option>
              {severities.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="State">
            <select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All states</option>
              {alertStates.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        </div>
        <Table
          columns={[
            "Alert",
            "Condition",
            "Target",
            "Severity",
            "State",
            "Opened",
            "Assigned",
          ]}
          rows={rows.map((a) => [
            <button onClick={() => setSelected(a.id)}>{a.id}</button>,
            a.category,
            a.target,
            <Pill value={a.severity} />,
            <Pill value={a.state} />,
            utc(a.opened),
            a.assigned || "Unassigned",
          ])}
        />
      </Panel>
      {a && (
        <Dialog
          label={a.id + " · " + a.category}
          close={() => setSelected("dismissed")}
        >
          <div className="stack">
            <p>
              <Pill value={a.severity} /> <Pill value={a.state} />
            </p>
            <p>
              Target {a.target} · first detected {utc(a.first)}
            </p>
            {a.recovered !== null && (
              <p>
                Recovered {utc(a.recovered)} ·{" "}
                {(a.recovered - a.first) / stepMs} simulated minutes
              </p>
            )}
            <div className="actions">
              {target && s.devices.some((d) => d.id === target) && (
                <View to={"/devices/" + target}>Device details</View>
              )}
              {s.ports.some((p) => p.id === a.target) && (
                <View to={"/interfaces/" + encodeURIComponent(a.target)}>
                  Interface details
                </View>
              )}
              {incident && (
                <View to={"/incidents?selected=" + incident.id}>
                  Related incident
                </View>
              )}
            </div>
            <form
              key={a.id}
              className="form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                write((d) => {
                  const next = d.alerts.find((x) => x.id === a.id)!;
                  const nextState = String(f.get("state")) as typeof a.state;
                  if (nextState === "Resolved" && d.conditions[next.key])
                    throw Error(
                      "Clear or suppress the active condition before resolving this alert",
                    );
                  next.state = nextState;
                  next.assigned = String(f.get("assigned"));
                  const note = String(f.get("note")).trim();
                  if (note) next.notes.push(note);
                  log(
                    d,
                    next.target,
                    "Alert",
                    "informational",
                    next.id + " updated to " + next.state,
                    next.id,
                  );
                });
              }}
            >
              <Field label="Alert state">
                <select name="state" defaultValue={a.state}>
                  {alertStates.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Assigned engineer">
                <input name="assigned" defaultValue={a.assigned} />
              </Field>
              <Field label="Add note">
                <textarea name="note" />
              </Field>
              <div className="actions">
                <button className="primary" disabled={viewer}>
                  Update alert
                </button>
              </div>
            </form>
            <ul>
              {a.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
const elapsed = (start: number | null, end: number | null) =>
  start === null || end === null ? null : round((end - start) / stepMs);
function metric(items: (number | null)[]) {
  const v = average(items.filter((m): m is number => m !== null));
  return v === null ? "—" : v + " min";
}
export function Incidents() {
  const s = useData(),
    scope = selectScope(s, useSite()),
    viewer = useViewer(),
    write = useWrite(),
    [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState(""),
    [create, setCreate] = useState(false);
  const i = s.incidents.find((i) => i.id === params.get("selected"));
  const rows = scope.incidents
    .filter(
      (i) =>
        (!filter || i.state === filter) &&
        (i.id + " " + i.title + " " + i.device)
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .slice()
    .reverse();
  return (
    <Page
      label="Incidents"
      subtitle="Investigate incidents, document the timeline and verify resolution."
      actions={
        <button
          className="primary"
          disabled={viewer}
          onClick={() => setCreate(true)}
        >
          Open incident
        </button>
      }
    >
      <div className="stats">
        <Stat
          label="Active incidents"
          value={scope.incidents.filter(openIncident).length}
        />
        <Stat
          label="Mean detection time"
          value={metric(scope.incidents.map((i) => elapsed(i.first, i.opened)))}
        />
        <Stat
          label="Mean acknowledgement"
          value={metric(scope.incidents.map((i) => elapsed(i.opened, i.ack)))}
        />
        <Stat
          label="Mean resolution"
          value={metric(
            scope.incidents.map((i) => elapsed(i.opened, i.resolved)),
          )}
        />
      </div>
      <Panel title="Incident Queue">
        <div className="toolbar">
          <Field label="Search incidents">
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <Field label="Incident state">
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All states</option>
              {incidentStates.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        </div>
        <Table
          columns={[
            "Incident",
            "Title",
            "Target",
            "Severity",
            "State",
            "Assigned",
            "Duration",
          ]}
          rows={rows.map((i) => [
            <button onClick={() => setParams({ selected: i.id })}>
              {i.id}
            </button>,
            i.title,
            i.device,
            <Pill value={i.severity} />,
            <Pill value={i.state} />,
            i.assigned || "Unassigned",
            elapsed(i.opened, i.resolved ?? s.at) + " min",
          ])}
        />
      </Panel>
      {create && (
        <Dialog label="Open incident" close={() => setCreate(false)}>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              let id = "";
              if (
                write((d) => {
                  const incident = raiseIncident(
                    d,
                    String(f.get("title")),
                    String(f.get("target")),
                    String(f.get("severity")) as Severity,
                  );
                  incident.description = String(f.get("description"));
                  id = incident.id;
                })
              ) {
                setCreate(false);
                setParams({ selected: id });
              }
            }}
          >
            <Field label="Title">
              <input name="title" required />
            </Field>
            <Field label="Affected target">
              <select name="target">
                {scope.devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.hostname}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Severity">
              <select name="severity">
                {severities.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Description">
              <textarea name="description" />
            </Field>
            <div className="actions">
              <button className="primary">Create incident</button>
            </div>
          </form>
        </Dialog>
      )}
      {i && (
        <Dialog label={i.id + " · " + i.title} close={() => setParams({})}>
          <div className="stack">
            <p>
              <Pill value={i.state} /> <Pill value={i.severity} /> · {i.device}
            </p>
            <p>{i.description}</p>
            <div className="actions">
              {i.alerts.map((id) => (
                <View to={"/alerts?selected=" + id} key={id}>
                  {id}
                </View>
              ))}
              <View to="/knowledge">Troubleshooting references</View>
            </div>
            <form
              className="form-grid"
              key={i.id}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                write((d) => {
                  const next = d.incidents.find((x) => x.id === i.id)!;
                  next.assigned = String(f.get("engineer"));
                  next.root = String(f.get("root"));
                  next.resolution = String(f.get("resolution"));
                  updateIncident(
                    d,
                    i.id,
                    String(f.get("state")) as Incident["state"],
                    String(f.get("comment")).trim(),
                  );
                });
              }}
            >
              <Field label="Workflow state">
                <select name="state" defaultValue={i.state}>
                  {incidentStates.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Assigned engineer">
                <input name="engineer" defaultValue={i.assigned} />
              </Field>
              <Field label="Root cause">
                <textarea name="root" defaultValue={i.root} />
              </Field>
              <Field label="Resolution and verification">
                <textarea name="resolution" defaultValue={i.resolution} />
              </Field>
              <Field label="Comment or escalation note">
                <textarea name="comment" />
              </Field>
              <div className="actions">
                <button className="primary" disabled={viewer}>
                  Save incident
                </button>
              </div>
            </form>
            <Table
              columns={["Time", "Timeline"]}
              rows={i.timeline.map((x) => [utc(x.at), x.message])}
            />
          </div>
        </Dialog>
      )}
    </Page>
  );
}
function LogView({ security = false }: { security?: boolean }) {
  const s = useData(),
    scope = selectScope(s, useSite()),
    viewer = useViewer(),
    write = useWrite(),
    range = useRange(s.at);
  const [query, setQuery] = useState(""),
    [severity, setSeverity] = useState(""),
    [category, setCategory] = useState(""),
    [selected, setSelected] = useState(""),
    [pause, setPause] = useState<number | null>(null);
  const events = scope.events
    .filter(
      (e) =>
        e.at >= range.start &&
        e.at <= range.stop &&
        (!security || ["Security", "Authentication"].includes(e.category)) &&
        (!category || category === e.category) &&
        (!severity || severity === e.severity) &&
        (pause === null || Number(e.id.split("-").at(-1)) <= pause) &&
        (e.target + " " + e.message + " " + e.category)
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .slice()
    .reverse();
  const entry = s.events.find((e) => e.id === selected),
    linked = entry && s.incidents.find((i) => i.description.includes(entry.id));
  return (
    <Page
      label={security ? "Security Monitoring" : "Event Logs"}
      subtitle={
        security
          ? "Review synthetic defensive detections and track investigations."
          : "Search and export synthetic Syslog-style events."
      }
      actions={
        <>
          <button onClick={() => setPause(pause === null ? s.seq : null)}>
            {pause === null ? "Pause stream" : "Resume stream"}
          </button>
          <button
            onClick={() =>
              exportFile(
                "events.csv",
                csv([
                  ["Time", "Target", "Category", "Severity", "Message"],
                  ...events.map((e) => [
                    utc(e.at),
                    e.target,
                    e.category,
                    e.severity,
                    e.message,
                  ]),
                ]),
                "text/csv",
              )
            }
          >
            Export CSV
          </button>
          <button
            onClick={() =>
              exportFile("events.json", JSON.stringify(events, null, 2))
            }
          >
            Export JSON
          </button>
        </>
      }
    >
      <Panel title={events.length + " events"}>
        <div className="toolbar">
          {range.control}
          <Field label="Search events">
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <Field label="Severity">
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="">All severities</option>
              {severities.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Category">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {[...new Set(scope.events.map((e) => e.category))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        </div>
        <Table
          columns={[
            "Time",
            "Host",
            "Category",
            "Severity",
            "Message",
            "Detail",
          ]}
          rows={events.map((e) => [
            utc(e.at),
            name(e.target, s),
            e.category,
            <Pill value={e.severity} />,
            e.message,
            <button onClick={() => setSelected(e.id)}>Inspect</button>,
          ])}
        />
      </Panel>
      {entry && (
        <Dialog
          label={entry.id + " · " + entry.category}
          close={() => setSelected("")}
        >
          <div className="stack">
            <p>{entry.message}</p>
            <p>
              Source {entry.target} ·{" "}
              {s.devices.find((d) => d.id === entry.target)?.ip ??
                "No management IP"}
            </p>
            <p>
              Correlation {entry.reference || "None"} · {utc(entry.at)}
            </p>
            {linked ? (
              <View to={"/incidents?selected=" + linked.id}>
                Investigation {linked.id}
              </View>
            ) : (
              security && (
                <button
                  disabled={viewer}
                  onClick={() =>
                    write((d) => {
                      const i = raiseIncident(
                        d,
                        entry.message,
                        entry.target,
                        entry.severity,
                      );
                      i.description = "Security investigation for " + entry.id;
                    })
                  }
                >
                  Create investigation
                </button>
              )
            )}
          </div>
        </Dialog>
      )}
    </Page>
  );
}
export const Events = () => <LogView />;
export const Security = () => <LogView security />;

export function Reports() {
  const s = useData(),
    site = useSite(),
    scope = selectScope(s, site),
    range = useRange(s.at);
  const [kind, setKind] = useState("Network availability"),
    [device, setDevice] = useState(""),
    [severity, setSeverity] = useState(""),
    [sort, setSort] = useState("Default");
  const time = (at: number) => at >= range.start && at <= range.stop;
  let headings: string[] = [],
    rows: (string | number | null)[][] = [];
  const devices = scope.devices.filter((d) => !device || d.id === device),
    ids = new Set(devices.map((d) => d.id)),
    ports = new Set(
      scope.ports.filter((p) => ids.has(p.device)).map((p) => p.id),
    );
  if (
    [
      "Network availability",
      "Device uptime",
      "SLA compliance",
      "Device health",
    ].includes(kind)
  ) {
    headings = [
      "Device",
      "Site",
      "Availability %",
      "Down samples",
      "Planned samples",
      "Unknown samples",
      "SLA 99.9%",
    ];
    rows = devices.map((d) => {
      const a = availability(
        s.metrics.filter((m) => m.id === d.id && time(m.at)),
      );
      return [
        d.hostname,
        d.site,
        a.value,
        a.down,
        a.planned,
        a.unknown,
        a.value === null ? "No samples" : a.value >= 99.9 ? "Met" : "Missed",
      ];
    });
  } else if (
    ["Interface utilization", "Bandwidth", "Network performance"].includes(kind)
  ) {
    headings = [
      "UTC",
      "Inbound Gbps",
      "Outbound Gbps",
      "Utilization %",
      "Latency ms",
      "Loss %",
    ];
    rows = monitoringHistory(s, ids, ports, range.start, range.stop).map(
      (h) => [utc(h.at), h.rx, h.tx, h.util, h.latency, h.loss],
    );
  } else if (kind === "Incident summary") {
    headings = [
      "Incident",
      "Title",
      "Target",
      "Severity",
      "State",
      "Duration minutes",
      "Resolution",
    ];
    rows = scope.incidents
      .filter(
        (i) =>
          (!device || i.device === device) &&
          (!severity || i.severity === severity) &&
          time(i.opened),
      )
      .map((i) => [
        i.id,
        i.title,
        i.device,
        i.severity,
        i.state,
        elapsed(i.opened, i.resolved ?? s.at),
        i.resolution,
      ]);
  } else if (kind === "Alert frequency") {
    headings = ["Condition", "Count"];
    const counts = new Map<string, number>();
    scope.alerts
      .filter(
        (a) =>
          time(a.opened) &&
          (!severity || a.severity === severity) &&
          (!device || a.target === device || ports.has(a.target)),
      )
      .forEach((a) =>
        counts.set(a.category, (counts.get(a.category) ?? 0) + 1),
      );
    rows = [...counts];
  } else if (kind === "Security events") {
    headings = ["UTC", "Target", "Severity", "Message"];
    rows = scope.events
      .filter(
        (e) =>
          time(e.at) &&
          (!device || e.target === device) &&
          (!severity || e.severity === severity) &&
          ["Security", "Authentication"].includes(e.category),
      )
      .map((e) => [utc(e.at), e.target, e.severity, e.message]);
  } else if (kind === "IP utilization") {
    headings = ["Prefix", "Site", "Allocated"];
    rows = s.subnets
      .filter((n) => site === "all" || n.site === site)
      .map((n) => [
        n.cidr,
        n.site,
        s.devices.filter((d) => d.subnet === n.id).length +
          s.assignments.filter((a) => a.subnet === n.id).length,
      ]);
  } else if (kind === "VLAN inventory") {
    headings = ["Site", "VLAN", "Name", "Subnet"];
    rows = s.vlans
      .filter((v) => site === "all" || v.site === site)
      .map((v) => [
        v.site,
        v.number,
        v.name,
        s.subnets.find((n) => n.id === v.subnet)?.cidr ?? null,
      ]);
  } else if (kind === "Maintenance") {
    headings = ["Title", "Site", "Start", "End", "Engineer"];
    rows = s.maintenance
      .filter(
        (m) =>
          (site === "all" || m.site === site) &&
          (!device || !m.devices.length || m.devices.includes(device)) &&
          m.start <= range.stop &&
          m.end >= range.start,
      )
      .map((m) => [m.title, m.site, utc(m.start), utc(m.end), m.engineer]);
  } else {
    headings = ["Shift", "Score"];
    rows = Object.entries(s.completed)
      .filter(([k]) => k.startsWith("shift:"))
      .map(([k, v]) => [k.slice(6), v]);
  }
  if (sort !== "Default")
    rows.sort(
      (a, b) =>
        String(a[0]).localeCompare(String(b[0])) *
        (sort === "Ascending" ? 1 : -1),
    );
  return (
    <Page
      label="Reports"
      subtitle="Build printable reports from retained monitoring and workflow records."
      actions={
        <>
          <button
            onClick={() =>
              exportFile(
                "nexus-report.csv",
                csv([headings, ...rows]),
                "text/csv",
              )
            }
          >
            Export CSV
          </button>
          <button
            onClick={() =>
              exportFile(
                "nexus-report.json",
                JSON.stringify({ kind, columns: headings, rows }, null, 2),
              )
            }
          >
            Export JSON
          </button>
          <button onClick={() => window.print()}>Print / PDF</button>
        </>
      }
    >
      <Panel title={kind}>
        <div className="toolbar">
          <Field label="Report">
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {[
                "Network availability",
                "Device uptime",
                "Interface utilization",
                "Network performance",
                "Bandwidth",
                "Incident summary",
                "SLA compliance",
                "Alert frequency",
                "Device health",
                "Security events",
                "IP utilization",
                "VLAN inventory",
                "Maintenance",
                "Shift performance",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          {range.control}
          <Field label="Device">
            <select value={device} onChange={(e) => setDevice(e.target.value)}>
              <option value="">All devices</option>
              {scope.devices.map((d) => (
                <option value={d.id} key={d.id}>
                  {d.hostname}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Severity">
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="">All severities</option>
              {severities.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Sort">
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {["Default", "Ascending", "Descending"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        </div>
        <Table columns={headings} rows={rows as ReactNode[][]} />
      </Panel>
    </Page>
  );
}
