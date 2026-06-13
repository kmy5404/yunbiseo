"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Download, Loader2, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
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
interface YoyStat { lyAmount: number; lyQty: number; lyTagAmount: number; lyPriceRate: number; growthPct: number }
interface WeekStat {
  label: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
  yoy: YoyStat | null;
}
interface MonthStat {
  label: string; year: number; month: number;
  qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
  target: number | null; achievement: number | null;
  yoy: YoyStat | null;
}
interface Product { code: string; name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface CatStat {
  main: string; qty: number; total: number; tagTotal: number; priceRate: number; pct: number;
  subs: { sub: string; qty: number; total: number; pct: number }[];
}
interface MonthChannelEntry {
  channel: string; saleAmount: number; qty: number; tagAmount: number;
  priceRate: number; pct: number;
  target: number | null; achievement: number | null;
}
interface MonthlyChannelStat {
  label: string; year: number; month: number;
  channels: MonthChannelEntry[];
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

interface ChannelStat {
  name: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number; pct: number;
  "1R": SumStat; "2R": SumStat;
}
interface ViewData {
  weeks: WeekStat[];
  months: MonthStat[];
  monthlyChannels: MonthlyChannelStat[];
  topProducts: Product[];
  topProducts1R: Product[];
  topProducts2R: Product[];
  categoryStats: CatStat[];
  channelBreakdown: ChannelStat[];
  weeklyCategories: WeekCatStat[];
  roundSummary: { "1R": SumStat; "2R": SumStat };
}
interface DashData {
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  lyForecast: LyForecastWeek[];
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
  const [exporting, setExporting] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const exportToPDF = useCallback(async () => {
    if (!contentRef.current || !data) return;
    setExporting(true);
    try {
      const el = contentRef.current;
      const scrollEls = el.querySelectorAll<HTMLElement>(".overflow-y-auto");
      const saved: { el: HTMLElement; maxH: string; overflowY: string }[] = [];
      scrollEls.forEach((node) => {
        saved.push({ el: node, maxH: node.style.maxHeight, overflowY: node.style.overflowY });
        node.style.maxHeight = "none";
        node.style.overflowY = "visible";
      });
      await new Promise<void>((r) => setTimeout(r, 200));

      const [{ default: html2canvas }, { default: JsPDF }] = await Promise.all([
        import("html2canvas-pro"),
        import("jspdf"),
      ]);

      const canvas = await html2canvas(el, {
        scale: 1.2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
      });

      saved.forEach(({ el: node, maxH, overflowY }) => {
        node.style.maxHeight = maxH;
        node.style.overflowY = overflowY;
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.85);
      const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const imgW = pageW - margin * 2;
      const imgH = (canvas.height * imgW) / canvas.width;
      const pageContentH = pageH - margin * 2;

      let offset = 0;
      while (offset < imgH) {
        if (offset > 0) pdf.addPage();
        pdf.addImage(imgData, "JPEG", margin, margin - offset, imgW, imgH);
        offset += pageContentH;
      }

      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      pdf.save(`매출대시보드_${data.latestWeekLabel}_${view}_${mode}_${dateStr}.pdf`);
    } catch (e) {
      console.error("PDF export error:", e);
      alert("PDF 생성 중 오류가 발생했습니다.");
    } finally {
      setExporting(false);
    }
  }, [data, mode, view]);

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
  const { weeks, months, monthlyChannels, topProducts1R, topProducts2R, categoryStats, channelBreakdown, weeklyCategories, roundSummary } = vd;
  const pieData = categoryStats.slice(0, 9).map((c) => ({ name: c.main, value: c.total, pct: c.pct }));
  const latestWeek = weeks[weeks.length - 1];
  const prevWeek = weeks[weeks.length - 2];
  const latestMonth = months[months.length - 1];
  const prevMonth = months[months.length - 2];
  const totalSale = weeks.reduce((s, w) => s + w.saleAmount, 0);

  // 주차별 차트: 데이터 수에 따라 너비 조정
  const weekChartWidth = Math.max(700, weeks.length * 58);

  // 전주 대비 카테고리 비교 계산
  const currWkCat = weeklyCategories[weeklyCategories.length - 1];
  const prevWkCat = weeklyCategories[weeklyCategories.length - 2];

  const currCatMap = new Map<string, MainCatEntry>(currWkCat?.categories.map((c) => [c.main, c]) ?? []);
  const prevCatMap = new Map<string, MainCatEntry>(prevWkCat?.categories.map((c) => [c.main, c]) ?? []);
  const allCatKeys = new Set([...currCatMap.keys(), ...prevCatMap.keys()]);

  const catDiffs = [...allCatKeys]
    .map((main) => {
      const ce = currCatMap.get(main);
      const pe = prevCatMap.get(main);
      const curr = ce?.saleAmount ?? 0;
      const prev = pe?.saleAmount ?? 0;
      const diff = curr - prev;
      const diffPct = prev > 0 ? (diff / prev) * 100 : curr > 0 ? 100 : 0;
      return {
        main, curr, prev, diff, diffPct,
        entry: ce, prevEntry: pe,
        r1Curr: ce?.r1.saleAmount ?? 0, r1Prev: pe?.r1.saleAmount ?? 0,
        r2Curr: ce?.r2.saleAmount ?? 0, r2Prev: pe?.r2.saleAmount ?? 0,
      };
    })
    .sort((a, b) => a.diff - b.diff); // 낙폭 큰 순

  const droppedCats = catDiffs.filter((c) => c.diff < 0);
  const risingCats = catDiffs.filter((c) => c.diff > 0);

  const overallDiff = prevWeek ? (latestWeek?.saleAmount ?? 0) - prevWeek.saleAmount : 0;
  const overallDiffPct = prevWeek && prevWeek.saleAmount > 0
    ? (overallDiff / prevWeek.saleAmount) * 100 : 0;

  // 분석 문구 생성
  function buildAnalysisText() {
    if (!latestWeek || !prevWeek || !currWkCat) return "";
    const trendWord = overallDiff >= 0 ? "상승" : "하락";
    const lines: string[] = [];
    lines.push(`【 ${currWkCat.label} 주간 분석 리포트 】`);
    lines.push(`이번 주 실판매금액은 ${fmtMan(latestWeek.saleAmount)}원으로, 전주(${prevWkCat?.label ?? "이전 주"}) ${fmtMan(prevWeek.saleAmount)}원 대비 ${Math.abs(overallDiffPct).toFixed(1)}% ${trendWord}했습니다.`);
    lines.push(`판가율은 ${latestWeek.priceRate.toFixed(1)}%(전주 ${prevWeek.priceRate.toFixed(1)}%), 판매수량은 ${latestWeek.qty.toLocaleString()}개(전주 ${prevWeek.qty.toLocaleString()}개)입니다.`);
    lines.push("");

    if (droppedCats.length === 0) {
      lines.push("▲ 전 카테고리에서 전주 대비 매출이 유지되거나 상승했습니다.");
    } else {
      lines.push(`▼ 하락 카테고리 (${droppedCats.length}개)`);
      droppedCats.forEach((cat) => {
        lines.push(`\n• ${cat.main}: ${fmtMan(Math.abs(cat.diff))}원 감소 (${Math.abs(cat.diffPct).toFixed(1)}% 하락, 전주 ${fmtMan(cat.prev)}원 → 이번 주 ${fmtMan(cat.curr)}원)`);
        if (cat.entry || cat.prevEntry) {
          const currSubMap = new Map((cat.entry?.subs ?? []).map((s) => [s.sub, s]));
          const prevSubMap = new Map((cat.prevEntry?.subs ?? []).map((s) => [s.sub, s]));
          const allSubs = new Set([...currSubMap.keys(), ...prevSubMap.keys()]);
          const subDiffs = [...allSubs]
            .map((sub) => ({ sub, diff: (currSubMap.get(sub)?.saleAmount ?? 0) - (prevSubMap.get(sub)?.saleAmount ?? 0), currSubs: currSubMap.get(sub) }))
            .sort((a, b) => a.diff - b.diff);
          const downSubs = subDiffs.filter((s) => s.diff < 0);
          const upSubs = subDiffs.filter((s) => s.diff > 0);
          if (downSubs.length > 0) {
            lines.push(`  ↓ 중분류 하락: ${downSubs.slice(0, 4).map((s) => {
              const sub2Down = (s.currSubs?.subSubs ?? []).slice(0, 2).map((ss) => ss.name).join(", ");
              return `${s.sub}(${fmtMan(Math.abs(s.diff))}원↓${sub2Down ? `, 소분류: ${sub2Down}` : ""})`;
            }).join(" / ")}`);
          }
          if (upSubs.length > 0) {
            lines.push(`  ↑ 중분류 상승: ${upSubs.slice(0, 3).map((s) => `${s.sub}(+${fmtMan(s.diff)}원)`).join(" / ")}`);
          }
        }
      });
    }

    if (risingCats.length > 0) {
      lines.push("");
      lines.push(`▲ 상승 카테고리 (${risingCats.length}개): ${risingCats.map((c) => `${c.main}(+${fmtMan(c.diff)}원, +${c.diffPct.toFixed(1)}%)`).join(", ")}`);
    }
    return lines.join("\n");
  }
  const analysisText = buildAnalysisText();

  return (
    <PageShell>
      <div ref={contentRef}>
      <div className="flex items-center justify-between mb-2">
        <PageHeader
          title="매출 대시보드"
          description={`데이터 기간: ${data.dataRange.from} ~ ${data.dataRange.to}`}
        />
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportToPDF} disabled={exporting}>
            {exporting ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Download className="w-4 h-4 mr-1" />}
            PDF 저장
          </Button>
          <Button variant="outline" size="sm" onClick={() => load()}>
            <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
          </Button>
        </div>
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

          {/* 전주 대비 매출 흐름 */}
          {prevWeek && (
            <>
              <SectionIntro title={`전주 대비 매출 흐름 — ${currWkCat?.label ?? ""} vs ${prevWkCat?.label ?? ""}`} className="mt-6 mb-3" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "실판매금액 변동", curr: latestWeek!.saleAmount, prev: prevWeek.saleAmount, fmt: fmtMan, unit: "원" },
                  { label: "판가율 변동", curr: latestWeek!.priceRate, prev: prevWeek.priceRate, fmt: (v: number) => v.toFixed(1), unit: "%" },
                  { label: "수량 변동", curr: latestWeek!.qty, prev: prevWeek.qty, fmt: (v: number) => v.toLocaleString(), unit: "개" },
                  { label: "TAG금액 변동", curr: latestWeek!.tagAmount, prev: prevWeek.tagAmount, fmt: fmtMan, unit: "원" },
                ].map(({ label, curr, prev, fmt: f, unit }) => {
                  const d = curr - prev;
                  const pct = prev > 0 ? (d / prev) * 100 : 0;
                  const up = d >= 0;
                  return (
                    <Card key={label}>
                      <CardContent className="pt-4">
                        <p className="text-xs text-muted-foreground mb-1">{label}</p>
                        <p className="font-semibold text-sm">{f(curr)}{unit}</p>
                        <div className={cn("flex items-center gap-1 mt-1 text-xs font-medium", up ? "text-emerald-600" : "text-red-500")}>
                          {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {up ? "+" : ""}{f(d)}{unit} ({up ? "+" : ""}{pct.toFixed(1)}%)
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5">전주 {f(prev)}{unit}</p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* 작년 동기 대비 4카드 */}
              {latestWeek?.yoy && (() => {
                const yoy = latestWeek.yoy!;
                return (
                  <>
                    <SectionIntro
                      title={`작년 동기 대비 — ${currWkCat?.label ?? ""} YoY`}
                      className="mt-5 mb-3"
                    />
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {[
                        { label: "실판매금액 성장률", curr: latestWeek.saleAmount, prev: yoy.lyAmount, fmt: fmtMan, unit: "원" },
                        { label: "판가율 변동", curr: latestWeek.priceRate, prev: yoy.lyPriceRate, fmt: (v: number) => v.toFixed(1), unit: "%" },
                        { label: "수량 증감", curr: latestWeek.qty, prev: yoy.lyQty, fmt: (v: number) => v.toLocaleString(), unit: "개" },
                        { label: "TAG금액 변동", curr: latestWeek.tagAmount, prev: yoy.lyTagAmount, fmt: fmtMan, unit: "원" },
                      ].map(({ label, curr, prev, fmt: f, unit }) => {
                        const d = curr - prev;
                        const pct = prev > 0 ? (d / prev) * 100 : 0;
                        const up = d >= 0;
                        return (
                          <Card key={label}>
                            <CardContent className="pt-4">
                              <p className="text-xs text-muted-foreground mb-1">{label}</p>
                              <p className="font-semibold text-sm">{f(curr)}{unit}</p>
                              <div className={cn("flex items-center gap-1 mt-1 text-xs font-medium", up ? "text-emerald-600" : "text-red-500")}>
                                {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                {up ? "+" : ""}{f(d)}{unit} ({up ? "+" : ""}{pct.toFixed(1)}% YoY)
                              </div>
                              <p className="text-[10px] text-muted-foreground mt-0.5">전년 동기 {f(prev)}{unit}</p>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </>
                );
              })()}

              {/* 이번주 · 전주 · 전년 동기 비교 차트 */}
              {(() => {
                const compItems: { name: string; sub: string; amt: number; fill: string }[] = [
                  { name: currWkCat?.label ?? "이번주", sub: "이번주", amt: latestWeek?.saleAmount ?? 0, fill: "#0d6e6e" },
                  { name: prevWkCat?.label ?? "전주", sub: "전주", amt: prevWeek.saleAmount, fill: "#64748b" },
                  ...(latestWeek?.yoy
                    ? [{ name: `${currWkCat?.label ?? ""}('25)`, sub: "전년 동기", amt: latestWeek.yoy.lyAmount, fill: "#7c3aed" }]
                    : []),
                ];
                return (
                  <>
                    <SectionIntro title="이번주 · 전주 · 전년 동기 실판매금액 비교" className="mt-5 mb-3" />
                    <Card>
                      <CardContent className="pt-4">
                        <ResponsiveContainer width="100%" height={200}>
                          <BarChart data={compItems} barCategoryGap="40%">
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                            <Tooltip
                              formatter={(v: unknown) => [`${fmt(Number(v))}원`, "실판매금액"]}
                              labelFormatter={(n: unknown) => {
                                const item = compItems.find((d) => d.name === n);
                                return item ? `${item.sub} (${item.name})` : String(n);
                              }}
                            />
                            <Bar dataKey="amt" name="실판매금액" radius={[4, 4, 0, 0]}>
                              {compItems.map((d, i) => <Cell key={i} fill={d.fill} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                        <div className="flex gap-4 justify-center mt-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#0d6e6e" }} />이번주</span>
                          <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#64748b" }} />전주</span>
                          {latestWeek?.yoy && <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#7c3aed" }} />전년 동기</span>}
                        </div>
                      </CardContent>
                    </Card>
                  </>
                );
              })()}

              {/* 카테고리별 전주 대비 비교 */}
              <SectionIntro title="카테고리별 전주 대비" className="mt-6 mb-3" />
              <Card>
                <CardContent className="pt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground text-xs">
                        <th className="text-left py-2 pr-3">대분류</th>
                        <th className="text-right py-2 pr-3">이번 주</th>
                        <th className="text-right py-2 pr-3">전주</th>
                        <th className="text-right py-2 pr-3">변동액</th>
                        <th className="text-right py-2">달성률(전주比)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catDiffs.map(({ main, curr, prev, diff, r1Curr, r1Prev, r2Curr, r2Prev }) => (
                        <>
                          {/* 대분류 합계 행 */}
                          <tr key={main} className="border-b bg-muted/10 font-medium">
                            <td className="py-2 pr-3 text-sm">{main || "미분류"}</td>
                            <td className="py-2 pr-3 text-right text-sm">{fmtMan(curr)}원</td>
                            <td className="py-2 pr-3 text-right text-sm text-muted-foreground">{fmtMan(prev)}원</td>
                            <td className={cn("py-2 pr-3 text-right text-sm font-medium", diff >= 0 ? "text-emerald-600" : "text-red-500")}>
                              {diff >= 0 ? "+" : ""}{fmtMan(diff)}원
                            </td>
                            <td className="py-2 text-right">
                              {(() => {
                                const ach = prev > 0 ? (curr / prev) * 100 : curr > 0 ? null : 0;
                                const over = ach === null || ach >= 100;
                                return (
                                  <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded",
                                    over ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600")}>
                                    {over ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                    {ach === null ? "신규" : `${ach.toFixed(1)}%`}
                                  </span>
                                );
                              })()}
                            </td>
                          </tr>
                          {/* 1R / 2R 서브행 */}
                          {([["1R", r1Curr, r1Prev], ["2R", r2Curr, r2Prev]] as [string, number, number][]).map(([label, c, p]) => {
                            const d = c - p;
                            const ach = p > 0 ? (c / p) * 100 : c > 0 ? null : 0;
                            const over = ach === null || ach >= 100;
                            return (
                              <tr key={`${main}-${label}`} className="border-b last:border-0 text-xs text-muted-foreground hover:bg-muted/20">
                                <td className="py-1.5 pr-3 pl-4 flex items-center gap-1">
                                  <RoundBadge label={label} /><span>{label === "1R" ? "정상" : "이월"}</span>
                                </td>
                                <td className="py-1.5 pr-3 text-right">{fmtMan(c)}원</td>
                                <td className="py-1.5 pr-3 text-right">{fmtMan(p)}원</td>
                                <td className={cn("py-1.5 pr-3 text-right font-medium", d >= 0 ? "text-emerald-600" : "text-red-500")}>
                                  {d >= 0 ? "+" : ""}{fmtMan(d)}원
                                </td>
                                <td className="py-1.5 text-right">
                                  <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded",
                                    over ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600")}>
                                    {over ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                    {ach === null ? "신규" : `${ach.toFixed(1)}%`}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {/* 하락 카테고리 심층분석 — EC(자사몰) 탭 전용 */}
              {droppedCats.length > 0 && view === "EC" && (
                <>
                  <SectionIntro title="하락 카테고리 심층분석" className="mt-6 mb-3" />
                  <div className="space-y-3">
                    {droppedCats.map((cat) => {
                      const currSubMap = new Map((cat.entry?.subs ?? []).map((s) => [s.sub, s]));
                      const prevSubMap = new Map((cat.prevEntry?.subs ?? []).map((s) => [s.sub, s]));
                      const allSubs = new Set([...currSubMap.keys(), ...prevSubMap.keys()]);
                      const subDiffs = [...allSubs]
                        .map((sub) => {
                          const c = currSubMap.get(sub);
                          const p = prevSubMap.get(sub);
                          const cAmt = c?.saleAmount ?? 0;
                          const pAmt = p?.saleAmount ?? 0;
                          const d = cAmt - pAmt;
                          return { sub, curr: cAmt, prev: pAmt, diff: d, diffPct: pAmt > 0 ? (d / pAmt) * 100 : 0, subSubs: c?.subSubs ?? [] };
                        })
                        .sort((a, b) => a.diff - b.diff);
                      return (
                        <Card key={cat.main} className="border-red-100">
                          <CardHeader className="pb-2 pt-4">
                            <CardTitle className="text-sm font-semibold flex items-center gap-2">
                              <TrendingDown className="w-4 h-4 text-red-500" />
                              {cat.main}
                              <span className="text-red-500 font-normal text-xs ml-1">
                                {fmtMan(Math.abs(cat.diff))}원 감소 ({Math.abs(cat.diffPct).toFixed(1)}%↓)
                              </span>
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="overflow-x-auto pb-4">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b text-muted-foreground">
                                  <th className="text-left py-1.5 pr-2">중분류</th>
                                  <th className="text-left py-1.5 pr-2">소분류 (상위)</th>
                                  <th className="text-right py-1.5 pr-2">이번 주</th>
                                  <th className="text-right py-1.5 pr-2">전주</th>
                                  <th className="text-right py-1.5">변동</th>
                                </tr>
                              </thead>
                              <tbody>
                                {subDiffs.map(({ sub, curr, prev, diff, diffPct, subSubs }) => (
                                  <tr key={sub} className="border-b last:border-0 hover:bg-muted/20">
                                    <td className="py-1.5 pr-2 font-medium">{sub || "미분류"}</td>
                                    <td className="py-1.5 pr-2 text-muted-foreground max-w-[140px] truncate">
                                      {subSubs.slice(0, 3).map((ss) => ss.name).filter(Boolean).join(", ") || "—"}
                                    </td>
                                    <td className="py-1.5 pr-2 text-right">{fmtMan(curr)}원</td>
                                    <td className="py-1.5 pr-2 text-right text-muted-foreground">{fmtMan(prev)}원</td>
                                    <td className={cn("py-1.5 text-right font-semibold", diff >= 0 ? "text-emerald-600" : "text-red-500")}>
                                      {diff >= 0 ? "+" : ""}{fmtMan(diff)}원
                                      <span className="text-[10px] ml-0.5 opacity-80">({diffPct >= 0 ? "+" : ""}{diffPct.toFixed(0)}%)</span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </>
              )}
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
                      <th className="text-right py-2 pr-3">수량</th>
                      <th className="text-right py-2 pr-3 text-indigo-600">전년 동기</th>
                      <th className="text-right py-2 text-indigo-600">YoY</th>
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
                          <td className="py-2 pr-3 text-right text-muted-foreground">{w.qty.toLocaleString()}</td>
                          <td className="py-2 pr-3 text-right text-indigo-700 text-xs">
                            {w.yoy ? `${fmtMan(w.yoy.lyAmount)}원` : "—"}
                          </td>
                          <td className="py-2 text-right">
                            {w.yoy ? (
                              <span className={cn("text-xs font-semibold", w.yoy.growthPct >= 0 ? "text-emerald-600" : "text-red-500")}>
                                {w.yoy.growthPct >= 0 ? "+" : ""}{w.yoy.growthPct.toFixed(1)}%
                              </span>
                            ) : <span className="text-xs text-muted-foreground">—</span>}
                          </td>
                        </tr>
                        {(["1R", "2R"] as const).map((r) => (
                          <tr key={`${w.label}-${r}`} className="border-b last:border-0 text-xs text-muted-foreground hover:bg-muted/20">
                            <td className="py-1.5 pr-3 pl-4 flex items-center gap-1">
                              <RoundBadge label={r} /><span>{r === "1R" ? "정상" : "이월"}</span>
                            </td>
                            <td className="py-1.5 pr-3 text-right">{fmt(w[r].saleAmount)}원</td>
                            <td className="py-1.5 pr-3 text-right">{fmt(w[r].tagAmount)}원</td>
                            <td className="py-1.5 pr-3 text-right">{w[r].priceRate.toFixed(1)}%</td>
                            <td className="py-1.5 pr-3 text-right">{w[r].qty.toLocaleString()}</td>
                            <td className="py-1.5 pr-3" /><td className="py-1.5" />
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

          {/* 이번달 · 전달 · 전년 동기 비교 차트 */}
          {latestMonth && (() => {
            const compItems: { name: string; sub: string; amt: number; fill: string }[] = [
              { name: latestMonth.label, sub: "이번달", amt: latestMonth.saleAmount, fill: "#0d6e6e" },
              ...(prevMonth ? [{ name: prevMonth.label, sub: "전달", amt: prevMonth.saleAmount, fill: "#64748b" }] : []),
              ...(latestMonth.yoy
                ? [{ name: `${latestMonth.label}('25)`, sub: "전년 동기", amt: latestMonth.yoy.lyAmount, fill: "#7c3aed" }]
                : []),
            ];
            if (compItems.length < 2) return null;
            return (
              <>
                <SectionIntro title="이번달 · 전달 · 전년 동기 실판매금액 비교" className="mt-5 mb-3" />
                <Card>
                  <CardContent className="pt-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={compItems} barCategoryGap="40%">
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                        <Tooltip
                          formatter={(v: unknown) => [`${fmt(Number(v))}원`, "실판매금액"]}
                          labelFormatter={(n: unknown) => {
                            const item = compItems.find((d) => d.name === n);
                            return item ? `${item.sub} (${item.name})` : String(n);
                          }}
                        />
                        <Bar dataKey="amt" name="실판매금액" radius={[4, 4, 0, 0]}>
                          {compItems.map((d, i) => <Cell key={i} fill={d.fill} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="flex gap-4 justify-center mt-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#0d6e6e" }} />이번달</span>
                      {prevMonth && <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#64748b" }} />전달</span>}
                      {latestMonth.yoy && <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#7c3aed" }} />전년 동기</span>}
                    </div>
                  </CardContent>
                </Card>
              </>
            );
          })()}

          {/* 채널별 월별 매출 구성 */}
          <SectionIntro title={`채널별 월별 매출 구성 — ${view}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4 overflow-x-auto">
              <div className="max-h-[480px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-background z-10">
                    <tr className="border-b text-muted-foreground text-xs">
                      <th className="text-left py-2 pr-3 w-16">월</th>
                      <th className="text-left py-2 pr-3">채널</th>
                      <th className="text-right py-2 pr-3">실판매금액</th>
                      <th className="text-right py-2 pr-3">비중</th>
                      <th className="text-right py-2 pr-3">판가율</th>
                      <th className="text-right py-2 pr-3">목표</th>
                      <th className="text-right py-2">달성률</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...monthlyChannels].reverse().map((m) => (
                      <>
                        <tr key={m.label} className="border-b bg-muted/20 font-semibold">
                          <td colSpan={7} className="py-1.5 px-3 text-xs">{m.label} 채널별 구성</td>
                        </tr>
                        {m.channels.map((c) => (
                          <tr key={`${m.label}-${c.channel}`} className="border-b last:border-0 hover:bg-muted/20">
                            <td className="py-1.5 pr-3 pl-4 text-xs text-muted-foreground">↳</td>
                            <td className="py-1.5 pr-3">
                              <Badge variant="outline" className="text-xs font-medium">{c.channel}</Badge>
                            </td>
                            <td className="py-1.5 pr-3 text-right text-sm font-medium">{fmtMan(c.saleAmount)}원</td>
                            <td className="py-1.5 pr-3 text-right text-xs text-muted-foreground">{c.pct.toFixed(1)}%</td>
                            <td className="py-1.5 pr-3 text-right text-xs">{c.priceRate.toFixed(1)}%</td>
                            <td className="py-1.5 pr-3 text-right text-xs text-muted-foreground">
                              {c.target ? `${fmtMan(c.target)}원` : "—"}
                            </td>
                            <td className="py-1.5 text-right">
                              {c.achievement != null ? (
                                <div className="flex flex-col items-end gap-0.5">
                                  <Badge variant={c.achievement >= 100 ? "default" : "outline"} className="text-xs">
                                    {c.achievement.toFixed(1)}%
                                  </Badge>
                                  <div className="w-16">
                                    <ProgressBar pct={c.achievement} color={c.achievement >= 100 ? "bg-green-600" : "bg-primary"} />
                                  </div>
                                </div>
                              ) : <span className="text-xs text-muted-foreground">—</span>}
                            </td>
                          </tr>
                        ))}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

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

      {/* ─── 주간 분석 리포트 (주차별 모드, 전주 데이터 있을 때) ─── */}
      {mode === "주차별" && prevWeek && analysisText && (
        <>
          <SectionIntro title="📋 주간 분석 리포트" className="mt-6 mb-3" />
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="pt-5 pb-5">
              <pre className="whitespace-pre-wrap text-sm leading-relaxed font-sans text-foreground">
                {analysisText}
              </pre>
            </CardContent>
          </Card>
        </>
      )}

      {/* ─── 차주·차차주 푸시 추천 (작년 동기 기준) ─── */}
      {mode === "주차별" && data.lyForecast && data.lyForecast.length > 0 && (
        <>
          <SectionIntro title="📈 차주·차차주 푸시 추천 — 작년 동기 기준" className="mt-6 mb-3" />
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
      {mode === "주차별" && latestWeek && (
        <>
          <SectionIntro title={`💡 매출 전략 제안 — ${view}`} className="mt-6 mb-3" />
          <p className="text-xs text-muted-foreground mb-3 -mt-2">
            이번 주 실적 데이터를 자동 분석해 다음 주 매출을 높이기 위한 실행 전략을 제안합니다.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {/* 1. 하락 카테고리 즉시 대응 */}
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
                        {topSub && (
                          <p className="text-xs text-muted-foreground">집중 중분류: {topSub.sub}</p>
                        )}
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

            {/* 2. 상승 모멘텀 강화 */}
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
                        <span className="text-xs font-normal text-emerald-500">
                          +{fmtMan(cat.diff)}원 (+{cat.diffPct.toFixed(0)}%)
                        </span>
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

            {/* 3. 이월(2R) 재고 소진 전략 */}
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
                      <p className="text-sm">
                        이월 실판매 {fmtMan(r2Amt)}원 · 판가율 {latestWeek["2R"].priceRate.toFixed(1)}%
                      </p>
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

            {/* 4. 판가율 관리 전략 */}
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

            {/* 5. 채널 매출 전략 */}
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
                        <p className="text-xs text-blue-700 mt-0.5">
                          채널 전용 프로모션 또는 노출 상품 구성 재검토 권장
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })()}

            {/* 6. TOP 상품 집중 노출 전략 */}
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
                    <p className="text-xs text-indigo-700 mt-1.5">
                      베스트 상품은 홈 배너·SNS 소재·이메일 마케팅에 우선 활용
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

          </div>
        </>
      )}
      </div>
    </PageShell>
  );
}
