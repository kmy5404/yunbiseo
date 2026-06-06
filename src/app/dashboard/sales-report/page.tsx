"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RefreshCw, TrendingDown, TrendingUp } from "lucide-react";

import {
  PageHeader,
  PageShell,
  SectionIntro,
  StatCard,
  StatsGrid,
} from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const PIE_COLORS = [
  "#0d6e6e", "#b48353", "#4a9d9d", "#d4a06a", "#6bbfbf",
  "#e8c080", "#2d8a8a", "#c49060", "#8fd0d0", "#f0d090",
];

function fmt(n: number) {
  return new Intl.NumberFormat("ko-KR").format(Math.round(n));
}
function fmtMan(n: number) {
  return `${Math.round(n / 10000).toLocaleString("ko-KR")}만`;
}

interface DashboardData {
  currentWeek: string;
  thisWeek: { saleAmount: number; supplyAmount: number; qty: number; priceRate: number };
  lastYearSameWeek: { saleAmount: number; supplyAmount: number; qty: number; priceRate: number };
  yoyChange: number | null;
  weeklyTrend: { key: string; label: string; thisYear: number; lastYear: number }[];
  topProducts: {
    channel: string;
    products: { code: string; name: string; styleNo: string; total: number; qty: number }[];
  }[];
  categoryStats: {
    main: string;
    total: number;
    percentage: number;
    subs: { sub: string; total: number; percentage: number }[];
  }[];
  monthlyProgress: {
    year: number;
    month: number;
    saleAmount: number;
    supplyAmount: number;
    priceRate: number;
    target: number | null;
    achievement: number | null;
  };
}

export default function SalesReportPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/sales-dashboard");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "데이터 로드 실패");
      }
      const json = await res.json();
      setData(json);
      if (json.topProducts?.length > 0) setSelectedChannel(json.topProducts[0].channel);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="주간 매출 대시보드" description="구글 시트 데이터를 불러오는 중..." />
        <div className="flex items-center justify-center h-64 text-muted-foreground">
          <RefreshCw className="w-6 h-6 animate-spin mr-2" />
          데이터 로딩 중...
        </div>
      </PageShell>
    );
  }

  if (error || !data) {
    return (
      <PageShell>
        <PageHeader title="주간 매출 대시보드" />
        <div className="flex flex-col items-center justify-center h-64 gap-4 text-muted-foreground">
          <p className="text-red-500">{error ?? "데이터가 없습니다."}</p>
          <Button variant="outline" onClick={load}>다시 시도</Button>
        </div>
      </PageShell>
    );
  }

  const { thisWeek, lastYearSameWeek, yoyChange, weeklyTrend, topProducts, categoryStats, monthlyProgress } = data;

  const selectedProducts = topProducts.find((t) => t.channel === selectedChannel)?.products ?? [];

  const pieData = categoryStats.slice(0, 8).map((c) => ({
    name: c.main,
    value: c.total,
    pct: c.percentage,
  }));

  return (
    <PageShell>
      <div className="flex items-center justify-between mb-4">
        <PageHeader
          title="주간 매출 대시보드"
          description={`${data.currentWeek} 기준 · 구글 시트 실시간 연동`}
        />
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
        </Button>
      </div>

      {/* 주간 매출 요약 */}
      <SectionIntro title="이번 주 매출 요약" className="mt-0 mb-3" />
      <StatsGrid>
        <StatCard
          label="이번 주 매출"
          value={`${fmtMan(thisWeek.saleAmount)}원`}
          description={`공급금액 ${fmtMan(thisWeek.supplyAmount)}원`}
          icon={TrendingUp}
        />
        <StatCard
          label="전년 동일 주차"
          value={`${fmtMan(lastYearSameWeek.saleAmount)}원`}
          description={`공급금액 ${fmtMan(lastYearSameWeek.supplyAmount)}원`}
          icon={TrendingUp}
        />
        <StatCard
          label="전년 대비(YoY)"
          value={
            yoyChange !== null
              ? `${yoyChange >= 0 ? "+" : ""}${yoyChange.toFixed(1)}%`
              : "데이터 없음"
          }
          description={yoyChange !== null ? (yoyChange >= 0 ? "전년 대비 증가" : "전년 대비 감소") : "전년 데이터 없음"}
          icon={yoyChange !== null && yoyChange >= 0 ? TrendingUp : TrendingDown}
        />
        <StatCard
          label="이번 주 판가율"
          value={`${thisWeek.priceRate.toFixed(1)}%`}
          description="판매금액 / 공급금액"
          icon={TrendingUp}
        />
      </StatsGrid>

      {/* 주차별 추이 */}
      <SectionIntro title="최근 8주 매출 추이" className="mt-6 mb-3" />
      <Card>
        <CardContent className="pt-4">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={weeklyTrend} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11 }}
                tickFormatter={(v: string) => v.replace(/^\d{4}-/, "")}
              />
              <YAxis tickFormatter={(v: number) => `${Math.round(v / 10000)}만`} tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(v: unknown) => [`${fmt(Number(v))}원`, ""]}
                labelFormatter={(l: unknown) => String(l)}
              />
              <Legend />
              <Bar dataKey="thisYear" name="올해" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="lastYear" name="전년" fill="#b48353" radius={[4, 4, 0, 0]} opacity={0.6} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* 채널별 상위 10개 상품 */}
      <SectionIntro title="채널별 상위 10개 상품" className="mt-6 mb-3" />
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap gap-2">
            {topProducts.map((t) => (
              <button
                key={t.channel}
                onClick={() => setSelectedChannel(t.channel)}
                className={cn(
                  "px-3 py-1 rounded-full text-sm border transition-colors",
                  selectedChannel === t.channel
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border hover:bg-muted"
                )}
              >
                {t.channel}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 pr-3 w-8">#</th>
                  <th className="text-left py-2 pr-3">품번</th>
                  <th className="text-left py-2 pr-3">제품명</th>
                  <th className="text-left py-2 pr-3">STYLE-NO</th>
                  <th className="text-right py-2 pr-3">판매금액</th>
                  <th className="text-right py-2">수량</th>
                </tr>
              </thead>
              <tbody>
                {selectedProducts.map((p, i) => (
                  <tr key={p.code} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-3 text-muted-foreground">{i + 1}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{p.code}</td>
                    <td className="py-2 pr-3">{p.name}</td>
                    <td className="py-2 pr-3 text-xs text-muted-foreground">{p.styleNo}</td>
                    <td className="py-2 pr-3 text-right font-medium">{fmt(p.total)}원</td>
                    <td className="py-2 text-right text-muted-foreground">{p.qty.toLocaleString()}</td>
                  </tr>
                ))}
                {selectedProducts.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">데이터가 없습니다.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 대분류 / 중분류별 매출 */}
      <SectionIntro title="카테고리별 매출 비중" className="mt-6 mb-3" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">대분류 비중</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label={false}
                  labelLine={false}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: unknown) => `${fmt(Number(v))}원`} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">대분류 / 중분류 상세</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 pr-3">대분류</th>
                  <th className="text-left py-2 pr-3">중분류</th>
                  <th className="text-right py-2 pr-3">판매금액</th>
                  <th className="text-right py-2">비중</th>
                </tr>
              </thead>
              <tbody>
                {categoryStats.map((cat) => (
                  <>
                    <tr key={cat.main} className="border-b bg-muted/20 font-medium">
                      <td className="py-1.5 pr-3">{cat.main}</td>
                      <td className="py-1.5 pr-3 text-muted-foreground">—</td>
                      <td className="py-1.5 pr-3 text-right">{fmt(cat.total)}원</td>
                      <td className="py-1.5 text-right">
                        <Badge variant="outline">{cat.percentage.toFixed(1)}%</Badge>
                      </td>
                    </tr>
                    {cat.subs.map((sub) => (
                      <tr key={`${cat.main}-${sub.sub}`} className="border-b last:border-0">
                        <td className="py-1.5 pr-3 text-muted-foreground pl-4 text-xs">↳</td>
                        <td className="py-1.5 pr-3 text-xs text-muted-foreground">{sub.sub}</td>
                        <td className="py-1.5 pr-3 text-right text-xs">{fmt(sub.total)}원</td>
                        <td className="py-1.5 text-right text-xs text-muted-foreground">
                          {sub.percentage.toFixed(1)}%
                        </td>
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
        title={`${monthlyProgress.month}월 판매 진도표`}
        className="mt-6 mb-3"
      />
      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">공급금액(TAG가 기준)</p>
              <p className="text-lg font-semibold">{fmtMan(monthlyProgress.supplyAmount)}원</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">실판매금액</p>
              <p className="text-lg font-semibold">{fmtMan(monthlyProgress.saleAmount)}원</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">판가율</p>
              <p className="text-lg font-semibold">{monthlyProgress.priceRate.toFixed(1)}%</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">목표 달성률</p>
              <p className={cn(
                "text-lg font-semibold",
                monthlyProgress.achievement === null
                  ? "text-muted-foreground"
                  : monthlyProgress.achievement >= 100
                  ? "text-green-600"
                  : "text-red-500"
              )}>
                {monthlyProgress.achievement !== null
                  ? `${monthlyProgress.achievement.toFixed(1)}%`
                  : "목표 미설정"}
              </p>
            </div>
          </div>

          {monthlyProgress.target ? (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>달성: {fmtMan(monthlyProgress.saleAmount)}원</span>
                <span>목표: {fmtMan(monthlyProgress.target)}원</span>
              </div>
              <div className="w-full bg-muted rounded-full h-3">
                <div
                  className={cn(
                    "h-3 rounded-full transition-all",
                    (monthlyProgress.achievement ?? 0) >= 100 ? "bg-green-600" : "bg-primary"
                  )}
                  style={{ width: `${Math.min(monthlyProgress.achievement ?? 0, 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-md bg-muted/50 p-4 text-sm text-muted-foreground">
              <p className="font-medium mb-1">목표금액 설정 방법</p>
              <p>구글 시트에 <strong>목표시트</strong> 탭을 추가하고 아래 형식으로 입력하세요:</p>
              <pre className="mt-2 text-xs bg-muted rounded p-2">연도 | 월 | 목표금액{"\n"}2026 | 6  | 500000000</pre>
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
