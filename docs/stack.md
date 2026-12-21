# 技術スタック

- TypeScript（pnpm workspace）
- API：Hono on Cloudflare Workers（無料枠）。create-hono の `cloudflare-workers` テンプレートで作成
- Worker の設定とデプロイ：wrangler ではなく `cf` CLI（ベータ版）を使う。Worker の設定とバインディングは `cloudflare.config.ts` に書き、ビルドは Vite（`@cloudflare/vite-plugin`）で行う。使い方は `worker/AGENTS.md` に従う
- Durable Objects（無料枠。SQLite バックエンド）：1問単位の問題状態、期限、試行回数、合格済み状態の管理。`cloudflare.config.ts` の `exports` に `exports.durableObject({ storage: 'sqlite' })` で宣言し、Hono からは `c.executionCtx.exports` 経由で呼ぶ
- フロント：Vue 3（SFC）。TypeScript で書き、Vite でビルドして GitHub Pages（`https://coiluck.moe/CAPTCHLM/`。アカウントの独自ドメイン）で配信する。型チェックは `vue-tsc`。課題の描画には各コンポーネントの中で canvas を使う
- デプロイ：フロントは GitHub Actions（`.github/workflows/pages.yml`）で main への push 時に Pages へ、Worker は手元から `pnpm --filter worker run deploy` で

ローカル開発では、`pnpm dev:worker` と `pnpm dev:web` を別々に起動する。Worker の dev サーバーはポート 8787 に固定している（`worker/vite.config.ts` の `strictPort`）。web の dev サーバーは `/api` を `http://localhost:8787` へプロキシする。本番の API の URL は、ビルド時に `VITE_API_BASE_URL` で渡す（未設定なら `/api`。本番の値は `pages.yml` に書く）。

フロントと API はオリジンが別になるので、Worker で CORS を設定し、フロントのドメインだけを許可する。
API は `workers.dev` のサブドメインで公開する（Worker 名は `captchlm`）。フロントのドメインを変えるときは、`worker/src/index.ts` の CORS の `origin` も変える。

無料枠の制約：Workers は1日10万リクエスト、1リクエストあたり CPU 10ms。Durable Objects も1日10万リクエスト。Worker で画像生成や3D描画はしない。
方式Bは操作のたびにリクエストが発生するので、1問あたりのリクエスト上限から1日に出せる問題数を見積もっておく（例：懐中電灯が1問200リクエストなら1日500問）。
