import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "논문 검색",
  description: "OpenAlex와 KCI에서 논문을 찾고 핵심 발견을 요약합니다",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
