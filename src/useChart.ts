import { useEffect, useMemo, useState } from "react";
import { engine, ruleId, type Rules, type Values } from "./engine";
export type Cell = {
  key: string;
  ev: Values;
  mixed: boolean;
  variants: Values[];
};
export type Chart = ReturnType<typeof useChart>;
export function useChart(r: Rules) {
  const id = ruleId(r);
  const e = useMemo(() => engine(r), [id]);
  const [rows, setRows] = useState<Map<string, Cell>>(new Map());
  const [worker, setWorker] = useState<Worker>();
  useEffect(() => {
    setRows(new Map());
    const w = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    w.onmessage = ({ data }: { data: Cell[] }) =>
      setRows((prev) => {
        const copy = new Map(prev);
        for (const row of data) copy.set(row.key, row);
        return copy;
      });
    w.postMessage(r);
    setWorker(w);
    return () => w.terminate();
  }, [id]);
  function evaluate(cards: number[], d: number, key: string) {
    if (cards.length > 2) return e.exact(cards, d);
    const row = rows.get(key);
    if (!row) return;
    if (r.strategy === "Basic") return row.ev;
    return row.variants[
      e.groups.get(key)!.findIndex((s) => s.cards.join() === cards.join())
    ];
  }
  return { rows, worker, e, evaluate, r };
}
