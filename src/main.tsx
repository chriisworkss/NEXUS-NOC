import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Bell,
  ChevronRight,
  Maximize,
  Menu,
  Moon,
  PanelLeftClose,
  Pause,
  Play,
  Search,
  SkipForward,
  Sun,
  X,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { clock, roles } from "./domain";
import { boot, useNoc } from "./store";
import { groups, routes } from "./routes";
import { Dialog, EventList, Field, useData, useViewer } from "./ui";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
const pick = <T,>(load: () => Promise<T>, key: keyof T) =>
  lazy(async () => ({ default: (await load())[key] as ComponentType }));
const overview = () => import("./pages/Overview"),
  topology = () => import("./pages/Topology"),
  inventory = () => import("./pages/Inventory"),
  operations = () => import("./pages/Operations"),
  networks = () => import("./pages/Networks"),
  training = () => import("./pages/Training"),
  admin = () => import("./pages/Admin");
const views: Record<string, ComponentType> = {
  "/": pick(overview, "Overview"),
  "/wallboard": pick(overview, "Wallboard"),
  "/topology": pick(topology, "Topology"),
  "/devices": pick(inventory, "Devices"),
  "/devices/:id": pick(inventory, "DeviceDetails"),
  "/interfaces": pick(inventory, "Interfaces"),
  "/interfaces/:id": pick(inventory, "InterfaceDetails"),
  "/traffic": pick(operations, "Traffic"),
  "/availability": pick(operations, "Availability"),
  "/alerts": pick(operations, "Alerts"),
  "/incidents": pick(operations, "Incidents"),
  "/events": pick(operations, "Events"),
  "/security": pick(operations, "Security"),
  "/reports": pick(operations, "Reports"),
  "/ipam": pick(networks, "IPAM"),
  "/vlans": pick(networks, "VLANs"),
  "/diagnostics": pick(networks, "Diagnostics"),
  "/labs": pick(training, "Labs"),
  "/shift": pick(training, "Shift"),
  "/knowledge": pick(training, "Knowledge"),
  "/configuration": pick(admin, "Configuration"),
  "/maintenance": pick(admin, "Maintenance"),
  "/sites": pick(admin, "Sites"),
  "/settings": pick(admin, "Settings"),
  "/simulator": pick(admin, "Simulator"),
};
function Timer() {
  const running = useNoc((s) => s.running),
    speed = useNoc((s) => s.prefs.speed);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => useNoc.getState().step(), 1800 / speed);
    return () => clearInterval(t);
  }, [running, speed]);
  return null;
}
function Shell() {
  const data = useData(),
    prefs = useNoc((s) => s.prefs),
    running = useNoc((s) => s.running),
    error = useNoc((s) => s.error),
    pref = useNoc((s) => s.pref),
    viewer = useViewer();
  const [mobile, setMobile] = useState(false),
    [modal, setModal] = useState(""),
    [query, setQuery] = useState("");
  const navigate = useNavigate(),
    { pathname } = useLocation();
  const current =
    routes.find((r) => r[1] !== "/" && pathname.startsWith(r[1]))?.[0] ??
    "Overview";
  const alerts = data.alerts.filter((a) => a.state === "New").length;
  const go = (path: string) => {
    navigate(path);
    setModal("");
    setMobile(false);
  };
  function search() {
    setQuery("");
    setModal("search");
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const matches = [
    ...routes.map((r) => [r[0], r[1], "Workspace"]),
    ...data.devices.map((d) => [d.hostname, "/devices/" + d.id, d.ip]),
    ...data.incidents.map((i) => [
      i.id + " " + i.title,
      "/incidents?selected=" + i.id,
      "Incident",
    ]),
  ]
    .filter((r) => r.join(" ").toLowerCase().includes(query.toLowerCase()))
    .slice(0, 15);
  return (
    <div
      className={
        "shell " +
        (prefs.collapsed ? "collapsed " : "") +
        (mobile ? "mobile-open" : "")
      }
    >
      <a className="skip" href="#main">
        Skip to content
      </a>
      {mobile && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <div className="brand">
          <Link to="/" onClick={() => setMobile(false)}>
            <img src="/nexus.svg" alt="" />
            <div>
              <strong>
                NEXUS <b>NOC</b>
              </strong>
              <small>Network Operations Center</small>
            </div>
          </Link>
          <button
            className="icon sidebar-collapse"
            aria-label="Toggle sidebar"
            onClick={() => pref({ collapsed: !prefs.collapsed })}
          >
            <PanelLeftClose size={16} />
          </button>
        </div>
        <nav aria-label="Main navigation">
          {groups.map(([label, items]) => (
            <section key={label}>
              <h2>{label}</h2>
              {items.map(([label, to, Icon]) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  title={label}
                  onClick={() => setMobile(false)}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                  {to === "/alerts" && alerts > 0 && <b>{alerts}</b>}
                </NavLink>
              ))}
            </section>
          ))}
        </nav>
        <div className="sidefoot">
          <i /> <span>Local simulation</span>
          <small>v0.1</small>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button
            className="icon menu"
            aria-label="Open menu"
            onClick={() => setMobile(true)}
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumb">
            <span>NOC Workspace</span>
            <ChevronRight size={14} />
            <strong>{current}</strong>
          </div>
          <button
            className="search"
            aria-label="Global search"
            onClick={search}
          >
            <Search size={17} />
            <span>Search workspace</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="top-actions">
            <select
              aria-label="Active site"
              value={prefs.site}
              onChange={(e) => pref({ site: e.target.value })}
            >
              <option value="all">All sites</option>
              {data.sites.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
            <Link
              to="/wallboard"
              className="icon wall-link"
              aria-label="Wallboard"
            >
              <Maximize size={17} />
            </Link>
            <button
              className="icon"
              aria-label="Notifications"
              onClick={() => setModal("notifications")}
            >
              <Bell size={17} />
              {alerts > 0 && <i />}
            </button>
            <button
              className="icon"
              aria-label={
                prefs.theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              onClick={() =>
                pref({ theme: prefs.theme === "dark" ? "light" : "dark" })
              }
            >
              {prefs.theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="avatar"
              aria-label="Demonstration user menu"
              onClick={() => setModal("profile")}
            >
              NO
            </button>
          </div>
        </header>
        <div className="simbar">
          <div>
            <strong>
              <i /> SIMULATED MONITORING
            </strong>
            <time>{clock(data.at)} UTC</time>
          </div>
          <div>
            <small className="run-label">
              {running ? "Running" : "Paused"}
            </small>
            <button
              className="icon"
              disabled={viewer}
              aria-label={running ? "Pause simulation" : "Start simulation"}
              onClick={() => useNoc.getState().run(!running)}
            >
              {running ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button
              className="icon"
              disabled={viewer}
              aria-label="Advance one minute"
              onClick={() => useNoc.getState().step()}
            >
              <SkipForward size={15} />
            </button>
            <select
              aria-label="Simulation speed"
              value={prefs.speed}
              onChange={(e) => pref({ speed: Number(e.target.value) })}
            >
              {[1, 2, 5, 10].map((s) => (
                <option value={s} key={s}>
                  {s}×
                </option>
              ))}
            </select>
          </div>
        </div>
        {error && (
          <div role="alert" className="error">
            {error}
            <button
              className="icon"
              aria-label="Dismiss error"
              onClick={() => useNoc.getState().notify("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <motion.main
          id="main"
          key={pathname}
          initial={{ opacity: 0.97 }}
          animate={{ opacity: 1 }}
        >
          <Suspense fallback={<p className="pad">Loading workspace…</p>}>
            <Outlet />
          </Suspense>
        </motion.main>
      </div>
      {modal === "search" && (
        <Dialog label="Command palette" close={() => setModal("")}>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, devices or incidents"
            aria-label="Search pages, devices and incidents"
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches[0]) go(matches[0][1]);
            }}
          />
          <div className="command-results">
            {matches.map(([label, path, detail]) => (
              <button key={path} onClick={() => go(path)}>
                {label}
                <small>{detail}</small>
              </button>
            ))}
            {!matches.length && <p>No results.</p>}
          </div>
        </Dialog>
      )}
      {modal === "notifications" && (
        <Dialog label="Notifications" close={() => setModal("")}>
          <p>{alerts} unacknowledged alerts</p>
          <EventList
            events={[...data.events].reverse().slice(0, 7)}
            data={data}
          />
          <button onClick={() => go("/alerts")}>Open alerts</button>
        </Dialog>
      )}
      {modal === "profile" && (
        <Dialog label="Demonstration user" close={() => setModal("")}>
          <Field label="Role">
            <select
              value={prefs.role}
              onChange={(e) => pref({ role: e.target.value })}
            >
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
        </Dialog>
      )}
    </div>
  );
}
function Root() {
  const data = useNoc((s) => s.data),
    theme = useNoc((s) => s.prefs.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  if (!data) return <div className="loading">Loading NEXUS NOC…</div>;
  const Wallboard = views["/wallboard"];
  return (
    <MotionConfig reducedMotion="user">
      <Timer />
      <BrowserRouter>
        <Suspense fallback={<div className="loading">Loading workspace…</div>}>
          <Routes>
            <Route path="/wallboard" element={<Wallboard />} />
            <Route element={<Shell />}>
              {Object.entries(views)
                .filter(([path]) => path !== "/wallboard")
                .map(([path, View]) => (
                  <Route path={path} key={path} element={<View />} />
                ))}
              <Route
                path="*"
                element={
                  <p>
                    Page unavailable. <Link to="/">Return to overview</Link>
                  </p>
                }
              />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
void boot();
