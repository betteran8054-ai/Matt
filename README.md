# 논문 작업 관리 (첫 버전: 검색)

OpenAlex(해외)와 KCI(국내)에서 논문을 함께 검색하고, 결과를 누르면 초록에 근거한 **핵심 발견 요약**(한국어, 3개 이하)을 만들어 주는 개인용 웹앱입니다. 내 컴퓨터에서만 실행합니다.

용어는 [`CONTEXT.md`](./CONTEXT.md)를 따릅니다.

## 1. 준비물

- **Node.js 22.18 이상** (권장: 24 LTS) — https://nodejs.org 에서 설치. 터미널에서 `node -v`로 확인.
- **Git** — https://git-scm.com

## 2. 키 발급 (직접 하셔야 하는 일)

| 키 | 용도 | 필수? | 발급 방법 |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | 핵심 발견 요약 (Claude Haiku 5.5) | 필수 | https://console.anthropic.com 가입 → 결제 수단 등록 → **API Keys** → Create Key |
| `KCI_API_KEY` | 국내 논문 검색 | 선택 | https://open.kci.go.kr 회원가입 → Open API 인증키 신청 (승인까지 시간이 걸릴 수 있음) |
| `OPENALEX_API_KEY` | 해외 논문 검색 | 강력 권장 | https://openalex.org 가입 → https://openalex.org/settings/api 에서 키 복사 (무료) |

- KCI 키가 없으면 KCI 없이 OpenAlex만 검색하고, 화면에 안내가 뜹니다.
- OpenAlex는 키 없이도 호출되지만 하루 사용량이 아주 적습니다. 무료 키를 넣으면 하루 약 1,000번 검색할 수 있습니다.

## 3. 설치와 실행

```bash
git clone https://github.com/betteran8054-ai/Matt.git
cd Matt
npm install
```

`.env.example`을 `.env.local`로 복사하고 위에서 받은 키를 채웁니다.

```bash
# macOS / Linux
cp .env.example .env.local
# Windows (PowerShell)
Copy-Item .env.example .env.local
```

```
ANTHROPIC_API_KEY=sk-ant-...
KCI_API_KEY=...
OPENALEX_API_KEY=...
```

실행:

```bash
npm run dev
```

브라우저에서 **http://localhost:3000** 을 엽니다. 끌 때는 터미널에서 `Ctrl+C`.

## 4. 사용법

1. 검색어를 입력하고 **검색**. 입력한 검색어가 그대로 두 학술 DB로 갑니다.
   - KCI는 **제목**에서만 찾습니다. 국내 논문은 한국어, 해외 논문은 영어로 검색하면 결과가 좋습니다.
2. 결과마다 제목, 저자(첫 저자 외 n명), 학술지, 출판연도, 출처 학술 DB, 초록 앞부분이 보입니다. 같은 논문은 하나로 합쳐집니다.
3. 결과를 누르면 **핵심 발견 요약**을 만듭니다. 초록이 없으면 "요약할 근거 없음"이 뜹니다.
   한 번 만든 요약은 `data/key-findings.db`에 보관되어 다시 누르면 바로 나옵니다.
4. **정렬**에서 관련도순 / 출판연도순을 바꿀 수 있고, 아래 **더 보기**로 다음 결과를 불러옵니다.

## 개발

```bash
npm test          # 검색·합치기·요약 로직 테스트 (node:test)
npm run typecheck # 타입 검사
```

- `src/search/` — OpenAlex·KCI 검색, 검색 결과 합치기와 정렬
- `src/summary/` — 핵심 발견 요약 생성과 보관(Node 내장 SQLite)
- `src/app/` — Next.js 화면과 API 경로
