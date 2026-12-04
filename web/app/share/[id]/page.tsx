import type { Metadata } from "next";
import SharedApp from "./shared-app";
import "./shared-app.css";

export const metadata: Metadata = {
  title: "分享的应用 · Atoms Demo",
  description: "打开应用并直接试用。",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedAppPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SharedApp key={id} id={id} />;
}
