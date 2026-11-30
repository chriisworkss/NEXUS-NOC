import { create } from "zustand";
import type { State } from "./domain";
import { advance, seedState } from "./simulation";
import {
  defaultPreferences,
  preferences,
  repository,
  type Preferences,
} from "./repository";

type Store = {
  data: State | null;
  prefs: Preferences;
  running: boolean;
  error: string;
  ready: boolean;
  mutate: (change: (s: State) => void) => boolean;
  replace: (data: State) => void;
  pref: (p: Partial<Preferences>) => void;
  run: (value: boolean) => void;
  step: (minutes?: number) => void;
  notify: (error: string) => void;
};
let pending: State | undefined;
let saving = false;
let timer: ReturnType<typeof setTimeout> | undefined;
async function flush() {
  if (saving || !pending) return;
  saving = true;
  const next = pending;
  pending = undefined;
  try {
    await repository.write(next);
  } catch (e) {
    useNoc.getState().notify("Browser storage: " + String(e));
  } finally {
    saving = false;
    if (pending) void flush();
  }
}
function persist(value: State) {
  pending = value;
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), 150);
}
export const useNoc = create<Store>((set, get) => ({
  data: null,
  prefs: defaultPreferences,
  running: false,
  error: "",
  ready: false,
  notify: (error) => set({ error }),
  mutate(change) {
    const state = get().data;
    if (!state || get().prefs.role === "Read-only Viewer") return false;
    const next: State = {
      ...state,
      devices: structuredClone(state.devices),
      ports: structuredClone(state.ports),
      links: structuredClone(state.links),
      sites: structuredClone(state.sites),
      subnets: structuredClone(state.subnets),
      vlans: structuredClone(state.vlans),
      assignments: structuredClone(state.assignments),
      alerts: structuredClone(state.alerts),
      incidents: structuredClone(state.incidents),
      events: structuredClone(state.events),
      faults: structuredClone(state.faults),
      conditions: structuredClone(state.conditions),
      maintenance: structuredClone(state.maintenance),
      configs: structuredClone(state.configs),
      overrides: structuredClone(state.overrides),
      profile: { ...state.profile },
      completed: { ...state.completed },
    };
    try {
      change(next);
      set({ data: next, error: "" });
      persist(next);
      return true;
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
      return false;
    }
  },
  replace(data) {
    if (get().prefs.role === "Read-only Viewer") return;
    set({ data, running: false, error: "" });
    persist(data);
  },
  pref(value) {
    const next = { ...get().prefs, ...value };
    try {
      preferences.write(next);
    } catch (e) {
      set({ error: String(e) });
    }
    set({
      prefs: next,
      ...(next.role === "Read-only Viewer" ? { running: false } : {}),
    });
  },
  run(value) {
    if (get().prefs.role !== "Read-only Viewer") set({ running: value });
  },
  step(minutes = 1) {
    get().mutate((s) => advance(s, minutes));
  },
}));
export const boot = async () => {
  const prefs = preferences.read();
  try {
    const data = (await repository.read()) ?? seedState();
    useNoc.setState({ data, prefs, ready: true });
  } catch (e) {
    useNoc.setState({
      data: seedState(),
      prefs,
      ready: true,
      error: "Unable to load stored data: " + String(e),
    });
  }
};
if (typeof window !== "undefined")
  window.addEventListener("visibilitychange", () => {
    if (document.hidden) void flush();
  });
