"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import {
  PageHeader, PageShell, SectionIntro, StatCard, StatsGrid,
} from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const PIE_COLORS = [
  "#0d6e6e","#b48353","#4a9d9d","#d4a06a","#6bbfbf",
  "#e8c080","#2d8a8a","#c49060","#8fd0d0","#f0d090",
];

type DashMode = "주차별" | "월별";
type ViewKey = "전체" | "EC" | "EX";

function fmt(n: number) {
  return new Intl.NumberFormat("ko-KR").format(Math.round(n));
}
function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${v.toLocaleString("ko-KR")}만`;
}

interface SumStat { qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface WeekStat {
  label: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
}
interface MonthStat {
  label: string; year: number; month: number;
  qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
  target: number | null; achievement: number | null;
}
interface Product { code: string; name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface CatStat {
  main: string; qty: number; total: number; tagTotal: number; priceRate: number; pct: number;
  subs: { sub: string; qty: number; total: number; pct: number }[];
}
interface ChannelStat {
  name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number; pct: number;
  "1R": SumStat; "2R": SumStat;
}
interface ViewData {
  weeks: WeekStat[];
  months: MonthStat[];
  topProducts: Product[];
  topProducts1R: Product[];
  topProducts2R: Product[];
  categoryStats: CatStat[];
  channelBreakdown: ChannelStat[];
  roundSummary: { "1R": SumStat; "2R": SumStat };
}
interface DashData {
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  views: Record<ViewKey, ViewData>;
}

function calcPriceRateDisplay(items: { saleAmount: number; tagAmount: number }[]) {
  const totalSale = items.reduce((s, c) => s + c.saleAmount, 0);
  const totalTag = items.reduce((s, c) => s + c.tagAmount, 0);
  return totalTag > 0 ? `${((totalSale / totalTag) * 100).toFixed(1)}%` : "—";
}

function ProgressBar({ pct, color = "bg-primary" }: { pct: number; color?: string }) {
  return (
    <div className="w-full bg-muted rounded-full h-2">
      <div className={cn("h-2 rounded-full transition-all", color)} style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  );
}

function RoundBadge({ label }: { label: string }) {
  return (
    <span className={cn(
      "inline-block px-2 py-0.5 rounded text-xs font-medium",
      label === "1R" ? "bg-blue-100 text-blue-700" : "bg-orange-100 text-orange-700"
    )}>{label}</span>
  );
}

export default function SalesReportPage() {
  const [mode, setMode] = useState<DashMode>("주차별");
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

  const ModeTabs = () => (
    <div className="flex gap-2 mb-1">
      {(["주차별", "월별"] as DashMode[]).map((m) => (
        <button key={m} onClick={() => setMode(m)}
          className={cn("px-5 py-1.5 rounded-full text-sm font-medium border transition-colors",
            mode === m ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted"
          )}>
          {m === "주차별" ? "📅 주차별" : "📆 월별"}
        </button>
      ))}
    </div>
  );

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

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="매출 대시보드" description="구글 시트 데이터를 불러오는 중..." />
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
          <Button variant="outline" onClick={() => load()}>다시 시도</Button>
        </div>
      </PageShell>
    );
  }

  const vd = data.views[view];
  const { weeks, months, topProducts1R, topProducts2R, categoryStats, channelBreakdown, roundSummary } = vd;
  const pieData = categoryStats.slice(0, 9).map((c) => ({ name: c.main, value: c.total, pct: c.pct }));
  const latestWeek = weeks[weeks.length - 1];
  const latestMonth = months[months.length - 1];
  const totalSale = weeks.reduce((s, w) => s + w.saleAmount, 0);

  // 주차별 차트: 데이터 수에 따라 너비 조정
  const weekChartWidth = Math.max(700, weeks.length * 58);

  return (
    <PageShell>
      <div className="flex items-center justify-between mb-2">
        <PageHeader
          title="매출 대시보드"
          description={`데이터 기간: ${data.dataRange.from} ~ ${data.dataRange.to}`}
        />
        <Button variant="outline" size="sm" onClick={() => load()}>
          <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
        </Button>
      </div>

      <ModeTabs />
      <ViewTabs />

      {/* ─── 주차별 ─── */}
      {mode === "주차별" && (
        <>
          {latestWeek && (
            <>
              <SectionIntro title={`${data.latestWeekLabel} 주간 매출 — ${view}`} className="mt-0 mb-3" />
              <StatsGrid>
                <StatCard label="실판매금액" value={`${fmtMan(latestWeek.saleAmount)}원`}
                  description={`TAG ${fmtMan(latestWeek.tagAmount)}원`} icon={TrendingUp} />
                <StatCard label="판가율" value={`${latestWeek.priceRate.toFixed(1)}%`}
                  description="실판매금액 / TAG금액" icon={TrendingUp} />
                <StatCard label="판매수량" value={`${latestWeek.qty.toLocaleString()}개`}
                  description="해당 주 총 판매량" icon={TrendingUp} />
                <StatCard label="누적 실판매" value={`${fmtMan(totalSale)}원`}
                  description="전체 기간 합계" icon={TrendingUp} />
              </StatsGrid>
            </>
          )}

          {/* 주차별 막대 차트 (가로 스크롤) */}
          <SectionIntro title={`주차별 실판매금액 — ${view}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4">
              <div className="overflow-x-auto">
                <BarChart width={weekChartWidth} height={260} data={weeks} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-40} textAnchor="end" height={60} interval={0} />
                  <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                  <Tooltip
                    formatter={(v: unknown, name: unknown) => [`${fmt(Number(v))}원`, String(name)]}
                    labelFormatter={(l: unknown) => String(l)}
                  />
                  <Legend />
                  <Bar dataKey="1R.saleAmount" name="1R(정상)" stackId="a" fill="#4a9d9d" />
                  <Bar dataKey="2R.saleAmount" name="2R(이월)" stackId="a" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </div>
            </CardContent>
          </Card>

          {/* 주차별 상세 테이블 */}
          <SectionIntro title="주차별 상세" className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4 overflow-x-auto">
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-background z-10">
                    <tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 pr-3 w-28">주차</th>
                      <th className="text-right py-2 pr-3">실판매금액</th>
                      <th className="text-right py-2 pr-3">TAG금액</th>
                      <th className="text-right py-2 pr-3">판가율</th>
                      <th className="text-right py-2">수량</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...weeks].reverse().map((w) => (
                      <>
                        <tr key={w.label}
                          className={cn("border-b font-medium",
                            w.label === data.latestWeekLabel ? "bg-primary/5" : "bg-muted/10"
                          )}>
                          <td className="py-2 pr-3">
                            {w.label}
                            {w.label === data.latestWeekLabel && (
                              <Badge variant="outline" className="ml-1 text-[10px] py-0">최신</Badge>
                            )}
                          </td>
                          <td className="py-2 pr-3 text-right">{fmt(w.saleAmount)}원</td>
                          <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(w.tagAmount)}원</td>
                          <td className="py-2 pr-3 text-right">{w.priceRate.toFixed(1)}%</td>
                          <td className="py-2 text-right text-muted-foreground">{w.qty.toLocaleString()}</td>
                        </tr>
                        {(["1R", "2R"] as const).map((r) => (
                          <tr key={`${w.label}-${r}`} className="border-b last:border-0 text-xs text-muted-foreground hover:bg-muted/20">
                            <td className="py-1.5 pr-3 pl-4 flex items-center gap-1">
                              <RoundBadge label={r} /><span>{r === "1R" ? "정상" : "이월"}</span>
                            </td>
                            <td className="py-1.5 pr-3 text-right">{fmt(w[r].saleAmount)}원</td>
                            <td className="py-1.5 pr-3 text-right">{fmt(w[r].tagAmount)}원</td>
                            <td className="py-1.5 pr-3 text-right">{w[r].priceRate.toFixed(1)}%</td>
                            <td className="py-1.5 text-right">{w[r].qty.toLocaleString()}</td>
                          </tr>
                        ))}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* ─── 월별 ─── */}
      {mode === "월별" && (
        <>
          {latestMonth && (
            <>
              <SectionIntro title={`${latestMonth.label} 매출 — ${view}`} className="mt-0 mb-3" />
              <StatsGrid>
                <StatCard label="실판매금액" value={`${fmtMan(latestMonth.saleAmount)}원`}
                  description={`TAG ${fmtMan(latestMonth.tagAmount)}원`} icon={TrendingUp} />
                <StatCard label="판가율" value={`${latestMonth.priceRate.toFixed(1)}%`}
                  description="실판매금액 / TAG금액" icon={TrendingUp} />
                <StatCard label="판매수량" value={`${latestMonth.qty.toLocaleString()}개`}
                  description="해당 월 총 판매량" icon={TrendingUp} />
                <StatCard
                  label="목표 달성률"
                  value={latestMonth.achievement != null ? `${latestMonth.achievement.toFixed(1)}%` : "목표 없음"}
                  description={latestMonth.target ? `목표 ${fmtMan(latestMonth.target)}원` : ""}
                  icon={latestMonth.achievement && latestMonth.achievement >= 100 ? TrendingUp : TrendingDown}
                />
              </StatsGrid>
            </>
          )}

          {/* 월별 막대 차트 */}
          <SectionIntro title={`월별 실판매금액 — ${view}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={months} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                  <Tooltip
                    formatter={(v: unknown, name: unknown) => [`${fmt(Number(v))}원`, String(name)]}
                    labelFormatter={(l: unknown) => String(l)}
                  />
                  <Legend />
                  <Bar dataKey="1R.saleAmount" name="1R(정상)" stackId="a" fill="#4a9d9d" />
                  <Bar dataKey="2R.saleAmount" name="2R(이월)" stackId="a" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 월별 상세 테이블 */}
          <SectionIntro title="월별 판매 진도표" className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 pr-3">월</th>
                    <th className="text-right py-2 pr-3">실판매금액</th>
                    <th className="text-right py-2 pr-3">TAG금액</th>
                    <th className="text-right py-2 pr-3">판가율</th>
                    <th className="text-right py-2 pr-3">수량</th>
                    <th className="text-right py-2 pr-3">목표</th>
                    <th className="text-right py-2 w-32">달성률</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <>
                      <tr key={m.label} className="border-b bg-muted/10 font-medium">
                        <td className="py-2 pr-3">{m.label}</td>
                        <td className="py-2 pr-3 text-right">{fmt(m.saleAmount)}원</td>
                        <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(m.tagAmount)}원</td>
                        <td className="py-2 pr-3 text-right">{m.priceRate.toFixed(1)}%</td>
                        <td className="py-2 pr-3 text-right text-muted-foreground">{m.qty.toLocaleString()}</td>
                        <td className="py-2 pr-3 text-right text-muted-foreground">
                          {m.target ? `${fmtMan(m.target)}원` : "—"}
                        </td>
                        <td className="py-2 text-right">
                          {m.achievement != null ? (
                            <div className="flex flex-col items-end gap-1">
                              <Badge variant={m.achievement >= 100 ? "default" : "outline"}>
                                {m.achievement.toFixed(1)}%
                              </Badge>
                              <div className="w-20">
                                <ProgressBar pct={m.achievement} color={m.achievement >= 100 ? "bg-green-600" : "bg-primary"} />
                              </div>
                            </div>
                          ) : "—"}
                        </td>
                      </tr>
                      {(["1R", "2R"] as const).map((r) => (
                        <tr key={`${m.label}-${r}`} className="border-b last:border-0 text-xs text-muted-foreground hover:bg-muted/20">
                          <td className="py-1.5 pr-3 pl-4 flex items-center gap-1">
                            <RoundBadge label={r} /><span>{r === "1R" ? "정상" : "이월"}</span>
                          </td>
                          <td className="py-1.5 pr-3 text-right">{fmt(m[r].saleAmount)}원</td>
                          <td className="py-1.5 pr-3 text-right">{fmt(m[r].tagAmount)}원</td>
                          <td className="py-1.5 pr-3 text-right">{m[r].priceRate.toFixed(1)}%</td>
                          <td className="py-1.5 pr-3 text-right">{m[r].qty.toLocaleString()}</td>
                          <td className="py-1.5 pr-3" /><td className="py-1.5" />
                        </tr>
                      ))}
                    </>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      {/* ─── 공통: 판매채널별 매출 ─── */}
      <SectionIntro title={`판매채널별 매출 — ${view}`} className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="text-left py-2 pr-3">판매채널</th>
                <th className="text-right py-2 pr-3">실판매금액</th>
                <th className="text-right py-2 pr-3">TAG금액</th>
                <th className="text-right py-2 pr-3">판가율</th>
                <th className="text-right py-2 pr-3">수량</th>
                <th className="text-right py-2">비중</th>
              </tr>
            </thead>
            <tbody>
              {channelBreakdown.map((c) => (
                <>
                  <tr key={c.name} className="border-b bg-muted/10 font-medium">
                    <td className="py-2 pr-3">{c.name}</td>
                    <td className={`py-2 pr-3 text-right ${c.saleAmount < 0 ? "text-red-500" : ""}`}>
                      {fmt(c.saleAmount)}원
                    </td>
                    <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(c.tagAmount)}원</td>
                    <td className="py-2 pr-3 text-right">{c.priceRate.toFixed(1)}%</td>
                    <td className={`py-2 pr-3 text-right text-muted-foreground ${c.qty < 0 ? "text-red-500" : ""}`}>
                      {c.qty.toLocaleString()}
                    </td>
                    <td className="py-2 text-right">
                      <Badge variant="outline">{c.pct.toFixed(1)}%</Badge>
                    </td>
                  </tr>
                  {(["1R", "2R"] as const).map((r) => (
                    <tr key={`${c.name}-${r}`} className="border-b text-xs text-muted-foreground hover:bg-muted/20">
                      <td className="py-1.5 pr-3 pl-4 flex items-center gap-1">
                        <RoundBadge label={r} /><span>{r === "1R" ? "정상" : "이월"}</span>
                      </td>
                      <td className="py-1.5 pr-3 text-right">{fmt(c[r].saleAmount)}원</td>
                      <td className="py-1.5 pr-3 text-right">{fmt(c[r].tagAmount)}원</td>
                      <td className="py-1.5 pr-3 text-right">{c[r].priceRate.toFixed(1)}%</td>
                      <td className="py-1.5 pr-3 text-right">{c[r].qty.toLocaleString()}</td>
                      <td className="py-1.5" />
                    </tr>
                  ))}
                </>
              ))}
              {/* 합계 행 */}
              <tr className="border-t-2 bg-muted/30 font-semibold">
                <td className="py-2 pr-3">합계</td>
                <td className="py-2 pr-3 text-right">
                  {fmt(channelBreakdown.reduce((s, c) => s + c.saleAmount, 0))}원
                </td>
                <td className="py-2 pr-3 text-right text-muted-foreground">
                  {fmt(channelBreakdown.reduce((s, c) => s + c.tagAmount, 0))}원
                </td>
                <td className="py-2 pr-3 text-right">
                  {calcPriceRateDisplay(channelBreakdown)}
                </td>
                <td className="py-2 pr-3 text-right text-muted-foreground">
                  {channelBreakdown.reduce((s, c) => s + c.qty, 0).toLocaleString()}
                </td>
                <td className="py-2 text-right">100%</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* ─── 공통: 1R / 2R ─── */}
      <SectionIntro title="1R / 2R 매출 현황 (전체 기간)" className="mt-6 mb-3" />
      <div className="grid grid-cols-2 gap-4">
        {(["1R", "2R"] as const).map((r) => {
          const s = roundSummary[r];
          return (
            <Card key={r}>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 mb-3">
                  <RoundBadge label={r} />
                  <span className="text-sm text-muted-foreground">{r === "1R" ? "정상상품" : "이월상품"}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">실판매금액</p>
                    <p className="font-semibold">{fmtMan(s.saleAmount)}원</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">TAG금액</p>
                    <p className="font-semibold">{fmtMan(s.tagAmount)}원</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">판가율</p>
                    <p className="font-semibold">{s.priceRate.toFixed(1)}%</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2">수량: {s.qty.toLocaleString()}개</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ─── 공통: 상위 10개 상품 (1R / 2R) ─── */}
      <SectionIntro title={`상위 10개 상품 — ${view}`} className="mt-6 mb-3" />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {([["1R", topProducts1R], ["2R", topProducts2R]] as const).map(([round, products]) => (
          <Card key={round}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <RoundBadge label={round} />
                {round === "1R" ? "정상상품" : "이월상품"} 상위 10
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 pr-2 w-6">#</th>
                    <th className="text-left py-2 pr-2">스타일코드</th>
                    <th className="text-left py-2 pr-2">상품명</th>
                    <th className="text-right py-2 pr-2">실판매금액</th>
                    <th className="text-right py-2">판가율</th>
                  </tr>
                </thead>
                <tbody>
                  {products.length === 0 ? (
                    <tr><td colSpan={5} className="py-6 text-center text-muted-foreground text-xs">데이터 없음</td></tr>
                  ) : products.map((p, i) => (
                    <tr key={p.code} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="py-2 pr-2 text-muted-foreground text-xs">{i + 1}</td>
                      <td className="py-2 pr-2 font-mono text-xs">{p.code}</td>
                      <td className="py-2 pr-2 text-xs truncate max-w-[100px]" title={p.name}>{p.name}</td>
                      <td className="py-2 pr-2 text-right font-medium text-xs">{fmt(p.saleAmount)}원</td>
                      <td className="py-2 text-right text-xs">{p.priceRate.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ─── 공통: 카테고리별 매출 비중 ─── */}
      <SectionIntro title="카테고리별 매출 비중" className="mt-6 mb-3" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">대분류 비중</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                  outerRadius={95} label={false} labelLine={false}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: unknown) => `${fmt(Number(v))}원`} />
                <Legend formatter={(value: string) => {
                  const item = pieData.find((d) => d.name === value);
                  return `${value} ${item ? item.pct.toFixed(1) + "%" : ""}`;
                }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">대분류 / 중분류 상세</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 pr-2">대분류</th>
                  <th className="text-left py-2 pr-2">중분류</th>
                  <th className="text-right py-2 pr-2">실판매금액</th>
                  <th className="text-right py-2 pr-2">TAG금액</th>
                  <th className="text-right py-2 pr-2">판가율</th>
                  <th className="text-right py-2">비중</th>
                </tr>
              </thead>
              <tbody>
                {categoryStats.map((cat) => (
                  <>
                    <tr key={cat.main} className="border-b bg-muted/20 font-medium">
                      <td className="py-1.5 pr-2">{cat.main}</td>
                      <td className="py-1.5 pr-2 text-xs text-muted-foreground">전체</td>
                      <td className="py-1.5 pr-2 text-right">{fmt(cat.total)}원</td>
                      <td className="py-1.5 pr-2 text-right text-muted-foreground">{fmt(cat.tagTotal)}원</td>
                      <td className="py-1.5 pr-2 text-right">{cat.priceRate.toFixed(1)}%</td>
                      <td className="py-1.5 text-right"><Badge variant="outline">{cat.pct.toFixed(1)}%</Badge></td>
                    </tr>
                    {cat.subs.map((sub) => (
                      <tr key={`${cat.main}-${sub.sub}`} className="border-b last:border-0">
                        <td className="py-1.5 pr-2 pl-3 text-xs text-muted-foreground">↳</td>
                        <td className="py-1.5 pr-2 text-xs text-muted-foreground">{sub.sub || "미분류"}</td>
                        <td className="py-1.5 pr-2 text-right text-xs">{fmt(sub.total)}원</td>
                        <td className="py-1.5 pr-2 text-right text-xs text-muted-foreground">—</td>
                        <td className="py-1.5 pr-2 text-right text-xs">—</td>
                        <td className="py-1.5 text-right text-xs text-muted-foreground">{sub.pct.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
