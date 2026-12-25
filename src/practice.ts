import {
  type Action,
  type Spot,
  type Rules,
  type Values,
  barcelona,
  ruleId,
  describe,
  face,
  options,
  actions,
  legal,
  best,
} from "./engine";
export const modes = ["Adaptive", "Random", "Exam", "Drill"] as const;
export type Mode = (typeof modes)[number];
export const initial = {
  rules: barcelona,
  presets: [] as { name: string; rules: Rules }[],
  intensity: 70,
  auto: false,
  continueHit: false,
  updated: 0,
};
export type Settings = typeof initial;
export type Entry = Spot & {
  id: string;
  time: number;
  ms: number;
  rules: Rules;
  action: Action;
  optimal: Action;
  values: Values;
  loss: number;
  mode: Mode;
  q: number;
  version: string;
};
export type History = Entry[];
export const current = (a: History, r: Rules) =>
  a.filter((x) => ruleId(x.rules) === ruleId(r));
export const pct = (x: number, n = 1) =>
  Number.isFinite(x) ? (100 * x).toFixed(n) + "%" : "—";
export const correct = (x: Entry) => x.loss < 1e-10;
export const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export function stats(a: History) {
  let streak = 0,
    record = 0,
    right = 0,
    loss = 0,
    w = 0,
    weightedLoss = 0,
    weightedRight = 0;
  const ms: number[] = [];
  for (const x of a) {
    const ok = +correct(x);
    streak = ok ? streak + 1 : 0;
    record = Math.max(record, streak);
    right += ok;
    loss += x.loss;
    ms.push(x.ms);
    if (x.q > 0 && x.p > 0 && x.mode !== "Drill" && x.cards.length === 2) {
      const ratio = x.p / x.q;
      w += ratio;
      weightedRight += ok * ratio;
      weightedLoss += x.loss * ratio;
    }
  }
  ms.sort((a, b) => a - b);
  const n = a.length;
  return {
    n,
    right,
    accuracy: right / n,
    loss: loss / n,
    total: loss,
    streak,
    record,
    median: (ms[Math.floor(n / 2)] + ms[Math.ceil(n / 2) - 1]) / 2000,
    p90: ms[Math.ceil(n * 0.9) - 1] / 1000,
    p95: ms[Math.ceil(n * 0.95) - 1] / 1000,
    natural: weightedRight / w,
    cost: weightedLoss / w,
  };
}
export function groupHistory(a: History) {
  const m = new Map<string, History>();
  for (const x of a) {
    if (x.cards.length !== 2) continue;
    if (!m.has(x.key)) m.set(x.key, []);
    m.get(x.key)!.push(x);
  }
  return m;
}
// Review intervals are reconstructed from saved decisions; no storage migration.
export function mastery(history: History, now = Date.now()) {
  const intervals = [0, 60_000, 600_000, 86_400_000, 259_200_000, 604_800_000];
  let level = 0, due = 0;
  for (const e of history) {
    if (!correct(e)) level = 0;
    else if (e.time >= due) {
      level = Math.min(level + 1, intervals.length - 1);
      due = e.time + intervals[level];
      continue;
    } else continue;
    due = e.time;
  }
  return { level, due, overdue: now >= due, mastered: level >= 4 };
}
export function distribution(
  pool: Spot[],
  history: History,
  intensity: number,
  now = Date.now(),
) {
  const groups = groupHistory(history);
  const weights = new Map<string, number>();
  const mass = new Map<string, number>();
  for (const s of pool) mass.set(s.key, (mass.get(s.key) ?? 0) + s.p);
  const raw = pool.map((s) => {
    if (!weights.has(s.key)) {
      let count = 0,
        loss = 0,
        mistakes = 0,
        last = 0;
      for (const e of (groups.get(s.key) ?? []).slice(-60)) {
        count = 0.86 * count + 1;
        loss = 0.86 * loss + e.loss;
        mistakes = 0.86 * mistakes + Number(!correct(e));
        last = e.time;
      }
      const due = Math.min(
        1,
        Math.max(0, now - last) / (86400000 * (1 + count)),
      );
      weights.set(
        s.key,
        0.025 + (0.15 + mistakes * 0.35 + loss * 18) / (count + 1) + due * 0.1 +
          (mastery(groups.get(s.key) ?? [], now).overdue ? 0.25 : 0),
      );
    }
    // A uniform-cell component ensures rare cells receive meaningful coverage.
    return weights.get(s.key)! * (0.8 * s.p + 0.2 * s.p / mass.get(s.key)! / mass.size);
  });
  const norm = raw.reduce((a, b) => a + b, 0),
    alpha = intensity / 100;
  return pool.map((s, i) => s.p * (1 - alpha) + (raw[i] / norm) * alpha);
}
export function sample(probs: number[], u = Math.random()) {
  for (let i = 0; i < probs.length; i++) {
    u -= probs[i];
    if (u < 0) return i;
  }
  return probs.length - 1;
}
export function draw(
  pool: Spot[],
  history: History,
  mode: Mode,
  settings: Settings,
  key?: string,
) {
  const list = key ? pool.filter((s) => s.key === key) : pool;
  const probs = key
    ? list.map((s) => s.p / list.reduce((sum, x) => sum + x.p, 0))
    : distribution(list, history, mode === "Adaptive" ? settings.intensity : 0);
  const index = sample(probs);
  return { ...list[index], q: probs[index] };
}
export function explanation(cards: number[], d: number, v: Values, r: Rules) {
  const a = best(v),
    { soft, total, pair } = describe(cards);
  if (a === "Surrender")
    return "Giving up half the original bet costs less on average than playing this hand.";
  if (a === "Split")
    return cards[0] === 1
      ? "Each ace can start a strong hand. A ten after splitting counts as 21."
      : "Two hands starting with " +
          face(cards[0]) +
          " have a higher combined return than playing " +
          total +
          ".";
  if (a === "Double")
    return "One more card is favorable enough to justify doubling the stake, even with no further hits.";
  if (a === "Stand")
    return total <= 16
      ? "You win on a dealer bust. The chance of improving does not justify the risk of going over 21."
      : "Keeping " +
          total +
          " beats the average return from drawing another card.";
  if (pair && (d === 1 || d === 10) && r.hole === "ENHC")
    return "Dealer blackjack takes both split bets here. Drawing carries less expected loss.";
  if (soft)
    return "The ace can drop to 1, so another card cannot bust this hand.";
  if (total === 11 && d === 10 && r.hole === "ENHC")
    return "A dealer ace takes both units on a double. Hitting limits that exposure.";
  if (total < 12)
    return "You cannot bust on the next card. Drawing keeps the option to improve again.";
  return (
    "Standing on " +
    total +
    " wins only on a dealer bust. Improving by drawing is worth the risk here."
  );
}
export const merge = (a: History, b: History) =>
  [...new Map([...b, ...a].map((x) => [x.id, x])).values()].sort(
    (x, y) => x.time - y.time,
  );
function validRules(r: Rules) {
  return (
    r &&
    Object.entries(options).every(([k, vs]) =>
      (vs as readonly string[]).includes(r[k as keyof Rules]),
    )
  );
}
export function validate(data: { settings: Settings; entries: History }) {
  const s = data.settings;
  if (
    !s ||
    !validRules(s.rules) ||
    !Number.isFinite(s.intensity) ||
    s.intensity < 0 ||
    s.intensity > 100 ||
    !Number.isFinite(s.updated) ||
    typeof s.auto !== "boolean" ||
    typeof s.continueHit !== "boolean" ||
    !Array.isArray(s.presets) ||
    !s.presets.every(
      (p) =>
        p &&
        validRules(p.rules) &&
        typeof p.name === "string" &&
        p.name.length <= 32,
    )
  )
    throw Error("Invalid settings");
  const rank = (v: number) => Number.isInteger(v) && v >= 1 && v <= 10;
  if (
    !Array.isArray(data.entries) ||
    !data.entries.every(
      (x) =>
        x &&
        validRules(x.rules) &&
        typeof x.id === "string" &&
        /^[a-z0-9-]{8,64}$/i.test(x.id) &&
        typeof x.version === "string" &&
        /^[\d.]+$/.test(x.version) &&
        modes.includes(x.mode) &&
        rank(x.d) &&
        Array.isArray(x.cards) &&
        x.cards.length >= 2 &&
        x.cards.length <= 21 &&
        x.cards.every(rank) &&
        x.key === describe(x.cards).name + " v " + face(x.d) &&
        [x.time, x.ms, x.p, x.q, x.loss].every(
          (t) => Number.isFinite(t) && t >= 0,
        ) &&
        x.time >= 946684800000 &&
        x.time < 4102444800000 &&
        x.q <= 1.00001 &&
        x.p <= 1 &&
        actions.includes(x.action) &&
        x.values &&
        legal(x.rules, x.cards).includes(x.action) &&
        Object.keys(x.values).length === legal(x.rules, x.cards).length &&
        legal(x.rules, x.cards).every((a) => Number.isFinite(x.values[a])) &&
        x.optimal === best(x.values) &&
        Math.abs(x.loss - (x.values[x.optimal]! - x.values[x.action]!)) < 1e-8,
    )
  )
    throw Error("Invalid decisions");
  return data;
}
