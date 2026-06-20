"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader, PageShell, SectionIntro } from "@/components/page-shell";
import { WeatherCalendar } from "./weather-calendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type ViewKey = "전체" | "EC" | "EX";

function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${v.toLocaleString("ko-KR")}만`;
}

interface SumStat { qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface WeekStat {
  label: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
}
interface Product { code: string; name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface ChannelStat {
  name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number; pct: number;
  "1R": SumStat; "2R": SumStat;
}
interface SubSubEntry { name: string; saleAmount: number; qty: number }
interface SubCatEntry { sub: string; saleAmount: number; qty: number; subSubs: SubSubEntry[] }
interface MainCatEntry {
  main: string; saleAmount: number; qty: number;
  r1: { saleAmount: number; qty: number };
  r2: { saleAmount: number; qty: number };
  subs: SubCatEntry[];
}
interface WeekCatStat { label: string; categories: MainCatEntry[] }
interface LyForecastSubCat { sub: string; saleAmount: number; qty: number }
interface LyForecastRound { "1R": LyForecastSubCat[]; "2R": LyForecastSubCat[] }
interface LyForecastWeek { label: string; EC: LyForecastRound; EX: LyForecastRound }

interface ViewData {
  weeks: WeekStat[];
  topProducts1R: Product[];
  topProducts2R: Product[];
  channelBreakdown: ChannelStat[];
  weeklyCategories: WeekCatStat[];
}
interface DashData {
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  lyForecast: LyForecastWeek[];
  views: Record<ViewKey, ViewData>;
}

export default function StrategyPage() {
  const [view, setView] = useState<ViewKey>("전체");
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/sales-dashboard");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? "로드 실패");
      }
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "오류 발생");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="전략" description="데이터 불러오는 중..." />
        <div className="flex items-center justify-center h-64 text-muted-foreground">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> 로딩 중...
        </div>
      </PageShell>
    );
  }
  if (error || !data) {
    return (
      <PageShell>
        <div className="flex flex-col items-center justify-center h-64 gap-4 text-muted-foreground">
          <p className="text-red-500">{error ?? "데이터 없음"}</p>
          <Button variant="outline" onClick={load}>다시 시도</Button>
        </div>
      </PageShell>
    );
  }

  const vd = data.views[view];
  const { weeks, weeklyCategories, channelBreakdown, topProducts1R, topProducts2R } = vd;
  const latestWeek = weeks[weeks.length - 1];
  const prevWeek = weeks[weeks.length - 2];

  const currWkCat = weeklyCategories[weeklyCategories.length - 1];
  const prevWkCat = weeklyCategories[weeklyCategories.length - 2];

  const currCatMap = new Map<string, MainCatEntry>(currWkCat?.categories.map((c) => [c.main, c]) ?? []);
  const prevCatMap = new Map<string, MainCatEntry>(prevWkCat?.categories.map((c) => [c.main, c]) ?? []);
  const allCatKeys = new Set([...currCatMap.keys(), ...prevCatMap.keys()]);

  const catDiffs = [...allCatKeys].map((main) => {
    const ce = currCatMap.get(main);
    const pe = prevCatMap.get(main);
    const curr = ce?.saleAmount ?? 0;
    const prev = pe?.saleAmount ?? 0;
    const diff = curr - prev;
    const diffPct = prev > 0 ? (diff / prev) * 100 : curr > 0 ? 100 : 0;
    return { main, curr, prev, diff, diffPct, entry: ce, prevEntry: pe };
  }).sort((a, b) => a.diff - b.diff);

  const droppedCats = catDiffs.filter((c) => c.diff < 0);
  const risingCats = catDiffs.filter((c) => c.diff > 0);

  const ViewTabs = () => (
    <div className="flex gap-2 mb-4 border-b pb-3">
      {(["전체", "EC", "EX"] as ViewKey[]).map((v) => (
        <button key={v} onClick={() => setView(v)}
          className={cn("px-4 py-1.5 rounded-full text-sm font-medium border transition-colors",
            view === v ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted"
          )}>
          {v === "EC" ? "🏪 EC (자사몰)" : v === "EX" ? "🌐 EX (외부채널)" : "📊 전체"}
        </button>
      ))}
    </div>
  );

  return (
    <PageShell>
      <div className="flex items-center justify-between mb-2">
        <PageHeader
          title="전략"
          description={`데이터 기간: ${data.dataRange.from} ~ ${data.dataRange.to}`}
        />
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
        </Button>
      </div>

      <ViewTabs />

      {/* ─── 차주·차차주 푸시 추천 ─── */}
      {data.lyForecast && data.lyForecast.length > 0 && (
        <>
          <SectionIntro title="📈 차주·차차주 푸시 추천 — 작년 동기 기준" className="mt-2 mb-3" />
          <p className="text-xs text-muted-foreground mb-3 -mt-2">
            작년 동일 주차의 EC·EX 채널별 / 1R(정상)·2R(이월) 중분류 실판매 상위 기준으로 푸시 카테고리를 추천합니다.
          </p>
          <div className="space-y-4">
            {data.lyForecast.map((week, wi) => (
              <Card key={week.label} className={wi === 0 ? "border-indigo-200 bg-indigo-50/40" : "border-violet-200 bg-violet-50/30"}>
                <div className={cn(
                  "px-4 py-2.5 rounded-t-xl border-b text-sm font-semibold flex items-center gap-2",
                  wi === 0 ? "bg-indigo-100/60 border-indigo-200 text-indigo-800" : "bg-violet-100/50 border-violet-200 text-violet-800"
                )}>
                  {wi === 0 ? "📅 차주" : "📅 차차주"}
                  <span className="font-normal text-xs opacity-70">작년 {week.label} 실적 기준</span>
                </div>
                <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(["EC", "EX"] as const).map((ch) =>
                    (["1R", "2R"] as const).map((r) => {
                      const items = week[ch][r];
                      const bgColor = ch === "EC"
                        ? r === "1R" ? "bg-teal-50 border-teal-200" : "bg-teal-50/40 border-teal-100"
                        : r === "1R" ? "bg-sky-50 border-sky-200" : "bg-sky-50/40 border-sky-100";
                      const labelColor = ch === "EC" ? "text-teal-700" : "text-sky-700";
                      return (
                        <div key={`${ch}-${r}`} className={cn("rounded-lg border p-3", bgColor)}>
                          <p className={cn("text-xs font-bold mb-2", labelColor)}>
                            {ch} · {r === "1R" ? "1R 정상" : "2R 이월"}
                          </p>
                          {items.length === 0 ? (
                            <p className="text-xs text-muted-foreground">데이터 없음</p>
                          ) : (
                            <ol className="space-y-1">
                              {items.map((item, idx) => (
                                <li key={item.sub} className="flex items-start gap-1 text-xs">
                                  <span className="text-muted-foreground shrink-0 w-4">{idx + 1}.</span>
                                  <span className="flex-1 truncate" title={item.sub}>{item.sub || "미분류"}</span>
                                  <span className="text-muted-foreground shrink-0 ml-1">{fmtMan(item.saleAmount)}</span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* ─── 매출 전략 제안 ─── */}
      {latestWeek && (
        <>
          <SectionIntro title={`💡 매출 전략 제안 — ${view}`} className="mt-8 mb-3" />
          <p className="text-xs text-muted-foreground mb-3 -mt-2">
            이번 주 실적 데이터를 자동 분석해 다음 주 매출을 높이기 위한 실행 전략입니다.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {prevWeek && droppedCats.length > 0 && (
              <Card className="border-red-200 bg-red-50/30">
                <CardHeader className="pb-2 pt-4">
                  <CardTitle className="text-sm font-semibold text-red-700 flex items-center gap-2">
                    🚨 하락 카테고리 즉시 대응
                    <Badge variant="outline" className="text-xs font-normal text-red-500 border-red-300">{droppedCats.length}개</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pb-4 space-y-3">
                  {droppedCats.slice(0, 3).map((cat) => {
                    const topSub = [...(cat.entry?.subs ?? [])].sort((a, b) => b.saleAmount - a.saleAmount)[0];
                    return (
                      <div key={cat.main} className="border-l-2 border-red-300 pl-3">
                        <p className="text-sm font-medium text-red-800 flex items-center gap-1.5">
                          {cat.main}
                          <span className="text-xs font-normal text-red-500">
                            {fmtMan(Math.abs(cat.diff))}원↓ ({Math.abs(cat.diffPct).toFixed(0)}%)
                          </span>
                        </p>
                        {topSub && <p className="text-xs text-muted-foreground">집중 중분류: {topSub.sub}</p>}
                        <p className="text-xs text-red-700 mt-0.5">
                          {Math.abs(cat.diffPct) > 30
                            ? "긴급 기획전 또는 추가 할인 쿠폰 발행 검토"
                            : Math.abs(cat.diffPct) > 10
                            ? "배너 노출 강화 및 할인율 상향 검토"
                            : "상품 순서 재배치 및 소폭 프로모션 검토"}
                        </p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {risingCats.length > 0 && (
              <Card className="border-emerald-200 bg-emerald-50/30">
                <CardHeader className="pb-2 pt-4">
                  <CardTitle className="text-sm font-semibold text-emerald-700 flex items-center gap-2">
                    💪 상승 카테고리 모멘텀 강화
                    <Badge variant="outline" className="text-xs font-normal text-emerald-500 border-emerald-300">{risingCats.length}개</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pb-4 space-y-3">
                  {[...risingCats].sort((a, b) => b.diff - a.diff).slice(0, 3).map((cat) => (
                    <div key={cat.main} className="border-l-2 border-emerald-300 pl-3">
                      <p className="text-sm font-medium text-emerald-800 flex items-center gap-1.5">
                        {cat.main}
                        <span className="text-xs font-normal text-emerald-500">+{fmtMan(cat.diff)}원 (+{cat.diffPct.toFixed(0)}%)</span>
                      </p>
                      <p className="text-xs text-emerald-700 mt-0.5">
                        {cat.diffPct > 30
                          ? "높은 성장세 — 재고 확보 및 메인 배너 최우선 배치"
                          : "상위 노출 유지 및 연관 상품 크로스셀링 검토"}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {(() => {
              const r2Amt = latestWeek["2R"].saleAmount;
              const r2Ratio = latestWeek.saleAmount > 0 ? (r2Amt / latestWeek.saleAmount) * 100 : 0;
              if (r2Ratio < 5 || r2Amt <= 0) return null;
              return (
                <Card className="border-orange-200 bg-orange-50/30">
                  <CardHeader className="pb-2 pt-4">
                    <CardTitle className="text-sm font-semibold text-orange-700 flex items-center gap-2">
                      🏷️ 이월(2R) 재고 소진 전략
                      <Badge variant="outline" className="text-xs font-normal text-orange-500 border-orange-300">
                        비중 {r2Ratio.toFixed(1)}%
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pb-4 space-y-2">
                    <div className="border-l-2 border-orange-300 pl-3">
                      <p className="text-sm">이월 실판매 {fmtMan(r2Amt)}원 · 판가율 {latestWeek["2R"].priceRate.toFixed(1)}%</p>
                      <p className="text-xs text-orange-700 mt-1">
                        {r2Ratio > 40
                          ? "이월 비중 높음 — 번들 구성(세트상품) 또는 타임세일로 빠른 소진 권장"
                          : r2Ratio > 20
                          ? "이월 기획전 또는 추가 할인 쿠폰으로 회전율 제고"
                          : "이월 상품 '한정특가' 배너 노출 강화"}
                      </p>
                    </div>
                    {topProducts2R.length > 0 && (
                      <div className="pl-3">
                        <p className="text-xs text-muted-foreground mb-1">소진 우선 품번</p>
                        <div className="flex flex-wrap gap-1">
                          {topProducts2R.slice(0, 4).map((p) => (
                            <span key={p.code} className="text-xs bg-orange-100 text-orange-800 px-2 py-0.5 rounded font-mono">
                              {p.code}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })()}

            {prevWeek && (() => {
              const diff = latestWeek.priceRate - prevWeek.priceRate;
              if (Math.abs(diff) < 1) return null;
              const isDown = diff < 0;
              return (
                <Card className="border-yellow-200 bg-yellow-50/30">
                  <CardHeader className="pb-2 pt-4">
                    <CardTitle className="text-sm font-semibold text-yellow-700 flex items-center gap-2">
                      💰 판가율 {isDown ? "회복" : "유지"} 전략
                      <span className={cn("text-xs font-normal", isDown ? "text-red-500" : "text-emerald-600")}>
                        {isDown ? `${diff.toFixed(1)}%p 하락` : `+${diff.toFixed(1)}%p 상승`}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pb-4">
                    <div className="border-l-2 border-yellow-300 pl-3">
                      <p className="text-sm">현재 {latestWeek.priceRate.toFixed(1)}% → 전주 {prevWeek.priceRate.toFixed(1)}%</p>
                      <p className="text-xs text-yellow-700 mt-1">
                        {isDown
                          ? Math.abs(diff) > 5
                            ? "급격한 판가율 하락 — 과도 할인 상품 노출 비중 재검토, 정가 상품 상단 배치 권장"
                            : "소폭 하락 — 할인 이벤트 비중 점검 및 판가율 높은 카테고리 노출 강화"
                          : "판가율 상승세 유지 — 현행 할인 정책 기조 유지 권장"}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {channelBreakdown.length > 1 && (() => {
              const sorted = [...channelBreakdown].sort((a, b) => b.pct - a.pct);
              const top = sorted[0];
              const weakChs = sorted.filter((c) => c.pct > 0 && c.pct < 10);
              if ((top?.pct ?? 0) < 50 && weakChs.length === 0) return null;
              return (
                <Card className="border-blue-200 bg-blue-50/30">
                  <CardHeader className="pb-2 pt-4">
                    <CardTitle className="text-sm font-semibold text-blue-700 flex items-center gap-2">
                      🌐 채널 매출 전략
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pb-4 space-y-2">
                    {(top?.pct ?? 0) >= 50 && (
                      <div className="border-l-2 border-blue-300 pl-3">
                        <p className="text-sm">{top.name} 집중도 {top.pct.toFixed(1)}%</p>
                        <p className="text-xs text-blue-700 mt-0.5">
                          {(top?.pct ?? 0) >= 80
                            ? "특정 채널 의존도 매우 높음 — 복수 채널 분산 전략 검토"
                            : "주력 채널 강점 유지하되 타 채널 소폭 강화로 리스크 분산 권장"}
                        </p>
                      </div>
                    )}
                    {weakChs.slice(0, 2).map((ch) => (
                      <div key={ch.name} className="border-l-2 border-blue-200 pl-3">
                        <p className="text-sm">
                          {ch.name} 비중 {ch.pct.toFixed(1)}%{" "}
                          <span className="text-xs text-muted-foreground">(저조)</span>
                        </p>
                        <p className="text-xs text-blue-700 mt-0.5">채널 전용 프로모션 또는 노출 상품 구성 재검토 권장</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })()}

            {topProducts1R.length > 0 && (
              <Card className="border-indigo-200 bg-indigo-50/30">
                <CardHeader className="pb-2 pt-4">
                  <CardTitle className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
                    ⭐ TOP 상품 집중 노출 전략
                  </CardTitle>
                </CardHeader>
                <CardContent className="pb-4">
                  <div className="border-l-2 border-indigo-300 pl-3 space-y-1.5">
                    <p className="text-xs text-muted-foreground">1R(정상) 상위 상품 — 메인 배너·검색 상단 우선 배치</p>
                    {topProducts1R.slice(0, 3).map((p, i) => (
                      <div key={p.code} className="flex items-center gap-2">
                        <span className="text-xs font-bold text-indigo-600 w-4 shrink-0">{i + 1}</span>
                        <span className="font-mono text-xs shrink-0">{p.code}</span>
                        <span className="text-xs text-muted-foreground truncate flex-1" title={p.name}>{p.name}</span>
                        <span className="text-xs font-medium shrink-0">{fmtMan(p.saleAmount)}원</span>
                      </div>
                    ))}
                    <p className="text-xs text-indigo-700 mt-1.5">베스트 상품은 홈 배너·SNS 소재·이메일 마케팅에 우선 활용</p>
                  </div>
                </CardContent>
              </Card>
            )}

          </div>
        </>
      )}

      <WeatherCalendar />
    </PageShell>
  );
}
