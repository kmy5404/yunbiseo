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

type ViewKey = "전체" | "EC" | "EX";
type Season = "SS" | "FW";

function fmt(n: number) {
  return new Intl.NumberFormat("ko-KR").format(Math.round(n));
}
function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${v.toLocaleString("ko-KR")}만`;
}

interface SumStat { qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface Product { code: string; name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface CatStat {
  main: string; qty: number; total: number; tagTotal: number; priceRate: number; pct: number;
  subs: { sub: string; qty: number; total: number; pct: number }[];
}
interface MonthlyProgress {
  year: number; month: number;
  qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
  target: number | null; achievement: number | null;
}
interface ViewStats {
  thisWeek: SumStat;
  lastYearSameWeek: SumStat;
  yoyChange: number | null;
  weeklyTrend: { label: string; thisYear: number; lastYear: number }[];
  topProducts: Product[];
  categoryStats: CatStat[];
  roundSummary: { "1R": SumStat; "2R": SumStat };
  monthlyProgress: MonthlyProgress;
}
interface DashData {
  season: string;
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  views: Record<ViewKey, ViewStats>;
}

function ProgressBar({ pct, color = "bg-primary" }: { pct: number; color?: string }) {
  return (
    <div className="w-full bg-muted rounded-full h-2.5">
      <div className={cn("h-2.5 rounded-full transition-all", color)} style={{ width: `${Math.min(pct, 100)}%` }} />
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
  const [season, setSeason] = useState<Season>("SS");
  const [view, setView] = useState<ViewKey>("전체");
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (s: Season) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/sales-dashboard?season=${s}`);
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

  useEffect(() => { load(season); }, [season, load]);

  const SeasonTabs = () => (
    <div className="flex gap-2 mb-1">
      {(["SS", "FW"] as Season[]).map((s) => (
        <button key={s} onClick={() => setSeason(s)}
          className={cn("px-5 py-1.5 rounded-full text-sm font-medium border transition-colors",
            season === s ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted"
          )}>
          {s === "SS" ? "🌸 SS (봄/여름)" : "🍂 FW (가을/겨울)"}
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
        <SeasonTabs />
        <PageHeader title="주간 매출 대시보드" description="구글 시트 데이터를 불러오는 중..." />
        <div className="flex items-center justify-center h-64 text-muted-foreground">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> 로딩 중...
        </div>
      </PageShell>
    );
  }
  if (error || !data) {
    return (
      <PageShell>
        <SeasonTabs />
        <div className="flex flex-col items-center justify-center h-64 gap-4 text-muted-foreground">
          <p className="text-red-500">{error ?? "데이터 없음"}</p>
          <Button variant="outline" onClick={() => load(season)}>다시 시도</Button>
        </div>
      </PageShell>
    );
  }

  const vd = data.views[view];
  const { thisWeek, lastYearSameWeek, yoyChange, weeklyTrend, topProducts, categoryStats, roundSummary, monthlyProgress } = vd;
  const pieData = categoryStats.slice(0, 9).map((c) => ({ name: c.main, value: c.total, pct: c.pct }));

  return (
    <PageShell>
      <div className="flex items-center justify-between mb-2">
        <PageHeader
          title="주간 매출 대시보드"
          description={`${data.latestWeekLabel} 기준 · ${data.dataRange.from} ~ ${data.dataRange.to}`}
        />
        <Button variant="outline" size="sm" onClick={() => load(season)}>
          <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
        </Button>
      </div>

      <SeasonTabs />
      <ViewTabs />

      {/* 주간 매출 요약 */}
      <SectionIntro title={`${data.latestWeekLabel} 주간 매출 — ${view}`} className="mt-0 mb-3" />
      <StatsGrid>
        <StatCard label="실판매금액" value={`${fmtMan(thisWeek.saleAmount)}원`}
          description={`TAG금액 ${fmtMan(thisWeek.tagAmount)}원`} icon={TrendingUp} />
        <StatCard label="판가율" value={`${thisWeek.priceRate.toFixed(1)}%`}
          description="실판매금액 / TAG금액" icon={TrendingUp} />
        <StatCard label="판매수량" value={`${thisWeek.qty.toLocaleString()}개`}
          description="해당 주 총 판매량" icon={TrendingUp} />
        <StatCard
          label="전년 동일 주차 YoY"
          value={yoyChange !== null ? `${yoyChange >= 0 ? "+" : ""}${yoyChange.toFixed(1)}%` : "전년 데이터 없음"}
          description={yoyChange !== null ? `전년 ${fmtMan(lastYearSameWeek.saleAmount)}원` : "해당 기간 전년 데이터 없음"}
          icon={yoyChange !== null && yoyChange >= 0 ? TrendingUp : TrendingDown}
        />
      </StatsGrid>

      {/* 1R / 2R 요약 */}
      <SectionIntro title="1R / 2R 매출 현황 (전체 기간)" className="mt-6 mb-3" />
      <div className="grid grid-cols-2 gap-4">
        {(["1R", "2R"] as const).map((r) => {
          const s = roundSummary[r];
          return (
            <Card key={r}>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 mb-3">
                  <RoundBadge label={r} />
                  <span className="text-sm text-muted-foreground">
                    {r === "1R" ? "이월상품" : "정상상품"}
                  </span>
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

      {/* 최근 8주 추이 */}
      <SectionIntro title="최근 8주 실판매금액 추이" className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={weeklyTrend} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }}
                tickFormatter={(v: string) => v.replace(/^\d{4}-/, "")} />
              <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(v: unknown) => [`${fmt(Number(v))}원`, ""]}
                labelFormatter={(l: unknown) => String(l)}
              />
              <Legend />
              <Bar dataKey="thisYear" name="올해" fill="#0d6e6e" radius={[4,4,0,0]} />
              <Bar dataKey="lastYear" name="전년" fill="#b48353" radius={[4,4,0,0]} opacity={0.6} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* 상위 10개 상품 */}
      <SectionIntro title={`상위 10개 상품 — ${view}`} className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="text-left py-2 pr-2 w-6">#</th>
                <th className="text-left py-2 pr-3">스타일코드</th>
                <th className="text-left py-2 pr-3">상품명</th>
                <th className="text-right py-2 pr-3">실판매금액</th>
                <th className="text-right py-2 pr-3">TAG금액</th>
                <th className="text-right py-2 pr-3">판가율</th>
                <th className="text-right py-2">수량</th>
              </tr>
            </thead>
            <tbody>
              {topProducts.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">데이터 없음</td></tr>
              ) : topProducts.map((p, i) => (
                <tr key={p.code} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="py-2 pr-2 text-muted-foreground text-xs">{i + 1}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{p.code}</td>
                  <td className="py-2 pr-3">{p.name}</td>
                  <td className="py-2 pr-3 text-right font-medium">{fmt(p.saleAmount)}원</td>
                  <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(p.tagAmount)}원</td>
                  <td className="py-2 pr-3 text-right">{p.priceRate.toFixed(1)}%</td>
                  <td className="py-2 text-right text-muted-foreground">{p.qty.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* 카테고리 비중 */}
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

      {/* 월간 판매진도표 */}
      <SectionIntro title={`${monthlyProgress.year}년 ${monthlyProgress.month}월 판매 진도표 — ${view}`} className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4 space-y-5">
          {/* 전체 합계 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-4 border-b">
            <div>
              <p className="text-xs text-muted-foreground mb-1">실판매금액</p>
              <p className="text-lg font-semibold">{fmtMan(monthlyProgress.saleAmount)}원</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">TAG금액</p>
              <p className="text-lg font-semibold">{fmtMan(monthlyProgress.tagAmount)}원</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">판가율</p>
              <p className="text-lg font-semibold">{monthlyProgress.priceRate.toFixed(1)}%</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">수량</p>
              <p className="text-lg font-semibold">{monthlyProgress.qty.toLocaleString()}개</p>
            </div>
          </div>

          {/* 1R / 2R */}
          <div className="grid grid-cols-2 gap-4 pb-4 border-b">
            {(["1R", "2R"] as const).map((r) => {
              const s = monthlyProgress[r];
              return (
                <div key={r} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <RoundBadge label={r} />
                    <span className="text-xs text-muted-foreground">{r === "1R" ? "이월" : "정상"}</span>
                  </div>
                  <p className="text-sm font-medium">{fmtMan(s.saleAmount)}원</p>
                  <p className="text-xs text-muted-foreground">
                    TAG {fmtMan(s.tagAmount)}원 · 판가율 {s.priceRate.toFixed(1)}% · {s.qty.toLocaleString()}개
                  </p>
                </div>
              );
            })}
          </div>

          {/* 목표 달성률 */}
          {monthlyProgress.target ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">목표 달성률</span>
                  <Badge variant={monthlyProgress.achievement && monthlyProgress.achievement >= 100 ? "default" : "outline"}>
                    {monthlyProgress.achievement?.toFixed(1)}%
                  </Badge>
                </div>
                <span className="text-xs text-muted-foreground">목표: {fmtMan(monthlyProgress.target)}원</span>
              </div>
              <ProgressBar
                pct={monthlyProgress.achievement ?? 0}
                color={monthlyProgress.achievement && monthlyProgress.achievement >= 100 ? "bg-green-600" : "bg-primary"}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>달성: {fmtMan(monthlyProgress.saleAmount)}원</span>
                <span>잔여: {fmtMan(Math.max(monthlyProgress.target - monthlyProgress.saleAmount, 0))}원</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">목표 데이터 없음 — 매출목표 시트에 해당 월 목표를 입력해주세요.</p>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
