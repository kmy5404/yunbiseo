# 주간매출 대시보드 작업 진행 현황

> 마지막 업데이트: 2026-06-06

---

## 개요

구글 시트(`판매내역1R+2R`)에서 판매 데이터를 읽어 `/dashboard/sales-report`에 표시하는 매출 대시보드.

- **시트 ID**: `1gGi6s9WUgGHQ2o5QFSUL7Gj4kuvbE3vnGDzzca4hnyI`
- **API 엔드포인트**: `GET /api/sales-dashboard`
- **페이지**: `src/app/dashboard/sales-report/page.tsx`
- **API 라우트**: `src/app/api/sales-dashboard/route.ts`
- **시트 유틸**: `src/lib/google-sheets.ts`

---

## 주요 비즈니스 규칙

| 항목 | 규칙 |
|------|------|
| EC 채널 | 판매채널명 = "정상판매" 인 행만 |
| EX 채널 | EC 이외 모든 외부 채널 |
| 1R (정상) | `정상/이월` 컬럼 = "0" |
| 2R (이월) | `정상/이월` 컬럼 = "1" |
| TAG금액 | `기준단가 × 판매량` (시트에 TAG금액 컬럼 없음) |
| 주차 레이블 | 시트 "주차" 컬럼 값 우선 ("5월4주차" 형식) |

---

## 실제 시트 컬럼 (판매내역1R+2R)

```
월별 / 주차 / 품번 / NO. / 판매일자 / 매장 / 매장명 / 판매채널 / 판매유형 /
상품코드 / 상품명 / 컬러 / 서브브랜드 / 서브브랜드명 /
대분류 / 중분류 / 소분류 /
정상/이월 / 구간명 / ZONE명 / 상품구분명 /
판매량 / 실판매단가 / 실판매금액 / 기준단가 / 1-2Round가
```

---

## 완료된 작업 (세션 순서대로)

- [x] SS/FW 시즌 탭 제거 (시즌은 상품코드에서만 파악, UI 탭 없앰)
- [x] TAG금액 수정: "TAG 금액" 컬럼 없음 → `기준단가 × 판매량`으로 계산
- [x] 헤더 주차 표시 제거, 데이터 기간(from~to)만 표시
- [x] 주차별 / 월별 탭 분리
- [x] EX 음수 수정 + 판매채널별 매출 테이블 추가
- [x] 모든 탭(주차별/월별/채널별)에 1R / 2R 행 구분 추가
- [x] EC/EX 채널 재분류 + 매출비중 컬럼 추가
- [x] 상위 10개 상품 1R / 2R 테이블로 분리
- [x] 1R=정상, 2R=이월 라벨 수정 (이전에 반대로 되어 있었음)
- [x] **전주 대비 분석 기능 추가** (아래 상세 참고)

---

## 전주 대비 분석 기능 (최신 커밋 `e87c5fc`)

### route.ts 변경
- `SaleRow`에 `subCategory2: string` (소분류) 추가
- `parseSaleRows`에서 `col("소분류")` 파싱
- `computeViewData`에 `weeklyCategories` 집계 추가
  - 구조: `{ label, categories: [{ main, saleAmount, qty, subs: [{ sub, saleAmount, qty, subSubs: [{ name, saleAmount, qty }] }] }] }[]`
  - 주차 정렬키 기준으로 정렬

### page.tsx 추가 UI (주차별 모드, 전주 데이터 있을 때)

1. **전주 대비 매출 흐름** — 4개 카드 (실판매금액 / 판가율 / 수량 / TAG금액), +/- 금액 및 % 표시
2. **카테고리별 전주 대비 비교 테이블** — 낙폭 큰 순 정렬, 변동액(색상) + 변동률 배지
3. **하락 카테고리 심층분석** — 하락한 대분류마다 카드, 내부에 중분류별 비교 + 소분류명 표시
4. **주간 분석 리포트 문구** — 페이지 최하단, 한국어 자동 생성 텍스트

### 새로 추가된 인터페이스 (page.tsx)
```typescript
interface SubSubEntry { name: string; saleAmount: number; qty: number }
interface SubCatEntry { sub: string; saleAmount: number; qty: number; subSubs: SubSubEntry[] }
interface MainCatEntry { main: string; saleAmount: number; qty: number; subs: SubCatEntry[] }
interface WeekCatStat { label: string; categories: MainCatEntry[] }
```

---

## 현재 UI 구조

```
매출 대시보드
├── [주차별] [월별]  ← 모드 탭
├── [전체] [EC(자사몰)] [EX(외부채널)]  ← 채널 탭
│
├── 주차별 모드
│   ├── 최신 주 요약 StatCards (실판매 / 판가율 / 수량 / 누적)
│   ├── ★ 전주 대비 매출 흐름 (4개 지표 카드)
│   ├── ★ 카테고리별 전주 대비 비교 테이블
│   ├── ★ 하락 카테고리 심층분석 (중분류·소분류)
│   ├── 주차별 누적 BarChart (1R/2R 스택)
│   └── 주차별 상세 테이블 (1R/2R 서브행)
│
├── 월별 모드
│   ├── 최신 월 요약 StatCards (실판매 / 판가율 / 수량 / 목표달성률)
│   ├── 월별 BarChart (1R/2R 스택)
│   └── 월별 진도표 (목표/달성률 포함, 1R/2R 서브행)
│
├── [공통] 판매채널별 매출 테이블 (1R/2R 서브행, 비중 배지)
├── [공통] 1R / 2R 현황 카드 2개
├── [공통] 상위 10개 상품 (1R 정상 / 2R 이월 나란히)
├── [공통] 카테고리별 매출 비중 (파이차트 + 대/중분류 테이블)
└── ★ 주간 분석 리포트 문구 (주차별 모드에서만)
```

★ = 이번 세션에서 추가된 항목

---

## 파일 목록

| 파일 | 역할 |
|------|------|
| `src/app/api/sales-dashboard/route.ts` | 시트 파싱·집계·API 응답 |
| `src/app/dashboard/sales-report/page.tsx` | 대시보드 UI |
| `src/lib/google-sheets.ts` | 시트 API 유틸 (변경 없음) |
| `src/components/sidebar.tsx` | "주간매출대시보드" 메뉴 추가됨 (변경 없음) |

---

## 잠재적 개선 항목 (미구현)

- [ ] 월별 모드에서도 전월 대비 카테고리 분석
- [ ] 분석 문구에 소분류까지 더 자세히 출력
- [ ] 전주 대비 상위 상품 변동 (신규 진입 / 하락 상품) 표시
- [ ] 채널별 전주 대비 비교
