import { it, expect, vi, afterEach } from "vitest";
import sync from "../api/sync.mjs";
const key = "a-test-only-key-with-adequate-length";
function setup() {
  vi.stubEnv("BJ21_SYNC_KEY", key);
  vi.stubEnv("BJ21_GITHUB_TOKEN", "test-only");
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
async function run(body, cookie) {
  const result = {
    setHeader(k, v) {
      this[k] = v;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(obj) {
      this.body = obj;
    },
  };
  await sync(
    {
      method: "POST",
      headers: { "x-bj21": "1", "content-type": "application/json", cookie },
      body,
    },
    result,
  );
  return result;
}
it("defaults to offline without credentials and denies unauthenticated access", async () => {
  vi.stubEnv("BJ21_GITHUB_TOKEN", "");
  expect((await run({})).code).toBe(503);
  setup();
  expect((await run({})).code).toBe(401);
  expect((await run({ login: key + "x" })).code).toBe(401);
});
it("refuses to write to a public repo", async () => {
  setup();
  const spy = vi.fn(async () => Response.json({ private: false }));
  vi.stubGlobal("fetch", spy);
  expect((await run({ login: key })).code).toBe(403);
  expect(spy).toHaveBeenCalledOnce();
});
it("preserves remote rows, deduplicates retries and checks version on update", async () => {
  setup();
  const time = Date.UTC(2026, 11, 25),
    encoded = (x) => Buffer.from(JSON.stringify(x)).toString("base64");
  const writes = [];
  vi.stubGlobal("fetch", async (url, init) => {
    if (url.endsWith("/bj21-data"))
      return Response.json({
        full_name: "pedemonte96/bj21-data",
        private: true,
        default_branch: "main",
      });
    if (url.includes("trees/main"))
      return Response.json({ tree: [{ path: "decisions/2026-12.json" }] });
    if (url.endsWith("settings.json")) return new Response("", { status: 404 });
    if (init.method === "PUT") {
      writes.push(JSON.parse(init.body));
      return Response.json({});
    }
    return Response.json({
      sha: "existing",
      content: encoded([{ id: "first", time }]),
    });
  });
  const session = await run({ login: key });
  expect(session.body.months).toEqual(["2026-12"]);
  const cookie = session["Set-Cookie"];
  const result = await run(
    {
      month: "2026-12",
      changes: [
        { id: "first", time },
        { id: "second", time },
      ],
    },
    cookie,
  );
  expect(result.body.entries.map((x) => x.id)).toEqual(["first", "second"]);
  expect(writes[0].sha).toBe("existing");
  expect((await run({ month: "../main", changes: [] }, cookie)).code).toBe(400);
  expect(writes).toHaveLength(1);
});
