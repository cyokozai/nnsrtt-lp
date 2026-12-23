// スライドの画像を作る。コンテナの中の Chromium で縮めて書き出す（ホストに道具を入れない）。
// - /photos の写真（png / jpg）: 幅 1920 と 1280 の WebP、幅 1280 の JPEG（WebP が使えないブラウザ向け）
//   色や絵は変えない。大きさを変えるだけ
// - /placeholders の差し替え用の絵（svg）: 192×108 の PNG。ページでは拡大して角ばった絵として見せる
// 実行: docker compose --profile screenshot run --rm --build images
import { chromium } from "playwright";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "/out";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<!doctype html><body></body>");

const encode = (dataUrl, width, type, quality) =>
  page.evaluate(async ({ dataUrl, width, type, quality }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const w = Math.min(width, img.naturalWidth);
    const h = Math.round((img.naturalHeight * w) / img.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    return { url: canvas.toDataURL(type, quality), w, h };
  }, { dataUrl, width, type, quality });

const save = (name, dataUrl) => {
  const buf = Buffer.from(dataUrl.split(",")[1], "base64");
  writeFileSync(`${OUT}/${name}`, buf);
  console.log(`${name} ${Math.round(buf.length / 1024)}KB`);
};

for (const file of readdirSync("/photos").filter((f) => /\.(png|jpe?g)$/i.test(f))) {
  const base = file.replace(/\.[^.]+$/, "");
  const mime = /\.png$/i.test(file) ? "image/png" : "image/jpeg";
  const src = `data:${mime};base64,${readFileSync(`/photos/${file}`).toString("base64")}`;
  for (const width of [1920, 1280]) {
    const r = await encode(src, width, "image/webp", 0.82);
    save(`${base}-${width}.webp`, r.url);
    console.log(`  ${r.w}x${r.h}`);
  }
  save(`${base}-1280.jpg`, (await encode(src, 1280, "image/jpeg", 0.85)).url);
}

for (const file of readdirSync("/placeholders").filter((f) => f.endsWith(".svg"))) {
  const svg = readFileSync(`/placeholders/${file}`, "utf8")
    .replace('width="1600" height="900"', 'width="192" height="108"');
  await page.setContent(`<!doctype html><style>body{margin:0}svg{display:block}svg *{shape-rendering:crispEdges}</style>${svg}`);
  const buf = await page.locator("svg").screenshot({ type: "png" });
  const name = file.replace(/\.svg$/, ".png");
  writeFileSync(`${OUT}/${name}`, buf);
  console.log(`${name} ${Math.round(buf.length / 1024)}KB`);
}

await browser.close();
