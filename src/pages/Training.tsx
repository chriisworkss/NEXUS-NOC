import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { articles, labs } from "../content";
import {
  advance,
  diagnostic,
  inject,
  network,
  recover,
  seedState,
} from "../simulation";
import { clock, type State } from "../domain";
import { epoch } from "../seed";
import {
  Field,
  Page,
  Panel,
  Pill,
  Stat,
  Table,
  View,
  useData,
  useViewer,
  useWrite,
} from "../ui";
import { MapView } from "./Topology";

function labState(index: number) {
  const s = seedState(7401 + index),
    lab = labs[index];
  inject(s, lab[1], lab[2]);
  return s;
}
const uniqueCauses = [
  "Interface failure",
  "VLAN mismatch",
  "Router failure",
  "Switch failure",
  "Firewall failure",
  "WAN outage",
  "ISP outage",
  "Network congestion",
  "Excessive latency",
  "Packet loss",
  "DNS outage",
  "DHCP exhaustion",
  "IP address conflict",
  "High CPU utilization",
  "High memory utilization",
  "Link flapping",
  "Redundant link failure",
  "Routing misconfiguration",
];
export function Labs() {
  const s = useData(),
    write = useWrite(),
    viewer = useViewer();
  const [index, setIndex] = useState(-1),
    [sandbox, setSandbox] = useState<State | null>(null),
    [answer, setAnswer] = useState(""),
    [tool, setTool] = useState("Ping"),
    [query, setQuery] = useState(""),
    [output, setOutput] = useState(""),
    [hint, setHint] = useState(false),
    [before, setBefore] = useState(false),
    [after, setAfter] = useState(false),
    [feedback, setFeedback] = useState("");
  const lesson = labs[index],
    fault = sandbox?.faults[0];
  function start(i: number) {
    setIndex(i);
    setSandbox(labState(i));
    setAnswer("");
    setHint(false);
    setOutput("");
    setFeedback("");
    setBefore(false);
    setAfter(false);
    setQuery(labs[i][3]);
    setTool("Ping");
  }
  function probe() {
    if (!sandbox) return;
    const graph = network(sandbox),
      site = lesson[2].includes("HQ") ? "HQ" : lesson[2].split("-")[0];
    let result: string;
    if (tool === "DHCP status")
      result = graph.fault(site, "DHCP exhaustion")
        ? "Pool exhausted at " + site
        : "Pool available at " + site;
    else if (tool === "Inspect telemetry") {
      const target = sandbox.devices.find(
        (d) => d.hostname === query || d.ip === query,
      );
      const m =
        target && sandbox.metrics.filter((m) => m.id === target.id).at(-1);
      result = m ? JSON.stringify(m, null, 2) : "Use a device hostname or IP.";
    } else result = diagnostic(sandbox, "HQ-isp-01", query, tool);
    setOutput(result);
    if (fault) setBefore(true);
    else setAfter(true);
  }
  function repair() {
    if (!sandbox || !fault) return;
    if (answer !== lesson[1]) {
      setFeedback(
        "The proposed action does not match the evidence. Run another check.",
      );
      return;
    }
    const next = structuredClone(sandbox);
    recover(next, fault.id);
    setSandbox(next);
    setFeedback("Corrective action applied. Run a verification check.");
  }
  const score =
    50 + Number(before) * 20 + Number(after) * 20 + Number(!hint) * 10;
  return (
    <Page
      label="Troubleshooting Labs"
      subtitle="Investigate isolated faults, apply a correction and verify the outcome."
    >
      {sandbox ? (
        <>
          <div className="callout">
            Isolated practice state · {clock(sandbox.at)} UTC{" "}
            <button
              onClick={() => {
                setIndex(-1);
                setSandbox(null);
              }}
            >
              Return to lab list
            </button>
          </div>
          <div className="cols">
            <Panel title={lesson[0]}>
              <div className="pad stack">
                <p>
                  Investigate the report for <strong>{lesson[3]}</strong> and
                  determine the source of the network symptom.
                </p>
                <p>
                  Objective: distinguish application, device and upstream path
                  failures before choosing a corrective action.
                </p>
                <div className="actions">
                  <button onClick={() => setHint(!hint)}>
                    {hint ? "Hide hint" : "Reveal hint"}
                  </button>
                  <button
                    onClick={() => {
                      const next = structuredClone(sandbox);
                      advance(next);
                      setSandbox(next);
                    }}
                  >
                    Advance lab clock
                  </button>
                </div>
                {hint && <p>{lesson[4]}</p>}
              </div>
              <MapView
                state={sandbox}
                site={
                  sandbox.devices.find((d) => d.hostname === lesson[3])?.site
                }
                readOnly
              />
            </Panel>
            <Panel title="Investigation and Verification">
              <div className="pad stack">
                <Field label="Tool">
                  <select
                    value={tool}
                    onChange={(e) => setTool(e.target.value)}
                  >
                    {[
                      "Ping",
                      "Traceroute",
                      "DNS lookup",
                      "DHCP status",
                      "Inspect telemetry",
                    ].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Target">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </Field>
                <button onClick={probe}>Run lab diagnostic</button>
                <pre aria-live="polite">
                  {output || "Awaiting a diagnostic."}
                </pre>
                <Field label="Root cause">
                  <select
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                  >
                    <option value="">Select from evidence</option>
                    {uniqueCauses.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <button disabled={!answer || !fault} onClick={repair}>
                  Apply corrective action
                </button>
                <button
                  className="primary"
                  disabled={viewer || Boolean(fault) || !after}
                  onClick={() => {
                    write((d) => {
                      d.completed["lab:" + index] = Math.max(
                        score,
                        d.completed["lab:" + index] ?? 0,
                      );
                    });
                    setFeedback(
                      "Lab complete · " + score + "/100. " + lesson[5],
                    );
                  }}
                >
                  Complete lab
                </button>
                <p role="status">{feedback}</p>
              </div>
            </Panel>
          </div>
        </>
      ) : (
        <Panel title={labs.length + " Practice Scenarios"}>
          <Table
            columns={["Scenario", "Difficulty", "Best score", "Open"]}
            rows={labs.map(([title], i) => [
              title,
              <Pill
                value={
                  i < 10 ? "Beginner" : i < 20 ? "Intermediate" : "Advanced"
                }
              />,
              s.completed["lab:" + i] ?? "—",
              <button onClick={() => start(i)}>Start lab</button>,
            ])}
          />
        </Panel>
      )}
    </Page>
  );
}
const shifts = [
  ["Morning branch handover", "SFB-wan-01", "HQ-core-01"],
  ["Campus watch", "HQ-wan-01", "HQ-core-02"],
  ["Warehouse overnight", "WH-wan-01", "CDC-core-01"],
];
const emptyShift = {
  time: 0,
  ack: -1,
  diagnosed: false,
  verified: false,
  escalated: false,
  note: "",
  complete: false,
  priority: "",
};
export function Shift() {
  const s = useData(),
    viewer = useViewer(),
    write = useWrite(),
    [selected, setSelected] = useState(0),
    [stage, setStage] = useState<typeof emptyShift | null>(null),
    [sandbox, setSandbox] = useState<State | null>(null);
  const title = shifts[selected][0];
  useEffect(() => {
    if (!stage || stage.complete) return;
    const t = setInterval(
      () => setStage((p) => (p ? { ...p, time: p.time + 1 } : p)),
      1000,
    );
    return () => clearInterval(t);
  }, [stage?.complete, Boolean(stage)]);
  function score(st: typeof emptyShift) {
    return (
      Number(st.priority === "Router outage") * 15 +
      Number(st.ack >= 0 && st.ack <= 30) * 15 +
      Number(st.diagnosed) * 20 +
      Number(st.verified) * 20 +
      Number(st.escalated) * 15 +
      Number(st.note.trim().length >= 30) * 15
    );
  }
  function patch(p: Partial<typeof emptyShift>) {
    setStage((s) => (s ? { ...s, ...p } : s));
  }
  return (
    <Page
      label="NOC Shift"
      subtitle="Triage alerts, verify service and write an operational handover."
    >
      <Panel title="Shift Scenario">
        <div className="toolbar">
          <Field label="Scenario">
            <select
              value={selected}
              disabled={!!stage && !stage.complete}
              onChange={(e) => {
                setSelected(+e.target.value);
                setStage(null);
              }}
            >
              {shifts.map(([title], i) => (
                <option key={title} value={i}>
                  {title}
                </option>
              ))}
            </select>
          </Field>
          <button
            className="primary"
            disabled={!!stage && !stage.complete}
            onClick={() => {
              const isolated = seedState();
              inject(isolated, "Router failure", shifts[selected][1]);
              inject(isolated, "High CPU utilization", shifts[selected][2]);
              advance(isolated);
              setSandbox(isolated);
              setStage({ ...emptyShift });
            }}
          >
            Start shift
          </button>
        </div>
      </Panel>
      {stage && sandbox ? (
        <>
          <div className="stats">
            <Stat label="Shift elapsed" value={stage.time + " s"} />
            <Stat
              label="Acknowledged"
              value={stage.ack < 0 ? "Pending" : stage.ack + " s"}
            />
            <Stat
              label="Escalation"
              value={stage.escalated ? "Recorded" : "Pending"}
            />
            <Stat
              label="Score"
              value={stage.complete ? score(stage) + "/100" : "In progress"}
            />
          </div>
          <div className="cols equal">
            <Panel title="Shift Queue">
              <Table
                columns={["Alert", "Impact", "State"]}
                rows={sandbox.alerts
                  .filter((a) => a.first >= epoch + 29 * 60000)
                  .map((a) => [
                    a.category,
                    a.target,
                    <Pill
                      value={
                        stage.ack >= 0 && a.category === "Device offline"
                          ? "Acknowledged"
                          : a.state
                      }
                    />,
                  ])}
              />
            </Panel>
            <Panel title="Analyst Workflow">
              <div className="pad stack">
                <Field label="Priority decision">
                  <select
                    value={stage.priority}
                    disabled={stage.complete}
                    onChange={(e) => patch({ priority: e.target.value })}
                  >
                    <option value="">Select</option>
                    <option>Router outage</option>
                    <option>Resource alarm</option>
                  </select>
                </Field>
                <div className="actions">
                  <button
                    disabled={
                      stage.ack >= 0 || stage.complete || !stage.priority
                    }
                    onClick={() => patch({ ack: stage.time })}
                  >
                    Acknowledge priority
                  </button>
                  <button
                    disabled={stage.ack < 0 || stage.complete}
                    onClick={() =>
                      patch({
                        diagnosed: diagnostic(
                          sandbox,
                          "HQ-isp-01",
                          shifts[selected][1],
                          "Ping",
                        ).includes("unreachable"),
                      })
                    }
                  >
                    Investigate router
                  </button>
                  <button
                    disabled={!stage.diagnosed || stage.complete}
                    onClick={() => patch({ escalated: true })}
                  >
                    Escalate to network engineer
                  </button>
                  <button
                    disabled={!stage.escalated || stage.complete}
                    onClick={() => {
                      const next = structuredClone(sandbox);
                      const f = next.faults.find(
                        (f) => f.type === "Router failure",
                      );
                      if (f) recover(next, f.id);
                      setSandbox(next);
                      patch({
                        verified: diagnostic(
                          next,
                          "HQ-isp-01",
                          shifts[selected][1],
                          "Ping",
                        ).includes("replies"),
                      });
                    }}
                  >
                    Verify router recovery
                  </button>
                </div>
                <Field label="Handover note">
                  <textarea
                    value={stage.note}
                    disabled={stage.complete}
                    onChange={(e) => patch({ note: e.target.value })}
                  />
                </Field>
                <button
                  className="primary"
                  disabled={viewer || stage.complete || stage.ack < 0}
                  onClick={() => {
                    write((d) => {
                      d.completed["shift:" + title] = Math.max(
                        d.completed["shift:" + title] ?? 0,
                        score(stage),
                      );
                    });
                    patch({ complete: true });
                  }}
                >
                  Complete shift
                </button>
              </div>
            </Panel>
          </div>
          {stage.complete && (
            <Panel title="Performance Review">
              <div className="pad stack">
                <p>
                  Score {score(stage)}/100. Prioritize the router outage,
                  acknowledge promptly, establish reachability evidence,
                  escalate, and verify recovery. A useful handover records
                  impact, action, verification and next owner.
                </p>
                <pre>{stage.note || "No handover note recorded."}</pre>
                <View to="/reports">Shift performance report</View>
              </div>
            </Panel>
          )}
        </>
      ) : (
        <Panel title="Saved Shift Scores">
          <Table
            columns={["Scenario", "Best score"]}
            rows={Object.entries(s.completed)
              .filter(([key]) => key.startsWith("shift:"))
              .map(([key, v]) => [key.slice(6), v])}
          />
        </Panel>
      )}
    </Page>
  );
}
export function Knowledge() {
  const s = useData(),
    write = useWrite(),
    viewer = useViewer(),
    [search, setSearch] = useState(""),
    [cat, setCat] = useState(""),
    [saved, setSaved] = useState(false),
    [active, setActive] = useState("");
  const entries = articles.filter(
      (a) =>
        (!cat || a.category === cat) &&
        (!saved || s.bookmarks.includes(a.id)) &&
        (a.title + " " + a.body).toLowerCase().includes(search.toLowerCase()),
    ),
    article = articles.find((a) => a.id === active);
  return (
    <Page
      label="Knowledge Base"
      subtitle="Concise networking references for diagnosis and incident handling."
      actions={
        <Link className="button" to="/labs">
          Practice in labs
        </Link>
      }
    >
      {article && (
        <Panel
          title={article.title}
          action={<button onClick={() => setActive("")}>Close article</button>}
        >
          <div className="pad stack">
            <p>
              {article.category} · {article.level}
            </p>
            <p>{article.body}</p>
            {article.rfc && (
              <p>
                <a
                  className="text-link"
                  href={"https://www.rfc-editor.org/info/rfc" + article.rfc}
                  target="_blank"
                  rel="noreferrer"
                >
                  RFC {article.rfc}
                </a>
              </p>
            )}
            <div className="actions">
              <button
                disabled={viewer}
                onClick={() =>
                  write((d) => {
                    d.bookmarks = d.bookmarks.includes(article.id)
                      ? d.bookmarks.filter((x) => x !== article.id)
                      : [...d.bookmarks, article.id];
                  })
                }
              >
                {s.bookmarks.includes(article.id)
                  ? "Remove bookmark"
                  : "Bookmark"}
              </button>
              <button
                disabled={viewer || s.read.includes(article.id)}
                onClick={() =>
                  write((d) => {
                    d.read = [...d.read, article.id];
                  })
                }
              >
                {s.read.includes(article.id) ? "Read" : "Mark as read"}
              </button>
              <View to="/diagnostics">Diagnostic tools</View>
            </div>
          </div>
        </Panel>
      )}
      <Panel
        title={entries.length + " References · " + s.read.length + " read"}
      >
        <div className="toolbar">
          <Field label="Search articles">
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          <Field label="Category">
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">All categories</option>
              {[...new Set(articles.map((a) => a.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Bookmarks only">
            <input
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
            />
          </Field>
        </div>
        <Table
          columns={["Article", "Category", "Difficulty", "Progress"]}
          rows={entries.map((a) => [
            <button
              onClick={() => {
                setActive(a.id);
                window.scrollTo(0, 0);
              }}
            >
              {a.title}
            </button>,
            a.category,
            a.level,
            s.read.includes(a.id)
              ? "Read"
              : s.bookmarks.includes(a.id)
                ? "Bookmarked"
                : "Unread",
          ])}
        />
      </Panel>
    </Page>
  );
}
