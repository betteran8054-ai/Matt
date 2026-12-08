import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "논문 검색",
  description: "OpenAlex와 KCI에서 논문을 찾고 핵심 발견을 요약합니다",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      {/* 브라우저 확장(예: Grammarly)이 body에 속성을 붙여 생기는 hydration 경고를 무시 */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
