"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, TrendingDown, TrendingUp, Printer, Download } from "lucide-react";
import { PageHeader, PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${v.toLocaleString("ko-KR")}만`;
}
function fmtPct(n: number, showSign = true) {
  return `${showSign && n > 0 ? "+" : ""}${n.toFixed(1)}%`;
}

interface SumStat { qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface YoyStat { lyAmount: number; growthPct: number }
interface WeekStat {
  label: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
  yoy: YoyStat | null;
}
interface ViewData { weeks: WeekStat[] }
interface DashData {
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  views: { 전체: ViewData; EC: ViewData; EX: ViewData };
}

interface CombinedRow {
  label: string;
  total: WeekStat;
  ec: WeekStat | undefined;
  ex: WeekStat | undefined;
  prevTotal: WeekStat | undefined;
  wowPct: number | null;
  yoyPct: number | null;
  yoyLy: number | null;
  isLatest: boolean;
}

export default function WeeklyReportPage() {
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/sales-dashboard");
      if (!res.ok) throw new Error("로드 실패");
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "오류");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handlePrint = () => window.print();

  const handleCsvDownload = (rows: CombinedRow[]) => {
    const header = [
      "주차", "BD실판매(만)", "EC실판매(만)", "EX실판매(만)", "기타(만)",
      "1R실판매(만)", "2R실판매(만)", "BD판가율(%)", "EC판가율(%)",
      "전주比(%)", "전년동기(만)", "YoY(%)",
    ].join(",");
    const lines = rows.map((r) => {
      const ec = r.ec?.saleAmount ?? 0;
      const ex = r.ex?.saleAmount ?? 0;
      const etc = r.total.saleAmount - ec - ex;
      return [
        r.label,
        Math.round(r.total.saleAmount / 10000),
        Math.round(ec / 10000),
        Math.round(ex / 10000),
        Math.round(etc / 10000),
        Math.round(r.total["1R"].saleAmount / 10000),
        Math.round(r.total["2R"].saleAmount / 10000),
        r.total.priceRate.toFixed(1),
        (r.ec?.priceRate ?? 0).toFixed(1),
        r.wowPct != null ? r.wowPct.toFixed(1) : "",
        r.yoyLy != null ? Math.round(r.yoyLy / 10000) : "",
        r.yoyPct != null ? r.yoyPct.toFixed(1) : "",
      ].join(",");
    });
    const csv = [header, ...lines].join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `주간장표_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="주간장표" description="주차별 매출 현황을 불러오는 중..." />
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

  const totalWeeks = data.views.전체.weeks;
  const ecWeekMap = new Map(data.views.EC.weeks.map((w) => [w.label, w]));
  const exWeekMap = new Map(data.views.EX.weeks.map((w) => [w.label, w]));

  const rows: CombinedRow[] = totalWeeks.map((w, i) => {
    const prevTotal = i > 0 ? totalWeeks[i - 1] : undefined;
    const wowPct = prevTotal && prevTotal.saleAmount > 0
      ? ((w.saleAmount - prevTotal.saleAmount) / prevTotal.saleAmount) * 100
      : null;
    return {
      label: w.label,
      total: w,
      ec: ecWeekMap.get(w.label),
      ex: exWeekMap.get(w.label),
      prevTotal,
      wowPct,
      yoyPct: w.yoy?.growthPct ?? null,
      yoyLy: w.yoy?.lyAmount ?? null,
      isLatest: w.label === data.latestWeekLabel,
    };
  }).reverse();

  const totalSale = totalWeeks.reduce((s, w) => s + w.saleAmount, 0);
  const totalEc = data.views.EC.weeks.reduce((s, w) => s + w.saleAmount, 0);
  const totalEx = data.views.EX.weeks.reduce((s, w) => s + w.saleAmount, 0);
  const total1R = totalWeeks.reduce((s, w) => s + w["1R"].saleAmount, 0);
  const total2R = totalWeeks.reduce((s, w) => s + w["2R"].saleAmount, 0);

  return (
    <PageShell>
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-4 print:mb-2">
        <PageHeader
          title="주간장표"
          description={`데이터 기간: ${data.dataRange.from} ~ ${data.dataRange.to}`}
        />
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleCsvDownload(rows)}>
            <Download className="w-4 h-4 mr-1" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="w-4 h-4 mr-1" /> 인쇄
          </Button>
        </div>
      </div>

      {/* 요약 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 print:grid-cols-4 print:mb-3">
        {[
          { label: "BD 전체 누적", value: fmtMan(totalSale) + "원" },
          { label: "EC 누적", value: fmtMan(totalEc) + "원", sub: `BD比 ${totalSale > 0 ? ((totalEc / totalSale) * 100).toFixed(1) : 0}%` },
          { label: "EX 누적", value: fmtMan(totalEx) + "원", sub: `BD比 ${totalSale > 0 ? ((totalEx / totalSale) * 100).toFixed(1) : 0}%` },
          { label: "1R/2R 비율", value: `${total1R + total2R > 0 ? ((total1R / (total1R + total2R)) * 100).toFixed(0) : 0}% / ${total1R + total2R > 0 ? ((total2R / (total1R + total2R)) * 100).toFixed(0) : 0}%`, sub: `정상 / 이월` },
        ].map(({ label, value, sub }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground mb-1">{label}</p>
              <p className="font-semibold text-sm">{value}</p>
              {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 주간장표 테이블 */}
      <Card>
        <CardContent className="pt-4 pb-2 overflow-x-auto">
          <table ref={tableRef} className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-muted/60">
                <th rowSpan={2} className="border border-border px-2 py-2 text-left whitespace-nowrap font-semibold text-sm">주차</th>
                <th colSpan={4} className="border border-border px-2 py-1 text-center font-semibold bg-teal-50 text-teal-800">채널별 실판매금액 (만원)</th>
                <th colSpan={2} className="border border-border px-2 py-1 text-center font-semibold bg-blue-50 text-blue-800">라운드별 실판매금액 (만원)</th>
                <th colSpan={2} className="border border-border px-2 py-1 text-center font-semibold bg-purple-50 text-purple-800">판가율</th>
                <th colSpan={3} className="border border-border px-2 py-1 text-center font-semibold bg-orange-50 text-orange-800">증감</th>
              </tr>
              <tr className="bg-muted/40 text-[11px] text-muted-foreground">
                <th className="border border-border px-2 py-1 text-right bg-teal-50/60">BD 전체</th>
                <th className="border border-border px-2 py-1 text-right bg-teal-50/40">EC</th>
                <th className="border border-border px-2 py-1 text-right bg-teal-50/40">EX</th>
                <th className="border border-border px-2 py-1 text-right bg-teal-50/20">기타</th>
                <th className="border border-border px-2 py-1 text-right bg-blue-50/60">1R(정상)</th>
                <th className="border border-border px-2 py-1 text-right bg-blue-50/40">2R(이월)</th>
                <th className="border border-border px-2 py-1 text-right bg-purple-50/60">BD</th>
                <th className="border border-border px-2 py-1 text-right bg-purple-50/40">EC</th>
                <th className="border border-border px-2 py-1 text-right bg-orange-50/60">전주比</th>
                <th className="border border-border px-2 py-1 text-right bg-orange-50/40">전년 동기</th>
                <th className="border border-border px-2 py-1 text-right bg-orange-50/20">YoY</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const ec = row.ec?.saleAmount ?? 0;
                const ex = row.ex?.saleAmount ?? 0;
                const etc = row.total.saleAmount - ec - ex;
                const ecPriceRate = row.ec?.priceRate ?? 0;
                const isLatest = row.isLatest;

                return (
                  <tr
                    key={row.label}
                    className={cn(
                      "hover:bg-muted/30 transition-colors",
                      isLatest ? "bg-primary/5 font-medium" : ""
                    )}
                  >
                    {/* 주차 */}
                    <td className="border border-border px-2 py-2 whitespace-nowrap">
                      {row.label}
                      {isLatest && (
                        <Badge variant="outline" className="ml-1 text-[10px] py-0 px-1 border-primary text-primary">최신</Badge>
                      )}
                    </td>

                    {/* BD 전체 */}
                    <td className="border border-border px-2 py-2 text-right font-semibold">
                      {fmtMan(row.total.saleAmount)}
                    </td>

                    {/* EC */}
                    <td className="border border-border px-2 py-2 text-right">
                      {ec > 0 ? fmtMan(ec) : <span className="text-muted-foreground">—</span>}
                    </td>

                    {/* EX */}
                    <td className="border border-border px-2 py-2 text-right">
                      {ex > 0 ? fmtMan(ex) : <span className="text-muted-foreground">—</span>}
                    </td>

                    {/* 기타 */}
                    <td className="border border-border px-2 py-2 text-right text-muted-foreground">
                      {etc > 0 ? fmtMan(etc) : <span className="text-muted-foreground">—</span>}
                    </td>

                    {/* 1R */}
                    <td className="border border-border px-2 py-2 text-right text-blue-700">
                      {fmtMan(row.total["1R"].saleAmount)}
                    </td>

                    {/* 2R */}
                    <td className="border border-border px-2 py-2 text-right text-orange-700">
                      {fmtMan(row.total["2R"].saleAmount)}
                    </td>

                    {/* BD 판가율 */}
                    <td className="border border-border px-2 py-2 text-right">
                      {row.total.priceRate.toFixed(1)}%
                    </td>

                    {/* EC 판가율 */}
                    <td className="border border-border px-2 py-2 text-right text-muted-foreground">
                      {ecPriceRate > 0 ? `${ecPriceRate.toFixed(1)}%` : "—"}
                    </td>

                    {/* 전주比 */}
                    <td className="border border-border px-2 py-2 text-right">
                      {row.wowPct != null ? (
                        <span className={cn(
                          "inline-flex items-center gap-0.5 font-semibold",
                          row.wowPct >= 0 ? "text-emerald-600" : "text-red-500"
                        )}>
                          {row.wowPct >= 0
                            ? <TrendingUp className="w-3 h-3" />
                            : <TrendingDown className="w-3 h-3" />}
                          {fmtPct(row.wowPct)}
                        </span>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>

                    {/* 전년 동기 */}
                    <td className="border border-border px-2 py-2 text-right text-purple-700">
                      {row.yoyLy != null ? fmtMan(row.yoyLy) : <span className="text-muted-foreground">—</span>}
                    </td>

                    {/* YoY */}
                    <td className="border border-border px-2 py-2 text-right">
                      {row.yoyPct != null ? (
                        <span className={cn(
                          "inline-flex items-center gap-0.5 font-semibold",
                          row.yoyPct >= 0 ? "text-emerald-600" : "text-red-500"
                        )}>
                          {row.yoyPct >= 0
                            ? <TrendingUp className="w-3 h-3" />
                            : <TrendingDown className="w-3 h-3" />}
                          {fmtPct(row.yoyPct)}
                        </span>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* 합계 행 */}
            <tfoot>
              <tr className="bg-muted/60 font-semibold text-sm border-t-2 border-border">
                <td className="border border-border px-2 py-2">합계</td>
                <td className="border border-border px-2 py-2 text-right">{fmtMan(totalSale)}</td>
                <td className="border border-border px-2 py-2 text-right">{fmtMan(totalEc)}</td>
                <td className="border border-border px-2 py-2 text-right">{fmtMan(totalEx)}</td>
                <td className="border border-border px-2 py-2 text-right text-muted-foreground">{fmtMan(totalSale - totalEc - totalEx)}</td>
                <td className="border border-border px-2 py-2 text-right text-blue-700">{fmtMan(total1R)}</td>
                <td className="border border-border px-2 py-2 text-right text-orange-700">{fmtMan(total2R)}</td>
                <td className="border border-border px-2 py-2 text-right">
                  {totalSale > 0 ? `${((totalWeeks.reduce((s, w) => s + w.tagAmount, 0) > 0 ? (totalSale / totalWeeks.reduce((s, w) => s + w.tagAmount, 0)) * 100 : 0)).toFixed(1)}%` : "—"}
                </td>
                <td className="border border-border px-2 py-2 text-right">—</td>
                <td className="border border-border px-2 py-2" colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          @page { size: A3 landscape; margin: 10mm; }
        }
      `}</style>
    </PageShell>
  );
}
