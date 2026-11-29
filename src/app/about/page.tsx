import PublicShell from "@/components/public-shell";
import { APP_NAME, OPERATOR_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: `${APP_NAME} | エンジニア向けの AI 英会話`,
  description: "エンジニアのための、AI の先生と声で英語を話す練習サービス",
};

export default function Page() {
  return (
    <PublicShell>
      <h1 className="text-2xl font-bold">{APP_NAME}</h1>
      <p>
        {APP_NAME} は、エンジニア向けの AI 英会話サービスです。毎日 15 分ほど、AI の先生と
        声で英語を話して練習します。
      </p>

      <h2 className="pt-4 text-lg font-semibold">できること</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>テックの話題の記事を題材に、AI の先生と英語で会話する</li>
        <li>自分の英語レベルと、興味のある分野（React、バックエンド、AI など）に合わせた練習</li>
        <li>先生の返事の字幕と、日本語訳の表示</li>
        <li>英語が出てこないときは、日本語で話すと、英語の言い方を教えてもらえる</li>
        <li>先生の話の途中で、割り込んで話せる</li>
      </ul>

      <h2 className="pt-4 text-lg font-semibold">使い方</h2>
      <ol className="list-decimal space-y-1 pl-6">
        <li>Google アカウントでログインする</li>
        <li>英語レベルと、興味のある分野を選ぶ</li>
        <li>記事を選んで、マイクで先生と話す</li>
      </ol>

      <h2 className="pt-4 text-lg font-semibold">ご利用にあたって</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>先生は AI です。返事に誤りが含まれることがあります。</li>
        <li>会話には、マイクが使えるブラウザーが必要です。</li>
        <li>
          個人情報の扱いは<Link href="/privacy" className="underline underline-offset-2">プライバシーポリシー</Link>、
          ルールは<Link href="/terms" className="underline underline-offset-2">利用規約</Link>
          をご覧ください。
        </li>
      </ul>

      <p className="pt-4">
        <Link
          href="/login"
          className="inline-block rounded border border-foreground/30 px-4 py-2"
        >
          Google でログインして始める
        </Link>
      </p>
      <p className="text-sm opacity-60">運営：{OPERATOR_NAME}</p>
    </PublicShell>
  );
}
