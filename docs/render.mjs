// Render docs/demo.html into frames, then join them into demo.gif and demo.mp4 with ffmpeg.
// Needs Playwright's Chromium and ffmpeg on the PATH.
//
//   node docs/render.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ?? "playwright");

const docs = dirname(fileURLToPath(import.meta.url));
const frames = mkdtempSync(join(tmpdir(), "demo-frames-"));
const FPS = 10;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1040, height: 900 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(join(docs, "demo.html")).href);
const duration = await page.evaluate(() => window.DURATION);
const shot = page.locator("#shot");
const total = Math.ceil(duration * FPS);
for (let i = 0; i < total; i += 1) {
  await page.evaluate((t) => window.render(t), i / FPS);
  await shot.screenshot({ path: join(frames, `f${String(i).padStart(4, "0")}.png`) });
}
await browser.close();

const input = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "f%04d.png")];
execFileSync("ffmpeg", [...input, "-vf", "split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none", join(docs, "demo.gif")]);
execFileSync("ffmpeg", [...input, "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", join(docs, "demo.mp4")]);
rmSync(frames, { recursive: true });
console.log(`${total} frames, ${duration.toFixed(1)}s`);
