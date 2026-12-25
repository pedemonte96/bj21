import { writeFileSync } from "node:fs";
import { engine, barcelona, ruleId } from "../src/engine.ts";
const e = engine(barcelona);
const values = e.pool.map(({ cards, d }) => e.exact(cards, d));
writeFileSync(
  "src/defaults.json",
  JSON.stringify({ id: ruleId(barcelona), values }),
);
