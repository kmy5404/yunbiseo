# 트렌드 분석 기능 — 구현 기록

> 작성일: 2026-06-06  
> 목적: 네이버 데이터랩 API + Claude AI를 연동한 키워드 트렌드 분석 및 기획전 추천 기능

---

## 배경 및 니즈

아동복 온라인 쇼핑몰 운영자가 매주 기획전 주제를 선정할 때 감이나 작년 데이터에 의존하던 문제를 해결하기 위해 구현.

**원하는 것:**
1. 시장 모니터링 — 현재 아동복 관련 키워드 검색량 추이 파악
2. 시즌 예측 — 다음 주·다다음 주 기획전 주제 선정 근거 확보
3. AI 추천 — 급상승 키워드 기반으로 Claude가 기획전 제목까지 제안

---

## 구현 범위

| 항목 | 내용 |
|------|------|
| 새 메뉴 | 사이드바 재무 섹션에 **트렌드 분석** 추가 (`/dashboard/trend-analysis`) |
| 키워드 풀 | 앱 내에서 관심 키워드 등록·삭제 (DB 저장, 기본 30개 시드 포함) |
| 급상승 TOP | 등록 키워드 전체 중 전주 대비 상승률 순 TOP 30 |
| 트렌드 차트 | 올해(실선) vs 작년 동기(점선) 라인 차트 |
| AI 기획전 추천 | 급상승 TOP 10 → Claude가 다음 주·다다음 주 기획전 주제 카드 생성 |

---

## 기술 스택

- **네이버 데이터랩 API** — 검색어 트렌드 (`POST /v1/datalab/search`)
- **Anthropic Claude API** — 기획전 주제 텍스트 생성 (`claude-sonnet-4-6`)
- **Supabase** — 키워드 풀 저장 (`trend_keywords` 테이블)
- **Recharts** — 트렌드 라인 차트

---

## 환경변수

`.env.local`에 아래 항목이 추가됨:

```
NAVER_CLIENT_ID=...
NAVER_CLIENT_SECRET=...
ANTHROPIC_API_KEY=...
```

네이버 API는 **[네이버 개발자센터](https://developers.naver.com)** → 애플리케이션 등록 → 데이터랩(검색어트렌드) + 데이터랩(쇼핑인사이트) 체크 후 발급.

---

## 생성된 파일 목록

```
supabase/migrations/20260606000000_trend_keywords.sql   # DB 테이블 + 기본 키워드 30개
src/app/api/trend-keywords/route.ts                     # GET(목록) / POST(추가)
src/app/api/trend-keywords/[id]/route.ts                # DELETE(삭제)
src/app/api/trend-analysis/route.ts                     # 데이터랩 조회 + AI 추천
src/app/dashboard/trend-analysis/page.tsx               # 트렌드 분석 페이지
src/components/sidebar.tsx                              # 트렌드 분석 메뉴 추가
```

---

## DB 스키마

```sql
CREATE TABLE public.trend_keywords (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword   text NOT NULL UNIQUE,
  category  text,
  created_at timestamptz DEFAULT now() NOT NULL
);
-- RLS: authenticated 사용자 SELECT / INSERT / DELETE 허용
```

기본 시드 키워드 (30개):

| 카테고리 | 키워드 |
|----------|--------|
| 수영복 | 아동수영복, 유아수영복, 아동래쉬가드, 키즈래쉬가드, 어린이수영복 |
| 원피스 | 유아원피스, 아동원피스, 키즈원피스, 여아원피스 |
| 상의 | 아동티셔츠, 유아티셔츠, 키즈반팔, 아동반팔티 |
| 하의 | 유아반바지, 아동반바지, 키즈반바지, 아동청바지, 유아청바지 |
| 아우터 | 아동패딩, 키즈패딩, 유아패딩, 아동점퍼, 키즈자켓, 아동가디건, 유아가디건 |
| 잠옷 | 아동잠옷, 유아잠옷, 아동내복, 키즈내복, 유아내복 |

---

## API 동작 방식

### 트렌드 분석 (`POST /api/trend-analysis`)

1. DB에서 키워드 풀 전체 조회
2. 5개씩 배치로 묶어 네이버 데이터랩 API 병렬 호출
   - 올해 8주치 + 작년 동기 8주치
3. 각 키워드별 `(이번 주 ratio - 지난 주 ratio) / 지난 주 ratio × 100` 으로 상승률 계산
4. 상승률 내림차순 정렬 → TOP 30 반환
5. `withAi: true` 요청 시 TOP 10 데이터를 Claude에 전달 → 기획전 추천 JSON 반환

> **주의:** 데이터랩 검색어 트렌드 API는 같은 배치 내 키워드 간 상대값(0~100)을 반환합니다.
> 배치를 달리해 호출한 키워드끼리는 절댓값 비교가 불가하지만, **각 키워드 자체의 전주 대비 변화율**은 유효합니다.

### AI 기획전 추천

- 급상승 TOP 10 키워드와 각 카테고리, 변화율을 Claude에 전달
- Claude가 다음 주 / 다다음 주 기획전 제목(이모지 포함), 핵심 키워드 3개, 추천 이유를 JSON으로 반환
- 분석 데이터는 유지하고 AI만 재실행 가능 ("재추천" 버튼)

---

## 사용 방법

1. 사이드바 → **트렌드 분석** 클릭
2. **데이터 새로고침** 버튼 → 네이버 데이터랩 데이터 로드 (약 5~10초)
3. 급상승 키워드 카드 클릭 → 아래 차트에 올해/작년 동기 비교 라인 표시
4. **AI 기획전 추천 받기** 버튼 → Claude가 다음 주·다다음 주 기획전 주제 카드 생성
5. **키워드 관리** 버튼 → 관심 키워드 추가/삭제 (변경 후 새로고침 시 반영)

---

## 향후 개선 아이디어

- 쇼핑인사이트 API 연동 (카테고리별 클릭 트렌드, 더 정확한 구매 의향 데이터)
- 내부 매출 데이터와 오버레이 비교 차트
- 주간 자동 분석 스케줄링 (Cron)
- 기획전 추천 결과를 일정/할일에 직접 등록하는 버튼
