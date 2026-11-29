# M8 実装メモ（ステップ 4〜7）

`handoff/m8-spec.md` が、仕様。これは、残りのステップの具体的なメモ。**ステップ 1〜3 は、実装済み**（`src/db/app-schema.ts`、`src/lib/lesson/usage.ts`、`src/lib/lesson/cascade-cache.ts`、`src/app/api/lesson/{start,ping,end}`、`src/app/api/usage/today`）。まず、これらを読む。

## ステップ 4：`src/app/api/lesson/turn/route.ts`
今は、初回のリクエストで、記事と質問を受け取り、メモリの `lessons` Map に指示文を持っている。これを、`lessonId` 方式に変える。

- リクエストの `meta` は、`{ lessonId, history }` になる。**`articleId`、`questions`、`ttsModel` は、受け取らない**（`start` に移った）。`GuardianSource`、`buildCascadeInstructions`、`QUESTION_COUNT`、ファイル内の `lessons` Map と、その掃除処理を、削除する。
- `getUser()` のあと、`getActiveLesson(user.id, lessonId)` で、**自分の進行中のレッスン**か確認する。なければ `404`。
- 指示文は、`getInstructions(lessonId)`（`cascade-cache.ts`）で取る。なければ、これまで通り `410`（`Lesson expired`）。
- **上限の確認**：`getUsage(user.id)` で、`remainingSec <= 0` なら、LLM と TTS と文字起こしを**呼ぶ前に**、`Response.json({ error: "limit", ...usage }, { status: 429 })` を返す。DB のエラーで、判定できないときは、**断る**（`503`）。費用の暴走を避けるため。
- TTS のモデルは、`lesson.ttsModel`（DB の値）を使う。`isTtsKey` で検証し、だめなら `DEFAULT_TTS`。**クライアントの値は、使わない。**
- ターンが終わったとき（`done` を送る前）：
  - `appendTranscript(lesson.id, [...])`：学習者の発話（`role: "user"`、`isSos`、`at: new Date().toISOString()`）と、先生の返事（`role: "assistant"`）。文字起こしが空のターン（`empty`）は、保存しない。あいさつのターン（学習者の発話なし）は、先生の返事だけ。
  - `recordUsage(user.id, lesson.id, [...])`：次の 5 つ。`costUsd` は、`PRICES`、`TTS_MODELS`、`CREDIT_USD`（`src/lib/config.ts`）から、**内訳ごとに**計算する（今は、LLM の費用が合算なので、入力・キャッシュ・出力に、分ける）。
    - `stt_sec`：`sttSec`
    - `tts_chars`：`ttsChars`
    - `llm_in`：`inputTokens - cachedTokens`
    - `llm_cached`：`cachedTokens`
    - `llm_out`：`outputTokens`
  - **保存に失敗しても、返事は止めない**（`try/catch`、`console.error`。メッセージだけ。秘密の値や本文は、ログに出さない）。
- 既存の `console.log(JSON.stringify({ kind: "turn", ... }))` は、残す。
- 中断（割り込み）された返事も、全文を保存する（既知の制限。PR に書く）。

## ステップ 4b：`src/app/api/lesson/translate/route.ts`
- リクエストに、任意の `lessonId`（文字列）を足す。
- `generateText` の `usage`（`inputTokens`、`outputTokens`）から、費用を計算して、`recordUsage(user.id, lessonId ?? null, [{ kind: "translate", amount: 合計トークン, costUsd }])`。失敗しても、翻訳の返事は返す。

## ステップ 5：Cascade のクライアント
対象：`src/hooks/use-cascade-session.ts`、`src/components/lesson-screen.tsx`、`src/components/home-client.tsx`。

- `start(lesson, options)`：**VAD の読み込みの前**に、`POST /api/lesson/start`（`{ articleId, questions, ttsModel }`）を呼ぶ。
  - `429`（`error: "limit"`）なら、`errorText` に「Today's time is used up」を入れて、`false` を返す。
  - 成功したら、返ってきた `lessonId` を保存する。**`crypto.randomUUID()` と `lessonSentRef` は、削除。**
- `runTurn` の `meta` は、`{ lessonId, history }` だけにする。
- **残り時間**：`remainingSec` の state を足して、返す。
  - `start` の応答の `remainingSec` で初期化し、1 秒ごとに減らす（`setInterval`。`stop()` で必ず解除）。
  - **心拍**：`HEARTBEAT_SEC`（30 秒）ごとに、`POST /api/lesson/ping`（`{ lessonId }`）。応答の `remainingSec` で、残り時間を同期する。`404` なら、レッスンを終える。
  - 残りが 0 になったら、`stop()` して、メッセージ（「Today's time is used up」）を出す。`/api/lesson/turn` が `429` を返したときも、同じ。
- `stop()`：`fetch("/api/lesson/end", { method: "POST", keepalive: true, headers, body })` を、**待たずに**送る。
- `lesson-screen.tsx`：残り時間を `mm:ss` で表示する。`WARN_REMAINING_SEC`（120 秒）以下で、注意の一文を出す。
- 翻訳ボタン（`translateLast`）：リクエストに `lessonId` を足す（4b）。
- **注意（ESLint）**：このリポジトリは、React のルール（`react-hooks/refs`、`react-hooks/set-state-in-effect`）が、厳しい。レンダー中に ref を読まない。フックの返り値は、`home-client.tsx` のように、**分解してから使う**。

## ステップ 6：所有者だけに限定する
- `src/app/page.tsx` の `Gate`：`getProfile`（`usage.ts`）で、プロフィールを読み、`isOwner`（`engineOverride !== null`）と、`liveAllowed`（`engineOverride === "live"`）を `HomeClient` に渡す。初期の残り時間（`getUsage`）も渡す。
- `HomeClient`：**`isOwner` のときだけ** `SpikeSettings`（エンジン、TTS、相づち）を表示する。エンジンの選択肢の「GPT-Live」は、`liveAllowed` のときだけ。一般のユーザーは、Cascade 固定、TTS はサーバーが決める（クライアントの値は、無視される）。
- `src/app/api/live/session/route.ts`：`getUser()` のあと、プロフィールを読み、`engineOverride !== "live"` なら、`403`。
- `engineOverride` を設定する画面は、作らない（所有者が、SQL で入れる）。

## ステップ 7：準備画面の残り時間
- `Gate` から渡された初期の残り時間を、準備画面に表示する（「Today: 〇分 left」）。
- レッスンが終わって、準備画面に戻ったとき、`GET /api/usage/today` で、更新する。
- 残りが 0 なら、Start を無効にして、理由を表示する。

## ユーザーが手元で確認すること（PR の説明に、手順として書く）
1. VPS にも、ローカルにも、マイグレーション `drizzle/0001_*.sql` を適用する（デプロイの前）。
2. 自分のプロフィールに、`engine_override = 'live'` と、`daily_limit_sec` を、SQL で入れる。
3. `daily_limit_sec = 60` にして、1 分後に、次のターンが断られること。
4. `usage_events` の合計（ドル）と、画面の「total ¥」が、概ね一致すること。
5. 一般のユーザー（所有者でないアカウント）で、「Spike settings」が見えず、GPT-Live が使えないこと。
