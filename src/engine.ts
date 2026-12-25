// Aces are 1, all ten-valued cards are 10. Values are net units per initial unit.
export const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
export const face = (v: number) => (v === 1 ? "A" : String(v));
export const actions = [
  "Hit",
  "Stand",
  "Double",
  "Split",
  "Surrender",
] as const;
export type Action = (typeof actions)[number];
export type Values = Partial<Record<Action, number>>;
export const best = (v: Values) =>
  actions.reduce((a, b) =>
    (v[b] ?? -Infinity) > (v[a] ?? -Infinity) + 1e-10 ? b : a,
  );
export const options = {
  decks: ["1", "2", "4", "6", "8", "∞"],
  dealer: ["S17", "H17"],
  hole: ["ENHC", "Peek", "OBO"],
  double: ["9–11", "10–11", "Any"],
  das: ["Yes", "No"],
  hands: ["2", "3", "4"],
  resplit: ["No", "Yes"],
  aces: ["One card", "Hit allowed"],
  surrender: ["None", "Early", "Late"],
  payout: ["3:2", "6:5"],
  strategy: ["Basic", "Composition"],
} as const;
export type Rules = {
  -readonly [K in keyof typeof options]: (typeof options)[K][number];
};
export const barcelona: Rules = {
  decks: "6",
  dealer: "S17",
  hole: "ENHC",
  double: "9–11",
  das: "Yes",
  hands: "4",
  resplit: "No",
  aces: "One card",
  surrender: "None",
  payout: "3:2",
  strategy: "Basic",
};
export const ruleId = (r: Rules) =>
  Object.keys(options)
    .map((k) => r[k as keyof Rules])
    .join("/");
export function describe(cards: number[]) {
  const raw = cards.reduce((a, b) => a + b, 0),
    soft = cards.includes(1) && raw <= 11,
    total = raw + (soft ? 10 : 0);
  const pair = cards.length === 2 && cards[0] === cards[1];
  const kind = pair ? "Pairs" : soft ? "Soft" : "Hard";
  const label = pair ? face(cards[0]) + "," + face(cards[0]) : String(total);
  return {
    total,
    soft,
    pair,
    kind,
    label,
    name: pair ? "Pair " + label : kind + " " + total,
  };
}
function shoe(r: Rules, seen: number[]) {
  const decks = Number(r.decks) || 0;
  const c = [0, ...Array(9).fill(4 * (decks || 1)), 16 * (decks || 1)];
  if (decks) for (const v of seen) c[v]--;
  return c as number[];
}
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
const complement = (d: number) => (d === 1 ? 10 : d === 10 ? 1 : 0);
const peeked = (r: Rules, cards: number[]) =>
  r.hole === "Peek" && (r.surrender !== "Early" || cards.length > 2);
export function nextProb(r: Rules, cards: number[], d: number) {
  const c = shoe(r, [d, ...cards]),
    n = sum(c),
    ban = complement(d);
  // The hole card is hidden. After a successful peek it cannot be the complement.
  return c.map((x, v) =>
    r.decks !== "∞" && r.hole === "Peek" && ban
      ? (x * (1 - Number(v !== ban) / (n - c[ban]))) / (n - 1)
      : x / n,
  );
}
export type Spot = { cards: number[]; d: number; p: number; key: string };
export function spots(r: Rules) {
  const out: Spot[] = [];
  for (const d of ranks)
    for (let a = 1; a <= 10; a++)
      for (let b = a; b <= 10; b++) {
        const cards = [a, b],
          h = describe(cards);
        if (h.total === 21) continue;
        const c = shoe(r, []);
        let p = a === b ? 1 : 2;
        for (const v of [d, a, b]) {
          p *= c[v] / sum(c);
          if (r.decks !== "∞") c[v]--;
        }
        if (peeked(r, cards)) p *= 1 - c[complement(d)] / sum(c);
        out.push({ cards, d, p, key: h.name + " v " + face(d) });
      }
  const norm = sum(out.map((x) => x.p));
  for (const x of out) x.p /= norm;
  return out;
}
export function canDouble(r: Rules, t: number) {
  return r.double === "Any" || (t <= 11 && t >= (r.double === "9–11" ? 9 : 10));
}
export function legal(r: Rules, cards: number[]) {
  const { total, pair } = describe(cards);
  return actions.filter(
    (a) =>
      a === "Hit" ||
      a === "Stand" ||
      (cards.length === 2 &&
        (a === "Split"
          ? pair
          : a === "Double"
            ? canDouble(r, total)
            : r.surrender !== "None")),
  );
}
const powers = ranks.map((_, i) => 16 ** i).concat(16 ** 10);
// Work with a fresh shoe minus visible cards. Recursion marginalises the dealer's
// unknown card. All non-blackjack outcomes are conditional on no dealer natural.
function solve(
  r: Rules,
  cards: number[],
  d: number,
  cache: Map<number, number[]>,
) {
  const inf = r.decks === "∞",
    ban = complement(d),
    c = shoe(r, [d, ...cards]);
  let n = sum(c),
    code = inf ? 0 : cards.reduce((a, v) => a + powers[v], 0);
  const bj = () => c[ban] / n;
  const pre = !peeked(r, cards);
  const liability = r.hole === "ENHC";
  function take(v: number, k = 1) {
    if (!inf) {
      c[v] -= k;
      n -= k;
      code += powers[v] * k;
    }
  }
  function prob(v: number) {
    return !inf && ban
      ? (c[v] * (1 - Number(v !== ban) / (n - c[ban]))) / (n - 1)
      : c[v] / n;
  }

  function dealer() {
    const old = cache.get(code);
    if (old) return old;
    const dist = [0, 0, 0, 0, 0, 0];
    function step(low: number, ace: boolean, p: number, first = false) {
      const soft = ace && low <= 11,
        t = low + (soft ? 10 : 0);
      if (t >= 17 && !(t === 17 && soft && r.dealer === "H17")) {
        dist[t > 21 ? 5 : t - 17] += p;
        return;
      }
      const denom = first ? n - c[ban] : n;
      // From hard 16 every draw is terminal.
      if (low === 16) {
        let mass = 0;
        for (let i = 0; i < 5; i++) {
          const w = (p * c[1 + i]) / denom;
          dist[i] += w;
          mass += w;
        }
        dist[5] += p - mass;
        return;
      }
      for (let v = 1; v <= 10; v++)
        if (c[v] && !(first && v === ban)) {
          const q = (p * c[v]) / denom;
          if (low + v > 21) {
            dist[5] += q;
            continue;
          }
          if (!inf) {
            c[v]--;
            n--;
          }
          step(low + v, ace || v === 1, q);
          if (!inf) {
            c[v]++;
            n++;
          }
        }
    }
    step(d, d === 1, 1, true);
    cache.set(code, dist);
    return dist;
  }
  function stand(t: number) {
    if (t > 21) return -1;
    const dist = dealer();
    if (t < 17) return 2 * dist[5] - 1;
    let value = dist[5];
    for (let i = 0; i < 5; i++) value += Math.sign(t - 17 - i) * dist[i];
    return value;
  }
  const memo = new Map<number, number>();
  function play(low: number, ace: boolean): number {
    if (low > 21) return -1;
    const soft = ace && low <= 11,
      t = low + (soft ? 10 : 0);
    if (t >= 19 || (!soft && t >= 17)) return stand(t);
    const id = code * 64 + t + (soft ? 32 : 0);
    if (memo.has(id)) return memo.get(id)!;
    let h = 0;
    for (let v = 1; v <= 10; v++)
      if (c[v]) {
        const w = prob(v);
        take(v);
        h += w * play(low + v, ace || v === 1);
        take(v, -1);
      }
    const value = Math.max(h, stand(t));
    memo.set(id, value);
    return value;
  }
  function hitDouble(low: number, ace: boolean, dbl: boolean) {
    let h = 0,
      dd = 0;
    for (let v = 1; v <= 10; v++)
      if (c[v]) {
        const w = prob(v),
          l = low + v,
          a = ace || v === 1;
        take(v);
        h += w * play(l, a);
        if (dbl) dd += 2 * w * stand(l + (a && l <= 11 ? 10 : 0));
        take(v, -1);
      }
    return { h, dd };
  }
  // Split EV uses linearity of expectation. Account for extra exposed pair
  // ranks on resplits, integrating unrelated sibling hands independently.
  function split(v: number) {
    const one = v === 1 && r.aces === "One card";
    const cap = v === 1 && r.resplit === "No" ? 2 : Number(r.hands);
    const table = new Map<string, number>();
    function pending(left: number, count: number): number {
      if (!left) return 0;
      const id = left + "," + count;
      if (table.has(id)) return table.get(id)!;
      const rest = pending(left - 1, count);
      let ev = 0;
      for (let x = 1; x <= 10; x++)
        if (c[x]) {
          const p = liability ? c[x] / n : prob(x);
          take(x);
          const b = liability ? bj() : 0,
            l = x + v,
            a = x === 1 || v === 1,
            t = l + (a && l <= 11 ? 10 : 0);
          let val = (1 - b) * stand(t) - b;
          if (!one && t !== 21) {
            val = Math.max(val, (1 - b) * play(l, a) - b);
            if (r.das === "Yes" && canDouble(r, t))
              val = Math.max(val, (1 - b) * hitDouble(l, a, true).dd - 2 * b);
          }
          if (x === v && count < cap)
            ev += p * Math.max(val + rest, pending(left + 1, count + 1));
          else ev += p * (val + rest);
          take(x, -1);
        }
      table.set(id, ev);
      return ev;
    }
    return pending(2, 2);
  }
  const { total, pair } = describe(cards),
    b = pre ? bj() : 0;
  if (cards.length === 2 && total === 21)
    return { Stand: (1 - b) * (r.payout === "3:2" ? 1.5 : 1.2) } as Values;
  const dbl = cards.length === 2 && canDouble(r, total);
  const { h, dd } = hitDouble(sum(cards), cards.includes(1), dbl);
  const ev: Values = {
    Hit: (1 - b) * h - b,
    Stand: (1 - b) * stand(total) - b,
  };
  if (dbl) ev.Double = (1 - b) * dd - (liability ? 2 : 1) * b;
  if (pair)
    ev.Split = liability ? split(cards[0]) : (1 - b) * split(cards[0]) - b;
  if (cards.length === 2 && r.surrender !== "None")
    ev.Surrender = r.surrender === "Early" ? -0.5 : -0.5 * (1 + b);
  return ev;
}
export function engine(r: Rules) {
  const pool = spots(r),
    cache = new Map<string, Values>(),
    groups = new Map<string, Spot[]>();
  for (const s of pool) {
    const group = groups.get(s.key) ?? [];
    group.push(s);
    groups.set(s.key, group);
  }
  const dealerMemo = ranks.concat(0).map(() => new Map<number, number[]>());
  function exact(cards: number[], d: number) {
    const id =
      "@" +
      cards
        .slice()
        .sort((a, b) => a - b)
        .join(",") +
      "/" +
      d;
    if (!cache.has(id)) cache.set(id, solve(r, cards, d, dealerMemo[d]));
    return cache.get(id)!;
  }
  function chart(key: string) {
    if (cache.has(key)) return cache.get(key)!;
    const group = groups.get(key)!,
      out: Values = {},
      norm = sum(group.map((x) => x.p));
    for (const s of group) {
      const ev = exact(s.cards, s.d);
      for (const a of actions)
        if (ev[a] != null) out[a] = (out[a] || 0) + (s.p * ev[a]!) / norm;
    }
    cache.set(key, out);
    return out;
  }
  function evaluate(cards: number[], d: number) {
    const key = describe(cards).name + " v " + face(d);
    return r.strategy === "Basic" && cards.length === 2 && groups.has(key)
      ? chart(key)
      : exact(cards, d);
  }
  function seed(cards: number[], d: number, v: Values) {
    cache.set("@" + cards.join(",") + "/" + d, v);
  }
  return { pool, groups, evaluate, chart, exact, seed };
}
export type Engine = ReturnType<typeof engine>;
