import { APP_NAME, OPERATOR_NAME } from "@/lib/brand";
import Link from "next/link";
import type { ReactNode } from "react";

const LINKS = [
  { href: "/about", label: "サービス紹介" },
  { href: "/privacy", label: "プライバシーポリシー" },
  { href: "/terms", label: "利用規約" },
];

// Shared frame of the public pages. Static: it must not read cookies or headers
export default function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div lang="ja" className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 py-8">
      <header className="mb-8 flex items-center justify-between text-sm">
        <Link href="/about" className="font-semibold">
          {APP_NAME}
        </Link>
        <Link href="/login" className="underline underline-offset-2">
          ログイン
        </Link>
      </header>
      <main className="flex-1 space-y-4 leading-7">{children}</main>
      <footer className="mt-12 border-t border-foreground/20 pt-4 text-sm">
        <nav className="flex flex-wrap gap-x-4 gap-y-1">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="underline underline-offset-2">
              {l.label}
            </Link>
          ))}
        </nav>
        <p className="mt-2 opacity-60">運営：{OPERATOR_NAME}</p>
      </footer>
    </div>
  );
}
