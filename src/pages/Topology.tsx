import { useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Position,
  type Edge,
  type Node,
} from "@xyflow/react";
import { Network, Server, Maximize } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { connect, exportFile } from "../actions";
import { network, reconcile, current } from "../simulation";
import { validateState } from "../repository";
import {
  Field,
  Page,
  Panel,
  Pill,
  Table,
  useData,
  useSite,
  useViewer,
  useWrite,
} from "../ui";
import type { State } from "../domain";
import "@xyflow/react/dist/style.css";

export function MapView({
  state,
  site = "HQ",
  compact = false,
  query = "",
  readOnly = false,
  layout = "Saved",
}: {
  state: State;
  site?: string;
  compact?: boolean;
  query?: string;
  readOnly?: boolean;
  layout?: string;
}) {
  const g = useMemo(() => network(state), [state]),
    metrics = new Map(current(state).metrics.map((m) => [m.id, m.status]));
  const devices = state.devices.filter(
    (d) =>
      (site === "all" || d.site === site) &&
      (!compact ||
        d.tags.includes("Infrastructure") ||
        d.type === "Internet gateway"),
  );
  const visible = new Set(devices.map((d) => d.id));
  const navigate = useNavigate(),
    write = useWrite(),
    viewer = useViewer(),
    ref = useRef<HTMLDivElement>(null);
  const initial: Node[] = devices.map((d, i) => ({
    id: d.id,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    position:
      layout === "Ring"
        ? {
            x: 330 + 290 * Math.cos((i / devices.length) * 2 * Math.PI),
            y: 330 + 290 * Math.sin((i / devices.length) * 2 * Math.PI),
          }
        : layout === "Grid"
          ? { x: (i % 5) * 186, y: Math.floor(i / 5) * 80 }
          : { x: d.x, y: d.y },
    data: {
      label: (
        <div className="node">
          {d.tags.includes("Infrastructure") ? (
            <Network size={15} />
          ) : (
            <Server size={15} />
          )}
          <div>
            <b>{d.hostname}</b>
            <small>{metrics.get(d.id) ?? "unknown"}</small>
          </div>
        </div>
      ),
    },
    style: {
      opacity: query && !d.hostname.includes(query.toLowerCase()) ? 0.32 : 1,
      borderColor: ["offline", "unreachable", "critical"].includes(
        metrics.get(d.id) ?? "",
      )
        ? "var(--red)"
        : metrics.get(d.id) === "maintenance"
          ? "var(--purple)"
          : undefined,
    },
  }));
  const [positions, setPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const nodes = initial.map((n) => ({
    ...n,
    position: positions[n.id] ?? n.position,
  }));

  const edges: Edge[] = state.links.flatMap((l) => {
    const a = g.ports.get(l.a),
      b = g.ports.get(l.b),
      status = g.linkState.get(l.id);
    if (!a || !b || !visible.has(a.device) || !visible.has(b.device)) return [];
    return [
      {
        id: l.id,
        source: a.device,
        target: b.device,
        label: compact ? undefined : l.label,
        style: {
          stroke:
            status === "down"
              ? "var(--red)"
              : status === "warning"
                ? "var(--amber)"
                : "var(--cyan)",
          strokeWidth: 1.4,
          strokeDasharray: status === "down" ? "5 3" : undefined,
        },
        labelStyle: { fill: "var(--ink)" },
        labelBgStyle: { fill: "var(--panel)" },
      },
    ];
  });
  return (
    <div ref={ref} className={"flow " + (compact ? "compact" : "")}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        minZoom={0.08}
        maxZoom={2}
        nodesConnectable={false}
        nodesDraggable={!compact && !viewer && !readOnly}
        onNodesChange={(changes) => {
          const positions = [...changes].filter((change) => change.type === "position" && change.position);
          if (!positions.length) return;
          setPositions((previous) => {
            const next = { ...previous };
            for (const c of positions)
              if (c.type === "position" && c.position) next[c.id] = c.position;
            return next;
          });
        }}
        onNodeDragStop={(_, node) =>
          write((s) => {
            const d = s.devices.find((d) => d.id === node.id);
            if (d) {
              d.x = node.position.x;
              d.y = node.position.y;
            }
          })
        }
        onNodeDoubleClick={(_, n) => {
          if (!readOnly) navigate("/devices/" + n.id);
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="var(--line)" gap={19} />
        <Controls showInteractive={false} />
        {!compact && (
          <MiniMap
            pannable
            zoomable
            nodeColor="var(--cyan)"
            maskColor="color-mix(in srgb,var(--bg) 75%,transparent)"
          />
        )}
      </ReactFlow>
      {!compact && (
        <button
          className="map-full"
          aria-label="Full screen topology"
          onClick={() =>
            document.fullscreenElement
              ? void document.exitFullscreen()
              : void ref.current?.requestFullscreen()
          }
        >
          <Maximize size={16} />
        </button>
      )}
    </div>
  );
}
export function Topology() {
  const s = useData(),
    site = useSite(),
    write = useWrite(),
    viewer = useViewer();
  const [view, setView] = useState(""),
    [layout, setLayout] = useState("Saved"),
    [query, setQuery] = useState(""),
    [a, setA] = useState(""),
    [b, setB] = useState(""),
    [label, setLabel] = useState("Uplink");
  const selected = view || (site === "all" ? "HQ" : site);
  const used = new Set(s.links.flatMap((l) => [l.a, l.b]));
  const free = s.ports.filter(
    (p) =>
      !used.has(p.id) &&
      (selected === "all" ||
        s.devices.find((d) => d.id === p.device)?.site === selected),
  );
  const visibleLinks = s.links.filter(
    (l) =>
      selected === "all" ||
      [l.a, l.b].some(
        (id) =>
          s.devices.find(
            (d) => d.id === s.ports.find((p) => p.id === id)?.device,
          )?.site === selected,
      ),
  );
  const g = network(s);
  return (
    <Page
      label="Network Topology"
      subtitle="Inspect live circuit state and edit the simulated physical graph."
      actions={
        <>
          <button
            onClick={() =>
              exportFile(
                "nexus-topology.json",
                JSON.stringify(
                  {
                    links: s.links,
                    nodes: s.devices.map(({ id, x, y }) => ({ id, x, y })),
                  },
                  null,
                  2,
                ),
              )
            }
          >
            Export JSON
          </button>
          <label className="button">
            Import JSON
            <input
              className="sr-only"
              type="file"
              accept=".json"
              disabled={viewer}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const raw = await file.text();
                write((d) => {
                  const parsed = JSON.parse(raw);
                  d.links = parsed.links;
                  for (const n of parsed.nodes) {
                    const match = d.devices.find((x) => x.id === n.id);
                    if (!match) throw Error("Topology node is missing");
                    match.x = n.x;
                    match.y = n.y;
                  }
                  validateState(d);
                  reconcile(d);
                });
              }}
            />
          </label>
        </>
      }
    >
      <Panel title="Topology explorer">
        <div className="toolbar">
          <Field label="Topology view">
            <select value={selected} onChange={(e) => setView(e.target.value)}>
              <option value="HQ">Enterprise campus · HQ</option>
              <option value="all">Multi-branch WAN</option>
              <option value="CDC">Data center · Clark</option>
              <option value="REM">Small office · Remote</option>
              {s.sites
                .filter((x) => !["HQ", "CDC", "REM"].includes(x.id))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Layout">
            <select value={layout} onChange={(e) => setLayout(e.target.value)}>
              {["Saved", "Grid", "Ring"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Highlight hostname">
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
        </div>
        <MapView
          key={selected + layout}
          state={s}
          site={selected}
          layout={layout}
          query={query}
        />
      </Panel>
      <Panel title="Connect free interfaces">
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (write((d) => connect(d, a, b, label))) {
              setA("");
              setB("");
            }
          }}
        >
          <Field label="Source port">
            <select required value={a} onChange={(e) => setA(e.target.value)}>
              <option value="">Select</option>
              {free.map((p) => (
                <option key={p.id}>{p.id}</option>
              ))}
            </select>
          </Field>
          <Field label="Destination port">
            <select required value={b} onChange={(e) => setB(e.target.value)}>
              <option value="">Select</option>
              {free
                .filter(
                  (p) => p.device !== s.ports.find((x) => x.id === a)?.device,
                )
                .map((p) => (
                  <option key={p.id}>{p.id}</option>
                ))}
            </select>
          </Field>
          <Field label="Connection label">
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          <button className="primary" disabled={viewer}>
            Connect
          </button>
        </form>
        <Table
          columns={["Source", "Destination", "Label", "State", "Action"]}
          rows={visibleLinks.map((l) => [
            l.a,
            l.b,
            l.label,
            <Pill value={g.linkState.get(l.id) ?? "down"} />,
            <button
              disabled={viewer}
              onClick={() => {
                if (!window.confirm("Remove this link?")) return;
                write((d) => {
                  if (d.faults.some((f) => f.target === l.id))
                    throw Error("Clear link faults before deletion");
                  d.links = d.links.filter((x) => x.id !== l.id);
                  reconcile(d);
                });
              }}
            >
              Remove
            </button>,
          ])}
        />
      </Panel>
    </Page>
  );
}
