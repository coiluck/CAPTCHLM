# CAPTCHLM

LLM（特にスクショを見て操作するエージェント）には解きにくく、人間には簡単な CAPTCHA を10種類作る。
「絶対に解けない」ではなく「人間よりずっと手間がかかる」ことを目指す。

## ドキュメント

| ファイル | 内容 |
|---|---|
| [stack.md](stack.md) | 技術スタック、開発サーバー、無料枠の制約 |
| [flow.md](flow.md) | 3問の進行、公開するデータ、共通 API、3つの方式 |
| [humanness.md](humanness.md) | 人間らしさの指標と採点 |
| [structure.md](structure.md) | ディレクトリ構成、shared / worker / web の分担 |
| `challenges/` | 課題ごとの仕様、判定、未解決の点 |

課題の仕様を変えたら `challenges/` のそのページを、複数の課題に関わる仕組みを変えたら上の表のファイルを更新する。

## 実装する10個

| | 課題 | 方式 | 状態 |
|---|---|---|---|
| 1 | [動くドット](challenges/moving-dots.md) | C | 実装済み |
| 2 | [点群アナモルフォーシス](challenges/anamorphosis.md) | C | 実装済み |
| 3 | [線たどり](challenges/tracing.md) | C | 実装済み |
| 4 | [展開図](challenges/net.md) | C | 実装済み |
| 5 | [影のマッチング](challenges/shadow.md) | A | 未着手 |
| 6 | [マウス追跡](challenges/pursuit.md) | C | 実装済み |
| 7 | [暗闇と懐中電灯](challenges/flashlight.md) | B | 実装済み |
| 8 | [音ゲー](challenges/rhythm.md) | C | 未着手 |
| 9 | [釣り](challenges/fishing.md) | C | 実装済み |
| 10 | [重さ当て](challenges/weight.md) | B | 実装済み |

## やることリスト

- [x] pnpm workspace で worker / web を作る（Hono + cf CLI、Vite、TypeScript）
- [x] shared/ を作る
- [x] API のドメインを決め、CORS を設定する
- [x] GitHub Actions で web を Pages にデプロイする
- [x] Durable Object で1問単位の状態、期限、試行回数、合格済み状態を管理する
- [x] 出題・回答の共通 API、課題レジストリ、共有の型を作る
- [x] 操作の共通 API（方式B）を作る
- [x] 共通 API クライアントを作る
- [x] 3問の進行と結果ページへの遷移を作る
- [x] 実装済みの課題で、操作の人間らしさを測る
- [x] 結果ページの中身を作る
- [ ] 課題を1つずつ実装（状態は上の表）
- [ ] 方式Aの事前生成スクリプト（tools/）
- [ ] 攻撃スクリプトを書いて耐性を測る（attacks/）
- [ ] アクセシビリティ：`prefers-reduced-motion` 対応、動きや音を使えない人向けの代替課題
