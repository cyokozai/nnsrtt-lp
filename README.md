# nnsrtt-lp

静的サイト。`public/` をそのまま配信する（ビルド工程なし）。本番は Cloudflare Workers（`wrangler.toml`、`src/worker.js`）。

## 開発環境（Docker + Caddy）

ホストには何も入れず、コンテナで動かす。

```sh
docker compose up -d      # http://localhost:8080 で配信
docker compose logs -f caddy
docker compose down       # 停止
```

- Web サーバは Caddy（`Caddyfile`）。`public/` を読み取り専用でマウントしているので、ファイルを保存すればそのまま反映される
- `src/worker.js` と同じセキュリティヘッダーを付けている
- 開発中は `Cache-Control: no-store` を付け、古い CSS が残らないようにしている

## スクリーンショット

幅 375 / 768 / 1280 で `public/` の全ページを撮り、`screenshots/`（git 管理外）に出す。

```sh
docker compose --profile screenshot run --rm --build screenshot
```

Playwright（`mcr.microsoft.com/playwright:v1.66.1-noble`）を使う。撮影用コンテナは `docker compose up` では起動しない。

## スライドの動きの確認

トップのスライド（自動送り・ボタン・キー・スワイプ・一時停止・reduced motion・JS なし）と見出しのレタリング、コンソールのエラー・404 を確かめる。

```sh
docker compose up -d
docker compose --profile screenshot run --rm --build e2e   # dev/screenshot/carousel.mjs
```

## トップのスライドの写真

スライドの一覧は `public/index.html` の `data-carousel-slides` の中にある（1 枚 = 1 つの `data-carousel-slide`）。写真を足す・差し替える手順:

1. 元の写真を `dev/photos/` に置く（png か jpg。git 管理外）。例: `dev/photos/truss-bridge.png`（Minecraft の画面写真、1920×1009）
2. 軽い版を作る。`public/slides/` に、幅 1920 と 1280 の WebP、幅 1280 の JPEG ができる。大きさを変えるだけで、色や絵は変えない

   ```sh
   docker compose --profile screenshot run --rm --build images   # dev/screenshot/images.mjs
   ```

3. `index.html` のスライドを書き換える。1 枚目の書き方をまねる
   - `<source>` の `srcset` に WebP の 2 つ、`<img>` の `src` に JPEG を書く。`width` と `height` は JPEG の実寸（例: 1280 と 673）
   - 1 枚目だけ `fetchpriority="high"`、2 枚目以降は `loading="lazy"`
   - `alt` には写っているものを書く（例: 「鉄骨のトラス橋の上を、複線の線路が奥へまっすぐ延びている、Minecraft の画面写真」）。写っていない路線名や時期は書かない
   - 見出し（`slide-title`）・1 行の説明・関連する節へのリンクを付ける
   - 差し替え用の絵だった枚なら、`is-placeholder` と「写真準備中」の札（`slide-badge`）を消す
4. 枚数を変えたら、各スライドの `aria-label`（「5 枚中 2 枚目: …」）と、下の印のボタンの数・名前もそろえる

推奨: 横長で縦横比 2:1 前後（約 1.9:1 の画面写真でよい）、幅 1920px 以上。広い画面では 2:1、幅 600px 未満では 4:3 で切り抜く（中央より少し右を残す）。写真の上に文字は重ねない（説明は写真の下に出す）。

今ある写真は 1 枚目（`truss-bridge`: 鉄骨トラス橋と複線の線路）、2 枚目（`elevated-station`: 鉄骨で支えた高架駅）、3 枚目（`straight-track`: 石積みにはさまれた高架の線路）、4 枚目（`tunnel-portal`: 石で巻いた坑口から複線の線路が延びるトンネル）。5 枚目（`field-survey`: 木の足場から草原を見渡す測量の場面）。5 枚すべてが写真になり、差し替え用の絵は今は無い。元の写真は `dev/photos/<名前>.png` で、出力名は `public/slides/<名前>-1920.webp` などになる（差し替え用の絵の PNG と名前がぶつからないようにする）。

写真がまだ無い枚には、差し替え用の絵を使える。`dev/placeholders/*.svg`（今は空）が元で、同じ `images` のコマンドで 192×108 の PNG にし、ページでは拡大して角ばった絵として見せている。

## 見出しのレタリング

トップの見出し「万里の鉄路、いざ敷かん。」は、筆文字の画像（`public/hero/heading-1200.webp`、`heading-1800.webp`）で見せている。この画像は、手で置いた骨組みをブラウザの canvas で筆の跡として描いたもの。作るためのスクリプトはこのリポジトリに入れていない（フォントの字形は使っていない）。

- 画像は透明度だけを使う。CSS の `mask-image` で字の形に切り抜き、色は `style.css` の `background-color`（公団紺）で付ける
- `h1` の文字は読み上げと検索のために残してある。画像が読めないときは、この文字の見出しが見える
- 差し替えるときは、字の外が透明な PNG を `dev/lettering/heading.png` に置き（git 管理外）、上の `images` のコマンドを実行する。縦横比が変わったら、`style.css` の `aspect-ratio`（今は 1800 / 810）も合わせる
