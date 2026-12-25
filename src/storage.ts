import { useEffect, useRef, useState } from "react";
import {
  initial,
  merge,
  validate,
  type History,
  type Settings,
  type Entry,
} from "./practice";
import { actions, ruleId } from "./engine";
export type Data = { entries: History; settings: Settings };
const key = "bj21.cache.v1",
  syncKey = "bj21.enabled";
const blank = { entries: [], settings: initial };
const local = () =>
  validate(JSON.parse(localStorage.getItem(key) || JSON.stringify(blank)));
// A plain JSON file in browser-private storage. Fall back to a JSON string
// on older browsers. A failed write never clears the last good copy.
async function file(create = false) {
  const dir = await navigator.storage.getDirectory();
  return dir.getFileHandle("bj21-history.json", { create });
}
export async function load() {
  let data = local();
  if (typeof navigator.storage?.getDirectory === "function") {
    try {
      const json = await (await (await file()).getFile()).text();
      if (json) {
        const other = validate(JSON.parse(json));
        data = {
          entries: merge(data.entries, other.entries),
          settings:
            other.settings.updated > data.settings.updated
              ? other.settings
              : data.settings,
        };
      }
    } catch (e) {
      if (!(
        e instanceof DOMException &&
        ["NotFoundError", "SecurityError", "NotAllowedError"].includes(e.name)
      ))
        throw e;
    }
  }
  return data;
}
let queue = Promise.resolve();
async function save(data: Data) {
  const persist = async () => {
    const existing = await load();
    const combined = {
      entries: merge(data.entries, existing.entries),
      settings:
        data.settings.updated >= existing.settings.updated
          ? data.settings
          : existing.settings,
    };
    const text = JSON.stringify(combined);
    try {
      const stream = await (await file(true)).createWritable();
      await stream.write(text);
      await stream.close();
      localStorage.removeItem(key);
    } catch {
      localStorage.setItem(key, text);
    }
  };
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (navigator.locks) await navigator.locks.request(key, persist);
      else await persist();
    });
  return queue;
}
export function csv(rows: History) {
  const cols = [
    "id",
    "timestamp",
    "mode",
    "rules",
    "cards",
    "dealer",
    "chosen",
    "best",
    "loss",
    "ms",
    "naturalProbability",
    "samplingProbability",
    "version",
    ...actions,
  ];
  return [
    cols,
    ...rows.map((x) => [
      x.id,
      new Date(x.time).toISOString(),
      x.mode,
      ruleId(x.rules),
      x.cards.join(" "),
      x.d,
      x.action,
      x.optimal,
      x.loss,
      x.ms,
      x.p,
      x.q,
      x.version,
      ...actions.map((a) => x.values[a] ?? ""),
    ]),
  ]
    .map((row) =>
      row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
}
export function download(data: Data, format: "csv" | "json") {
  const a = document.createElement("a");
  a.download = "bj21-" + new Date().toISOString().slice(0, 10) + "." + format;
  a.href = URL.createObjectURL(
    new Blob(
      [format === "json" ? JSON.stringify(data, null, 2) : csv(data.entries)],
      { type: format === "json" ? "application/json" : "text/csv" },
    ),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function request(body: object) {
  const r = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-BJ21": "1" },
    body: JSON.stringify(body),
  });
  if (!r.ok || !r.headers.get("content-type")?.includes("application/json"))
    throw Error(
      r.status === 401
        ? "Sign in again"
        : r.status === 503 || r.status === 404 || r.ok
          ? "Server setup required"
          : "Sync unavailable",
    );
  return r.json();
}
const monthOf = (e: Entry) => new Date(e.time).toISOString().slice(0, 7);
export function useData(original: Data) {
  const [data, setData] = useState(original),
    [status, setStatus] = useState("On this device"),
    [warning, warn] = useState("");
  const state = useRef(original),
    busy = useRef(false),
    dirty = useRef(false),
    known = useRef(new Set<string>());
  const [enabled, enable] = useState(localStorage.getItem(syncKey) === "yes");
  function update(next: Data, remote = false) {
    state.current = next;
    setData(next);
    if (!remote) {
      dirty.current = true;
      if (enabled) setStatus("Sync pending");
    }
    save(next)
      .then(() => warn(""))
      .catch(() => warn("Save failed. Export a JSON backup now."));
  }
  async function sync(login?: string) {
    if (busy.current) return;
    busy.current = true;
    dirty.current = false;
    setStatus("Syncing…");
    try {
      const info = await request({ login, settings: state.current.settings });
      const settings = info.settings ?? state.current.settings;
      validate({ entries: [], settings });
      const pending = state.current.entries.filter(
        (x) => !known.current.has(x.id),
      );
      let entries: History = [];
      for (const month of new Set<string>([
        ...info.months,
        ...pending.map(monthOf),
      ])) {
        const list = pending.filter((x) => monthOf(x) === month);
        for (let i = 0; i < Math.max(1, list.length); i += 500) {
          const result = await request({
            month,
            changes: list.slice(i, i + 500),
          });
          entries = merge(
            entries,
            validate({ entries: result.entries, settings }).entries,
          );
        }
      }
      known.current = new Set(entries.map((x) => x.id));
      const now = state.current;
      update(
        {
          entries: merge(now.entries, entries),
          settings:
            settings.updated > now.settings.updated ? settings : now.settings,
        },
        true,
      );
      localStorage.setItem(syncKey, "yes");
      enable(true);
      setStatus(dirty.current ? "Sync pending" : "Synced with GitHub");
    } catch (e) {
      dirty.current = true;
      if (e instanceof Error && e.message === "Sign in again") {
        localStorage.removeItem(syncKey);
        enable(false);
        known.current.clear();
      }
      setStatus(
        e instanceof Error && e.message.length < 28
          ? e.message
          : "Offline · saved here",
      );
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!enabled) return;
    const pull = () => {
      if (!document.hidden) void sync();
    };
    pull();
    window.addEventListener("online", pull);
    document.addEventListener("visibilitychange", pull);
    const id = setInterval(() => {
      if (dirty.current) pull();
    }, 60000);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", pull);
      document.removeEventListener("visibilitychange", pull);
    };
  }, [enabled]);
  return {
    data,
    status,
    warning,
    enabled,
    sync,
    async disconnect() {
      try {
        await request({ logout: true });
        localStorage.removeItem(syncKey);
        enable(false);
        known.current.clear();
        setStatus("On this device");
      } catch {
        setStatus("Retry sign out online");
      }
    },
    add: (x: Entry) =>
      update({ ...state.current, entries: [...state.current.entries, x] }),
    settings: (s: Settings) =>
      update({ ...state.current, settings: { ...s, updated: Date.now() } }),
    restore: (d: Data) => {
      validate(d);
      update({
        entries: merge(state.current.entries, d.entries),
        settings: { ...d.settings, updated: Date.now() },
      });
    },
  };
}
export type Store = ReturnType<typeof useData>;
