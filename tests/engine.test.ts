import { it, expect } from "vitest";
import { deal } from "../src/cards";
it("deals only remaining physical suits after a hit", () => {
  expect(deal([3], "1", ["3♠", "3♥", "3♦"])).toEqual(["3♣"]);
  expect(deal([3], "2", ["3♠", "3♥", "3♦", "3♠", "3♥", "3♦", "3♣"])).toEqual([
    "3♣",
  ]);
});
import {
  engine,
  barcelona,
  describe,
  best,
  spots,
  legal,
  nextProb,
  ruleId,
  type Rules,
} from "../src/engine";
import {
  distribution,
  stats,
  initial,
  merge,
  validate,
  draw,
  type Entry,
} from "../src/practice";
const us: Rules = { ...barcelona, hole: "Peek", double: "Any" };
it("counts multiple aces, pairs and soft conversions", () => {
  expect(describe([1, 1]).total).toBe(12);
  expect(describe([1, 1, 5]).soft).toBe(true);
  expect(describe([1, 1, 5, 10]).total).toBe(17);
  expect(legal(barcelona, [1, 7])).toEqual(["Hit", "Stand"]);
  expect(legal(us, [2, 3, 5])).toEqual(["Hit", "Stand"]);
});
it("matches published six-deck S17 examples conditional on a peek", () => {
  const e = engine(us);
  for (const [a, b, d, s, h, x] of [
    [10, 6, 5, -0.163133, -0.44882, -0.89764],
    [1, 2, 6, -0.147343, 0.162671, 0.187925],
    [9, 7, 10, -0.536809, -0.535392, -1.070784],
    [10, 6, 10, -0.540954, -0.534676, -1.069351],
  ]) {
    const v = e.exact([a, b], d);
    expect(v.Stand).toBeCloseTo(s, 5);
    expect(v.Hit).toBeCloseTo(h, 5);
    expect(v.Double).toBeCloseTo(x, 5);
  }
  expect(Math.abs(e.exact([8, 8], 10).Split! + 0.475385)).toBeLessThan(0.001);
});
it("reproduces infinite-deck S17 expected returns and changes with H17", () => {
  const r: Rules = { ...us, decks: "∞" };
  const v = engine(r).exact([10, 6], 10);
  expect(v.Stand).toBeCloseTo(-0.54043, 5);
  expect(v.Hit).toBeCloseTo(-0.539826, 5);
  expect(best(engine(r).exact([1, 8], 6))).toBe("Stand");
  expect(best(engine({ ...r, dealer: "H17" }).exact([1, 8], 6))).toBe("Double");
});
it("separates ENHC, original bets only and peek, including surrender timing", () => {
  const ev = (rules: Rules) => engine(rules).exact([6, 5], 10);
  expect(best(ev(barcelona))).toBe("Hit");
  expect(best(ev(us))).toBe("Double");
  const obo = ev({ ...us, hole: "OBO" });
  expect(best(obo)).toBe("Double");
  expect(obo.Double! - ev(barcelona).Double!).toBeCloseTo(24 / 309, 8);
  expect(
    engine({ ...barcelona, surrender: "Early" }).exact([10, 6], 1).Surrender,
  ).toBe(-0.5);
  expect(
    engine({ ...barcelona, surrender: "Late" }).exact([10, 6], 1).Surrender,
  ).toBeLessThan(-0.5);
  expect(engine({ ...us, payout: "6:5" }).exact([1, 10], 6).Stand).toBe(1.2);
});
it("keeps composition and basic strategy distinct", () => {
  const e = engine(barcelona);
  expect(e.evaluate([10, 6], 10)).toEqual(e.evaluate([9, 7], 10));
  expect(e.exact([10, 6], 10)).not.toEqual(e.exact([9, 7], 10));
  expect(best(e.exact([8, 8], 10))).toBe("Hit");
  expect(best(e.exact([8, 8], 6))).toBe("Split");
  expect(best(e.exact([1, 1], 1))).toBe("Hit");
  expect(best(e.exact([1, 1], 10))).toBe("Split");
});
it("gives each opening decision finite legal action values for Barcelona", () => {
  const e = engine(barcelona);
  expect(e.groups.size).toBe(330);
  // Fixed regression oracle, columns 2–10, A. Production never looks up these moves.
  const oracle: Record<string, string> = {};
  for (let n = 5; n <= 19; n++)
    oracle["Hard " + n] =
      n <= 8
        ? "HHHHHHHHHH"
        : n === 9
          ? "HDDDDHHHHH"
          : n === 10 || n === 11
            ? "DDDDDDDDHH"
            : n === 12
              ? "HHSSSHHHHH"
              : n <= 16
                ? "SSSSSHHHHH"
                : "SSSSSSSSSS";
  for (let n = 13; n <= 20; n++)
    oracle["Soft " + n] =
      n <= 17 ? "HHHHHHHHHH" : n === 18 ? "SSSSSSSHHH" : "SSSSSSSSSS";
  const pairs = [
    "PPPPPPPPPH",
    "PPPPPPHHHH",
    "PPPPPPHHHH",
    "HHHPPHHHHH",
    "DDDDDDDDHH",
    "PPPPPHHHHH",
    "PPPPPPHHHH",
    "PPPPPPPPHH",
    "PPPPPSPPSS",
    "SSSSSSSSSS",
  ];
  pairs.forEach((row, i) => {
    const v = i === 0 ? "A" : String(i + 1);
    oracle["Pair " + v + "," + v] = row;
  });
  for (const [name, row] of Object.entries(oracle)) {
    const moves = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "A"].map(
      (up) => {
        const action = best(e.chart(name + " v " + up));
        return action === "Split" ? "P" : action[0];
      },
    );
    expect(moves.join(""), name).toBe(row);
  }
  for (const { cards, d } of e.pool) {
    const v = e.evaluate(cards, d);
    expect(Object.keys(v).sort()).toEqual(legal(barcelona, cards).sort());
    expect(Object.values(v).every(Number.isFinite)).toBe(true);
  }
}, 60000);
it("normalizes natural, conditional and importance sampling probabilities", () => {
  for (const decks of ["1", "2", "4", "6", "8", "∞"] as const) {
    const r = { ...us, decks },
      pool = spots(r);
    expect(pool.reduce((a, b) => a + b.p, 0)).toBeCloseTo(1, 10);
    expect(nextProb(r, [4, 6], 10).reduce((a, b) => a + b, 0)).toBeCloseTo(
      1,
      12,
    );
    expect(distribution(pool, [], 0)).toEqual(pool.map((s) => s.p));
    expect(ruleId(r)).toContain(decks);
  }
});
it("prioritizes cost, retains natural coverage and reweights estimates", () => {
  const pool = spots(barcelona),
    a = pool[0],
    b = pool[1];
  const x: Entry = {
    ...a,
    time: Date.now(),
    ms: 1400,
    id: "1234-abcd",
    rules: barcelona,
    action: "Hit",
    optimal: "Stand",
    loss: 0.5,
    values: { Hit: -0.5, Stand: 0, Split: -1 },
    q: a.p * 2,
    mode: "Adaptive",
    version: "1.0",
  };
  const y: Entry = {
    ...x,
    ...b,
    id: "1234-defg",
    loss: 0,
    action: "Stand",
    q: b.p,
  };
  const q = distribution(pool, [x, y], 70);
  expect(q[0] / a.p).toBeGreaterThan(q[1] / b.p);
  expect(q.reduce((n, x) => n + x, 0)).toBeCloseTo(1, 10);
  expect(stats([x, y]).cost).toBeCloseTo(1 / 6);
  expect(stats([x, y]).natural).toBeCloseTo(2 / 3);
  expect(stats([x, y]).record).toEqual(1);
  expect(draw(pool, [x], "Drill", initial, x.key).key).toBe(x.key);
  expect(merge([x], [x, y])).toHaveLength(2);
  expect(validate({ settings: initial, entries: [x] }).entries).toHaveLength(1);
  expect(() =>
    validate({ settings: initial, entries: [{ ...x, loss: -1 }] }),
  ).toThrow();
});
