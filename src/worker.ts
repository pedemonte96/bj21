import { engine, best, type Rules } from "./engine";
import defaults from "./defaults.json";
import { ruleId } from "./engine";
self.onmessage = ({ data: r }: { data: Rules }) => {
  const e = engine(r);
  if (ruleId({ ...r, strategy: "Basic" }) === defaults.id) {
    e.pool.forEach((s, i) => e.seed(s.cards, s.d, defaults.values[i]));
  }
  const queue = [...e.groups.keys()];
  self.onmessage = ({ data: key }: { data: string }) => {
    const index = queue.indexOf(key);
    if (index > 0) queue.unshift(...queue.splice(index, 1));
  };
  function batch() {
    const start = performance.now(),
      rows = [];
    while (queue.length && performance.now() - start < 20) {
      const key = queue.shift()!,
        group = e.groups.get(key)!;
      const variants = group.map((s) => e.exact(s.cards, s.d));
      const ev = e.chart(key);
      rows.push({
        key,
        ev,
        variants,
        mixed: new Set(variants.map(best)).size > 1,
      });
    }
    self.postMessage(rows);
    if (queue.length) setTimeout(batch, 0);
  }
  batch();
};
