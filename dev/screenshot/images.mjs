// スライドの画像を作る。コンテナの中の Chromium で縮めて書き出す（ホストに道具を入れない）。
// - /photos の写真（png / jpg）: 幅 1920 と 1280 の WebP、幅 1280 の JPEG（WebP が使えないブラウザ向け）
//   色や絵は変えない。大きさを変えるだけ
// - /placeholders の差し替え用の絵（svg）: 192×108 の PNG。ページでは拡大して角ばった絵として見せる
// - /lettering の見出しのレタリング（透過 png）: 余白を切り詰め、幅 1800 と 1200 の WebP（透過付き）。
//   ページでは CSS の mask に使うので、透明度だけが効く。色は CSS の background-color で決める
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

// レタリング: 字の外接矩形で切り詰め（余白 2%）、透明度だけを残して白で塗る（色は CSS で付ける）
for (const file of readdirSync("/lettering").filter((f) => f.endsWith(".png"))) {
  const base = file.replace(/\.png$/, "");
  const src = `data:image/png;base64,${readFileSync(`/lettering/${file}`).toString("base64")}`;
  for (const width of [1800, 1200]) {
    const r = await page.evaluate(async ({ src, width }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c0 = document.createElement("canvas");
      c0.width = img.naturalWidth;
      c0.height = img.naturalHeight;
      const x0 = c0.getContext("2d");
      x0.drawImage(img, 0, 0);
      const { data } = x0.getImageData(0, 0, c0.width, c0.height);
      let minX = c0.width, minY = c0.height, maxX = 0, maxY = 0;
      for (let y = 0; y < c0.height; y++) for (let x = 0; x < c0.width; x++) {
        if (data[(y * c0.width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      const pad = Math.round(c0.width * 0.02);
      minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
      maxX = Math.min(c0.width - 1, maxX + pad); maxY = Math.min(c0.height - 1, maxY + pad);
      const cw = maxX - minX + 1, ch = maxY - minY + 1;
      const w = Math.min(width, cw), h = Math.round((ch * w) / cw);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(c0, minX, minY, cw, ch, 0, 0, w, h);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
      return { url: c.toDataURL("image/webp", 0.8), w, h };
    }, { src, width });
    save(`../hero/${base}-${width}.webp`, r.url);
    console.log(`  ${r.w}x${r.h}`);
  }
}

await browser.close();
