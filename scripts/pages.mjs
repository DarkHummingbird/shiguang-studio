import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
const site = "docs/app";
mkdirSync(site, { recursive: true });
const frames = await Promise.all(
  [0, 400, 800].map((top) =>
    sharp("apps/web/atlas.jpg")
      .extract({ left: 0, top, width: 400, height: 400 })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ),
);
execFileSync(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-s",
    "400x400",
    "-framerate",
    "1/2",
    "-i",
    "pipe:0",
    "-an",
    "-vf",
    "fps=15",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    site + "/scene.mp4",
  ],
  { input: Buffer.concat(frames) },
);
const aliases = [
  [/\/db\.mjs$/, "pages/store.mjs"],
  [
    /\/files\.mjs$|^node:(fs|path|child_process|timers\/promises)$/,
    "pages/platform.mjs",
  ],
  [/^sharp$|\/media\/render\.mjs$/, "pages/media.mjs"],
  [/^csv-parse\/sync$/, "node_modules/csv-parse/dist/esm/sync.js"],
];
const buildResult = await build({
  entryPoints: ["pages/client.mjs"],
  bundle: true,
  minify: true,
  metafile: true,
  format: "esm",
  target: "es2022",
  outfile: site + "/main.js",
  legalComments: "eof",
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.SG_RUN": '"preview"',
    "process.env.TEST_SPACE": "true",
    "process.argv": '["","pages"]',
  },
  inject: ["pages/buffer.mjs"],
  plugins: [
    {
      name: "browser-adapters",
      setup(b) {
        for (const [filter, path] of aliases)
          b.onResolve({ filter }, () => ({ path: resolve(path) }));
      },
    },
  ],
});
for (const [src, key] of [
  ["apps/web/style.css", "style.css"],
  ["apps/web/atlas.jpg", "atlas.jpg"],
  ["fixtures/voice.m4a", "voice.m4a"],
])
  copyFileSync(src, site + "/" + key);
const packages = new Set(
  Object.keys(buildResult.metafile.inputs)
    .filter((f) => f.includes("node_modules/"))
    .map((f) => f.split("node_modules/").at(-1).split("/")[0]),
);
writeFileSync(
  site + "/licenses.txt",
  [...packages]
    .sort()
    .map(
      (k) => k + "\n" + readFileSync("node_modules/" + k + "/LICENSE", "utf8"),
    )
    .join("\n\n"),
);
const version = createHash("sha256");
for (const f of ["main.js", "style.css", "main.css"])
  version.update(readFileSync(site + "/" + f));
const key = version.digest("hex").slice(0, 12);
writeFileSync(
  "docs/index.html",
  readFileSync("apps/web/index.html", "utf8")
    .replace(/(src|href)="\/([^"]+)"/g, '$1="./app/$2?v=' + key + '"')
    .replace(
      "<head>",
      '<head>\n    <meta name="referrer" content="no-referrer" />\n    <link rel="icon" href="data:," />',
    )
    .replace(
      '<div id="root"></div>',
      '<div id="root"><div class="empty">正在打开拾光工作台…</div></div>',
    ),
);
console.log("Pages ready", key);
