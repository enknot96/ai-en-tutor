import PublicShell from "@/components/public-shell";
import { APP_NAME, CONTACT_EMAIL, LEGAL_UPDATED_AT, OPERATOR_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: `プライバシーポリシー | ${APP_NAME}`,
  description: `${APP_NAME} が取得する情報、利用目的、外部の委託先についての説明`,
};

const h2 = "pt-4 text-lg font-semibold";
const ul = "list-disc space-y-1 pl-6";

export default function Page() {
  return (
    <PublicShell>
      <h1 className="text-2xl font-bold">プライバシーポリシー</h1>
      <p className="text-sm opacity-60">最終更新：{LEGAL_UPDATED_AT}</p>
      <p>
        {OPERATOR_NAME}（以下「運営者」）は、AI 英会話サービス {APP_NAME}
        （以下「本サービス」）で扱う情報を、次のとおり取り扱います。
      </p>

      <h2 className={h2}>1. 取得する情報</h2>
      <ul className={ul}>
        <li>
          Google アカウントの情報：Google でログインするときに受け取る、名前、メールアドレス、
          プロフィール画像
        </li>
        <li>
          プロフィール：最初の設定で選ぶ英語レベル、興味のある分野、レポートの言語、
          表示名、タイムゾーン
        </li>
        <li>
          会話の文字：あなたの発話を文字にしたものと、先生（AI）の返事。日本語で話した内容も含みます。
        </li>
        <li>
          利用時間と費用の記録：レッスンの開始と終了の時刻、利用した時間、文字起こしや返事の作成、
          音声の生成に使った量と、その費用の換算額
        </li>
        <li>
          ログインを保つための情報：セッションの識別子のほか、IP アドレスとブラウザーの情報が
          記録されることがあります。
        </li>
      </ul>

      <h2 className={h2}>2. 利用目的</h2>
      <ul className={ul}>
        <li>ログインと、本人の確認</li>
        <li>レッスンの提供、会話の内容の保存と表示</li>
        <li>1 日の利用時間の管理と、費用の把握</li>
        <li>不正な利用の防止</li>
        <li>お問い合わせと、削除などの依頼への対応</li>
      </ul>

      <h2 className={h2}>3. 音声の扱い</h2>
      <ul className={ul}>
        <li>
          あなたの声は、ブラウザーで録音され、当サービスのサーバーを通って、文字起こしのために
          OpenAI に送られます。<strong>音声は、当サービスのサーバーに保存しません。</strong>
        </li>
        <li>
          文字になった発話と、会話の履歴は、先生の返事や日本語訳を作るために、OpenAI に送られます。
        </li>
        <li>
          先生の返事の文字は、音声にするために、ElevenLabs に送られます。
        </li>
      </ul>

      <h2 className={h2}>4. 外部の委託先</h2>
      <p>運営者は、本サービスの提供のために、次の事業者を利用します。</p>
      <ul className={ul}>
        <li>OpenAI：文字起こし、先生の返事の作成、日本語訳</li>
        <li>ElevenLabs：返事の音声の生成</li>
        <li>Google：ログインの認証</li>
        <li>さくらインターネット：サーバーの提供（データベースを含む）</li>
        <li>Stripe：決済（課金を始めるときに利用します。現在は利用していません）</li>
      </ul>
      <p>
        これらの事業者での情報の取扱いは、各社の規約とプライバシーポリシーに従います。
        法令に基づく場合を除き、これら以外の第三者に、あなたの情報を提供しません。
      </p>

      <h2 className={h2}>5. 海外の事業者への送信</h2>
      <p>
        OpenAI、ElevenLabs、Google は、海外の事業者です。上記の情報は、日本国外のサーバーで
        処理されることがあります。送信される情報は、音声（OpenAI）、会話の文字（OpenAI、
        ElevenLabs）、ログインの認証に必要な情報（Google）です。
      </p>

      <h2 className={h2}>6. Cookie など</h2>
      <p>
        Cookie は、ログインの状態を保つためだけに使います。広告や、利用状況の解析のための
        Cookie は使いません。なお、画面の配色（ライト／ダーク）の設定は、お使いのブラウザーに
        保存され、運営者のサーバーには送られません。
      </p>

      <h2 className={h2}>7. 開示、訂正、削除の依頼</h2>
      <p>
        ご自身の情報の開示、訂正、削除（退会を含む）をご希望の場合は、下記の連絡先に、メールで
        ご連絡ください。ご本人であることを確認したうえで、対応します。
      </p>
      <p>
        連絡先：
        <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">
          {CONTACT_EMAIL}
        </a>
      </p>

      <h2 className={h2}>8. 改定</h2>
      <p>
        本ポリシーは、必要に応じて改定します。改定した内容は、このページに掲載し、「最終更新」の日付を
        変更します。課金を始めるときなど、取り扱いが大きく変わる場合は、本サービス上でもお知らせします。
      </p>

      <p className="pt-4 text-sm opacity-60">
        運営者：{OPERATOR_NAME}　<Link href="/terms" className="underline underline-offset-2">利用規約</Link>
      </p>
    </PublicShell>
  );
}
