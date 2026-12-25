import { useState, useEffect, useRef, type ReactNode } from "react";
import { X, ArrowRight, Download, Upload, ChevronRight } from "lucide-react";
import {
  actions,
  barcelona,
  best,
  describe,
  face,
  options,
  ranks,
  ruleId,
  type Rules,
  type Values,
} from "./engine";
import {
  groupHistory,
  modes,
  pct,
  stats,
  correct,
  explanation,
  type History,
} from "./practice";
import { download, type Store } from "./storage";
import type { Chart } from "./useChart";

export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogBody">
        <div className="row">
          <h2>{title}</h2>
          <button className="bare" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function ValueList({ values }: { values: Values }) {
  return (
    <div className="values">
      {actions
        .filter((a) => values[a] != null)
        .map((a) => (
          <div key={a} className={a === best(values) ? "good" : ""}>
            {a}
            <b>
              {values[a]! > 0 ? "+" : ""}
              {values[a]!.toFixed(4)}
            </b>
          </div>
        ))}
    </div>
  );
}
const kinds = ["Hard", "Soft", "Pairs"];
type Props = { chart: Chart; focus: (k: string) => void; history: History };
const letters = {
  Hit: "H",
  Stand: "S",
  Double: "D",
  Split: "P",
  Surrender: "R",
};
function Matrix({
  chart,
  focus,
  history,
  heat = false,
}: { heat?: boolean } & Props) {
  const [kind, pick] = useState(kinds[0]),
    [metric, setMetric] = useState("Accuracy"),
    [selected, select] = useState("");
  const m = groupHistory(history),
    { e, r, rows } = chart;
  const names = Array.from(new Set(e.pool.map((s) => describe(s.cards).name)))
    .filter((x) => x.startsWith(kind === "Pairs" ? "Pair" : kind))
    .reverse();
  const group = e.groups.get(selected),
    row = rows.get(selected),
    a = m.get(selected) || [],
    s = stats(a);
  return (
    <>
      <div className="row control">
        <div className="segments">
          {kinds.map((k) => (
            <button
              key={k}
              className={kind === k ? "active" : ""}
              onClick={() => pick(k)}
            >
              {k}
            </button>
          ))}
        </div>
        {heat && (
          <select
            aria-label="Heatmap metric"
            value={metric}
            onChange={(event) => setMetric(event.target.value)}
          >
            <option>Accuracy</option>
            <option>EV loss</option>
            <option>Attempts</option>
          </select>
        )}
      </div>
      <div className="matrix">
        <table>
          <thead>
            <tr>
              <th>You</th>
              {ranks.map((d) => (
                <th key={d}>{face(d)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {names.map((name) => (
              <tr key={name}>
                <th>{name.split(" ")[1]}</th>
                {ranks.map((d) => {
                  const k = name + " v " + face(d),
                    c = rows.get(k),
                    st = stats(m.get(k) || []);
                  const action = c ? best(c.ev) : null;
                  const score =
                    metric === "Accuracy"
                      ? st.accuracy
                      : metric === "EV loss"
                        ? 1 - Math.min(1, st.loss * 10)
                        : Math.min(1, st.n / 10);
                  const val =
                    metric === "Attempts"
                      ? st.n
                      : metric === "Accuracy"
                        ? Math.round(st.accuracy * 100)
                        : (st.loss * 100).toFixed(1);
                  return (
                    <td key={k}>
                      <button
                        aria-label={k}
                        className={heat ? "heat" : action || ""}
                        style={
                          heat && st.n
                            ? {
                                background:
                                  "hsl(" +
                                  Math.floor(score * 145) +
                                  " 43% 27%)",
                              }
                            : {}
                        }
                        onClick={() => select(k)}
                      >
                        {heat
                          ? st.n
                            ? val
                            : "·"
                          : action
                            ? letters[action] +
                              (r.strategy === "Composition" && c?.mixed
                                ? "*"
                                : "")
                            : "…"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {heat ? (
        <p>
          Green means{" "}
          {metric === "EV loss"
            ? "lower loss"
            : metric === "Accuracy"
              ? "higher accuracy"
              : "more attempts"}
          . {metric !== "Attempts" ? "Values in percent. " : ""}Dots mark
          untested hands.
        </p>
      ) : (
        <div className="legend">
          {actions
            .filter((a) => a !== "Surrender" || r.surrender !== "None")
            .map((a) => (
              <span key={a}>
                <b className={a}>{letters[a]}</b>
                {a}
              </span>
            ))}
        </div>
      )}
      {!heat && r.strategy === "Composition" && (
        <p>
          * The best move varies by card composition. The grid shows the
          weighted choice. Select a cell for details.
        </p>
      )}
      {group && (
        <Modal title={selected} close={() => select("")}>
          <p>
            {s.n} attempts · {pct(s.accuracy)} correct · {pct(s.loss, 2)} mean
            EV loss
          </p>
          {row ? (
            <>
              {r.strategy === "Composition" ? (
                group.map((x, i) => (
                  <div key={i}>
                    <h3>
                      {x.cards.map(face).join(" + ")} · {best(row.variants[i])}
                    </h3>
                    <ValueList values={row.variants[i]} />
                  </div>
                ))
              ) : (
                <>
                  <h3>{best(row.ev)}</h3>
                  <p>{explanation(group[0].cards, group[0].d, row.ev, r)}</p>
                  <ValueList values={row.ev} />
                </>
              )}
            </>
          ) : (
            <p>Calculating…</p>
          )}
          <button className="primary" onClick={() => focus(selected)}>
            Practice this hand <ArrowRight />
          </button>
          {[...a].reverse().map((x) => (
            <details key={x.id}>
              <summary>
                {new Date(x.time).toLocaleDateString()} · {x.action} ·{" "}
                {pct(x.loss, 2)} lost
              </summary>
              <p>
                {x.cards.map(face).join(" + ")} · {x.mode} · {x.ms} ms
              </p>
              <ValueList values={x.values} />
            </details>
          ))}
        </Modal>
      )}
    </>
  );
}
export function Strategy(props: Props) {
  const { r, rows, e } = props.chart;
  return (
    <>
      <div className="heading">
        <h1>Strategy</h1>
        <span>
          {r.decks}D · {r.dealer} · {r.hole}
        </span>
      </div>
      <div className="box">
        <div className="row">
          <h2>Dealer upcard</h2>
          <small>
            {rows.size === e.groups.size
              ? "Select a cell to practice"
              : "Calculating " + pct(rows.size / e.groups.size, 0)}
          </small>
        </div>
        <Matrix {...props} />
      </div>
      <p>
        Two-card decisions for the active rules. Play pairs from the Pairs tab.
        EV is net return in initial stake units. Resplit values are estimates.
      </p>
    </>
  );
}
function Trend({
  title,
  series,
  unit = "%",
  labels,
}: {
  title: string;
  series: number[];
  unit?: string;
  labels: string[];
}) {
  const data = series.filter(Number.isFinite);
  const min = Math.min(...data),
    max = Math.max(...data);
  const fmt = (v: number) =>
    Number.isFinite(v) ? v.toFixed(unit === "s" ? 1 : 2) + unit : "—";
  const points = series
    .map((v, i) => ({
      x: series.length === 1 ? 150 : 6 + (288 * i) / (series.length - 1),
      y: max === min ? 44 : 78 - (68 * (v - min)) / (max - min),
      v,
      i,
    }))
    .filter((p) => Number.isFinite(p.v));
  return (
    <div className="box trend">
      <div className="row">
        <h3>{title}</h3>
        <b>{fmt(data.at(-1)!)}</b>
      </div>
      {points.length ? (
        <>
          <svg viewBox="0 0 300 88" aria-label={title} role="img">
            {[10, 44, 78].map((y) => (
              <path
                key={y}
                d={"M0 " + y + "h300"}
                stroke="#ffffff17"
                strokeDasharray="3 3"
              />
            ))}
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              points={points.map((p) => p.x + "," + p.y).join(" ")}
            />
            {points.map((p) => (
              <circle key={p.i} cx={p.x} cy={p.y} r="3" fill="currentColor">
                <title>
                  {labels[p.i]} · {fmt(p.v)}
                </title>
              </circle>
            ))}
          </svg>
          <div className="row">
            <small>{labels[0]}</small>
            <small>
              {fmt(min)} – {fmt(max)}
            </small>
            <small>{labels.at(-1)}</small>
          </div>
        </>
      ) : (
        <p>No eligible decisions</p>
      )}
    </div>
  );
}
export function Analytics({
  entries,
  chart,
  focus,
}: { entries: History } & Omit<Props, "history">) {
  const [range, days] = useState(0),
    [mode, choose] = useState("All modes"),
    [id, pick] = useState(ruleId(chart.r));
  const sets = new Map([
    [ruleId(chart.r), chart.r],
    ...entries.map((x) => [ruleId(x.rules), x.rules] as [string, Rules]),
  ]);
  const rules = sets.get(id) ?? chart.r;
  const history = entries.filter(
    (x) =>
      ruleId(x.rules) === id &&
      (!range || x.time >= Date.now() - range * 86400000) &&
      (mode === "All modes" || x.mode === mode),
  );
  const st = stats(history),
    groups = groupHistory(history);
  const mastered = [...groups.values()].filter(
    (g) => g.length >= 10 && stats(g.slice(-10)).accuracy >= 0.9,
  ).length;
  const buckets = new Map<string, History>();
  for (const x of history) {
    const k = new Date(x.time).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "2-digit",
    });
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(x);
  }
  const chunks: History[] = [],
    labels: string[] = [];
  if (buckets.size === 1) {
    const size = Math.max(1, Math.ceil(history.length / 20));
    for (let i = 0; i < st.n; i += size) {
      chunks.push(history.slice(i, i + size));
      labels.push("#" + (i + 1));
    }
  } else {
    const span = Math.ceil(buckets.size / 30);
    let i = 0;
    for (const [date, values] of buckets) {
      if (i++ % span === 0) {
        chunks.push([]);
        labels.push(date);
      }
      chunks.at(-1)!.push(...values);
    }
  }
  const series = chunks.map(stats);
  const pool = chart.e.pool;
  const costly = [...groups]
    .map(([key, g]) => ({
      key,
      loss:
        stats(g).loss *
        pool.filter((s) => s.key === key).reduce((a, b) => a + b.p, 0),
    }))
    .filter((x) => x.loss > 0)
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 6);
  const active = id === ruleId(chart.r);
  return (
    <>
      <div className="heading">
        <h1>Analytics</h1>
        <div className="tools">
          <select
            aria-label="Date range"
            value={range}
            onChange={(e) => days(+e.target.value)}
          >
            {[0, 7, 30, 90].map((t) => (
              <option key={t} value={t}>
                {t ? t + " days" : "All time"}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter practice mode"
            value={mode}
            onChange={(e) => choose(e.target.value)}
          >
            {["All modes", ...modes].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>
      <select
        className="wide"
        aria-label="Filter table rules"
        value={id}
        onChange={(e) => pick(e.target.value)}
      >
        {[...sets].map(([k, v]) => (
          <option key={k} value={k}>
            {k === ruleId(chart.r) ? "Active · " : ""}
            {v.decks}D · {v.dealer} · {v.hole} · {v.strategy} ·{" "}
            {k.split("/").slice(3, -1).join(" / ")}
          </option>
        ))}
      </select>
      {!st.n ? (
        <div className="box empty">
          <h2>No decisions yet</h2>
          <p>
            Complete a hand with these rules to start tracking accuracy, EV loss
            and decision time.
          </p>
        </div>
      ) : (
        <>
          <div className="kpis">
            {Object.entries({
              "Standardized loss": pct(st.cost, 2),
              "Standardized accuracy": pct(st.natural),
              Decisions: st.n,
              Mastery: pct(mastered / chart.e.groups.size),
              "Mean loss": pct(st.loss, 2),
              Accuracy: pct(st.accuracy),
              "Total loss": st.total.toFixed(2) + " u",
              "Streak / best": st.streak + " / " + st.record,
              "Median time": st.median.toFixed(2) + " s",
              "90th percentile": st.p90.toFixed(2) + " s",
              "Cells seen": groups.size,
              Mastered: mastered,
            }).map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <details>
            <summary>How to read these numbers</summary>
            <p>
              Standardized estimates use each deal’s natural probability divided
              by its training probability. They exclude drills and follow-up
              hits. Estimates can fluctuate with limited data. A cell counts as
              mastered with 9 or more correct in its last 10 attempts. One unit
              is the initial stake.
            </p>
          </details>
          <h2>Progress</h2>
          <p>
            {buckets.size === 1
              ? "By decision block today or on the selected day"
              : "By practice day, grouped for long histories"}
            . Values show the latest block.
          </p>
          <div className="two">
            {(["cost", "natural", "accuracy", "median"] as const).map(
              (k, i) => (
                <Trend
                  key={k}
                  title={
                    [
                      "Standardized EV loss",
                      "Standardized accuracy",
                      "Practice accuracy",
                      "Median time",
                    ][i]
                  }
                  unit={i === 3 ? "s" : "%"}
                  labels={labels}
                  series={series.map((x) => x[k] * (i === 3 ? 1 : 100))}
                />
              ),
            )}
          </div>
          <div className="two">
            <div className="box">
              <h2>Accuracy by hand</h2>
              {kinds.map((k) => {
                const s = stats(
                  history.filter((x) => describe(x.cards).kind === k),
                );
                return (
                  <div key={k}>
                    <div className="row">
                      <span>
                        {k} · {s.n}
                      </span>
                      <b>{pct(s.accuracy)}</b>
                    </div>
                    <progress max="1" value={s.accuracy || 0} />
                  </div>
                );
              })}
            </div>
            <div className="box">
              <h2>Costliest mistakes</h2>
              {!active ? (
                <p>Activate this ruleset to drill its mistakes.</p>
              ) : !costly.length ? (
                <p>No losses on opening decisions.</p>
              ) : (
                <>
                  <p>Mean loss × deal probability</p>
                  {costly.map((x) => (
                    <button
                      className="row drill"
                      key={x.key}
                      onClick={() => focus(x.key)}
                    >
                      {x.key}
                      <span>
                        {pct(x.loss, 3)} <ChevronRight />
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
          {active && (
            <div className="box">
              <h2>Opening hand heatmap</h2>
              <Matrix {...{ history, chart, focus }} heat />
            </div>
          )}
        </>
      )}
    </>
  );
}
const labels: Record<keyof Rules, string> = {
  decks: "Decks",
  dealer: "Dealer soft 17",
  hole: "Dealer blackjack",
  double: "Double on",
  das: "Double after split",
  hands: "Maximum hands",
  resplit: "Resplit aces",
  aces: "Split aces",
  surrender: "Surrender",
  payout: "Blackjack payout",
  strategy: "Strategy",
};
export function Settings({ store }: { store: Store }) {
  const s = store.data.settings,
    r = s.rules;
  const [name, setName] = useState(""),
    [msg, message] = useState("");
  function update(patch: Partial<typeof s>) {
    store.settings({ ...s, ...patch });
  }
  const presets = [
    { name: "Barcelona", rules: barcelona },
    {
      name: "US · six decks",
      rules: { ...barcelona, hole: "Peek", double: "Any" } as Rules,
    },
    ...s.presets,
  ];
  return (
    <>
      <div className="heading">
        <h1>Settings</h1>
      </div>
      <div className="two settings">
        <div className="box">
          <h2>Table rules</h2>
          <label>
            Preset
            <select
              value={presets.findIndex((p) => ruleId(p.rules) === ruleId(r))}
              onChange={(e) =>
                update({ rules: presets[+e.target.value].rules })
              }
            >
              <option disabled value={-1}>
                Custom
              </option>
              {presets.map((p, i) => (
                <option key={i} value={i}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {(Object.keys(options) as (keyof Rules)[]).map((k) => (
            <label key={k}>
              {labels[k]}
              <select
                value={r[k]}
                onChange={(e) =>
                  update({ rules: { ...r, [k]: e.target.value } })
                }
              >
                {options[k].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || presets.some((p) => p.name === name.trim()))
                return;
              update({
                presets: [...s.presets, { name: name.trim(), rules: r }],
              });
              setName("");
            }}
          >
            <input
              maxLength={32}
              placeholder="New preset name"
              aria-label="New preset name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button>Save preset</button>
          </form>
          <details>
            <summary>Rules and assumptions</summary>
            <p>
              S17 stands on soft 17. H17 hits. Peek excludes dealer blackjack
              before play, except for early surrender. ENHC loses all bets to
              dealer blackjack. OBO loses only the original bet.
            </p>
            <p>
              Barcelona assumes ENHC with all bets lost, double after split, up
              to four hands, no surrender and no resplitting aces. Check these
              at your table. Payout applies only to naturals, which are skipped.
            </p>
            <p>
              Basic averages two-card compositions within a chart cell.
              Composition uses the exact ranks. Follow-up decisions use visible
              cards. Split EV estimates treat sibling hands independently.
            </p>
          </details>
        </div>
        <section>
          <div className="box">
            <h2>Practice</h2>
            <label>
              Adaptive weight <b>{s.intensity}%</b>
            </label>
            <input
              aria-label="Adaptive weight"
              type="range"
              min="0"
              max="100"
              step="5"
              value={s.intensity}
              onChange={(e) => update({ intensity: +e.target.value })}
            />
            <label>
              Continue after hitting
              <input
                type="checkbox"
                checked={s.continueHit}
                onChange={(e) => update({ continueHit: e.target.checked })}
              />
            </label>
            <label>
              Auto-advance
              <input
                type="checkbox"
                checked={s.auto}
                onChange={(e) => update({ auto: e.target.checked })}
              />
            </label>
            <p>
              Changing table rules starts a fresh session. Your decision history
              stays available in Analytics.
            </p>
          </div>
          <div className="box">
            <h2>Practice data</h2>
            <p>
              {store.data.entries.length} decisions saved on this device. Export
              JSON to keep a full backup. Imports merge by ID and restore
              settings.
            </p>
            <div className="tools">
              {(["json", "csv"] as const).map((f) => (
                <button key={f} onClick={() => download(store.data, f)}>
                  <Download />
                  {f.toUpperCase()}
                </button>
              ))}
              <label className="file">
                <Upload />
                Import
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      store.restore(JSON.parse(await file.text()));
                      message("Backup restored");
                    } catch {
                      message("Invalid backup. No changes made.");
                    }
                  }}
                />
              </label>
            </div>
            <p role="status">{msg}</p>
            <h3>Private GitHub sync</h3>
            <p>{store.status}</p>
            {store.enabled ? (
              <div className="tools">
                <button onClick={() => store.sync()}>Sync now</button>
                <button onClick={store.disconnect}>Sign out</button>
              </div>
            ) : (
              <details>
                <summary>Connect this device</summary>
                <p>
                  Requires a configured private data repository. Enter your BJ21
                  sync key here. Never enter a GitHub token.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const el = e.currentTarget.elements.namedItem(
                      "key",
                    ) as HTMLInputElement;
                    if (el.value && !/^(gh[pousr]_|github_pat_)/.test(el.value))
                      store.sync(el.value);
                    el.value = "";
                  }}
                >
                  <input
                    type="password"
                    name="key"
                    placeholder="BJ21 sync key"
                    aria-label="BJ21 sync key"
                    minLength={20}
                    required
                  />
                  <button>Connect</button>
                </form>
              </details>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
