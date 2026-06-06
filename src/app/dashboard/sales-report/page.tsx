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
const CHANNELS = ["EC","B2B","사내판매","폐쇄몰","EX"] as const;
type Channel = typeof CHANNELS[number];

function fmt(n: number) {
  return new Intl.NumberFormat("ko-KR").format(Math.round(n));
}
function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000
    ? `${(v / 10000).toFixed(1)}억`
    : `${v.toLocaleString("ko-KR")}만`;
}

interface WeekStat { saleAmount: number; tagAmount: number; qty: number; priceRate: number }
interface Product { code: string; name: string; saleAmount: number; tagAmount: number; priceRate: number; qty: number }
interface CatStat { main: string; total: number; pct: number; subs: { sub: string; total: number; pct: number }[] }
interface MonthlyProgress {
  year: number; month: number;
  saleAmount: number; tagAmount: number; priceRate: number;
  ecSaleAmount: number; ecTagAmount: number; ecPriceRate: number;
  bdTarget: number | null; ecTarget: number | null;
  bdAchievement: number | null; ecAchievement: number | null;
}
interface DashData {
  season: string;
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  thisWeek: WeekStat;
  lastYearSameWeek: WeekStat;
  yoyChange: number | null;
  weeklyTrend: { label: string; thisYear: number; lastYear: number }[];
  channelSummary: Record<Channel, WeekStat & { priceRate: number }>;
  topProducts: { channel: Channel; products: Product[] }[];
  categoryStats: CatStat[];
  monthlyProgress: MonthlyProgress;
}

function ProgressBar({ value, max, color = "bg-primary" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="w-full bg-muted rounded-full h-2.5">
      <div className={cn("h-2.5 rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function SalesReportPage() {
  const [season, setSeason] = useState<"SS" | "FW">("SS");
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<Channel>("EC");

  const load = useCallback(async (s: "SS" | "FW") => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/sales-dashboard?season=${s}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? "데이터 로드 실패");
      }
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(season); }, [season, load]);

  function switchSeason(s: "SS" | "FW") {
    setSeason(s);
  }

  const SeasonTabs = () => (
    <div className="flex gap-2 mb-4">
      {(["SS", "FW"] as const).map((s) => (
        <button
          key={s}
          onClick={() => switchSeason(s)}
          className={cn(
            "px-5 py-1.5 rounded-full text-sm font-medium border transition-colors",
            season === s
              ? "bg-primary text-primary-foreground border-primary"
              : "border-border hover:bg-muted"
          )}
        >
          {s === "SS" ? "🌸 SS (봄/여름)" : "🍂 FW (가을/겨울)"}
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

  const { thisWeek, lastYearSameWeek, yoyChange, weeklyTrend,
    channelSummary, topProducts, categoryStats, monthlyProgress } = data;

  const selProducts = topProducts.find((t) => t.channel === selectedChannel)?.products ?? [];
  const pieData = categoryStats.slice(0, 9).map((c) => ({ name: c.main, value: c.total, pct: c.pct }));
  const totalSale = Object.values(channelSummary).reduce((s, v) => s + v.saleAmount, 0);

  return (
    <PageShell>
      {/* 헤더 */}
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

      {/* 주간 매출 요약 */}
      <SectionIntro title={`${data.latestWeekLabel} 매출 요약`} className="mt-0 mb-3" />
      <StatsGrid>
        <StatCard
          label="실판매금액"
          value={`${fmtMan(thisWeek.saleAmount)}원`}
          description={`TAG금액 ${fmtMan(thisWeek.tagAmount)}원`}
          icon={TrendingUp}
        />
        <StatCard
          label="판가율"
          value={`${thisWeek.priceRate.toFixed(1)}%`}
          description="실판매금액 / TAG금액"
          icon={TrendingUp}
        />
        <StatCard
          label="판매수량"
          value={`${thisWeek.qty.toLocaleString()}개`}
          description="해당 주 총 판매량"
          icon={TrendingUp}
        />
        <StatCard
          label="전년 동일 주차 YoY"
          value={yoyChange !== null ? `${yoyChange >= 0 ? "+" : ""}${yoyChange.toFixed(1)}%` : "전년 데이터 없음"}
          description={
            yoyChange !== null
              ? `전년 ${fmtMan(lastYearSameWeek.saleAmount)}원`
              : "해당 기간 전년 데이터 없음"
          }
          icon={yoyChange !== null && yoyChange >= 0 ? TrendingUp : TrendingDown}
        />
      </StatsGrid>

      {/* 채널별 매출 요약 */}
      <SectionIntro title="채널별 매출 현황 (전체 기간)" className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="text-left py-2 pr-4">채널</th>
                <th className="text-right py-2 pr-4">실판매금액</th>
                <th className="text-right py-2 pr-4">TAG금액</th>
                <th className="text-right py-2 pr-4">판가율</th>
                <th className="text-right py-2 pr-4">비중</th>
                <th className="text-right py-2">수량</th>
              </tr>
            </thead>
            <tbody>
              {CHANNELS.map((ch) => {
                const v = channelSummary[ch];
                const share = totalSale > 0 ? (v.saleAmount / totalSale) * 100 : 0;
                return (
                  <tr key={ch} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-4 font-medium">
                      <Badge variant={ch === "EC" ? "default" : "outline"} className="text-xs">{ch}</Badge>
                    </td>
                    <td className="py-2 pr-4 text-right font-medium">{fmt(v.saleAmount)}원</td>
                    <td className="py-2 pr-4 text-right text-muted-foreground">{fmt(v.tagAmount)}원</td>
                    <td className="py-2 pr-4 text-right">{v.priceRate.toFixed(1)}%</td>
                    <td className="py-2 pr-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-xs w-10 text-right">{share.toFixed(1)}%</span>
                        <div className="w-16 bg-muted rounded-full h-1.5">
                          <div className="h-1.5 rounded-full bg-primary" style={{ width: `${share}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="py-2 text-right text-muted-foreground">{v.qty.toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* 최근 8주 추이 */}
      <SectionIntro title="최근 8주 매출 추이" className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={weeklyTrend} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickFormatter={(v: string) => v.replace(/^\d{4}-/, "")} />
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

      {/* 채널별 상위 10개 상품 */}
      <SectionIntro title="채널별 상위 10개 상품" className="mt-6 mb-3" />
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((ch) => (
              <button
                key={ch}
                onClick={() => setSelectedChannel(ch)}
                className={cn(
                  "px-3 py-1 rounded-full text-sm border transition-colors",
                  selectedChannel === ch
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border hover:bg-muted"
                )}
              >
                {ch}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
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
              {selProducts.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">해당 채널 데이터 없음</td></tr>
              ) : (
                selProducts.map((p, i) => (
                  <tr key={p.code} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-2 text-muted-foreground text-xs">{i + 1}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{p.code}</td>
                    <td className="py-2 pr-3">{p.name}</td>
                    <td className="py-2 pr-3 text-right font-medium">{fmt(p.saleAmount)}원</td>
                    <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(p.tagAmount)}원</td>
                    <td className="py-2 pr-3 text-right">{p.priceRate.toFixed(1)}%</td>
                    <td className="py-2 text-right text-muted-foreground">{p.qty.toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* 대분류/중분류별 매출 비중 */}
      <SectionIntro title="카테고리별 매출 비중" className="mt-6 mb-3" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">대분류 비중</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={95} label={false} labelLine={false}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: unknown) => `${fmt(Number(v))}원`} />
                <Legend formatter={(value: string) => {
                  const item = pieData.find(d => d.name === value);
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
                  <th className="text-left py-2 pr-3">대분류</th>
                  <th className="text-left py-2 pr-3">중분류</th>
                  <th className="text-right py-2 pr-3">실판매금액</th>
                  <th className="text-right py-2">비중</th>
                </tr>
              </thead>
              <tbody>
                {categoryStats.map((cat) => (
                  <>
                    <tr key={cat.main} className="border-b bg-muted/20 font-medium">
                      <td className="py-1.5 pr-3">{cat.main}</td>
                      <td className="py-1.5 pr-3 text-muted-foreground text-xs">전체</td>
                      <td className="py-1.5 pr-3 text-right">{fmt(cat.total)}원</td>
                      <td className="py-1.5 text-right">
                        <Badge variant="outline">{cat.pct.toFixed(1)}%</Badge>
                      </td>
                    </tr>
                    {cat.subs.map((sub) => (
                      <tr key={`${cat.main}-${sub.sub}`} className="border-b last:border-0">
                        <td className="py-1.5 pr-3 text-xs text-muted-foreground pl-3">↳</td>
                        <td className="py-1.5 pr-3 text-xs text-muted-foreground">{sub.sub || "미분류"}</td>
                        <td className="py-1.5 pr-3 text-right text-xs">{fmt(sub.total)}원</td>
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
      <SectionIntro
        title={`${monthlyProgress.year}년 ${monthlyProgress.month}월 판매 진도표`}
        className="mt-6 mb-3"
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 전체 BD */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              전체 BD 매출
              {monthlyProgress.bdAchievement !== null && (
                <Badge variant={monthlyProgress.bdAchievement >= 100 ? "default" : "outline"}>
                  달성률 {monthlyProgress.bdAchievement.toFixed(1)}%
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground mb-1">실판매금액</p>
                <p className="font-semibold">{fmtMan(monthlyProgress.saleAmount)}원</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">TAG금액</p>
                <p className="font-semibold">{fmtMan(monthlyProgress.tagAmount)}원</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">판가율</p>
                <p className="font-semibold">{monthlyProgress.priceRate.toFixed(1)}%</p>
              </div>
            </div>
            {monthlyProgress.bdTarget ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>달성: {fmtMan(monthlyProgress.saleAmount)}원</span>
                  <span>목표: {fmtMan(monthlyProgress.bdTarget)}원</span>
                </div>
                <ProgressBar
                  value={monthlyProgress.saleAmount}
                  max={monthlyProgress.bdTarget}
                  color={monthlyProgress.bdAchievement && monthlyProgress.bdAchievement >= 100 ? "bg-green-600" : "bg-primary"}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">목표 데이터 없음 (매출목표 시트 확인)</p>
            )}
          </CardContent>
        </Card>

        {/* 자사몰 EC */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              자사몰 (EC) 매출
              {monthlyProgress.ecAchievement !== null && (
                <Badge variant={monthlyProgress.ecAchievement >= 100 ? "default" : "outline"}>
                  달성률 {monthlyProgress.ecAchievement.toFixed(1)}%
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground mb-1">실판매금액</p>
                <p className="font-semibold">{fmtMan(monthlyProgress.ecSaleAmount)}원</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">TAG금액</p>
                <p className="font-semibold">{fmtMan(monthlyProgress.ecTagAmount)}원</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">판가율</p>
                <p className="font-semibold">{monthlyProgress.ecPriceRate.toFixed(1)}%</p>
              </div>
            </div>
            {monthlyProgress.ecTarget ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>달성: {fmtMan(monthlyProgress.ecSaleAmount)}원</span>
                  <span>목표: {fmtMan(monthlyProgress.ecTarget)}원</span>
                </div>
                <ProgressBar
                  value={monthlyProgress.ecSaleAmount}
                  max={monthlyProgress.ecTarget}
                  color={monthlyProgress.ecAchievement && monthlyProgress.ecAchievement >= 100 ? "bg-green-600" : "bg-primary"}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">목표 데이터 없음 (매출목표 시트 확인)</p>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
