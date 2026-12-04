import type { Metadata } from "next";
import "./globals.css";
import "./editor-polish.css";

export const metadata: Metadata = {
  title: "Atoms Demo · 网页应用工作台",
  description: "通过自然语言构建、预览和持续修改网页应用。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
