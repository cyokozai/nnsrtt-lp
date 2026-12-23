// トップのスライドの動きと、コンソールのエラー・404 を確かめる。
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
} catch (e) {
  console.log(`FAIL 例外: ${e.message}`);
  failed += 1;
}

await browser.close();
console.log(failed === 0 ? "結果: すべて PASS" : `結果: FAIL ${failed} 件`);
process.exit(failed === 0 ? 0 : 1);
