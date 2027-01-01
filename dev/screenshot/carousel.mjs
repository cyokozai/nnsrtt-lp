// トップのスライドの動きと、見出しのレタリング、コンソールのエラー・404 を確かめる。
// 実行: docker compose --profile screenshot run --rm --build e2e
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://caddy";
const INTERVAL = 8000;
let failed = 0;

const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch();

// 開いて、コンソールのエラーと 400 以上の応答を集める
async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.on("requestfailed", (r) => errors.push(`failed ${r.url()}`));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.mouse.move(1, 1);
  return { context, page, errors };
}

const counter = (page) => page.locator("[data-carousel-counter]").innerText().catch(() => "(なし)");
const live = (page) => page.locator("[data-carousel-slides]").getAttribute("aria-live").catch(() => "(なし)");
const blur = (page) => page.evaluate(() => document.activeElement && document.activeElement.blur());

try {
  // 1. 自動送り・ボタン・キー・一時停止
  {
    const { context, page, errors } = await open();
    const region = page.locator("[data-carousel]");
    check("領域が carousel として名付けられている",
      (await region.getAttribute("aria-roledescription").catch(() => null)) === "carousel");
    const slideLabel = await page.locator("[data-carousel-slide]").first().getAttribute("aria-label").catch(() => null);
    check("1 枚目の名前が「5 枚中 1 枚目」で始まる", (slideLabel ?? "").startsWith("5 枚中 1 枚目"), String(slideLabel));
    check("最初は 1 / 5", (await counter(page)) === "1 / 5", await counter(page));
    check("自動送り中は aria-live=off", (await live(page)) === "off", String(await live(page)));

    await page.waitForTimeout(INTERVAL + 1200);
    check("8 秒待つと自動で 2 / 5 に進む", (await counter(page)) === "2 / 5", await counter(page));

    await page.locator("[data-carousel-next]").click();
    check("次へで 3 / 5", (await counter(page)) === "3 / 5", await counter(page));
    check("手で送ると aria-live=polite", (await live(page)) === "polite", String(await live(page)));
    await page.locator("[data-carousel-prev]").click();
    check("前へで 2 / 5", (await counter(page)) === "2 / 5", await counter(page));

    await page.locator("[data-carousel-dot]").nth(4).click();
    check("5 番目の印で 5 / 5", (await counter(page)) === "5 / 5", await counter(page));
    await page.locator("[data-carousel-next]").click();
    check("最後の次は 1 / 5 に戻る", (await counter(page)) === "1 / 5", await counter(page));

    await page.locator("[data-carousel-next]").focus();
    await page.keyboard.press("ArrowRight");
    check("右キーで 2 / 5", (await counter(page)) === "2 / 5", await counter(page));
    await page.keyboard.press("ArrowLeft");
    check("左キーで 1 / 5", (await counter(page)) === "1 / 5", await counter(page));
    await page.locator("[data-carousel-next]").press("Enter");
    check("次へに Enter で 2 / 5", (await counter(page)) === "2 / 5", await counter(page));
    await page.locator("[data-carousel-next]").press(" ");
    check("次へに Space で 3 / 5", (await counter(page)) === "3 / 5", await counter(page));

    // 一時停止: フォーカスとマウスを外してから 8 秒以上待つ
    const pause = page.locator("[data-carousel-toggle]");
    await pause.click();
    check("一時停止すると、ボタンの名前が「開始」に変わる", ((await pause.getAttribute("aria-label")) ?? "").includes("開始"), String(await pause.getAttribute("aria-label")));
    await blur(page);
    await page.mouse.move(1, 1);
    const before = await counter(page);
    await page.waitForTimeout(INTERVAL + 1200);
    check("一時停止中は 8 秒待っても進まない", (await counter(page)) === before, `${before} -> ${await counter(page)}`);

    // 再生に戻すと 8 秒で進む
    await pause.click();
    await blur(page);
    await page.mouse.move(1, 1);
    const resumed = await counter(page);
    await page.waitForTimeout(INTERVAL + 1200);
    check("再生に戻すと 8 秒で進む", (await counter(page)) !== resumed, `${resumed} -> ${await counter(page)}`);

    // マウスを乗せている間は進まない
    const box = await page.locator("[data-carousel-slides]").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const hovered = await counter(page);
    await page.waitForTimeout(INTERVAL + 1200);
    check("マウスを乗せている間は進まない", (await counter(page)) === hovered, `${hovered} -> ${await counter(page)}`);

    // 画面全体のエラー
    check("コンソールのエラー・400 以上の応答が無い", errors.length === 0, errors.join(" | "));
    await context.close();
  }

  // 2. reduced motion では自動で進まない
  {
    const { context, page, errors } = await open({ reducedMotion: "reduce" });
    await page.waitForTimeout(INTERVAL + 1200);
    check("reduce では 8 秒待っても 1 / 5 のまま", (await counter(page)) === "1 / 5", await counter(page));
    await page.locator("[data-carousel-next]").click();
    check("reduce でもボタンでは進む", (await counter(page)) === "2 / 5", await counter(page));
    check("reduce: エラー無し", errors.length === 0, errors.join(" | "));
    await context.close();
  }

  // 3. スワイプ（タッチ）
  {
    const { context, page } = await open({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const box = await page.locator("[data-carousel-slides]").boundingBox();
    const y = box.y + box.height / 2;
    const swipe = async (from, to) => {
      await page.dispatchEvent("[data-carousel-slides]", "pointerdown", { pointerType: "touch", clientX: from, clientY: y, isPrimary: true });
      await page.dispatchEvent("[data-carousel-slides]", "pointerup", { pointerType: "touch", clientX: to, clientY: y, isPrimary: true });
    };
    await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2);
    check("左へスワイプで 2 / 5", (await counter(page)) === "2 / 5", await counter(page));
    await swipe(box.x + box.width * 0.2, box.x + box.width * 0.8);
    check("右へスワイプで 1 / 5", (await counter(page)) === "1 / 5", await counter(page));
    await context.close();
  }

  // 4. JS が無くても 1 枚目が見えて、読める
  {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(base + "/", { waitUntil: "networkidle" });
    const firstVisible = await page.locator("[data-carousel-slide]").first().isVisible().catch(() => false);
    const visibleCount = await page.locator("[data-carousel-slide]:visible").count();
    check("JS なし: 1 枚目だけが見える", firstVisible && visibleCount === 1, `visible=${visibleCount}`);
    check("JS なし: お知らせの見出しが見える", await page.locator("#info-heading").isVisible());
    await context.close();
  }

  // 5. 見出しのレタリング（筆文字の画像を CSS の mask で見せ、h1 の文字は読み上げ用に残す）
  {
    const HEADING = "万里の鉄路、いざ敷かん。";
    for (const file of ["hero/heading-1200.webp", "hero/heading-1800.webp"]) {
      const r = await (await browser.newContext()).request.get(`${base}/${file}`);
      check(`レタリング: ${file} が 200 で読める`, r.status() === 200 && (r.headers()["content-type"] ?? "").includes("image/webp"),
        `${r.status()} ${r.headers()["content-type"]}`);
    }

    const inspect = (page) => page.evaluate(() => {
      const h1 = document.querySelector("#hero-heading");
      const text = h1.querySelector(".hero-title-text");
      const before = getComputedStyle(h1, "::before");
      const mask = before.maskImage || before.webkitMaskImage || "";
      const box = h1.getBoundingClientRect();
      const tbox = text ? text.getBoundingClientRect() : { width: 0, height: 0 };
      const ts = text ? getComputedStyle(text) : null;
      return {
        text: h1.textContent.trim(),
        lettering: mask.includes("heading-") && before.content !== "none",
        width: box.width, height: box.height, right: box.right,
        textWidth: tbox.width, textDisplay: ts?.display, textVisibility: ts?.visibility,
        scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
      };
    });

    for (const width of [375, 768, 1280]) {
      const { context, page, errors } = await open({ viewport: { width, height: 900 } });
      const s = await inspect(page);
      check(`レタリング ${width}: h1 の文字が残っている`, s.text === HEADING, s.text);
      check(`レタリング ${width}: 見出しとして名前が読める`,
        (await page.getByRole("heading", { level: 1, name: /^万里の鉄路、\s*いざ敷かん。$/ }).count()) === 1);
      check(`レタリング ${width}: 画像を見出しとして表示している`, s.lettering);
      check(`レタリング ${width}: 文字は display:none / visibility:hidden で隠していない`,
        s.textDisplay !== "none" && s.textVisibility !== "hidden", `${s.textDisplay} ${s.textVisibility}`);
      check(`レタリング ${width}: 縦横比 20:9 前後で高さがある`, s.height > 0 && Math.abs(s.width / s.height - 2.2) < 0.35,
        `${Math.round(s.width)}x${Math.round(s.height)}`);
      check(`レタリング ${width}: 画面からはみ出さない`, s.right <= width, `right=${Math.round(s.right)}`);
      check(`レタリング ${width}: 横スクロールが出ない`, s.scrollWidth <= s.innerWidth, `${s.scrollWidth} > ${s.innerWidth}`);
      if (width === 1280) check("レタリング 1280: 幅 480px 以上で主役の大きさ", s.width >= 480, `${Math.round(s.width)}`);
      check(`レタリング ${width}: エラー無し`, errors.length === 0, errors.join(" | "));
      await context.close();
    }

    // 実際に紺の字が描かれているか（h1 を撮って、公団紺に近い画素の割合を数える）。
    // 対照として ::before の色を透明にすると割合が落ちることも見て、ものさしが効いていることを確かめる
    {
      const { context, page } = await open({ viewport: { width: 1280, height: 900 } });
      const inkRatio = async () => {
        const png = (await page.locator("#hero-heading").screenshot()).toString("base64");
        return page.evaluate(async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const { data } = ctx.getImageData(0, 0, c.width, c.height);
          let ink = 0;
          for (let i = 0; i < data.length; i += 4) if (data[i] < 60 && data[i + 1] < 70 && data[i + 2] < 110) ink += 1;
          return ink / (data.length / 4);
        }, png);
      };
      const ratio = await inkRatio();
      check("レタリング: 見出しの枠に紺の字が描かれている（5% 以上）", ratio > 0.05, `${(ratio * 100).toFixed(1)}%`);
      await page.addStyleTag({ content: ".hero-title::before { background-color: transparent !important; }" });
      const control = await inkRatio();
      check("レタリング: 対照（色を透明に）では字が消える（1% 未満）", control < 0.01, `${(control * 100).toFixed(1)}%`);
      await context.close();
    }

    // JS なしでも見出しが見える（レタリングは CSS だけで出る）
    {
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await page.goto(base + "/", { waitUntil: "networkidle" });
      const s = await inspect(page);
      check("JS なし: 見出しが見える", (await page.locator("#hero-heading").isVisible()) && s.height > 0);
      check("JS なし: レタリングが出る", s.lettering);
      await context.close();
    }

    // 画像が読めないときは、今の書体の見出しが見える
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await page.route(/\/hero\/heading-\d+\.webp$/, (route) => route.abort());
      await page.goto(base + "/", { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      const s = await inspect(page);
      check("画像なし: レタリングを外す", !s.lettering);
      check("画像なし: 文字の見出しが見える", s.textWidth > 200 && (await page.locator("#hero-heading").isVisible()),
        `textWidth=${Math.round(s.textWidth)}`);
      await context.close();
    }
  }

  // 6. 2 枚目（駅）・3 枚目（線路）・4 枚目（トンネル）・5 枚目（測量）は仮の絵ではなく本物の写真。5 枚すべてが写真で、仮の絵は 0 枚
  {
    const { context, page } = await open();
    const slides = page.locator("[data-carousel-slide]");
    const photos = [
      { index: 1, n: 2, name: "駅" },
      { index: 2, n: 3, name: "線路" },
      { index: 3, n: 4, name: "トンネル" },
      { index: 4, n: 5, name: "測量" },
    ];
    for (const { index, n, name } of photos) {
      const slide = slides.nth(index);
      const label = (await slide.getAttribute("aria-label")) ?? "";
      check(`${n} 枚目の名前が「5 枚中 ${n} 枚目: ${name}」で始まる`, label.startsWith(`5 枚中 ${n} 枚目: ${name}`), label);
      check(`${n} 枚目は仮の絵（is-placeholder）でも「写真準備中」の札付きでもない`,
        (await slide.locator(".is-placeholder, .slide-badge").count()) === 0);
      const src = await slide.locator("img").first().getAttribute("src");
      const res = await page.request.get(new URL(src ?? "", base + "/").href);
      check(`${n} 枚目の画像が 200 で読める`, res.status() === 200 && (res.headers()["content-type"] ?? "").startsWith("image/"), `${src} ${res.status()}`);
      check(`${n} 枚目は <picture>（WebP と JPEG）`, (await slide.locator("picture source[type='image/webp']").count()) === 1);
      check(`${n} 枚目の画像は遅延読み込み`, (await slide.locator("img").first().getAttribute("loading")) === "lazy");
      const dot = await page.locator("[data-carousel-dot]").nth(index).getAttribute("aria-label");
      check(`${n} 番目の印の名前が「${n} 枚目: ${name}」で始まる`, (dot ?? "").startsWith(`${n} 枚目: ${name}`), String(dot));
    }
    const placeholders = await page.locator("[data-carousel-slide] .is-placeholder").count();
    check("仮の絵は 0 枚（5 枚すべてが写真）", placeholders === 0, String(placeholders));
    check("5 枚すべてが <picture>（WebP と JPEG）", (await page.locator("[data-carousel-slide] picture source[type='image/webp']").count()) === 5);
    check("「写真準備中」の札は 1 つも無い", (await page.locator(".slide-badge").count()) === 0);
    // 1 枚目は新しい橋の写真。高架は写っていないので、名前に「高架」を含めない
    const first = slides.nth(0);
    const firstLabel = (await first.getAttribute("aria-label")) ?? "";
    check("1 枚目の名前が「5 枚中 1 枚目: 鉄骨トラス橋と複線の線路」で始まる", firstLabel.startsWith("5 枚中 1 枚目: 鉄骨トラス橋と複線の線路"), firstLabel);
    const firstDot = await page.locator("[data-carousel-dot]").nth(0).getAttribute("aria-label");
    check("1 番目の印の名前が「1 枚目: 鉄骨トラス橋と複線の線路」", firstDot === "1 枚目: 鉄骨トラス橋と複線の線路", String(firstDot));
    check("1 枚目の題・名前・印に「高架」を含めない",
      !firstLabel.includes("高架") && !String(firstDot).includes("高架") && !(await first.locator(".slide-title").innerText()).includes("高架"));
    check("1 枚目は先読み（fetchpriority=high）で、遅延読み込みではない",
      (await first.locator("img").first().getAttribute("fetchpriority")) === "high" && (await first.locator("img").first().getAttribute("loading")) === null);
    await context.close();
  }

  // 7. お知らせと建設プロジェクトは、利用者から届いた正しい情報だけ
  {
    const REMAINING = [
      "芝鉄博之駅の駅舎", "新原駅の駅舎とホーム", "博新線 ゲイティ臨海公園 - 新原間の複線化",
      "野田追分駅の駅舎とホーム", "深見駅の駅舎とホーム", "遠新線の新駅設置", "遠新線の終点 遠藤駅設置",
      "深見駅から遠藤駅までの線路延伸", "駅装置および駅名標、表示案内の設置", "全線電化",
    ];
    const { context, page, errors } = await open();
    const notices = page.locator("#info .notice-list li");
    check("お知らせは 1 件", (await notices.count()) === 1, String(await notices.count()));
    const noticeTitle = await notices.first().locator(".notice-title").innerText().catch(() => "");
    check("お知らせの題に「博之」「淫夢中央」を含む", noticeTitle.includes("博之") && noticeTitle.includes("淫夢中央"), noticeTitle);
    const infoText = await page.locator("#info").innerText();
    check("お知らせに「○○トンネル」「公団だより」が無い", !infoText.includes("○○トンネル") && !infoText.includes("公団だより"));
    const items = await page.locator("#projects .remaining-list li").allInnerTexts();
    check("残る工事の一覧は 10 項目", items.length === 10, String(items.length));
    check("残る工事に「全線電化」「遠藤駅」を含む",
      items.some((t) => t.includes("全線電化")) && items.some((t) => t.includes("遠藤駅")));
    check("残る工事の 10 項目が原文のまま・原文の順", JSON.stringify(items.map((t) => t.trim())) === JSON.stringify(REMAINING), items.join(" | "));
    const projText = await page.locator("#projects").innerText();
    check("建設プロジェクトに作り物（○○・コンテナ基地・施工中・計画中）が無い",
      !/○○|コンテナ基地|施工中|計画中/.test(projText));
    check("建設プロジェクトに「完了」の札で線路接続が載る",
      (await page.locator("#projects .project[data-status='done']").innerText().catch(() => "")).includes("完了")
      && (await page.locator("#projects .project[data-status='done']").innerText().catch(() => "")).includes("淫夢中央"));
    const links = await page.locator(".slide-link").allInnerTexts();
    check("スライドのリンクに「施工中」「調査中」が残らない", !links.some((t) => /施工中|調査中/.test(t)), links.join(" | "));
    check("お知らせ・建設プロジェクト: エラー無し", errors.length === 0, errors.join(" | "));
    await context.close();
    for (const width of [375, 1280]) {
      const c = await open({ viewport: { width, height: 900 } });
      const s = await c.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      check(`お知らせ・建設プロジェクト ${width}: 横スクロールが出ない`, s.sw <= s.iw, `${s.sw} > ${s.iw}`);
      await c.context.close();
    }
  }
  // 8. 採用情報: 採用動画への外部リンク（属性だけ見る。YouTube へは通信しない）
  {
    const { context, page } = await open();
    await page.route(/youtube\.com/, (route) => route.abort());
    const video = page.locator("#recruit").getByRole("link", { name: /^採用動画を見る/ });
    check("採用情報に「採用動画を見る」で始まるリンクが 1 つ", (await video.count()) === 1, String(await video.count()));
    check("採用動画: href が指定の YouTube", (await video.getAttribute("href")) === "https://www.youtube.com/watch?v=dQw4w9WgXcQ", String(await video.getAttribute("href")));
    check("採用動画: target=_blank", (await video.getAttribute("target")) === "_blank");
    const rel = ((await video.getAttribute("rel")) ?? "").split(/\s+/);
    check("採用動画: rel に noopener と noreferrer", rel.includes("noopener") && rel.includes("noreferrer"), rel.join(" "));
    check("採用動画: 名前に「新しいタブ」を含む", ((await video.getAttribute("aria-label")) ?? (await video.innerText())).includes("新しいタブ")
      || (await video.evaluate((a) => a.textContent)).includes("新しいタブ"));
    check("採用動画: iframe の埋め込みは無い", (await page.locator("#recruit iframe").count()) === 0);
    check("採用動画: 主のボタン「採用について問い合わせる」が残る", (await page.locator("#recruit a.btn[href='#contact']").count()) === 1);
    await context.close();
    for (const width of [375, 768, 1280]) {
      const c = await open({ viewport: { width, height: 900 } });
      const s = await c.page.evaluate(() => {
        const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right }; };
        const links = [...document.querySelectorAll("#recruit .recruit-body a")].map(box);
        return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, links };
      });
      check(`採用動画 ${width}: 横スクロールが出ない`, s.sw <= s.iw, `${s.sw} > ${s.iw}`);
      check(`採用動画 ${width}: 2 つのボタンが画面内`, s.links.length === 2 && s.links.every((b) => b.l >= 0 && b.r <= s.iw), JSON.stringify(s.links));
      await c.context.close();
    }
  }
} catch (e) {
  console.log(`FAIL 例外: ${e.message}`);
  failed += 1;
}

await browser.close();
console.log(failed === 0 ? "結果: すべて PASS" : `結果: FAIL ${failed} 件`);
process.exit(failed === 0 ? 0 : 1);
