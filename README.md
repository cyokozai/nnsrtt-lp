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
