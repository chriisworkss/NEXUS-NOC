import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Bell,
  Cable,
  HardDrive,
  Maximize,
  TriangleAlert,
  Wifi,
} from "lucide-react";
import { Series } from "../charts";
import { round, utc } from "../domain";
import { availability, openIncident } from "../simulation";
import {
  average,
  monitoringHistory,
  selectScope,
  sitesHealth,
} from "../selectors";
import {
  EventList,
  Page,
  Panel,
  Pill,
  Stat,
  Table,
  View,
  useData,
  useSite,
} from "../ui";
import { MapView } from "./Topology";

const percent = (n: number | null) => (n === null ? "—" : n + "%");
export function Overview() {
  const s = useData(),
    site = useSite(),
    scope = selectScope(s, site),
    history = monitoringHistory(s, scope.ids, scope.portIds),
    sites = sitesHealth(s).filter((x) => site === "all" || x.id === site);
  const count = (status: string) =>
    scope.metrics.filter((m) => m.status === status).length;
  const off = count("offline") + count("unreachable"),
    alerts = scope.alerts.filter((a) => a.state === "New"),
    incidents = scope.incidents.filter(openIncident),
    active = scope.traffic.filter((p) => p.up);
  const sla = availability(s.metrics.filter((m) => scope.ids.has(m.id)));
  const latest = history.at(-1);
  return (
    <Page
      label="Network Overview"
      subtitle="Enterprise network health, active incidents and simulated telemetry."
      actions={
        <>
          <Link className="button" to="/simulator">
            Inject a fault
          </Link>
          <Link className="button primary" to="/wallboard">
            <Maximize size={15} /> Wallboard
          </Link>
        </>
      }
    >
      <div className="stats">
        <Stat
          label="Monitored devices"
          value={scope.devices.filter((d) => d.monitored).length}
          detail={
            count("online") + " online · " + off + " offline or unreachable"
          }
          icon={<HardDrive size={16} />}
        />
        <Stat
          label="Network availability"
          value={percent(sla.value)}
          detail={
            sla.value === null
              ? "No eligible samples"
              : sla.value >= 99.9
                ? "Meets 99.9% SLA target"
                : "Below 99.9% SLA target"
          }
          accent="green"
          icon={<Wifi size={16} />}
        />
        <Stat
          label="Active incidents"
          value={incidents.length}
          detail={
            incidents.filter((i) => i.severity === "critical").length +
            " critical"
          }
          accent="red"
          icon={<TriangleAlert size={16} />}
        />
        <Stat
          label="Unacknowledged alerts"
          value={alerts.length}
          detail={
            count("warning") +
            " warning · " +
            count("critical") +
            " critical devices"
          }
          accent="amber"
          icon={<Bell size={16} />}
        />
        <Stat
          label="Average latency"
          value={latest?.latency == null ? "—" : latest.latency + " ms"}
          detail="Reachable device samples"
        />
        <Stat
          label="Packet loss"
          value={percent(latest?.loss ?? null)}
          detail="Reachable device samples"
          accent="blue"
          icon={<Activity size={16} />}
        />
        <Stat
          label="Bandwidth utilization"
          value={percent(average(active.map((m) => m.util)))}
          detail="Mean across active ports"
          accent="blue"
        />
        <Stat
          label="Active interfaces"
          value={active.length}
          detail={
            scope.traffic.reduce((n, m) => n + m.errors, 0) +
            " recorded interface errors"
          }
          accent="green"
          icon={<Cable size={16} />}
        />
      </div>
      <div className="cols">
        <Panel
          title="Network Traffic"
          action={<View to="/traffic">Traffic monitoring</View>}
        >
          <Series
            data={history}
            unit=" G"
            series={[
              { key: "rx", label: "Inbound Gbps" },
              { key: "tx", label: "Outbound Gbps" },
            ]}
          />
        </Panel>
        <Panel title="Site Health" action={<View to="/sites" />}>
          <Table
            columns={["Site", "Availability", "Status"]}
            rows={sites.map((x) => [
              <View to={"/sites?site=" + x.id}>{x.name}</View>,
              percent(x.availability),
              <Pill value={x.down ? "warning" : "online"} />,
            ])}
            pageSize={8}
          />
        </Panel>
      </div>
      <div className="cols">
        <Panel
          title="Network Map"
          action={<View to="/topology">Open topology</View>}
        >
          <MapView
            key={site}
            state={s}
            compact
            site={site === "all" ? "HQ" : site}
          />
        </Panel>
        <Panel title="Recent Events" action={<View to="/events" />}>
          <EventList data={s} events={scope.events.slice(-6).reverse()} />
        </Panel>
      </div>
      <div className="cols equal">
        <Panel title="Availability History">
          <Series
            data={history}
            series={[{ key: "available", label: "Availability" }]}
            unit="%"
          />
        </Panel>
        <Panel title="Latency and Packet Loss">
          <Series
            data={history}
            series={[
              { key: "latency", label: "Latency (ms)" },
              { key: "loss", label: "Loss (%)" },
            ]}
          />
        </Panel>
      </div>
      <div className="cols equal">
        <Panel
          title="Alert and Incident Queue"
          action={<View to="/incidents" />}
        >
          <Table
            columns={["Record", "Severity", "State"]}
            rows={[
              ...alerts
                .slice(-5)
                .map((a) => [
                  a.category,
                  <Pill value={a.severity} />,
                  <Pill value={a.state} />,
                ]),
              ...incidents
                .slice(-5)
                .map((i) => [
                  <View to={"/incidents?selected=" + i.id}>{i.title}</View>,
                  <Pill value={i.severity} />,
                  <Pill value={i.state} />,
                ]),
            ]}
          />
        </Panel>
        <Panel title="Device Status" action={<View to="/devices" />}>
          <Table
            columns={["State", "Count"]}
            rows={[
              "online",
              "warning",
              "critical",
              "offline",
              "unreachable",
              "maintenance",
              "unknown",
            ].map((k) => [<Pill value={k} />, count(k)])}
          />
        </Panel>
      </div>
      <div className="cols equal">
        <Panel title="Top Device Utilization">
          <Table
            columns={["Device", "CPU", "Memory", "Traffic"]}
            rows={scope.metrics
              .map((m) => ({
                ...m,
                total: scope.traffic
                  .filter((p) => p.id.startsWith(m.id + ":"))
                  .reduce((n, p) => n + p.rx + p.tx, 0),
              }))
              .sort((a, b) => b.total - a.total)
              .slice(0, 6)
              .map((m) => [
                <View to={"/devices/" + m.id}>{m.id}</View>,
                m.cpu + "%",
                m.memory + "%",
                round(m.total / 1000) + " Gbps",
              ])}
          />
        </Panel>
        <Panel title="Maintenance Schedule" action={<View to="/maintenance" />}>
          <Table
            columns={["Window", "Start", "Site"]}
            rows={s.maintenance
              .filter((m) => site === "all" || site === m.site)
              .map((m) => [m.title, utc(m.start), m.site])}
          />
        </Panel>
      </div>
    </Page>
  );
}
export function Wallboard() {
  const s = useData(),
    [index, setIndex] = useState(0),
    [rotate, setRotate] = useState(
      () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  useEffect(() => {
    if (!rotate) return;
    const t = setInterval(
      () => setIndex((i) => (i + 1) % s.sites.length),
      12000,
    );
    return () => clearInterval(t);
  }, [rotate, s.sites.length]);
  const site = s.sites[index] ?? s.sites[0],
    scope = selectScope(s, "all"),
    health = sitesHealth(s);
  return (
    <main className="wallboard">
      <div className="callout">SIMULATED MONITORING · {utc(s.at)}</div>
      <Page
        label="NEXUS NOC Wallboard"
        subtitle="Monitor. Diagnose. Resolve."
        actions={
          <>
            <button onClick={() => setRotate(!rotate)}>
              {rotate ? "Stop rotation" : "Start rotation"}
            </button>
            <button
              onClick={() =>
                document.fullscreenElement
                  ? void document.exitFullscreen()
                  : void document.documentElement.requestFullscreen()
              }
            >
              Toggle full screen
            </button>
            <Link className="button" to="/">
              Workspace
            </Link>
          </>
        }
      >
        <div className="stats">
          <Stat
            label="Offline or unreachable"
            value={
              scope.metrics.filter((m) =>
                ["offline", "unreachable"].includes(m.status),
              ).length
            }
          />
          <Stat
            label="Critical incidents"
            value={
              scope.incidents.filter(
                (i) => openIncident(i) && i.severity === "critical",
              ).length
            }
            accent="red"
          />
          <Stat
            label="Active alerts"
            value={scope.alerts.filter((a) => a.state !== "Resolved").length}
            accent="amber"
          />
          <Stat
            label="Bandwidth utilization"
            value={percent(
              average(scope.traffic.filter((p) => p.up).map((p) => p.util)),
            )}
          />
        </div>
        <div className="cols">
          <Panel title={(site?.name ?? "Enterprise") + " · live topology"}>
            <MapView key={site?.id} state={s} site={site?.id} />
          </Panel>
          <div>
            <Panel title="Site Availability">
              <Table
                columns={["Site", "Availability", "Down"]}
                rows={health.map((h) => [
                  h.name,
                  percent(h.availability),
                  h.down,
                ])}
              />
            </Panel>
            <Panel title="Recent Events">
              <EventList data={s} events={s.events.slice(-7).reverse()} />
            </Panel>
          </div>
        </div>
      </Page>
    </main>
  );
}
