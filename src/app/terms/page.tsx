import PublicShell from "@/components/public-shell";
import { APP_NAME, CONTACT_EMAIL, LEGAL_UPDATED_AT, OPERATOR_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: `利用規約 | ${APP_NAME}`,
  description: `${APP_NAME} の利用規約`,
};

const h2 = "pt-4 text-lg font-semibold";
const ul = "list-disc space-y-1 pl-6";

export default function Page() {
  return (
    <PublicShell>
      <h1 className="text-2xl font-bold">利用規約</h1>
      <p className="text-sm opacity-60">最終更新：{LEGAL_UPDATED_AT}</p>
      <p>
        この規約は、{OPERATOR_NAME}（以下「運営者」）が提供する AI 英会話サービス {APP_NAME}
        （以下「本サービス」）の利用条件を定めます。本サービスを利用した時点で、この規約に
        同意したものとみなします。
      </p>

      <h2 className={h2}>1. アカウント</h2>
      <ul className={ul}>
        <li>本サービスは、Google アカウントでログインして利用します。</li>
        <li>アカウントは、ご自身で管理してください。他の人に貸したり、共有したりしないでください。</li>
        <li>
          個人情報の取扱いは、
          <Link href="/privacy" className="underline underline-offset-2">プライバシーポリシー</Link>
          に定めます。
        </li>
      </ul>

      <h2 className={h2}>2. 禁止事項</h2>
      <p>次の行為をしないでください。</p>
      <ul className={ul}>
        <li>法令や公序良俗に反する行為</li>
        <li>他の人の権利（著作権、プライバシー、名誉など）を侵害する行為</li>
        <li>他の人になりすます行為</li>
        <li>本サービスのサーバーやネットワークに、過度な負担をかける行為、不正にアクセスする行為</li>
        <li>自動化したプログラムによる、大量のリクエストの送信</li>
        <li>1 日の利用時間の上限など、本サービスの制限を、不正に回避する行為</li>
        <li>本サービスの仕組みを、解析、複製、再配布する行為</li>
        <li>本サービスの運営を妨げる行為</li>
        <li>その他、運営者が不適切と判断する行為</li>
      </ul>
      <p>
        会話では、他の人の個人情報や、会社の機密情報を話さないでください。会話の内容は、
        プライバシーポリシーのとおり、外部の事業者に送られます。
      </p>

      <h2 className={h2}>3. AI の返事について</h2>
      <ul className={ul}>
        <li>
          先生の返事、日本語訳、音声の文字起こしは、AI が作ります。誤りや、不正確な内容、不適切な内容が
          含まれることがあります。正しさ、完全さは保証しません。
        </li>
        <li>英語力の向上など、学習の成果は保証しません。</li>
        <li>返事の内容は、ご自身で確かめたうえで利用してください。</li>
      </ul>

      <h2 className={h2}>4. 料金、課金、解約</h2>
      <p>
        現時点で、本サービスに有料の機能はありません。課金を始めるときは、料金、支払いの方法、
        期間、解約、返金などの条件を、この規約に追記します。追記の内容は、適用の前に、本サービス上で
        お知らせします。
      </p>

      <h2 className={h2}>5. 提供の変更、中断、終了</h2>
      <p>
        運営者は、保守、障害、外部サービスの変更などの理由で、本サービスの内容を変更し、または
        提供を中断、終了することがあります。これによって生じた損害について、運営者に故意または
        重大な過失がある場合を除き、責任を負いません。
      </p>

      <h2 className={h2}>6. 利用の停止、退会</h2>
      <ul className={ul}>
        <li>
          禁止事項に違反した場合など、運営者は、事前の通知なく、利用を停止し、アカウントを
          削除することがあります。
        </li>
        <li>
          退会をご希望の場合は、
          <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">
            {CONTACT_EMAIL}
          </a>
          にご連絡ください。
        </li>
      </ul>

      <h2 className={h2}>7. 免責</h2>
      <p>
        本サービスの利用によって生じた損害について、運営者は、運営者に故意または重大な過失がある場合
        を除き、責任を負いません。ただし、消費者契約法など、法令で免責が認められない場合は、
        法令に従います。
      </p>

      <h2 className={h2}>8. 規約の変更</h2>
      <p>
        運営者は、必要に応じて、この規約を変更できます。変更後の規約は、このページに掲載した時点
        （掲載時に別の日付を示したときは、その日）から効力を持ちます。重要な変更は、本サービス上で
        お知らせします。変更後に本サービスを利用した場合は、変更に同意したものとみなします。
      </p>

      <h2 className={h2}>9. 準拠法</h2>
      <p>この規約には、日本の法律を適用します。</p>

      <p className="pt-4 text-sm opacity-60">
        運営者：{OPERATOR_NAME}　<Link href="/privacy" className="underline underline-offset-2">プライバシーポリシー</Link>
      </p>
    </PublicShell>
  );
}
