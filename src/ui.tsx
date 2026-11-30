import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { Activity, X } from "lucide-react";
import { useNoc } from "./store";
import { utc, type State } from "./domain";
export function useData() {
  const data = useNoc((s) => s.data);
  if (!data) throw Error("Data is loading");
  return data;
}
export const useSite = () => useNoc((s) => s.prefs.site);
export const useWrite = () => useNoc((s) => s.mutate);
export const useViewer = () =>
  useNoc((s) => s.prefs.role === "Read-only Viewer");
export const inSite = (filter: string, site?: string) =>
  filter === "all" || filter === site;
export const name = (id: string, s: State) =>
  s.devices.find((d) => d.id === id)?.hostname ??
  s.sites.find((x) => x.id === id)?.name ??
  id;
export function Page({
  label,
  subtitle,
  actions,
  children,
}: {
  label: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{label}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="actions">{actions}</div>
      </header>
      {children}
    </>
  );
}
export function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function View({
  to,
  children = "View all",
}: {
  to: string;
  children?: ReactNode;
}) {
  return (
    <Link className="text-link" to={to}>
      {children}
    </Link>
  );
}
export function Pill({ value }: { value: string }) {
  return (
    <span className={"pill " + value.toLowerCase().replaceAll(" ", "-")}>
      <i />
      {value}
    </span>
  );
}
export function Stat({
  label,
  value,
  detail,
  accent = "cyan",
  icon = <Activity size={16} />,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  accent?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        {label}
        <span className={"stat-icon " + accent}>{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <label className="field">
      <span id={id}>{label}</span>
      {isValidElement<{ "aria-labelledby"?: string }>(children)
        ? cloneElement(children, { "aria-labelledby": id })
        : children}
    </label>
  );
}
export function Table({
  columns,
  rows,
  pageSize = 15,
}: {
  columns: string[];
  rows: ReactNode[][];
  pageSize?: number;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const i = Math.min(page, pages - 1);
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(i * pageSize, (i + 1) * pageSize).map((row, j) => (
              <tr key={j}>
                {row.map((v, k) => (
                  <td key={k}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="pad muted">No matching records.</p>}
      </div>
      {pages > 1 && (
        <div className="toolbar">
          <small>
            {rows.length} records · {i + 1}/{pages}
          </small>
          <button disabled={!i} onClick={() => setPage(i - 1)}>
            Previous
          </button>
          <button disabled={i + 1 === pages} onClick={() => setPage(i + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
export function Dialog({
  label,
  close,
  children,
}: {
  label: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} onCancel={close}>
      <div className="panel-head">
        <h2>{label}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="pad">{children}</div>
    </dialog>
  );
}
export function EventList({
  events,
  data,
}: {
  events: State["events"];
  data: State;
}) {
  return (
    <Table
      columns={["Event", "Source", "Time"]}
      rows={events.map((e) => [
        e.message,
        name(e.target, data),
        utc(e.at).slice(11),
      ])}
    />
  );
}
export const dateInput = (value: string) => Date.parse(value + "Z");
