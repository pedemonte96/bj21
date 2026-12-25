import { useRef, useState } from "react";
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
const key = "bj21.cache.v1";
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
export function useData(original: Data) {
  const [data, setData] = useState(original);
  const [warning, warn] = useState("");
  const state = useRef(original);
  function update(next: Data) {
    state.current = next;
    setData(next);
    save(next)
      .then(() => warn(""))
      .catch(() => warn("Save failed. Export a JSON backup now."));
  }
  return {
    data,
    warning,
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
