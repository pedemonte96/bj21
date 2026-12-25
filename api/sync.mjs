// Fixed private destination. No client-controlled repository, path or branch.
import { timingSafeEqual, createHmac } from "node:crypto";
const root = "https://api.github.com/repos/pedemonte96/bj21-data";
function equal(a, b) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export default async function sync(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const send = (status, body = {}) => res.status(status).json(body);
  const { BJ21_GITHUB_TOKEN: token, BJ21_SYNC_KEY: key } = process.env;
  if (!token || !key || key.length < 20) return send(503);
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json") ||
    req.headers["x-bj21"] !== "1"
  )
    return send(403);
  const { login, logout, month, changes, settings } = req.body || {};
  const expire = () =>
    res.setHeader(
      "Set-Cookie",
      "__Host-bj21=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
    );
  if (logout) {
    expire();
    return send(200);
  }
  const sign = (t) =>
    createHmac("sha256", key)
      .update("bj21/" + t)
      .digest("hex");
  if (typeof login === "string") {
    if (!equal(login, key)) return send(401);
    const t = Date.now() + 2592000000;
    res.setHeader(
      "Set-Cookie",
      "__Host-bj21=" +
        t +
        "." +
        sign(t) +
        "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000",
    );
  } else {
    const [, t, sig] =
      req.headers.cookie?.match(/(?:^|; )__Host-bj21=(\d+)\.([a-f0-9]+)/) || [];
    if (!t || Number(t) < Date.now() || !equal(sig, sign(t))) return send(401);
  }
  async function gh(path = "", body, missing = false) {
    const result = await fetch(root + path, {
      method: body ? "PUT" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
    });
    if (missing && result.status === 404) return null;
    if (!result.ok) throw Error("GitHub " + result.status);
    return result.json();
  }
  try {
    const repo = await gh();
    if (
      repo.private !== true ||
      repo.full_name !== "pedemonte96/bj21-data" ||
      repo.default_branch !== "main"
    )
      return send(403);
    if (month !== undefined) {
      if (
        typeof month !== "string" ||
        !/^20\d\d-(0[1-9]|1[0-2])$/.test(month) ||
        !Array.isArray(changes) ||
        changes.length > 500
      )
        return send(400);
      const file = "/contents/decisions/" + month + ".json";
      const current = await gh(file, null, true);
      const decode = async (blob) =>
        JSON.parse(
          Buffer.from(
            blob.content || (await gh("/git/blobs/" + blob.sha)).content,
            "base64",
          ).toString("utf8"),
        );
      const entries = current ? await decode(current) : [];
      if (!Array.isArray(entries)) throw Error("Invalid month");
      const ids = new Set(entries.map((e) => e.id)),
        n = entries.length;
      for (const e of changes) {
        if (
          typeof e.id !== "string" ||
          !Number.isFinite(e.time) ||
          new Date(e.time).toISOString().slice(0, 7) !== month
        )
          return send(400);
        if (!ids.has(e.id)) {
          entries.push(e);
          ids.add(e.id);
        }
      }
      if (entries.length !== n) {
        const content = Buffer.from(JSON.stringify(entries)).toString("base64");
        await gh(file, {
          message: "Sync " + month + " practice",
          content,
          sha: current?.sha,
        });
      }
      return send(200, { entries });
    }
    const tree = await gh("/git/trees/main?recursive=1");
    if (tree.truncated) throw Error("Incomplete file list");
    const months = tree.tree
      .filter((x) => /^decisions\/20\d\d-\d\d\.json$/.test(x.path))
      .map((x) => x.path.slice(10, 17));
    const f = await gh("/contents/settings.json", null, true);
    let config = f
      ? JSON.parse(Buffer.from(f.content, "base64").toString("utf8"))
      : null;
    if (
      settings &&
      Number.isFinite(settings.updated) &&
      (!config || settings.updated > config.updated)
    ) {
      await gh("/contents/settings.json", {
        message: "Update practice settings",
        content: Buffer.from(JSON.stringify(settings)).toString("base64"),
        sha: f?.sha,
      });
      config = settings;
    }
    return send(200, { months, settings: config });
  } catch {
    return send(502);
  }
}
