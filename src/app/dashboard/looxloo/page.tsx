"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell,
  Legend, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { Loader2, Link2, RefreshCw, ShoppingBag } from "lucide-react";
import { PageHeader, PageShell, StatCard, StatsGrid } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const PIE_COLORS = ["#0d6e6e", "#b48353", "#4a9d9d", "#d4a06a", "#6bbfbf"];

function fmt(n: number) {
  return new Intl.NumberFormat("ko-KR").format(Math.round(n));
}
function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${v.toLocaleString("ko-KR")}만`;
}

type Preset = "오늘" | "이번주" | "이번달" | "지난달" | "직접입력";

function getDateRange(preset: Preset): { start: string; end: string } {
  const kst = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }));
  const fmt2 = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  switch (preset) {
    case "오늘":
      return { start: fmt2(kst), end: fmt2(kst) };
    case "이번주": {
      const dow = kst.getDay();
      const mon = new Date(kst);
      mon.setDate(kst.getDate() - (dow === 0 ? 6 : dow - 1));
      return { start: fmt2(mon), end: fmt2(kst) };
    }
    case "이번달":
      return {
        start: `${kst.getFullYear()}-${String(kst.getMonth() + 1).padStart(2, "0")}-01`,
        end: fmt2(kst),
      };
    case "지난달": {
      const first = new Date(kst.getFullYear(), kst.getMonth() - 1, 1);
      const last = new Date(kst.getFullYear(), kst.getMonth(), 0);
      return { start: fmt2(first), end: fmt2(last) };
    }
    default:
      return { start: fmt2(kst), end: fmt2(kst) };
  }
}

interface DailySale { date: string; revenue: number; orders: number }
interface Product { name: string; quantity: number; revenue: number }
interface ChannelStat { channel: string; revenue: number; pct: number }
interface DashData {
  period: { from: string; to: string };
  summary: { totalRevenue: number; orderCount: number; avgOrderValue: number };
  dailySales: DailySale[];
  topProducts: Product[];
  channelBreakdown: ChannelStat[];
}

function shortDate(d: string) {
  const [, m, day] = d.split("-");
  return `${Number(m)}/${Number(day)}`;
}

export default function LooxlooDashboardPage() {
  const [preset, setPreset] = useState<Preset>("이번달");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notConnected, setNotConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (start: string, end: string) => {
    setLoading(true);
    setError(null);
    setNotConnected(false);
    try {
      const res = await fetch(`/api/looxloo-dashboard?startDate=${start}&endDate=${end}`);
      const json = await res.json();
      if (!res.ok) {
        if ((json.error as string)?.includes("CAFE24_NOT_CONNECTED")) {
          setNotConnected(true);
          return;
        }
        throw new Error(json.error ?? "조회 실패");
      }
      setData(json as DashData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "알 수 없는 오류");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (preset === "직접입력") return;
    const { start, end } = getDateRange(preset);
    void load(start, end);
  }, [preset, load]);

  function handleCustomLoad() {
    if (!customStart || !customEnd) return;
    void load(customStart, customEnd);
  }

  const PRESETS: Preset[] = ["오늘", "이번주", "이번달", "지난달", "직접입력"];

  return (
    <PageShell>
      <PageHeader
        title="looxloo 매출 대시보드"
        description="Cafe24 주문 데이터 기반 실시간 매출 현황"
        actions={
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => {
              const { start, end } =
                preset === "직접입력" && customStart && customEnd
                  ? { start: customStart, end: customEnd }
                  : getDateRange(preset);
              void load(start, end);
            }}
          >
            <RefreshCw className="h-4 w-4" />
            새로고침
          </Button>
        }
      />

      {/* 기간 선택 */}
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p}
            onClick={() => setPreset(p)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium transition-all",
              preset === p
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
            )}
          >
            {p}
          </button>
        ))}
        {preset === "직접입력" && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
            />
            <span className="text-muted-foreground">~</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
            />
            <Button size="sm" onClick={handleCustomLoad} disabled={!customStart || !customEnd}>
              조회
            </Button>
          </div>
        )}
      </div>

      {loading && !notConnected && (
        <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>데이터 불러오는 중…</span>
        </div>
      )}

      {notConnected && (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border bg-muted/30 py-16">
          <Link2 className="h-10 w-10 text-muted-foreground" />
          <div className="text-center">
            <p className="text-base font-semibold">Cafe24 연동이 필요합니다</p>
            <p className="mt-1 text-sm text-muted-foreground">looxloo27 쇼핑몰 계정으로 로그인해 앱을 승인해주세요.</p>
          </div>
          <Button asChild>
            <a href="/api/cafe24/auth">Cafe24 연동하기</a>
          </Button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          <strong>오류:</strong> {error}
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* 요약 카드 */}
          <StatsGrid>
            <StatCard
              label="총 매출"
              value={fmtMan(data.summary.totalRevenue)}
              mobileValue={fmtMan(data.summary.totalRevenue)}
              description={`${fmt(data.summary.totalRevenue)}원`}
              tone="brand"
              icon={ShoppingBag}
            />
            <StatCard
              label="주문 건수"
              value={`${fmt(data.summary.orderCount)}건`}
              mobileValue={`${fmt(data.summary.orderCount)}건`}
              tone="default"
            />
            <StatCard
              label="평균 주문금액"
              value={fmtMan(data.summary.avgOrderValue)}
              mobileValue={fmtMan(data.summary.avgOrderValue)}
              description={`${fmt(data.summary.avgOrderValue)}원`}
              tone="default"
            />
          </StatsGrid>

          {/* 일별 매출 차트 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">일별 매출 추이</CardTitle>
            </CardHeader>
            <CardContent>
              {data.dailySales.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">해당 기간 주문 없음</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.dailySales} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={shortDate}
                      tick={{ fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      yAxisId="rev"
                      tickFormatter={(v) => fmtMan(v)}
                      tick={{ fontSize: 11 }}
                      width={52}
                    />
                    <YAxis
                      yAxisId="ord"
                      orientation="right"
                      tick={{ fontSize: 11 }}
                      width={36}
                    />
                    <Tooltip
                      formatter={(val, name) =>
                        name === "매출"
                          ? [`${fmt(val as number)}원`, name]
                          : [`${val}건`, name]
                      }
                      labelFormatter={(label) => label}
                    />
                    <Legend />
                    <Bar yAxisId="rev" dataKey="revenue" name="매출" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="ord" dataKey="orders" name="주문수" fill="#b48353" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* 상품별 매출 */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">상품별 매출 TOP 15</CardTitle>
              </CardHeader>
              <CardContent className="px-0">
                {data.topProducts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">데이터 없음</p>
                ) : (
                  <div className="divide-y">
                    {data.topProducts.map((p, i) => {
                      const maxRev = data.topProducts[0]?.revenue ?? 1;
                      const pct = maxRev > 0 ? (p.revenue / maxRev) * 100 : 0;
                      return (
                        <div key={i} className="flex items-center gap-3 px-6 py-2.5">
                          <span className="w-5 shrink-0 text-xs font-semibold text-muted-foreground">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm">{p.name}</p>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-muted">
                              <div
                                className="h-1.5 rounded-full bg-primary/70"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-medium">{fmtMan(p.revenue)}</p>
                            <p className="text-xs text-muted-foreground">{fmt(p.quantity)}개</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 채널별 매출 */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">채널별 매출</CardTitle>
              </CardHeader>
              <CardContent>
                {data.channelBreakdown.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">데이터 없음</p>
                ) : (
                  <div className="space-y-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie
                          data={data.channelBreakdown}
                          dataKey="revenue"
                          nameKey="channel"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label={({ name, percent }) => `${name ?? ""} ${((percent ?? 0) * 100).toFixed(0)}%`}
                          labelLine={false}
                        >
                          {data.channelBreakdown.map((_, idx) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => [`${fmt(v as number)}원`]} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-2">
                      {data.channelBreakdown.map((ch, i) => (
                        <div key={i} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <div
                              className="h-3 w-3 rounded-full"
                              style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                            />
                            <span>{ch.channel}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <Badge variant="secondary">{ch.pct}%</Badge>
                            <span className="font-medium">{fmtMan(ch.revenue)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </PageShell>
  );
}
