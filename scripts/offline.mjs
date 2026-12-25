import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { Resvg } from "@resvg/resvg-js";
for (const [size, name] of [
  [180, "apple"],
  [192, "small"],
  [512, "large"],
]) {
  const icon = new Resvg(readFileSync("public/icon.svg"), {
    fitTo: { mode: "width", value: size },
  });
  writeFileSync("dist/" + name + ".png", icon.render().asPng());
}
const files = readdirSync("dist", { recursive: true }).filter(
  (x) => x !== "assets" && x !== "sw.js",
);
const hash = createHash("sha256");
for (const x of files) hash.update(readFileSync("dist/" + x));
writeFileSync(
  "dist/sw.js",
  `
const version='bj21-'+${JSON.stringify(hash.digest("hex").slice(0, 16))}
const assets=${JSON.stringify(["/", ...files.map((x) => "/" + x)])}
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bj21-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim())))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==location.origin||!assets.includes(url.pathname))return
 e.respondWith(caches.open(version).then(c=>c.match(url.pathname)).then(r=>r||fetch(e.request)))
})
`,
);
