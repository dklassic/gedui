// Run with "npm run icons" after editing mark.svg. The offline build uses the exported files.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const assets = new URL("../crates/exam-web/static/", import.meta.url);
const svg = await readFile(new URL("mark.svg", assets), "utf8");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${svg}`);
  for (const size of [192, 512, 180, "maskable-512"]) {
    const maskable = size === "maskable-512";
    const width = maskable ? 512 : size;
    await page.setViewportSize({ width, height: width });
    // The OS clips these two icons. Extend the background to the edge and
    // keep the Android artwork inside the central 80% safe circle.
    await page.evaluate(
      ({ opaque, maskable }) => {
        const mark = document.querySelector("svg");
        document.body.style.background = opaque ? mark.querySelector("rect").getAttribute("fill") : "";
        mark.style.transform = maskable ? "scale(.8)" : "";
      },
      { opaque: size === 180 || maskable, maskable },
    );
    await page.screenshot({
      path: fileURLToPath(new URL(`icon-${size}.png`, assets)),
      omitBackground: true,
    });
  }
} finally {
  await browser.close();
}
