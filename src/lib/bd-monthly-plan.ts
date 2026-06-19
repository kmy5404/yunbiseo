// BD 주간매출 — 월별 플랜 메모
// 사용자가 매월 알려주는 플랜 내용을 "YYYY-MM" 키로 채워 넣는다.
// (구글시트 5.월별플랜 탭은 자유서식이라 자동 파싱이 어려워, 여기에 직접 관리한다.)
// 예) "2026-06": "6월 플랜: 썸머 시즌오프 비플레이 출고 집중, 자사몰 쿠폰 프로모션 2주차 진행.",
export const BD_MONTHLY_PLAN: Record<string, string> = {
  // "2026-06": "여기에 6월 플랜을 적어주세요.",
};

export function getMonthlyPlan(year: number, month: number): string | null {
  const key = `${year}-${String(month).padStart(2, "0")}`;
  return BD_MONTHLY_PLAN[key] ?? null;
}
