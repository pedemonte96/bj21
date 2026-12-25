import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ChartNoAxesCombined,
  Grid3X3,
  Settings2,
  ChevronDown,
  ArrowRight,
  Plus,
  Hand,
  Split,
  Flag,
  Target,
  Flame,
  Check,
  X,
  SlidersHorizontal,
  Info,
  RotateCcw,
  BookOpen,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
import {
  describe,
  face,
  ruleId,
  barcelona,
  actions,
  legal,
  best,
  nextProb,
  type Action,
} from "./engine";
import { Card, deal } from "./cards";
import { useChart } from "./useChart";
import {
  draw,
  correct,
  sample,
  stats,
  current,
  pct,
  explanation,
  type Mode,
  type Entry,
  type History,
} from "./practice";
import { load, useData, type Data, type Store } from "./storage";
import { Analytics, Strategy, Settings, ValueList, Modal } from "./panels";
const tabs = ["Practice", "Analytics", "Strategy", "Settings"] as const;
const icons = [Layers, ChartNoAxesCombined, Grid3X3, Settings2];
const marks = [<Plus />, <Hand />, <b>2×</b>, <Split />, <Flag />];
type Tab = (typeof tabs)[number];
function App({ original }: { original: Data }) {
  const store = useData(original);
  const [tab, go] = useState<Tab>("Practice");
  const r = store.data.settings.rules;
  function open(t: Tab) {
    go(t);
    window.scrollTo(0, 0);
  }
  return (
    <>
      <header>
        <div className="wrap">
          <div className="brand">
            <img src="/icon.svg" alt="" />
            BJ<span>21</span>
          </div>
          <nav>
            {tabs.map((t, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={t}
                  aria-current={tab === t ? "page" : undefined}
                  onClick={() => open(t)}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </nav>
          <div className="topLabel">
            <span className="dot" />
            Local practice
          </div>
        </div>
      </header>
      <main className="wrap">
        {store.warning && <p role="alert">{store.warning}</p>}
        <Trainer key={ruleId(r)} {...{ store, tab, open }} />
      </main>
    </>
  );
}
function Trainer({
  store,
  tab,
  open,
}: {
  store: Store;
  tab: Tab;
  open: (t: Tab) => void;
}) {
  const { entries, settings } = store.data,
    r = settings.rules;
  const chart = useChart(r),
    { e } = chart;
  const history = useMemo(() => current(entries, r), [entries, r]);
  const [mode, setMode] = useState<Mode>("Adaptive"),
    [drill, setDrill] = useState<string>();
  function fresh(m: Mode = mode, key?: string) {
    const spot = draw(e.pool, history, m, settings, key);
    // Sampling uses unordered compositions. Vary the displayed order independently.
    const faces = deal([spot.d, ...spot.cards], r.decks);
    if (Math.random() < 0.5) [faces[1], faces[2]] = [faces[2], faces[1]];
    return { ...spot, faces };
  }
  const [ended, setEnded] = useState("");
  const [spot, setSpot] = useState(() => fresh()),
    [answer, setAnswer] = useState<Entry>(),
    [help, setHelp] = useState(false);
  const [session, setSession] = useState<History>([]),
    [exam, setExam] = useState<History>([]),
    [review, setReview] = useState(false);
  const { cards, d, faces, key } = spot,
    h = describe(cards),
    examMode = mode === "Exam";
  const ev = useMemo(
    () => (h.total >= 21 ? undefined : chart.evaluate(cards, d, key)),
    [spot, chart.rows.get(key)],
  );
  const start = useRef(0),
    time = useRef(0);
  useEffect(() => {
    if (!ev && !ended) chart.worker?.postMessage(key);
  }, [key, chart.worker, ev]);
  useEffect(() => {
    if (!ev || tab !== "Practice" || help || answer || review) return;
    const pause = () => {
      if (start.current) time.current += performance.now() - start.current;
      start.current = 0;
    };
    const tick = () => {
      if (document.hidden) pause();
      else start.current = performance.now();
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      pause();
      document.removeEventListener("visibilitychange", tick);
    };
  }, [spot, !!ev, tab, answer, help, review]);
  function reset(next: typeof spot) {
    setSpot(next);
    setAnswer(undefined);
    start.current = 0;
    time.current = 0;
  }
  function change(m: Mode, k?: string) {
    setEnded("");
    setMode(m);
    setDrill(k);
    setExam([]);
    setReview(false);
    reset(fresh(m, k));
    open("Practice");
  }
  function select(action: Action) {
    if (!ev || answer || review || ended || ev[action] === undefined) return;
    const optimal = best(ev);
    const entry: Entry = {
      cards,
      d,
      p: spot.p,
      q: spot.q,
      key,
      id: crypto.randomUUID(),
      time: Date.now(),
      ms: Math.round(
        time.current + (start.current ? performance.now() - start.current : 0),
      ),
      rules: r,
      values: ev,
      mode,
      action,
      optimal,
      loss: Math.max(0, ev[optimal]! - ev[action]!),
      version: "1.0.0",
    };
    store.add(entry);
    setSession([...session, entry]);
    if (examMode) {
      setExam([...exam, entry]);
      if (exam.length === 19) setReview(true);
      else reset(fresh());
    } else setAnswer(entry);
  }

  function next() {
    if (settings.continueHit && answer?.action === "Hit" && mode !== "Drill") {
      const v = sample(nextProb(r, cards, d)),
        more = [...cards, v],
        desc = describe(more);
      const [extra] = deal([v], r.decks, faces);
      reset({
        cards: more,
        d,
        key: desc.name + " v " + face(d),
        q: 0,
        p: 0,
        faces: [...faces, extra],
      });
      if (desc.total >= 21)
        setEnded(
          desc.total === 21 ? "21 · Hand complete" : "Bust · " + desc.total,
        );
    } else {
      setEnded("");
      reset(fresh(mode, drill));
    }
  }
  useEffect(() => {
    if (settings.auto && answer && tab === "Practice" && !help) {
      const id = setTimeout(next, correct(answer) ? 1800 : 4000);
      return () => clearTimeout(id);
    }
  }, [settings.auto, answer, tab, help]);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (
        tab !== "Practice" ||
        event.repeat ||
        help ||
        review ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        ["SELECT", "INPUT"].includes((event.target as HTMLElement)?.tagName)
      )
        return;
      const index = "hsdpr".indexOf(event.key.toLowerCase());
      if (answer || ended) {
        if (
          (event.code === "Space" || event.key === "Enter") &&
          (event.target as HTMLElement)?.tagName !== "BUTTON"
        ) {
          event.preventDefault();
          next();
        }
      } else if (index >= 0) select(actions[index]);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  const focus = (k: string) => change("Drill", k);
  if (examMode && exam.length > 0 && tab !== "Practice" && !review)
    return (
      <div className="box empty">
        <h2>Exam in progress</h2>
        <p>
          Finish your exam to view results or end it early and keep completed
          decisions.
        </p>
        <div className="tools">
          <button onClick={() => open("Practice")}>Resume</button>
          <button onClick={() => change("Random")}>End exam</button>
        </div>
      </div>
    );
  if (tab === "Analytics") return <Analytics {...{ entries, chart, focus }} />;
  if (tab === "Settings") return <Settings store={store} />;
  if (tab === "Strategy") return <Strategy {...{ history, chart, focus }} />;
  const stat = stats(session),
    recent = session.slice(-12);
  const preset =
    ruleId(r) === ruleId(barcelona)
      ? "Barcelona"
      : settings.presets.find((x) => ruleId(x.rules) === ruleId(r))?.name ||
        "Custom rules";
  return (
    <>
      <div className="heading">
        <h1>Practice</h1>
        <div className="tools">
          <button className="preset" onClick={() => open("Settings")}>
            <SlidersHorizontal />
            {r.decks}D · {r.dealer} · {r.hole}
          </button>
          <label className="mode">
            <select
              aria-label="Practice mode"
              value={mode}
              onChange={(event) => change(event.target.value as Mode)}
            >
              {["Adaptive", "Random", "Exam", ...(drill ? ["Drill"] : [])].map(
                (m) => (
                  <option key={m}>{m}</option>
                ),
              )}
            </select>
            <ChevronDown />
          </label>
          <button
            className="bare"
            aria-label="How to practice"
            disabled={examMode && !review}
            onClick={() => setHelp(true)}
          >
            <Info />
          </button>
        </div>
      </div>
      <div
        className={
          "layout" +
          (answer ? " answered" : "") +
          (r.surrender !== "None" ? " canGiveUp" : "")
        }
      >
        <div className="play">
          <div className="felt" key={faces.join()}>
            <div className="handNo">
              {examMode
                ? "EXAM " + (exam.length + Number(!review)) + " / 20"
                : drill
                  ? "DRILL"
                  : "HAND " +
                    String(session.length + Number(!answer && !ended)).padStart(
                      2,
                      "0",
                    )}
            </div>
            <div className="sideSuits">♠ ♥ ♦ ♣</div>
            <div className="seat">
              <span className="seatLabel">Dealer</span>
              <div className="cards">
                <Card id={faces[0]} />
                <Card />
              </div>
            </div>
            <div className="divider">
              <span>♠</span>
            </div>
            <div className="seat">
              <div
                className="cards player"
                style={
                  {
                    "--overlap": Math.max(
                      0,
                      1.105 - 2.4 / (cards.length - 1),
                    ).toFixed(3),
                  } as React.CSSProperties
                }
              >
                {faces.slice(1).map((id, i) => (
                  <Card id={id} key={i} />
                ))}
              </div>
              <span className="seatLabel">
                Your hand{" "}
                <strong>
                  {h.soft ? "Soft " : ""}
                  {h.total}
                </strong>
              </span>
            </div>
          </div>
          {ended ? (
            <div className="result row">
              <b>{ended}</b>
              <button className="primary" onClick={next}>
                Next hand <ArrowRight />
              </button>
            </div>
          ) : answer ? (
            <Feedback
              x={answer}
              next={next}
              hit={settings.continueHit && answer.action === "Hit" && !drill}
            />
          ) : (
            <>
              <div className="choices">
                {actions.map((a, i) =>
                  a === "Surrender" && r.surrender === "None" ? null : (
                    <button
                      key={a}
                      className={"action " + a}
                      disabled={!ev || !legal(r, cards).includes(a)}
                      onClick={() => select(a)}
                    >
                      {marks[i]}
                      {a}
                    </button>
                  ),
                )}
              </div>
              <div
                className={"prompt " + (drill || examMode ? "important" : "")}
              >
                {!ev ? (
                  "Calculating action values…"
                ) : examMode ? (
                  "Feedback after 20 decisions"
                ) : drill ? (
                  <>
                    Focused practice ·{" "}
                    <button onClick={() => change("Adaptive")}>
                      End drill
                    </button>
                  </>
                ) : (
                  "Choose the best move"
                )}
              </div>
            </>
          )}
        </div>
        <aside>
          <div className="box session">
            <div className="row">
              <h2>Session</h2>
              <button
                className="bare"
                aria-label="Reset session"
                onClick={() => {
                  if (
                    confirm("Start a new session? Saved history will be kept.")
                  ) {
                    setSession([]);
                    change(mode, drill);
                  }
                }}
              >
                <RotateCcw />
              </button>
            </div>
            <div className="metrics">
              {[
                [<Target />, "Accuracy", stat.n ? pct(stat.accuracy) : "—"],
                [<Flame />, "Streak", stat.streak],
                [<ChartNoAxesCombined />, "EV loss", pct(stat.loss, 2)],
              ].map(([icon, label, value]) => (
                <div key={String(label)}>
                  <span>
                    {icon}
                    {label}
                  </span>
                  <b>{examMode ? "—" : value}</b>
                </div>
              ))}
            </div>
            <div className="recent">
              <div className="row">
                <span>Recent decisions</span>
                <span>
                  {examMode ? exam.length + "/20" : stat.right + " / " + stat.n}
                </span>
              </div>
              <div className="track">
                {Array.from({ length: 12 }, (_, i) => (
                  <i
                    key={i}
                    className={
                      examMode || !recent[i]
                        ? ""
                        : correct(recent[i])
                          ? "good"
                          : "bad"
                    }
                  >
                    {examMode || !recent[i] ? null : correct(recent[i]) ? (
                      <Check />
                    ) : (
                      <X />
                    )}
                  </i>
                ))}
              </div>
            </div>
          </div>
          <div className="box details">
            <div className="row">
              <h2>Table rules</h2>
              <button className="link" onClick={() => open("Settings")}>
                Edit <SlidersHorizontal />
              </button>
            </div>
            {Object.entries({
              Preset: preset,
              Decks: r.decks,
              Dealer: r.dealer === "S17" ? "Stands on soft 17" : "Hits soft 17",
              Doubling: r.double,
              "Hole card": r.hole,
              Surrender: r.surrender,
            }).map(([k, v]) => (
              <div className="row" key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <button className="ref" onClick={() => open("Strategy")}>
            <BookOpen />
            Strategy chart <ArrowRight />
          </button>
        </aside>
      </div>
      {help && (
        <Modal title="How to practice" close={() => setHelp(false)}>
          <p>
            Choose an action for the cards shown. Each new hand starts with a
            fresh shoe. Tens include J, Q and K.
          </p>
          <p>
            Adaptive mode revisits frequent, costly and overdue mistakes, with spaced recalls and extra coverage of rare hands. Random
            uses natural probabilities. Exam deals 20 random hands and delays
            feedback. Stay on Practice for an unassisted score.
          </p>
          <p>
            EV loss is the difference from the best action, as a percentage of
            one initial stake. Lower is better. Session results cover this visit
            and ruleset.
          </p>
          <p>
            Keyboard shortcuts are H, S, D, P and R. Space advances after
            feedback.
          </p>
        </Modal>
      )}
      {review && (
        <Modal
          title={"Exam · " + stats(exam).right + " / 20"}
          close={() => change("Random")}
        >
          <p>
            Mean loss {pct(stats(exam).loss, 2)} ·{" "}
            {stats(exam).median.toFixed(1)} s median
          </p>
          {exam.map((x) => (
            <details key={x.id}>
              <summary>
                {correct(x) ? "✓" : "×"} {x.key} · {x.action} → {x.optimal}
              </summary>
              <ValueList values={x.values} />
            </details>
          ))}
          <button className="primary" onClick={() => change("Exam")}>
            New exam
          </button>
        </Modal>
      )}
    </>
  );
}
function Feedback({
  x,
  next,
  hit,
}: {
  x: Entry;
  next: () => void;
  hit: boolean;
}) {
  return (
    <div className="result" aria-live="polite">
      <div className="row">
        <b className={correct(x) ? "good" : "bad"}>
          {correct(x)
            ? "Correct · " + x.optimal
            : x.action + " → " + x.optimal + " · " + pct(x.loss, 2) + " lost"}
        </b>
        <button className="primary" onClick={next}>
          {hit ? "Draw card" : "Next hand"}
          <ArrowRight />
        </button>
      </div>
      <p>{explanation(x.cards, x.d, x.values, x.rules)}</p>
      <ValueList values={x.values} />
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
load()
  .then((original) => root.render(<App original={original} />))
  .catch(() =>
    root.render(
      <p>
        Could not read the saved history. Storage left unchanged. Reopen BJ21
        with browser storage enabled.
      </p>,
    ),
  );
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
