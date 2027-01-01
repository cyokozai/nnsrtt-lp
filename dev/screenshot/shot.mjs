// /srv（public/ の読み取り専用マウント）にある全 HTML を、3 つの幅で撮る。
import { chromium } from "playwright";
import { readdirSync } from "node:fs";

const base = process.env.BASE_URL ?? "http://web";
const widths = [375, 768, 1280];
const pages = readdirSync("/srv").filter((f) => f.endsWith(".html"));

const browser = await chromium.launch();
for (const file of pages) {
  const name = file.replace(/\.html$/, "");
  const path = file === "index.html" ? "/" : `/${file}`;
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const out = `/out/${name}-${width}.png`;
    await page.screenshot({ path: out, fullPage: true });
    console.log(out);
    await page.close();
  }
}
await browser.close();
