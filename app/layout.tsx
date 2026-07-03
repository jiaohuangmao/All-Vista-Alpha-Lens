import type { Metadata } from "next";
import Link from "next/link";
import { isLive } from "@/src/data/live";
import "./globals.css";

export const metadata: Metadata = {
  title: "All-Vista Alpha Lens",
  description: "Alpha 发现与交易信号生成平台",
};

const NAV = [
  { href: "/", label: "宏观大盘" },
  { href: "/rotation", label: "板块轮动" },
  { href: "/signals", label: "信号流" },
  { href: "/weekly-options", label: "本周末日期权" },
  { href: "/backtest", label: "回测中心" },
  { href: "/watchlist", label: "自选股" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-terminal-bg font-mono text-sm">
        <header className="sticky top-0 z-50 border-b border-terminal-border bg-terminal-bg/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-terminal-cyan">◈ All-Vista</span>
              <span className="text-lg font-bold text-gray-100">Alpha Lens</span>
            </Link>
            <nav className="flex flex-wrap gap-1">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className="rounded px-3 py-1.5 text-gray-400 transition hover:bg-terminal-card hover:text-gray-100"
                >
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto hidden items-center gap-2 text-xs text-gray-500 md:flex">
              <span className={`inline-block h-2 w-2 animate-pulse rounded-full ${isLive() ? "bg-terminal-cyan" : "bg-terminal-green"}`} />
              {isLive() ? "LIVE 数据模式（Polygon + Tushare）" : "DEMO 数据模式"}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 py-8 text-center text-xs text-gray-600">
          All-Vista Alpha Lens · Signal-only 系统，仅供研究参考，不构成投资建议
        </footer>
      </body>
    </html>
  );
}
