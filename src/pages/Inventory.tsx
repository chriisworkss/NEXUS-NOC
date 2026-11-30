import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { deviceTypes, statuses, utc, type Device } from "../domain";
import {
  csv,
  exportFile,
  saveDevice,
  deleteDevice,
  configure,
} from "../actions";
import { identifier, current, network, reconcile } from "../simulation";
import { Series } from "../charts";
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
  inSite,
} from "../ui";
import { selectScope } from "../selectors";
import { importInventory } from "../csv-import";

function DeviceForm({ device, close }: { device?: Device; close: () => void }) {
  const s = useData(),
    write = useWrite();
  const { register, handleSubmit, watch } = useForm<Device>({
    defaultValues: device ?? {
      hostname: "",
      ip: "",
      site: "HQ",
      subnet: "HQ-net-0",
      gateway: "10.10.0.1",
      type: "Router",
      monitored: true,
      enabled: true,
      interval: 60,
    },
  });
  const site = watch("site");
  return (
    <Dialog label={device ? "Edit device" : "Add device"} close={close}>
      <form
        className="form-grid"
        onSubmit={handleSubmit((values) => {
          if (
            write((d) => {
              const n = d.subnets.find((n) => n.id === values.subnet);
              saveDevice(
                d,
                Object.assign(
                  {
                    manufacturer: "",
                    model: "",
                    serial: "",
                    os: "",
                    firmware: "",
                    building: "",
                    floor: "",
                    rack: "",
                    mac: "",
                    tags: [],
                    notes: "",
                    x: 900,
                    y: 110,
                  },
                  device,
                  values,
                  {
                    gateway: values.gateway || n?.gateway || "",
                    id: device?.id ?? identifier(d, "DEV"),
                  },
                ),
              );
            })
          )
            close();
        })}
      >
        <Field label="Hostname">
          <input
            {...register("hostname", { required: true })}
            required
            autoFocus
          />
        </Field>
        <Field label="Management IP">
          <input {...register("ip", { required: true })} required />
        </Field>
        <Field label="Device type">
          <select {...register("type")}>
            {deviceTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Site">
          <select {...register("site")}>
            {s.sites.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Subnet">
          <select {...register("subnet")} key={site}>
            {s.subnets
              .filter((x) => x.site === site)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.cidr} · {x.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Gateway">
          <input {...register("gateway")} />
        </Field>
        {(
          [
            "manufacturer",
            "model",
            "serial",
            "os",
            "firmware",
            "building",
            "floor",
            "rack",
            "mac",
          ] as const
        ).map((k) => (
          <Field key={k} label={k.toUpperCase()}>
            <input {...register(k)} />
          </Field>
        ))}
        <Field label="Poll interval (seconds)">
          <input
            type="number"
            min="1"
            {...register("interval", { valueAsNumber: true })}
          />
        </Field>
        <Field label="Monitoring enabled">
          <input type="checkbox" {...register("monitored")} />
        </Field>
        <Field label="Administrative state enabled">
          <input type="checkbox" {...register("enabled")} />
        </Field>
        <Field label="Notes">
          <textarea {...register("notes")} />
        </Field>
        {useDataError()}
        <div className="actions">
          <button className="primary">Save device</button>
          <button type="button" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
function useDataError() {
  return <FormError />;
}
import { useNoc } from "../store";
function FormError() {
  const e = useNoc((s) => s.error);
  return e ? (
    <p className="wide error" role="alert">
      {e}
    </p>
  ) : null;
}
export function Devices() {
  const s = useData(),
    site = useSite(),
    viewer = useViewer(),
    write = useWrite();
  const [form, setForm] = useState(false),
    [search, setSearch] = useState(""),
    [type, setType] = useState(""),
    [status, setStatus] = useState(""),
    [chosen, setChosen] = useState<string[]>([]),
    [group, setGroup] = useState("Hostname");
  const metrics = new Map(current(s).metrics.map((m) => [m.id, m]));
  const devices = s.devices
    .filter(
      (d) =>
        inSite(site, d.site) &&
        (!type || type === d.type) &&
        (!status || metrics.get(d.id)?.status === status) &&
        [d.hostname, d.ip, d.mac, d.site]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      a[
        group === "Site" ? "site" : group === "Type" ? "type" : "hostname"
      ].localeCompare(
        b[group === "Site" ? "site" : group === "Type" ? "type" : "hostname"],
      ),
    );
  function bulk(monitored: boolean) {
    if (
      write((s) => {
        s.devices.forEach((d) => {
          if (chosen.includes(d.id)) d.monitored = monitored;
        });
        reconcile(s);
      })
    )
      setChosen([]);
  }
  return (
    <Page
      label="Device Inventory"
      subtitle="Manage devices and inspect their current monitoring state."
      actions={
        <>
          <button
            onClick={() =>
              exportFile(
                "devices.csv",
                csv([
                  [
                    "Hostname",
                    "IP",
                    "Device type",
                    "Site",
                    "Subnet",
                    "Gateway",
                  ],
                  ...devices.map((d) => [
                    d.hostname,
                    d.ip,
                    d.type,
                    d.site,
                    d.subnet,
                    d.gateway,
                  ]),
                ]),
                "text/csv",
              )
            }
          >
            Export CSV
          </button>
          <label className="button">
            Import CSV
            <input
              aria-label="Import device CSV"
              className="sr-only"
              type="file"
              accept=".csv,text/csv"
              disabled={viewer}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  const raw = await file.text();
                  write((d) => {
                    importInventory(d, raw);
                  });
                }
              }}
            />
          </label>
          <button
            className="primary"
            disabled={viewer}
            onClick={() => setForm(true)}
          >
            Add device
          </button>
        </>
      }
    >
      <Panel title={devices.length + " devices"}>
        <div className="toolbar">
          <Field label="Search inventory">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Hostname, IP or MAC"
            />
          </Field>
          <Field label="Device type">
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option>
              {deviceTypes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All states</option>
              {statuses.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Group by">
            <select value={group} onChange={(e) => setGroup(e.target.value)}>
              {["Hostname", "Site", "Type"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          {chosen.length > 0 && (
            <>
              <button disabled={viewer} onClick={() => bulk(true)}>
                Enable monitoring
              </button>
              <button disabled={viewer} onClick={() => bulk(false)}>
                Disable monitoring
              </button>
            </>
          )}
        </div>
        <Table
          columns={[
            "Select",
            "Device",
            "Management IP",
            "Type",
            "Site",
            "Status",
            "CPU",
            "Memory",
          ]}
          rows={devices.map((d) => [
            <input
              type="checkbox"
              aria-label={"Select " + d.hostname}
              checked={chosen.includes(d.id)}
              onChange={(e) =>
                setChosen(
                  e.target.checked
                    ? [...chosen, d.id]
                    : chosen.filter((x) => x !== d.id),
                )
              }
            />,
            <View to={"/devices/" + d.id}>{d.hostname}</View>,
            <span className="mono">{d.ip}</span>,
            d.type,
            d.site,
            <Pill value={metrics.get(d.id)?.status ?? "unknown"} />,
            (metrics.get(d.id)?.cpu ?? 0) + "%",
            (metrics.get(d.id)?.memory ?? 0) + "%",
          ])}
        />
      </Panel>
      {form && <DeviceForm close={() => setForm(false)} />}
    </Page>
  );
}
export function DeviceDetails() {
  const { id } = useParams(),
    s = useData(),
    write = useWrite(),
    viewer = useViewer(),
    navigate = useNavigate();
  const [edit, setEdit] = useState(false),
    d = s.devices.find((x) => x.id === id);
  if (!d)
    return (
      <Page label="Device unavailable">
        <View to="/devices">Inventory</View>
      </Page>
    );
  const samples = s.metrics.filter((m) => m.id === id),
    last = samples.at(-1);
  const ports = s.ports.filter((p) => p.device === id);
  return (
    <Page
      label={d.hostname}
      subtitle={d.type + " · " + d.site}
      actions={
        <>
          <View to="/devices">Inventory</View>
          <button disabled={viewer} onClick={() => setEdit(true)}>
            Edit device
          </button>
          <button
            className="danger"
            disabled={viewer}
            onClick={() => {
              if (
                window.confirm("Delete " + d.hostname + "?") &&
                write((s) => deleteDevice(s, d.id))
              )
                navigate("/devices");
            }}
          >
            Delete device
          </button>
        </>
      }
    >
      <div className="cols equal">
        <Panel title="Inventory Record">
          <dl className="pad details">
            {Object.entries({
              Status: last?.status ?? "unknown",
              IP: d.ip,
              MAC: d.mac,
              Manufacturer: d.manufacturer,
              Model: d.model,
              Serial: d.serial,
              OS: d.os,
              Firmware: d.firmware,
              Building: d.building,
              Floor: d.floor,
              Rack: d.rack,
              Gateway: d.gateway,
              Monitoring: d.monitored ? "Enabled" : "Disabled",
              "Poll interval": d.interval + " seconds",
              Interfaces: ports.length,
              Tags: d.tags.join(", "),
              Notes: d.notes,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || "—"}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="Resource History">
          <Series
            data={samples}
            series={[
              { key: "cpu", label: "CPU" },
              { key: "memory", label: "Memory" },
            ]}
            unit="%"
          />
        </Panel>
      </div>
      <Panel title="Interface Inventory">
        <Table
          columns={["Interface", "Description", "Speed", "Mode", "VLAN"]}
          rows={ports.map((p) => [
            <View to={"/interfaces/" + encodeURIComponent(p.id)}>
              {p.name}
            </View>,
            p.description,
            p.speed + " Mbps",
            p.mode,
            p.vlan,
          ])}
        />
      </Panel>
      <Panel title="Status History">
        <Table
          columns={["Time", "Status", "Latency", "Loss", "Temperature"]}
          rows={samples
            .slice()
            .reverse()
            .map((m) => [
              utc(m.at),
              <Pill value={m.status} />,
              m.latency + " ms",
              m.loss + "%",
              m.temperature + " °C",
            ])}
        />
      </Panel>
      <Panel title="Related Incidents">
        <Table
          columns={["Incident", "State"]}
          rows={s.incidents
            .filter((i) => i.device === id)
            .map((i) => [
              <View to={"/incidents?selected=" + i.id}>{i.title}</View>,
              <Pill value={i.state} />,
            ])}
        />
      </Panel>
      {edit && <DeviceForm device={d} close={() => setEdit(false)} />}
    </Page>
  );
}
export function Interfaces() {
  const s = useData(),
    scope = selectScope(s, useSite()),
    [search, setSearch] = useState(""),
    [state, setState] = useState("");
  const metrics = new Map(scope.traffic.map((p) => [p.id, p]));
  const rows = scope.ports
    .filter(
      (p) =>
        (p.id + " " + p.description)
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!state || (metrics.get(p.id)?.up ? "up" : "down") === state),
    )
    .map((p) => {
      const m = metrics.get(p.id);
      return [
        <View to={"/interfaces/" + encodeURIComponent(p.id)}>{p.id}</View>,
        p.kind,
        <Pill value={m?.up ? "up" : "down"} />,
        p.speed + " Mbps",
        (m?.util ?? 0) + "%",
        m?.errors ?? 0,
        m?.discards ?? 0,
        p.vlan,
      ];
    });
  return (
    <Page
      label="Interfaces"
      subtitle="Administrative state, link telemetry and interface errors."
    >
      <Panel title={rows.length + " interfaces"}>
        <div className="toolbar">
          <Field label="Search ports">
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          <Field label="Operational status">
            <select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All states</option>
              <option>up</option>
              <option>down</option>
            </select>
          </Field>
        </div>
        <Table
          columns={[
            "Port",
            "Type",
            "Link",
            "Speed",
            "Utilization",
            "Errors",
            "Discards",
            "VLAN",
          ]}
          rows={rows}
        />
      </Panel>
    </Page>
  );
}
export function InterfaceDetails() {
  const { id } = useParams(),
    s = useData(),
    write = useWrite(),
    viewer = useViewer();
  const p = s.ports.find((p) => p.id === id);
  if (!p)
    return (
      <Page label="Interface unavailable">
        <View to="/interfaces">Interfaces</View>
      </Page>
    );
  const hist = s.traffic.filter((m) => m.id === id),
    last = hist.at(-1),
    g = network(s),
    link = s.links.find((l) => l.a === id || l.b === id),
    peer = link && (link.a === id ? link.b : link.a);
  return (
    <Page
      label={p.id}
      subtitle={p.description}
      actions={
        <>
          <View to={"/devices/" + p.device}>Parent device</View>
          <button
            disabled={viewer}
            onClick={() =>
              write((s) =>
                configure(
                  s,
                  p.id,
                  { enabled: !p.enabled },
                  p.enabled
                    ? "Administrative shutdown"
                    : "Administrative enable",
                  true,
                ),
              )
            }
          >
            {p.enabled ? "Shut down" : "Enable"} interface
          </button>
        </>
      }
    >
      <Panel title="Interface Details">
        <dl className="pad details">
          {Object.entries({
            Operational: last?.up ? "up" : "down",
            Administrative: p.enabled ? "enabled" : "disabled",
            Peer: peer ?? "—",
            Circuit: link ? g.linkState.get(link.id) : "—",
            Type: p.kind,
            Speed: p.speed + " Mbps",
            MAC: p.mac,
            IP: p.ip,
            MTU: p.mtu,
            Duplex: p.duplex,
            Errors: last?.errors,
            Discards: last?.discards,
            Mode: p.mode,
            VLAN: p.vlan,
            Allowed: p.allowed.join(", "),
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <div className="cols equal">
        <Panel title="Bandwidth History">
          <Series
            data={hist}
            series={[
              { key: "rx", label: "Inbound" },
              { key: "tx", label: "Outbound" },
            ]}
            unit=" M"
          />
        </Panel>
        <Panel title="Utilization History">
          <Series
            data={hist}
            series={[{ key: "util", label: "Utilization" }]}
            unit="%"
          />
        </Panel>
      </div>
    </Page>
  );
}
