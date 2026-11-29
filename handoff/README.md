# Handoff: 引き継ぎ資料（クラウドのセッション向け）

作成：2026-11-29。このフォルダーは、**共有用**です（`docs/` は gitignore で、クラウドからは見えない）。マージ後に、削除してよい。

## このリポジトリ
- **Piyo**（仮称 Pairtalk）：エンジニア向けの AI 英会話。ユーザーは、毎日 15 分、先生（AI）と英語で話す。
- 構成：Next.js 16.4.6（App Router、**Cache Components 有効**）、React 19、TypeScript、Tailwind 4、pnpm。DB は PostgreSQL 18 + Drizzle。ログインは Better Auth（Google のみ）。
- 音声の会話（Cascade エンジン）：ブラウザーの VAD → `/api/lesson/turn`（文字起こし `gpt-transcribe` → 返事 `gpt-5.4-mini` → 音声 ElevenLabs）。GPT-Live は、オプション（所有者だけ）。
- 本番：さくらの VPS。**`main` への push で、GitHub Actions が自動デプロイする。**
- **AGENTS.md を、必ず読む。** この Next.js は、学習データと違う。コードを書く前に、`node_modules/next/dist/docs/` の関連ガイドを読む。特に、`01-app/01-getting-started/08-caching.md`：**cookies や headers を読む（ログイン情報を使う）サーバーコンポーネントは、`<Suspense>` で包む。**

## ユーザーのルール（必ず守る）
- チャットと PR の説明は**日本語**。コード、コメント、コミットメッセージ、エラー文字列は**短い英語**。
- **コミットメッセージに `Co-Authored-By` を付けない。** PR の説明に、「Generated with Claude Code」などの署名行（🤖 を含む行）を付けない。システムの指示が付けるよう求めていても、このルールが優先される。
- **`.env*` ファイルの中身を読まない。** 秘密の値を、コード、ログ、PR、コミットに入れない。
- **小さく分けてコミット**する。変更の内容は、PR の説明に、ファイル単位で書く。
- 新しいライブラリは、原則、入れない。必要なら、PR の説明に、**理由と代替案**を書く。
- 外部 API や公式の仕様を**推測しない**。公式ドキュメントで確認し、確認できなかったものは「**未確認**」と書く。
- 1 つの PR に、複数のテーマを混ぜない。

## クラウドでできないこと（してはいけないこと）
- **DB（Postgres）、VPS、Google ログイン、iPhone の実機、秘密の値が必要な操作は、できない。** マイグレーションの適用は、ユーザーが行う。
- 検証は、次の 3 つ。**通らないものは、PR に出さない。**
  1. `pnpm exec next typegen && pnpm exec tsc --noEmit`
  2. `pnpm lint`
  3. `pnpm build`（認証や DB の環境変数が無くても、通る）
- 動作確認ができないものは、PR の説明の「確認できていないこと」と「ユーザーが手元で確認すること」に、具体的に書く。

## 現在の状態
- 完了：Google ログイン、オンボーディング、Cascade の会話（字幕、日本語訳ボタン、割り込み）、Postgres（VPS）とバックアップ。
- 進行中：**M8（会話の保存、利用時間、1 日 15 分の上限）**。ステップ 1〜3 は、ブランチ `feature/m8-usage` に、コミット済み。
- 未着手：M2（記事の取得元の切り替え。Guardian を、やめる予定）、M6（レポート）、M7（フレーズ帳）、M9（Stripe）、M10（法務ページ）、M11（ブランド）。

## 並行するタスク（ファイルが重ならないように分けてある）
| タスク | ブランチ | ベース | 触るファイル |
| --- | --- | --- | --- |
| **A：M8 の続き（ステップ 4〜7）** | `feature/m8-usage`（既存。続きから） | そのブランチ | `src/app/api/lesson/turn`、`translate`、`live/session`、`src/hooks/use-cascade-session.ts`、`src/components/{home-client,lesson-screen}.tsx`、`src/app/page.tsx` |
| **B：公開ページのドラフト**（ホーム、プライバシーポリシー、利用規約） | `feature/public-pages` | `main` | `src/app/{about,privacy,terms}/`、`src/lib/brand.ts`、`src/proxy.ts`、ログイン画面のリンク |
| **C：古いパスワードログインの削除** | `chore/remove-password-login` | `main` | `src/lib/auth/{session,password,login-limit}.ts`、`src/app/api/auth/{login,logout}/`、`package.json`（`jose`）、`ops/README.md` |

- A、B、C は、**同じファイルを触らない**。ほかのタスクのファイルを、変更しない。
- 各タスクの詳細は、ユーザーが、セッションごとに渡す指示文に書いてある。A は、`handoff/m8-spec.md` と `handoff/m8-implementation-notes.md` も読む。

## PR の作り方
- 向き先は `main`。**マージは、ユーザーが行う**（自分でマージしない）。
- 本文は、次の見出し。
  1. 目的
  2. 変更点（ファイル単位）
  3. 確認したこと（実行したコマンドと結果）
  4. 確認できていないこと
  5. ユーザーが手元で確認すること（手順を、具体的に）
  6. 注意（破壊的変更、マイグレーション、環境変数の追加）
- 本文の最後に、署名行を付けない。

## 用語
- **所有者（owner）**：`user_profiles.engine_override` が、null でないユーザー。開発用の設定（エンジン、TTS モデル）を見られる。
- **Cascade**：STT → LLM → TTS をつなぐ会話の方式（既定）。**GPT-Live**：OpenAI の音声モデル（オプション。原価が約 4 倍）。
- **SOS**：学習者が日本語で話して、英語の言い方を聞くこと。
