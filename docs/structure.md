# ディレクトリ構成

```
captchlm/
├─ package.json, pnpm-workspace.yaml
├─ docs/                  設計書（入口は PLAN.md）。課題ごとの仕様は challenges/
├─ .github/workflows/     web のビルド成果物を Pages へデプロイ
├─ shared/src/            Worker とフロントの共通コード（contract.ts に共通 API の型）
├─ worker/
│  ├─ AGENTS.md           create-hono が生成したエージェント向けの説明（cf CLI の使い方など）
│  ├─ cloudflare.config.ts  Worker の設定、バインディング、Durable Object の宣言
│  ├─ vite.config.ts      dev サーバーのポート（8787）
│  └─ src/
│     ├─ index.ts         Hono アプリ、共通 API のルート、CORS、Durable Object クラスの export
│     ├─ do/              1問単位の状態を管理する Durable Object と課題のレジストリ
│     ├─ challenges/      課題ごとの発行・操作・判定（1課題1ファイル）
│     └─ generated/       方式Aの答え表（tools/ が出力）
├─ web/
│  ├─ index.html          Vue アプリのマウント先
│  ├─ vite.config.ts      `/api` のプロキシ
│  ├─ public/gen/         方式Aの画像（tools/ が出力）
│  └─ src/
│     ├─ main.ts          Vue アプリの起動
│     ├─ App.vue          全体のスタイルとページの表示枠
│     ├─ router.ts        ページの切り替え
│     ├─ results.ts       今回のプレイの合否
│     ├─ pages/           出題ページ（3問の進行）と結果ページ
│     ├─ api/             共通 API クライアント
│     └─ challenges/      課題ごとの Vue コンポーネント（描画、入力、操作ログの記録）
├─ tools/                 方式Aの事前生成スクリプト
└─ attacks/               自作の攻撃スクリプト（差分、オプティカルフローなど）で耐性を測る
```

tools/ と attacks/ は Python など別の言語で書いてもよい。その場合は pnpm workspace に含めない。

Pages の公開元は「Deploy from a branch」にせず、GitHub Actions で web のビルド成果物（`web/dist`）だけをデプロイする。ブランチのルートを公開元にすると、`worker/src/generated/` も公開対象に入り得る。

## Worker とフロントで共通にするもの・分けるもの

shared/ のコードはフロントのバンドルにも入る。そのため、shared/ にはクライアントに見えて困らないものだけを置く。

| 置き場所 | 内容 |
|---|---|
| shared/ | 共通 API の型、課題別の描画データ・操作・操作結果・回答の型、課題 ID の一覧、定数（1問で操作を送れる回数、人間らしさの境目など）、公開データだけを入力にとる計算（釣りの値の更新式など、フロントでの表示と Worker での操作ログの再生の両方で使うもの） |
| worker/ のみ | Durable Object に保持する問題状態、シードからの問題生成、答え合わせと人間らしさの判定、方式Bの物理演算と可視判定、方式Aの答え表 |
| web/ のみ | 共通 API クライアント、3問の進行、合格表示、描画、入力の受け付け、操作ログの記録、UI、`prefers-reduced-motion` への対応 |
| tools/ のみ | 方式Aの画像と答え表の生成 |
