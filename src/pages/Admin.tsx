import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  faultTypes,
  roles,
  utc,
  type FaultType,
  type Profile,
} from "../domain";
import { applyConfig, exportFile } from "../actions";
import {
  createBackup,
  defaultPreferences,
  restoreBackup,
  validateState,
} from "../repository";
import {
  faultTargets,
  identifier,
  inject,
  log,
  reconcile,
  recover,
  seedState,
} from "../simulation";
import { defaultSeed } from "../seed";
import { sitesHealth } from "../selectors";
import { useNoc } from "../store";
import {
  Field,
  Page,
  Panel,
  Pill,
  Table,
  View,
  Dialog,
  useData,
  useSite,
  useViewer,
  useWrite,
  dateInput,
} from "../ui";
import { MapView } from "./Topology";

const scenarios = [
  ["Access switch failure", "Switch failure", "HQ-access-01"],
  ["Lost primary WAN router", "Router failure", "SFB-wan-01"],
  ["DNS failure at Headquarters", "DNS outage", "HQ"],
  ["Headquarters ISP outage", "ISP outage", "HQ-isp-01"],
] satisfies [string, FaultType, string][];
export function Simulator() {
  const s = useData(),
    write = useWrite(),
    viewer = useViewer();
  const [type, setType] = useState<FaultType>("Router failure"),
    [target, setTarget] = useState(""),
    [seed, setSeed] = useState(s.seed),
    [minutes, setMinutes] = useState(5);
  const targets = faultTargets(s, type),
    selected = target || targets[0]?.id || "";
  return (
    <Page
      label="Network Simulator"
      subtitle="Inject reproducible faults and follow their effects through the workspace."
    >
      <div className="callout">
        Clock {utc(s.at)} · tick {s.tick} · seed {s.seed}. The simulator
        advances in one-minute polling steps.
      </div>
      <div className="cols equal">
        <Panel title="Inject a Fault">
          <form
            className="pad stack"
            onSubmit={(e) => {
              e.preventDefault();
              write((d) => inject(d, type, selected));
            }}
          >
            <Field label="Fault type">
              <select
                value={type}
                onChange={(e) => {
                  setType(e.target.value as FaultType);
                  setTarget("");
                }}
              >
                {faultTypes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="Target">
              <select
                value={selected}
                onChange={(e) => setTarget(e.target.value)}
              >
                {targets.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </Field>
            <button className="primary" disabled={viewer || !selected}>
              Inject fault
            </button>
          </form>
        </Panel>
        <Panel title="Clock and Seed">
          <div className="pad stack">
            <form
              className="toolbar"
              onSubmit={(e) => {
                e.preventDefault();
                useNoc.getState().step(minutes);
              }}
            >
              <Field label="Minutes">
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={minutes}
                  onChange={(e) => setMinutes(+e.target.value)}
                  required
                />
              </Field>
              <button disabled={viewer}>Advance time</button>
            </form>
            <form
              className="toolbar"
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  window.confirm(
                    "Reset simulation and local demonstration records?",
                  )
                )
                  useNoc.getState().replace(seedState(seed));
              }}
            >
              <Field label="Random seed">
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(+e.target.value)}
                  required
                />
              </Field>
              <button disabled={viewer}>Reset with seed</button>
            </form>
            <Field label="Seeded random events">
              <input
                type="checkbox"
                checked={s.random}
                disabled={viewer}
                onChange={(e) =>
                  write((d) => {
                    d.random = e.target.checked;
                  })
                }
              />
            </Field>
          </div>
        </Panel>
      </div>
      <Panel title="Scenario Presets">
        <div className="toolbar">
          {scenarios.map(([label, fault, id]) => (
            <button
              key={label}
              disabled={viewer}
              onClick={() => write((d) => inject(d, fault, id))}
            >
              {label}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Active Faults">
        <Table
          columns={["Fault", "Target", "Injected", "Recovery"]}
          rows={s.faults.map((f) => [
            f.type,
            f.target,
            utc(f.at),
            <button
              disabled={viewer}
              onClick={() => write((d) => recover(d, f.id))}
            >
              Recover
            </button>,
          ])}
        />
      </Panel>
    </Page>
  );
}
export function Configuration() {
  const s = useData(),
    viewer = useViewer(),
    write = useWrite(),
    [id, setId] = useState("");
  const c = s.configs.find((c) => c.id === id);
  return (
    <Page
      label="Configuration Management"
      subtitle="Review structured configuration changes before approving or rolling them back."
      actions={<View to="/vlans">Create VLAN change</View>}
    >
      <Panel title="Change Requests and Audit History">
        <Table
          columns={["Change", "Interface", "Time", "State", "Review"]}
          rows={s.configs
            .slice()
            .reverse()
            .map((c) => [
              c.id,
              c.port,
              utc(c.at),
              <Pill value={c.status} />,
              <button onClick={() => setId(c.id)}>Compare</button>,
            ])}
        />
      </Panel>
      <Panel title="Fictional Configuration Reference">
        <div className="pad stack">
          <p>
            Use VLAN Management to stage access and trunk changes, or Interface
            Details for administrative shutdown. Each operation records a before
            and after snapshot.
          </p>
          <pre>
            {
              "interface Gi0/4\n  mode trunk\n  native vlan 10\n  allowed vlan 10,20,30\n\nstatic-route 10.14.0.0/16 via 192.0.2.1\ndhcp-pool staff 10.10.20.100–10.10.20.199"
            }
          </pre>
        </div>
      </Panel>
      {c && (
        <Dialog label={"Compare " + c.id} close={() => setId("")}>
          <p>{c.reason}</p>
          <div className="cols equal">
            {[c.before, c.after].map((p, i) => (
              <div key={i}>
                <h3>{i ? "Proposed" : "Previous"}</h3>
                <pre>{JSON.stringify(p, null, 2)}</pre>
              </div>
            ))}
          </div>
          <div className="actions">
            <button
              disabled={viewer || c.status !== "Proposed"}
              onClick={() => write((d) => applyConfig(d, c.id))}
            >
              Approve change
            </button>
            <button
              disabled={viewer || c.status !== "Approved"}
              onClick={() => write((d) => applyConfig(d, c.id, true))}
            >
              Roll back
            </button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
export function Maintenance() {
  const s = useData(),
    viewer = useViewer(),
    write = useWrite(),
    [site, setSite] = useState(s.sites[0].id),
    [target, setTarget] = useState(""),
    [open, setOpen] = useState(false);
  const [start, setStart] = useState(new Date(s.at).toISOString().slice(0, 16));
  return (
    <Page
      label="Maintenance Windows"
      subtitle="Plan downtime and correlate alert suppression with scheduled work."
      actions={
        <button
          className="primary"
          disabled={viewer}
          onClick={() => setOpen(!open)}
        >
          Schedule window
        </button>
      }
    >
      {open && (
        <Panel title="New Maintenance Window">
          <form
            className="pad form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                write((d) => {
                  d.maintenance.push({
                    id: identifier(d, "MW"),
                    title: String(f.get("title")),
                    site,
                    devices: target ? [target] : [],
                    start: dateInput(start),
                    end: dateInput(String(f.get("end"))),
                    engineer: String(f.get("engineer")),
                    description: String(f.get("description")),
                  });
                  validateState(d);
                  log(
                    d,
                    target || site,
                    "Maintenance",
                    "informational",
                    "Maintenance scheduled",
                  );
                  reconcile(d);
                })
              )
                setOpen(false);
            }}
          >
            <Field label="Title">
              <input name="title" required />
            </Field>
            <Field label="Engineer">
              <input name="engineer" required />
            </Field>
            <Field label="Site">
              <select
                value={site}
                onChange={(e) => {
                  setSite(e.target.value);
                  setTarget("");
                }}
              >
                {s.sites.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Device scope">
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">Entire site</option>
                {s.devices
                  .filter((d) => d.site === site)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.hostname}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Start (UTC)">
              <input
                required
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
            <Field label="End (UTC)">
              <input required name="end" type="datetime-local" />
            </Field>
            <Field label="Description">
              <textarea required name="description" />
            </Field>
            <div className="actions">
              <button className="primary">Save window</button>
            </div>
          </form>
        </Panel>
      )}
      <Panel title="Calendar and History">
        <Table
          columns={[
            "Window",
            "Site",
            "Scope",
            "Start",
            "End",
            "Engineer",
            "State",
          ]}
          rows={s.maintenance
            .slice()
            .sort((a, b) => a.start - b.start)
            .map((m) => [
              m.title,
              m.site,
              m.devices.join(", ") || "Entire site",
              utc(m.start),
              utc(m.end),
              m.engineer,
              <Pill
                value={
                  s.at < m.start
                    ? "Scheduled"
                    : s.at < m.end
                      ? "maintenance"
                      : "Completed"
                }
              />,
            ])}
        />
      </Panel>
    </Page>
  );
}
export function Sites() {
  const s = useData(),
    active = useSite(),
    [params, setParams] = useSearchParams();
  const selected =
      params.get("site") || (active === "all" ? s.sites[0].id : active),
    site = s.sites.find((x) => x.id === selected) ?? s.sites[0];
  return (
    <Page
      label="Sites and Locations"
      subtitle="Compare fictional facilities and inspect their inventory, connectivity and incidents."
    >
      <Panel title="Enterprise Sites">
        <Table
          columns={[
            "Site",
            "Code",
            "Devices",
            "Down",
            "Availability",
            "Engineer",
          ]}
          rows={sitesHealth(s).map((x) => [
            <button onClick={() => setParams({ site: x.id })}>{x.name}</button>,
            x.code,
            x.count,
            x.down,
            x.availability === null ? "—" : x.availability + "%",
            x.engineer,
          ])}
        />
      </Panel>
      <div className="cols">
        <Panel title={site.name + " Topology"}>
          <MapView key={site.id} state={s} site={site.id} compact />
        </Panel>
        <Panel title="Location Details">
          <div className="pad stack">
            <p>{site.description}</p>
            <p>
              {s.subnets.filter((n) => n.site === site.id).length} subnets ·{" "}
              {s.vlans.filter((v) => v.site === site.id).length} VLANs
            </p>
            <View to={"/devices/" + site.root}>Internet gateway</View>
          </div>
          <Table
            columns={["Incident", "State"]}
            rows={s.incidents
              .filter(
                (i) =>
                  s.devices.find((d) => d.id === i.device)?.site === site.id,
              )
              .map((i) => [
                <View to={"/incidents?selected=" + i.id}>{i.title}</View>,
                <Pill value={i.state} />,
              ])}
          />
        </Panel>
      </div>
      <Panel title={site.name + " Device Inventory"}>
        <Table
          columns={["Device", "Type", "IP"]}
          rows={s.devices
            .filter((d) => d.site === site.id)
            .map((d) => [
              <View to={"/devices/" + d.id}>{d.hostname}</View>,
              d.type,
              d.ip,
            ])}
        />
      </Panel>
    </Page>
  );
}
export function Settings() {
  const s = useData(),
    viewer = useViewer(),
    write = useWrite(),
    prefs = useNoc((x) => x.prefs),
    pref = useNoc((x) => x.pref),
    [message, setMessage] = useState(""),
    [scope, setScope] = useState("");
  const profile = s.overrides[scope] ?? s.profile;
  return (
    <Page
      label="Settings"
      subtitle="Manage preferences, monitoring policy and browser-local demonstration backups."
    >
      <div className="cols equal">
        <Panel title="Preferences">
          <div className="pad stack">
            <Field label="Theme">
              <select
                value={prefs.theme}
                onChange={(e) =>
                  pref({ theme: e.target.value as "dark" | "light" })
                }
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </Field>
            <Field label="Demonstration role">
              <select
                value={prefs.role}
                onChange={(e) => pref({ role: e.target.value })}
              >
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <button onClick={() => pref(defaultPreferences)}>
              Restore default preferences
            </button>
          </div>
        </Panel>
        <Panel title="Storage and Backup">
          <div className="pad stack">
            <p>
              {s.metrics.length.toLocaleString()} device samples ·{" "}
              {s.traffic.length.toLocaleString()} interface samples ·{" "}
              {s.events.length} events
            </p>
            <div className="actions">
              <button
                onClick={() =>
                  exportFile(
                    "nexus-backup.json",
                    JSON.stringify(createBackup(s)),
                  )
                }
              >
                Export backup
              </button>
              <button
                onClick={() =>
                  exportFile(
                    "nexus-inventory.json",
                    JSON.stringify(
                      {
                        sites: s.sites,
                        devices: s.devices,
                        ports: s.ports,
                        links: s.links,
                      },
                      null,
                      2,
                    ),
                  )
                }
              >
                Export inventory
              </button>
            </div>
            <Field label="Restore backup">
              <input
                type="file"
                accept=".json"
                disabled={viewer}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const restored = restoreBackup(
                      JSON.parse(await file.text()),
                    );
                    if (
                      window.confirm("Replace all local demonstration data?")
                    ) {
                      useNoc.getState().replace(restored);
                      setMessage("Backup restored.");
                    }
                  } catch (e) {
                    setMessage("Backup rejected: " + String(e));
                  }
                }}
              />
            </Field>
            <p role="status">{message}</p>
            <div className="actions">
              <button
                className="danger"
                disabled={viewer}
                onClick={() => {
                  if (window.confirm("Clear retained monitoring history?"))
                    write((d) => {
                      d.metrics = [];
                      d.traffic = [];
                      reconcile(d);
                    });
                }}
              >
                Clear history
              </button>
              <button
                className="danger"
                disabled={viewer}
                onClick={() => {
                  if (window.confirm("Reset all demonstration records?"))
                    useNoc.getState().replace(seedState(defaultSeed));
                }}
              >
                Reset demonstration data
              </button>
            </div>
          </div>
        </Panel>
      </div>
      <Panel title="Thresholds and Retention">
        <div className="toolbar">
          <Field label="Monitoring scope">
            <select value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="">Default profile</option>
              <optgroup label="Sites">
                {s.sites.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Devices">
                {s.devices.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.hostname}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
        </div>
        <form
          key={scope}
          className="pad form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            write((d) => {
              const p = Object.fromEntries(
                Object.keys(profile).map((k) => [k, Number(form.get(k))]),
              ) as Profile;
              if (
                p.cpuWarning >= p.cpuCritical ||
                p.utilWarning >= p.utilCritical ||
                p.lossWarning >= p.lossCritical
              )
                throw Error(
                  "Critical thresholds must exceed warning thresholds",
                );
              if (scope) d.overrides[scope] = p;
              else d.profile = p;
              d.retention = Number(form.get("retention"));
              d.eventLimit = Number(form.get("eventLimit"));
              d.events = d.events.slice(-d.eventLimit);
              reconcile(d);
            });
          }}
        >
          {Object.entries(profile).map(([key, value]) => (
            <Field
              key={key}
              label={key.replace(/[A-Z]/g, (x) => " " + x.toLowerCase())}
            >
              <input
                name={key}
                required
                type="number"
                min={key === "persistence" ? 1 : 0}
                max={key === "persistence" ? 10 : 100}
                defaultValue={value}
              />
            </Field>
          ))}
          <Field label="Metric retention (minutes)">
            <input
              name="retention"
              required
              type="number"
              min="5"
              max="240"
              defaultValue={s.retention}
            />
          </Field>
          <Field label="Event limit">
            <input
              name="eventLimit"
              required
              type="number"
              min="20"
              max="2000"
              defaultValue={s.eventLimit}
            />
          </Field>
          <div className="actions">
            <button className="primary" disabled={viewer}>
              Save monitoring policy
            </button>
          </div>
        </form>
      </Panel>
    </Page>
  );
}
