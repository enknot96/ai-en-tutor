# SPEC M8：会話の記録、利用時間の計測、1 日の上限

作成：2026-11-29（`docs/` は gitignore 済み）／状態：**承認待ち**

## 目的
- 1 回ごとのレッスンと、会話の文字を、DB に保存する（M6 のレポートの入力になる）。
- 使った時間を、**サーバー側で**計測し、**1 日 15 分**を超えないようにする（原価の暴走を防ぐ）。
- 1 ターンごとの原価（文字起こし、LLM、TTS）を保存し、ユーザー別・レッスン別に、円で見られるようにする。

## 受入条件
1. レッスンを始めると、`lessons` に 1 行できる。終了、または放置で、経過時間が確定する。
2. 1 日（ユーザーの時間帯。既定は Asia/Tokyo）の合計が、上限（既定 900 秒）に達したら、**次のターンが断られ**、画面に「今日の分は終わりました」と出て、レッスンが終わる。
3. 準備画面とレッスン画面に、今日の残り時間が出る。残り 2 分で、注意が出る。
4. 1 ターンごとに、`usage_events` に、文字起こしの秒数、TTS の文字数、LLM のトークン数（キャッシュ分を含む）と、ドル換算が保存される。
5. 学習者の発話、先生の返事、SOS かどうかが、`lessons.transcript` に保存される。
6. ブラウザーを閉じても、最後の心拍の時刻までが、使用時間になる。
7. 上限は、**ユーザーごとに、DB の値で、再デプロイなしに**変えられる（開発用）。

## 非目標（今回やらない）
- 決済、プラン別の上限、無料枠（5 分 × 1 回）：M9。
- 管理画面（`/admin/costs`）：SQL で見る。
- **GPT-Live の時間計測と上限**（Live は、一般のユーザーには出さない。下の「Live の扱い」）。
- 上限に達したときの、先生の締めの一言。
- レポート生成：M6。
- 日をまたぐレッスンの分割（開始した日に、全部を計上する）。

## 仕様詳細

### DB（Drizzle。追加のみ）
- `lessons`：`id`（uuid）、`user_id`（FK、ユーザー削除で連鎖削除）、`engine`（cascade か live）、`tts_model`（null 可）、`article_ref`（Guardian の id。null 可）、`status`（active か ended）、`started_at`、`last_activity_at`、`ended_at`（null 可）、`transcript`（jsonb、`[{role, text, is_sos, at}]`）
- `usage_events`：`id`（uuid）、`user_id`、`lesson_id`（null 可）、`kind`（`stt_sec`、`tts_chars`、`llm_in`、`llm_cached`、`llm_out`、`live_sec`、`translate`）、`amount`（数）、`cost_usd`（数）、`created_at`
- `user_profiles` に、`daily_limit_sec`（整数、null 可）を足す。null なら、既定値（`config.ts` の `DAILY_LIMIT_SEC` = 900）。

### 使用時間の数え方
- **使用時間 = `last_activity_at` − `started_at`**（レッスンごと）。1 日の合計は、その日（ユーザーの時間帯）に**開始した**レッスンの合計。
- `last_activity_at` は、心拍（30 秒ごと）と、Cascade のターンの受信で、更新する。放置しても、掃除の処理は不要（最後の時刻までが、そのまま使用時間になる）。
- 新しいレッスンの開始時に、同じユーザーの、ほかの `active` なレッスンを、`ended`（終了時刻は、最後の活動の時刻）にする。2 つのタブで、時間が二重に減るのを避ける。

### API（新規）
- `POST /api/lesson/start`：`{engine, ttsModel, articleId, questions}`。残りが 0 なら、`429`（`{error:"limit"}`）。そうでなければ、記事の取得と、指示文の作成（今、ターンの初回で行っている処理を、ここに移す）、`lessons` の作成。`{lessonId, remainingSec}` を返す。
- `POST /api/lesson/ping`：`{lessonId}`。所有者の確認、`last_activity_at` の更新。`{remainingSec}` を返す。
- `POST /api/lesson/end`：`{lessonId}`。`status = ended`、`ended_at`。
- `GET /api/usage/today`：`{limitSec, usedSec, remainingSec}`。

### 既存の変更
- `POST /api/lesson/turn`：`lessonId` が、**自分の** `active` なレッスンか確認。残りが 0 なら、LLM と TTS を呼ばずに、`limit` を返す。成功したターンの終わりに、`transcript` へ追記し、`usage_events` に、内訳を保存する。**判定できないとき（DB の障害など）は、断る**（費用の暴走を避ける）。
- `POST /api/live/session`：`engine_override = 'live'` のユーザーだけに許可する（それ以外は `403`）。
- `POST /api/lesson/translate`：1 回ごとの小さな LLM の費用を、`usage_events`（`translate`）に保存する。
- 準備画面：今日の残り時間を表示。残りが 0 なら、Start を無効にする。
- レッスン画面：残り時間を表示（心拍の返事で、サーバーの値に合わせる）。残り 2 分で注意。0 で、レッスンを終える。

### Live の扱い（2026-11-29 の決定）
- ユーザーの回答：「gpt-live はもう使わない」。目隠し比較は、まだなので、**コードは削除しない**。
- `/api/live/session` は、`user_profiles.engine_override = 'live'` のユーザーだけが使える（それ以外は `403`）。M8 では、Live の時間も原価も、**計測しない**。
- 準備画面の「Spike settings」（エンジン、TTS モデル、相づち）は、`engine_override` が入っているユーザー（所有者）にだけ見せる。一般のユーザーは、Cascade と、既定の TTS モデルに固定する。
- Live のコードの削除は、比較が済んだあとに、別に決める。

## 例外と境界
| 場面 | 動作 |
| --- | --- |
| 心拍が止まった（タブを閉じた、電波が切れた） | 最後の心拍の時刻までを、使用時間にする |
| 残りが 0 の状態で Start | 断る。画面に、理由を出す |
| 上限に達した瞬間に、ターンの処理中 | その 1 ターンは、完了させる。次のターンから、断る |
| 日付をまたぐ | 開始した日に、全部を計上する |
| サーバーの再起動で、指示文が消えた | 既存どおり `410`。画面に「もう一度 Start」を出す |
| ほかのユーザーの `lessonId` を送る | `404`（存在を漏らさない） |
| 悪意のあるクライアントが、心拍を送らない | Cascade は、ターンの受信が活動として数えられ、サーバーを通るので、避けられない。外側の安全装置として、OpenAI と ElevenLabs の残高の上限を使う |

## テスト方針
- 型チェック、lint、ビルド。
- 手動：ローカルで、`daily_limit_sec = 60` に設定して、1 分後に、次のターンが断られること。
- SQL：`usage_events` の合計と、画面の「total ¥」が、概ね一致すること。
- iPhone：本番で、開始、会話、終了、残り時間の表示。
- 所有者の上限の変更を、SQL 1 行で行えること。

## 互換性
- 既存の画面と、Cascade、Live の動作は、維持する。
- `lesson/turn` の最初のリクエストの形が変わる（記事と質問は、`lesson/start` に移る）。クライアントとサーバーを、同時に、デプロイする。

## 移行とロールバック
- 追加のマイグレーション（新しいテーブル 2 つと、null 可の列 1 つ）。**実行前に、手動でバックアップを取る。**
- ロールバック：前のリリースに戻す。テーブルは、残るが、害はない。

## 実装の順（案。各ステップごとに、報告して、確認する）
1. スキーマとマイグレーション（ローカル → VPS）
2. 時間と上限の関数（`src/lib/lesson/usage.ts`）
3. `start`、`ping`、`end`、`usage/today` の API
4. `turn` への、上限判定、文字の保存、原価の保存
5. Cascade のクライアント（`start` 呼び出し、心拍、上限の処理、残り時間の表示）
6. Live と「Spike settings」を、所有者だけに限定する
7. 準備画面の残り時間
8. 動作確認（ローカル → 本番）
