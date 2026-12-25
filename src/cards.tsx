import { face } from "./engine";
export const suits = ["♠", "♥", "♣", "♦"];
const xs = [32, 68],
  ys = [22, 41, 59, 78];
function pips(n: number) {
  if (n <= 3)
    return (n === 1 ? [50] : n === 2 ? [22, 78] : [22, 50, 78]).map((y) => [
      50,
      y,
    ]);
  const rows = n <= 5 ? [22, 78] : n <= 8 ? [22, 50, 78] : ys;
  const center =
    n === 7
      ? [36]
      : n === 8
        ? [36, 64]
        : n === 10
          ? [31, 69]
          : n % 2
            ? [50]
            : [];
  return [
    ...xs.flatMap((x) => rows.map((y) => [x, y])),
    ...center.map((y) => [50, y]),
  ];
}
export function deal(
  values: number[],
  decks: string,
  exposed: string[] = [],
): string[] {
  const used = new Map<number, string[]>();
  return values.map((v) => {
    const pool =
      used.get(v) ??
      (v === 10 ? ["10", "J", "Q", "K"] : [face(v)])
        .flatMap((f) => suits.map((s) => f + s))
        .flatMap((c) => Array(Number(decks) || 1).fill(c));
    if (decks !== "∞" && !used.has(v))
      for (const id of exposed) {
        const index = pool.indexOf(id);
        if (index !== -1) pool.splice(index, 1);
      }
    used.set(v, pool);
    const i = Math.floor(Math.random() * pool.length);
    return decks === "∞" ? pool[i] : pool.splice(i, 1)[0];
  });
}
export function Card({ id }: { id?: string }) {
  if (!id)
    return (
      <div aria-label="Face down" className="card back">
        <div>
          <span>♠</span>
        </div>
      </div>
    );
  const suit = id.slice(-1),
    rank = id.slice(0, -1),
    n = Number(rank) || 1;
  const corner = (
    <span className="corner">
      {rank}
      <i>{suit}</i>
    </span>
  );
  return (
    <div
      className={"card " + ("♥♦".includes(suit) ? "red" : "")}
      aria-label={id}
    >
      {corner}
      {pips(n).map(([x, y]) => (
        <i
          key={x + "-" + y}
          className={"pip " + (n === 1 ? "huge" : "")}
          style={{
            left: x + "%",
            top: y + "%",
            transform:
              "translate(-50%,-50%) rotate(" + (y > 50 ? 180 : 0) + "deg)",
          }}
        >
          {suit}
        </i>
      ))}
      {["J", "Q", "K"].includes(rank) && <span className="court"></span>}
      {corner}
    </div>
  );
}
