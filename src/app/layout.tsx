import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Piyo",
  description: "Practice English conversation with a tutor that grows with you",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function()
                        {var t;
                        try{t=localStorage.getItem("theme")
                        }catch(e){}
                        if(t!=="light"&&t!=="dark"){
                          t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"
                        }
                        document.documentElement.setAttribute("data-theme",t)
                      })()`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
