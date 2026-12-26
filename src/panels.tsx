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
  mastery,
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
// Accuracy is a mastery-oriented scale: even 75% still needs practice.
function heatColor(score: number, metric: string) {
  const v = Math.max(0, Math.min(1, score));
  const stops = metric === "Accuracy"
    ? [[0, 0, 65, 29], [.5, 5, 68, 34], [.75, 29, 65, 34], [.9, 48, 62, 31], [1, 150, 58, 30]]
    : [[0, 0, 65, 29], [.5, 28, 65, 34], [.75, 48, 62, 31], [1, 150, 58, 30]];
  const i = Math.max(1, stops.findIndex(s => s[0] >= v));
  const a = stops[i - 1], b = stops[i], t = (v - a[0]) / (b[0] - a[0]);
  const mix = (j: number) => a[j] + t * (b[j] - a[j]);
  return `hsl(${mix(1)} ${mix(2)}% ${mix(3)}%)`;
}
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
            <option>Mastery</option>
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
                  const review = mastery(m.get(k) || []);
                  const score = metric === "Mastery" ? review.level / 5 :
                    metric === "Accuracy"
                      ? st.accuracy
                      : metric === "EV loss"
                        ? 1 - Math.min(1, st.loss * 10)
                        : Math.min(1, st.n / 10);
                  const val = metric === "Mastery" ? review.level + "/5" :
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
                                  heatColor(score, metric),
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
              : metric === "Mastery" ? "higher spaced recall level" : "more attempts"}
          . {metric === "Accuracy" || metric === "EV loss" ? "Values in percent. " : ""}Dots mark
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
          {heat && <p>Recall level {mastery(a).level}/5 · {mastery(a).overdue ? "Review due" : "Next review " + new Date(mastery(a).due).toLocaleString()}</p>}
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
  const [hover, setHover] = useState<number | null>(null);
  const plotRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (!plotRef.current?.contains(event.target as Node)) setHover(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, []);
  const data = series.filter(Number.isFinite);
  const min = Math.min(...data),
    max = Math.max(...data);
  const fmt = (v: number) =>
    Number.isFinite(v) ? v.toFixed(unit === "s" ? 1 : 2) + unit : "—";
  const span = max - min;
  const step = span > 0 ? Math.pow(10, Math.floor(Math.log10(span / 2))) : 1;
  const tickStep = ([1, 2, 2.5, 5, 10].find((v) => v * step >= span / 2) ?? 10) * step;
  const low = span === 0 ? min : Math.floor(min / tickStep) * tickStep;
  const high = span === 0 ? max : Math.ceil(max / tickStep) * tickStep;
  const ticks = high === low ? [low] : Array.from({ length: Math.round((high - low) / tickStep) + 1 }, (_, i) => low + i * tickStep);
  const yAt = (v: number) => high === low ? 44 : 78 - 68 * (v - low) / (high - low);
  const axisFmt = (v: number) => Number(v.toPrecision(4)).toString() + unit;
  const xAt = (i: number) => series.length === 1 ? 171 : 48 + 246 * i / (series.length - 1);
  const xTicks = [...new Set([0, Math.floor((series.length - 1) / 2), series.length - 1])];
  const points = series
    .map((v, i) => ({
      x: xAt(i),
      y: yAt(v),
      v,
      i,
    }))
    .filter((p) => Number.isFinite(p.v));
  const selected = points.find((p) => p.i === hover);
  return (
    <div className="box trend">
      <div className="row">
        <h3>{title}</h3>
        <b>{selected && <small style={{ marginRight: 6 }}>{labels[selected.i]}</small>}{selected ? fmt(selected.v) : fmt(data.at(-1)!)}</b>
      </div>
      {points.length ? (
        <>
          <svg ref={plotRef} viewBox="0 0 300 102" aria-label={title} role="img"
            style={{ touchAction: "pan-y", cursor: "crosshair" }}
            onPointerMove={(event) => {
              const svg = event.currentTarget;
              const matrix = svg.getScreenCTM();
              if (!matrix) return;
              const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x;
              setHover(points.reduce((a, b) => Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b).i);
            }}
            onPointerDown={(event) => {
              const matrix = event.currentTarget.getScreenCTM();
              if (!matrix) return;
              const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x;
              setHover(points.reduce((a, b) => Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b).i);
            }}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") setHover(null); }}
            onPointerCancel={() => setHover(null)}
          >
            {ticks.map((v) => (
              <g key={v}>
                <text x="40" y={yAt(v)} textAnchor="end" dominantBaseline="middle" fill="currentColor" opacity=".7" fontSize="9">{axisFmt(v)}</text>
                <path d={"M48 " + yAt(v) + "H294"} stroke="#ffffff17" strokeDasharray="3 3" />
              </g>
            ))}
            {xTicks.map((i, j) => (
              <text key={i} x={xAt(i)} y="97" textAnchor={xTicks.length === 1 ? "middle" : j === 0 ? "start" : j === xTicks.length - 1 ? "end" : "middle"} fill="currentColor" opacity=".7" fontSize="9">{labels[i]}</text>
            ))}
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              points={points.length === 1 ? (points[0].x - 2) + "," + points[0].y + " " + (points[0].x + 2) + "," + points[0].y : points.map((p) => p.x + "," + p.y).join(" ")}
            />

            {selected && (
              <g pointerEvents="none">
                <path d={"M" + selected.x + " 10V78"} stroke="currentColor" strokeOpacity=".5" strokeDasharray="3 3" />

              </g>
            )}
          </svg>


        </>
      ) : (
        <p>No eligible decisions</p>
      )}
    </div>
  );
}
// Unconditional fresh-shoe round probabilities, including skipped naturals
// and dealer blackjacks resolved before a decision under peek rules.
function casinoBaseline(chart: Chart) {
  const { r, e, rows } = chart;
  if (rows.size !== e.groups.size || !e.groups.size) return null;
  const decks = Number(r.decks) || 1, finite = r.decks !== "∞";
  const counts = [0, ...Array(9).fill(4 * decks), 16 * decks];
  let eligible = 0, automatic = 0, decisionEV = 0;
  for (const d of ranks) for (let a = 1; a <= 10; a++) for (let b = a; b <= 10; b++) {
    const c = [...counts];
    let n = 52 * decks, p = a === b ? 1 : 2;
    for (const v of [d, a, b]) {
      p *= c[v] / n;
      if (finite) { c[v]--; n--; }
    }
    const bj = (d === 1 ? c[10] : d === 10 ? c[1] : 0) / n;
    if (a === 1 && b === 10) {
      automatic += p * (1 - bj) * (r.payout === "3:2" ? 1.5 : 1.2);
    } else if (r.hole === "Peek" && r.surrender !== "Early") {
      eligible += p * (1 - bj);
      automatic -= p * bj;
    } else eligible += p;
  }
  for (const [key, group] of e.groups) {
    const row = rows.get(key);
    if (!row) return null;
    for (let i = 0; i < group.length; i++) {
      const v = r.strategy === "Basic" ? row.ev : row.variants[i];
      if (!v) return null;
      decisionEV += group[i].p * v[best(v)]!;
    }
  }
  return { edge: -(automatic + eligible * decisionEV), eligible };
}
function TimeHistogram({ history }: { history: History }) {
  const [window, setWindow] = useState(200);
  const values = history.map((x) => x.ms / 1000).filter((v) => Number.isFinite(v) && v >= 0);
  const data = (window ? values.slice(-window) : values).sort((a, b) => a - b);
  const n = data.length;
  const quantile = (p: number) => {
    const i = (n - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return data[lo] + (i - lo) * (data[hi] - data[lo]);
  };
  const mean = n ? data.reduce((a, b) => a + b, 0) / n : 0;
  const refs = n ? [
    { label: "P5", v: quantile(.05), color: "#94a3b8", dash: "2 3" },
    { label: "Median", v: quantile(.5), color: "#65e6b5", dash: "" },
    { label: "Mean", v: mean, color: "#f5bd72", dash: "5 2" },
    { label: "P95", v: quantile(.95), color: "#94a3b8", dash: "2 3" },
  ] : [];
  // Trim only the displayed distribution; reference statistics use the full sample.
  const cutoff = n ? quantile(.99) : 0;
  const visible = data.filter(v => v <= cutoff);
  const max = visible.length ? Math.max(1, visible[visible.length - 1], mean) : 1;
  const target = Math.min(60, Math.max(30, Math.ceil(3 * Math.sqrt(visible.length))));
  const scale = Math.pow(10, Math.floor(Math.log10(max / target)));
  const step = ([1, 2, 2.5, 5, 10].find((v) => v * scale >= max / target) ?? 10) * scale;
  const bins = Array.from({ length: Math.max(1, Math.ceil(max / step)) }, () => 0);
  for (const v of visible) bins[Math.min(bins.length - 1, Math.floor(v / step))]++;
  const peak = Math.max(1, ...bins);
  const end = bins.length * step;
  const x = (v: number) => 34 + 258 * v / end;
  const y = (v: number) => 100 - 86 * v / peak;
  return <div className="box trend time-histogram">
    <div className="histogram-heading"><h2>Decision times</h2>
      <select aria-label="Histogram sample" value={window} onChange={(e) => setWindow(+e.target.value)}>
        <option value={200}>Last 200</option><option value={0}>All selected</option>
      </select>
    </div>
    <p>{visible.length}/{n} decisions · ≤ P99</p>
    {n > 0 && <>
      <svg viewBox="0 0 300 122" role="img" aria-label="Decision time histogram in seconds">
        {[0, Math.round(peak / 2), peak].filter((v,i,a) => a.indexOf(v) === i).map(v => <g key={v}>
          <text x="29" y={y(v)} textAnchor="end" dominantBaseline="middle" fill="currentColor" opacity=".7" fontSize="9">{v}</text>
          <path d={"M34 " + y(v) + "H292"} stroke="currentColor" strokeOpacity=".15" strokeDasharray="3 3"/>
        </g>)}
        {bins.map((v,i) => <rect key={i} x={x(i*step)+.5} y={y(v)} width={Math.max(0,258/bins.length-1)} height={100-y(v)} fill="currentColor" opacity=".45"><title>{(i*step).toFixed(2)}–{((i+1)*step).toFixed(2)} s: {v} decisions</title></rect>)}
        {refs.map(ref => <path key={ref.label} d={"M"+x(ref.v)+" 10V100"} stroke={ref.color} strokeWidth="1.5" strokeDasharray={ref.dash}/>)}
        {[0,end/2,end].map((v,i) => <text key={i} x={x(v)} y="115" textAnchor={i===0?"start":i===2?"end":"middle"} fill="currentColor" opacity=".7" fontSize="9">{Number(v.toPrecision(3))}s</text>)}
      </svg>
      <div className="histogram-legend">
        {refs.map(ref => <div key={ref.label}><small><span style={{borderTopColor:ref.color,borderTopStyle:ref.dash ? "dashed" : "solid"}} />{ref.label}</small><b>{ref.v.toFixed(2)} s</b></div>)}
      </div>
    </>}
  </div>;
}
export function Analytics({
  entries,
  chart,
  focus,
}: { entries: History } & Omit<Props, "history">) {
  const [recent, setRecent] = useState(false);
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
    (g) => mastery(g).mastered,
  ).length;
  // Normalized exponential weights avoid a zero-valued initialization prior.
  // Standardized metrics use self-normalized importance sampling (p/q).
  const decay = Math.pow(0.5, 1 / 50);
  let count = 0, right = 0, time = 0, mass = 0, weightedRight = 0, weightedLoss = 0, rawLoss = 0;
  const labels = history.map((_, i) => "#" + (i + 1));
  const series = history.map((x) => {
    count = decay * count + 1;
    right = decay * right + Number(correct(x));
    rawLoss = decay * rawLoss + x.loss;
    time = decay * time + x.ms / 1000;
    const w = x.q > 0 && x.p > 0 && x.mode !== "Drill" && x.cards.length === 2 ? x.p / x.q : 0;
    mass = decay * mass + w;
    weightedRight = decay * weightedRight + w * Number(correct(x));
    weightedLoss = decay * weightedLoss + w * x.loss;
    return {
      cost: mass > 0 ? weightedLoss / mass : NaN,
      natural: mass > 0 ? weightedRight / mass : NaN,
      accuracy: right / count,
      loss: rawLoss / count,
      time: time / count,
    };
  });
  const summary = recent ? series.at(-1) ?? st : st;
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
  const baseline = active ? casinoBaseline(chart) : null;
  const random = history.filter((x) => (x.mode === "Random" || x.mode === "Exam") && x.cards.length === 2);
  const due = [...groups.values()].filter((g) => mastery(g).overdue).length;
  return (
    <div className="analytics">
      <div className="heading"><h1>Analytics</h1></div>
      <div className="analytics-filters">
        <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:10}}>
          <label style={{display:"grid",gap:5,minWidth:0}}><small>Date range</small>
          <select
            style={{width:"100%",minWidth:0}}
            aria-label="Date range"
            value={range}
            onChange={(e) => days(+e.target.value)}
          >
            {[0, 7, 30, 90].map((t) => (
              <option key={t} value={t}>
                {t ? t + " days" : "All time"}
              </option>
            ))}
          </select></label>
          <label style={{display:"grid",gap:5,minWidth:0}}><small>Practice mode</small><select
            style={{width:"100%",minWidth:0}}
            aria-label="Filter practice mode"
            value={mode}
            onChange={(e) => choose(e.target.value)}
          >
            {["All modes", ...modes].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select></label>
        </div>
      <label style={{display:"grid",gap:5,minWidth:0}}><small>Table rules</small><select
        className="wide"
        style={{width:"100%",minWidth:0}}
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
      </select></label>
      <label style={{display:"grid",gap:5,minWidth:0}}><small>Performance summary</small>
        <select style={{width:"100%",minWidth:0}} aria-label="Summary weighting" value={recent ? "recent" : "all"} onChange={(e) => setRecent(e.target.value === "recent")}>
          <option value="all">All selected</option>
          <option value="recent">Recent · EWMA 50</option>
        </select>
      </label>
      </div>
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
              "Optimal house edge": baseline ? pct(baseline.edge, 2) : "—",
              "Estimated casino loss": baseline && Number.isFinite(summary.cost) ? pct(baseline.edge + baseline.eligible * summary.cost, 2) : "—",
              "Standardized loss": pct(summary.cost, 2),
              "Standardized accuracy": pct(summary.natural),
              Decisions: st.n,
              Mastery: active ? pct(mastered / chart.e.groups.size) : "—",
              Coverage: active ? pct(groups.size / chart.e.groups.size) : "—",
              "Reviews due (seen)": due,
              "Mean loss": pct(summary.loss, 2),
              Accuracy: pct(summary.accuracy),
              "Total loss": st.total.toFixed(2) + " u",
              "Streak / best": st.streak + " / " + st.record,
              [recent ? "Mean time (EWMA)" : "Median time"]: (recent ? series.at(-1)!.time : st.median).toFixed(2) + " s",
              "95th percentile": st.p95.toFixed(2) + " s",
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
              Recent weights performance metrics exponentially with a 50-decision half-life, matching the plots. Counts, coverage, mastery, total loss, streak and 95th percentile remain based on the selected history. All selected uses the full filtered history. Optimal house edge includes player naturals and automatic dealer blackjack outcomes. Estimated casino loss adds your standardized opening-decision loss multiplied by the probability of reaching a decision. Both assume optimal continuation, a fresh shoe and the active rules; split EV is approximate. They are expected losses per initial wager, not realized results.\n            </p><p>\n              Standardized estimates use each deal’s natural probability divided
              by its training probability. They exclude drills and follow-up
              hits. Estimates can fluctuate with limited data. Mastery requires four successful spaced recalls without a subsequent mistake. One unit
              is the initial stake.
            </p>
          </details>
          <section className="analytics-section">
          <h2>Random / exam benchmark</h2>
          <div className="box benchmark">
            <p>Opening decisions only; adaptive and drill results excluded. Windows require the full sample.</p>
            {[50, 100, 500].map((n) => {
              const s = stats(random.slice(-n));
              return <div className="row" key={n}><span>Last {n} ({Math.min(n, random.length)}/{n})</span><b>{random.length < n ? "—" : pct(s.accuracy) + " · " + pct(s.loss, 2) + " loss · " + s.median.toFixed(1) + " s"}</b></div>;
            })}
          </div>
          </section>
          <section className="analytics-section">
          <h2>Progress</h2>
          <p>
            Exponentially weighted trends, updated after each decision. Half-life: 50 attempts. Standardized estimates correct for sampling probabilities; early estimates may be noisy.
          </p>
          <div className="two">
            {(["cost", "natural", "accuracy", "time"] as const).map(
              (k, i) => (
                <Trend
                  key={k}
                  title={
                    [
                      "Standardized EV loss",
                      "Standardized accuracy",
                      "Practice accuracy",
                      "Mean decision time",
                    ][i]
                  }
                  unit={i === 3 ? "s" : "%"}
                  labels={labels}
                  series={series.map((x) => x[k] * (i === 3 ? 1 : 100))}
                />
              ),
            )}
          </div>
          <TimeHistogram history={history} />
          </section>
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
    </div>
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
              {store.data.entries.length} decisions saved on this device only.
              Export JSON to keep a full backup. Imports merge by ID and restore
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
          </div>
        </section>
      </div>
    </>
  );
}
