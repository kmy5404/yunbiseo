"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Download, Loader2, Package, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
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

type TopTab = "주간매출" | "월별매출누적";
type ViewKey = "전체" | "EC" | "EX";
const VIEW_LABEL: Record<ViewKey, string> = { 전체: "전체", EC: "자사몰", EX: "외부몰" };

function fmt(n: number) { return new Intl.NumberFormat("ko-KR").format(Math.round(n)); }
function fmtMan(n: number) {
  const v = Math.round(n / 10000);
  return v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${v.toLocaleString("ko-KR")}만`;
}

interface SumStat { qty: number; saleAmount: number; tagAmount: number; priceRate: number }
interface YoyStat {
  lyAmount: number; lyQty: number; lyTagAmount: number; lyPriceRate: number; growthPct: number;
  ly1R?: { saleAmount: number; priceRate: number };
  ly2R?: { saleAmount: number; priceRate: number };
}
interface WeekStat {
  label: string; qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat; yoy: YoyStat | null;
}
interface MonthStat {
  label: string; year: number; month: number;
  qty: number; saleAmount: number; tagAmount: number; priceRate: number;
  "1R": SumStat; "2R": SumStat;
  target: number | null; achievement: number | null; yoy: YoyStat | null;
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
  topProducts1R: Product[];
  topProducts2R: Product[];
  categoryStats: CatStat[];
  category1RYoy: { main: string; curr: number; ly: number }[];
  channelBreakdown: ChannelStat[];
  roundSummary: { "1R": SumStat; "2R": SumStat };
}
interface STAgg {
  styleCount: number; inQty: number; saleQty: number; rate: number;
  ecInQty: number; ecSaleQty: number; ecRate: number;
}
interface SoldThrough {
  total: STAgg;
  onlineExclusive: { all: STAgg; BD: STAgg; BPLAY: STAgg };
}
interface ShareView {
  saleAmount: number; qty: number; totalSale: number; totalQty: number;
  pctAmount: number; pctQty: number;
  latestWeek: { label: string; saleAmount: number; totalSale: number; pctAmount: number };
}
interface OnlineShare { styleCount: number; 전체: ShareView; EC: ShareView; EX: ShareView }
interface BdData {
  dataRange: { from: string; to: string };
  latestWeekLabel: string;
  latestMonth: { year: number; month: number; label: string };
  monthlyPlan: string | null;
  soldThrough: SoldThrough;
  onlineShare: OnlineShare;
  views: Record<ViewKey, ViewData>;
}

function rateBadgeClass(r: number) {
  return r >= 100 ? "bg-green-600" : r >= 85 ? "bg-amber-500" : "bg-red-500";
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
// 소진율 미니 카드
function SoldThroughTile({ title, agg, useEc = false, hint }: { title: string; agg: STAgg; useEc?: boolean; hint?: string }) {
  const r = useEc ? agg.ecRate : agg.rate;
  const inQ = useEc ? agg.ecInQty : agg.inQty;
  const saleQ = useEc ? agg.ecSaleQty : agg.saleQty;
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-muted-foreground">{title}</span>
        <span className="text-lg font-bold">{r.toFixed(1)}%</span>
      </div>
      <ProgressBar pct={r} color={r >= 50 ? "bg-green-600" : r >= 30 ? "bg-amber-500" : "bg-primary"} />
      <p className="text-[11px] text-muted-foreground mt-1.5">
        판매 {fmt(saleQ)} / 입고 {fmt(inQ)}개{agg.styleCount ? ` · ${agg.styleCount}품번` : ""}
      </p>
      {hint && <p className="text-[10px] text-muted-foreground mt-0.5">{hint}</p>}
    </div>
  );
}

export default function BdWeeklyPage() {
  const [tab, setTab] = useState<TopTab>("주간매출");
  const [view, setView] = useState<ViewKey>("전체");
  const [data, setData] = useState<BdData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/bd-weekly");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? "로드 실패");
      }
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "오류 발생");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const exportToPDF = useCallback(async () => {
    if (!contentRef.current || !data) return;
    setExporting(true);
    try {
      const el = contentRef.current;
      const scrollEls = el.querySelectorAll<HTMLElement>(".overflow-y-auto");
      const saved: { el: HTMLElement; maxH: string; overflowY: string }[] = [];
      scrollEls.forEach((node) => {
        saved.push({ el: node, maxH: node.style.maxHeight, overflowY: node.style.overflowY });
        node.style.maxHeight = "none"; node.style.overflowY = "visible";
      });
      await new Promise<void>((r) => setTimeout(r, 200));
      const [{ default: html2canvas }, { default: JsPDF }] = await Promise.all([
        import("html2canvas-pro"), import("jspdf"),
      ]);
      const canvas = await html2canvas(el, { scale: 1.2, useCORS: true, logging: false, backgroundColor: "#ffffff" });
      saved.forEach(({ el: node, maxH, overflowY }) => { node.style.maxHeight = maxH; node.style.overflowY = overflowY; });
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
      pdf.save(`BD주간매출_${data.latestWeekLabel}_${VIEW_LABEL[view]}_${tab}_${dateStr}.pdf`);
    } catch (e) {
      console.error("PDF export error:", e);
      alert("PDF 생성 중 오류가 발생했습니다.");
    } finally { setExporting(false); }
  }, [data, tab, view]);

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="BD 주간매출" description="구글 시트 데이터를 불러오는 중..." />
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
  const { weeks, months, topProducts1R, topProducts2R, categoryStats, category1RYoy, channelBreakdown, roundSummary } = vd;
  const latestWeek = weeks[weeks.length - 1];
  const prevWeek = weeks[weeks.length - 2];
  const latestMonth = months[months.length - 1];
  const prevMonth = months[months.length - 2];
  const share = data.onlineShare[view];
  const st = data.soldThrough;
  const pieData = categoryStats.slice(0, 9).map((c) => ({ name: c.main, value: c.total, pct: c.pct }));
  const weekChartWidth = Math.max(700, weeks.length * 58);

  const TopTabs = () => (
    <div className="flex gap-2 mb-1">
      {(["주간매출", "월별매출누적"] as TopTab[]).map((t) => (
        <button key={t} onClick={() => setTab(t)}
          className={cn("px-5 py-1.5 rounded-full text-sm font-medium border transition-colors",
            tab === t ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted")}>
          {t === "주간매출" ? "📅 주간매출" : "📆 월별매출누적"}
        </button>
      ))}
    </div>
  );
  const ViewTabs = () => (
    <div className="flex gap-2 mb-4 border-b pb-3">
      {(["전체", "EC", "EX"] as ViewKey[]).map((v) => (
        <button key={v} onClick={() => setView(v)}
          className={cn("px-4 py-1.5 rounded-full text-sm font-medium border transition-colors",
            view === v ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted")}>
          {v === "EC" ? "🏪 자사몰" : v === "EX" ? "🌐 외부몰" : "📊 전체"}
        </button>
      ))}
    </div>
  );

  return (
    <PageShell>
      <div ref={contentRef}>
      <div className="flex items-center justify-between mb-2">
        <PageHeader title="BD 주간매출" description={`블루독 매출 · 데이터 기간: ${data.dataRange.from} ~ ${data.dataRange.to}`} />
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportToPDF} disabled={exporting}>
            {exporting ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Download className="w-4 h-4 mr-1" />} PDF 저장
          </Button>
          <Button variant="outline" size="sm" onClick={() => load()}>
            <RefreshCw className="w-4 h-4 mr-1" /> 새로고침
          </Button>
        </div>
      </div>

      <TopTabs />
      <ViewTabs />

      {/* ═══════════════ 주간매출 ═══════════════ */}
      {tab === "주간매출" && (
        <>
          {latestWeek && (
            <>
              <SectionIntro title={`${data.latestWeekLabel} 주간 매출 — ${VIEW_LABEL[view]}`} className="mt-0 mb-3" />
              <StatsGrid columns={6}>
                <StatCard label="실판매금액(V-)" value={`${fmtMan(latestWeek.saleAmount)}원`}
                  description={`TAG ${fmtMan(latestWeek.tagAmount)}원 · 판가 ${latestWeek.priceRate.toFixed(0)}%`} icon={TrendingUp} />
                <StatCard label="정상(1R)" value={`${fmtMan(latestWeek["1R"].saleAmount)}원`}
                  description={`TAG ${fmtMan(latestWeek["1R"].tagAmount)}원 · 판가 ${latestWeek["1R"].priceRate.toFixed(0)}%`} icon={TrendingUp} />
                <StatCard label="아울렛(2R)" value={`${fmtMan(latestWeek["2R"].saleAmount)}원`}
                  description={`TAG ${fmtMan(latestWeek["2R"].tagAmount)}원 · 판가 ${latestWeek["2R"].priceRate.toFixed(0)}%`} icon={TrendingDown} />
                <StatCard label="판매수량" value={`${latestWeek.qty.toLocaleString()}개`} description="해당 주 총 판매량" icon={Package} />
                <StatCard label="온라인전용 비중" value={`${share.pctAmount.toFixed(1)}%`}
                  description={`이번주 ${share.latestWeek.pctAmount.toFixed(1)}% · 금액기준`} icon={TrendingUp} />
                {latestMonth && (
                  <StatCard label={`${latestMonth.label} 누적 달성`}
                    value={<span>{fmtMan(latestMonth.saleAmount)}원{latestMonth.achievement != null && (
                      <span className="ml-1 text-sm text-muted-foreground">/ {latestMonth.achievement.toFixed(0)}%</span>)}</span>}
                    description={latestMonth.target ? `목표 ${fmtMan(latestMonth.target)}원` : "목표 미설정"} icon={TrendingUp} />
                )}
              </StatsGrid>
            </>
          )}

          {/* 소진율 */}
          <SectionIntro title="소진율 (판매수량 ÷ 입고수량)" className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <SoldThroughTile title="전체 소진율" agg={st.total} hint="3.아이템 전체 입고 대비" />
                <SoldThroughTile title="자사몰(EC) 소진율" agg={st.total} useEc hint="EC출고 대비 EC판매" />
                <SoldThroughTile title="온라인전용 소진율" agg={st.onlineExclusive.all} useEc hint={`EC전용 ${st.onlineExclusive.all.styleCount}품번`} />
              </div>
              <p className="text-xs text-muted-foreground mt-3 mb-1.5 font-medium">온라인전용 — BD / BPLAY 구분 (EC 기준)</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SoldThroughTile title="BD (블루독)" agg={st.onlineExclusive.BD} useEc hint="LOUNGE 등 블루독 온라인전용" />
                <SoldThroughTile title="BPLAY (비플레이)" agg={st.onlineExclusive.BPLAY} useEc hint="비플레이 온라인전용" />
              </div>
            </CardContent>
          </Card>

          {/* 온라인전용 비중 */}
          <SectionIntro title={`온라인전용 상품 비중 — ${VIEW_LABEL[view]}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div><p className="text-xs text-muted-foreground mb-0.5">금액 비중</p><p className="text-xl font-bold">{share.pctAmount.toFixed(1)}%</p><p className="text-[11px] text-muted-foreground">{fmtMan(share.saleAmount)} / {fmtMan(share.totalSale)}원</p></div>
                <div><p className="text-xs text-muted-foreground mb-0.5">수량 비중</p><p className="text-xl font-bold">{share.pctQty.toFixed(1)}%</p><p className="text-[11px] text-muted-foreground">{fmt(share.qty)} / {fmt(share.totalQty)}개</p></div>
                <div><p className="text-xs text-muted-foreground mb-0.5">이번주 비중</p><p className="text-xl font-bold">{share.latestWeek.pctAmount.toFixed(1)}%</p><p className="text-[11px] text-muted-foreground">{fmtMan(share.latestWeek.saleAmount)}원</p></div>
                <div><p className="text-xs text-muted-foreground mb-0.5">EC전용 품번수</p><p className="text-xl font-bold">{data.onlineShare.styleCount}개</p><p className="text-[11px] text-muted-foreground">3.아이템 전용상품=EC전용</p></div>
              </div>
            </CardContent>
          </Card>

          {/* 월별 목표 달성율 */}
          {months.length > 0 && (() => {
            const monthlyAchv = months.map((m) => ({ label: m.label, 실적: m.saleAmount, 목표: m.target ?? 0, 달성율: m.achievement != null ? Math.round(m.achievement * 10) / 10 : 0 }));
            const rateMax = Math.ceil(Math.max(150, ...monthlyAchv.map((d) => d.달성율)) / 50) * 50;
            return (
              <>
                <SectionIntro title={`월별 목표매출 달성율 — ${VIEW_LABEL[view]}`} className="mt-6 mb-3" />
                <Card>
                  <CardContent className="pt-4">
                    <ResponsiveContainer width="100%" height={280}>
                      <ComposedChart data={monthlyAchv}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis yAxisId="left" tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                        <YAxis yAxisId="right" orientation="right" domain={[0, rateMax]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} width={48} />
                        <Tooltip formatter={(v: unknown, name: unknown) => name === "달성율(%)" ? [`${Number(v).toFixed(1)}%`, name] : [`${fmt(Number(v))}원`, String(name)]} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="실적" name="실적" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
                        <Bar yAxisId="left" dataKey="목표" name="목표" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                        <Line yAxisId="right" type="monotone" dataKey="달성율" name="달성율(%)" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4, fill: "#f59e0b" }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                    <p className="text-xs text-muted-foreground mt-2 text-center">막대 = 실적 / 목표, 선 = 달성율(%) · 금액 부가세 제외(V-) · 목표 출처: 1.매출목표</p>
                  </CardContent>
                </Card>
              </>
            );
          })()}

          {/* 전주·전년 진행상황 비교 */}
          {prevWeek && (() => {
            const yoy = latestWeek?.yoy;
            const cmp = [
              yoy ? { label: "전년 동주", 전체: yoy.lyAmount, "1R": yoy.ly1R?.saleAmount ?? null, "2R": yoy.ly2R?.saleAmount ?? null, 판가율: yoy.lyPriceRate } : null,
              { label: `전주 (${prevWeek.label})`, 전체: prevWeek.saleAmount, "1R": prevWeek["1R"].saleAmount, "2R": prevWeek["2R"].saleAmount, 판가율: prevWeek.priceRate },
              { label: `이번주 (${latestWeek!.label})`, 전체: latestWeek!.saleAmount, "1R": latestWeek!["1R"].saleAmount, "2R": latestWeek!["2R"].saleAmount, 판가율: latestWeek!.priceRate },
            ].filter(Boolean) as { label: string; 전체: number; "1R": number | null; "2R": number | null; 판가율: number }[];
            return (
              <>
                <SectionIntro title={`전주·전년 진행상황 비교 — 실판매(전체/1R/2R)·판가율${yoy ? "" : " (전년 데이터 없음)"}`} className="mt-6 mb-3" />
                <Card>
                  <CardContent className="pt-4">
                    <ResponsiveContainer width="100%" height={300}>
                      <ComposedChart data={cmp} barGap={4} barCategoryGap="25%">
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis yAxisId="left" tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                        <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} width={45} />
                        <Tooltip formatter={(v: unknown, name: unknown) => name === "판가율" ? [`${Number(v).toFixed(1)}%`, name] : [v == null ? "—" : `${fmt(Number(v))}원`, String(name)]} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="전체" name="실판매(전체)" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
                        <Bar yAxisId="left" dataKey="1R" name="정상(1R)" fill="#4a9d9d" radius={[4, 4, 0, 0]} />
                        <Bar yAxisId="left" dataKey="2R" name="아울렛(2R)" fill="#b48353" radius={[4, 4, 0, 0]} />
                        <Line yAxisId="right" type="monotone" dataKey="판가율" name="판가율" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4, fill: "#f59e0b" }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                    <p className="text-xs text-muted-foreground mt-2 text-center">막대 = 실판매금액(전체·1R·2R, 좌축), 선 = 판가율(우축, %) · 금액 V-{!yoy && " · 전년 동주 데이터 없어 전주·이번주만 표시"}</p>
                  </CardContent>
                </Card>
              </>
            );
          })()}

          {/* 주차별 추이 — 올해 vs 작년 */}
          <SectionIntro title={`주차별 매출 추이 (올해 vs 작년) — ${VIEW_LABEL[view]}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4">
              <div className="overflow-x-auto">
                <ComposedChart width={weekChartWidth} height={260}
                  data={weeks.map((w) => ({ label: w.label, 올해: w.saleAmount, 작년: w.yoy?.lyAmount ?? null }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-40} textAnchor="end" height={60} interval={0} />
                  <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                  <Tooltip formatter={(v: unknown, name: unknown) => [v == null ? "—" : `${fmt(Number(v))}원`, String(name)]} />
                  <Legend />
                  <Line type="monotone" dataKey="올해" name="올해(2026)" stroke="#0d6e6e" strokeWidth={2} dot={{ r: 2 }} connectNulls />
                  <Line type="monotone" dataKey="작년" name="작년(2025)" stroke="#b48353" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 2 }} connectNulls />
                </ComposedChart>
              </div>
              <p className="text-xs text-muted-foreground mt-2 text-center">올해 실선 · 작년 점선 — 같은 주차 라벨 매칭 · 금액 V-</p>
            </CardContent>
          </Card>

          {/* 카테고리별 매출비중 + 전년대비 */}
          <SectionIntro title="카테고리별 매출비중" className="mt-6 mb-3" />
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
                    <Legend formatter={(value: string) => { const item = pieData.find((d) => d.name === value); return `${value} ${item ? item.pct.toFixed(1) + "%" : ""}`; }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm font-medium">대분류별 비중 상세</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-background"><tr className="border-b text-muted-foreground text-xs">
                    <th className="text-left py-2 pr-2">대분류</th><th className="text-right py-2 pr-2">실판매금액</th>
                    <th className="text-right py-2 pr-2">판가율</th><th className="text-right py-2">비중</th>
                  </tr></thead>
                  <tbody>
                    {categoryStats.map((cat) => (
                      <tr key={cat.main} className="border-b last:border-0 hover:bg-muted/20">
                        <td className="py-1.5 pr-2 font-medium">{cat.main || "미분류"}</td>
                        <td className="py-1.5 pr-2 text-right">{fmt(cat.total)}원</td>
                        <td className="py-1.5 pr-2 text-right">{cat.priceRate.toFixed(1)}%</td>
                        <td className="py-1.5 text-right"><Badge variant="outline">{cat.pct.toFixed(1)}%</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          {/* 카테고리별 전년대비 */}
          {category1RYoy.length > 0 && (
            <>
              <SectionIntro title="카테고리별 전년대비 (1R 정상, 전체 기간)" className="mt-6 mb-3" />
              <Card>
                <CardContent className="pt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-muted-foreground text-xs">
                      <th className="text-left py-2 pr-3">대분류</th><th className="text-right py-2 pr-3">올해(2026)</th>
                      <th className="text-right py-2 pr-3">작년(2025)</th><th className="text-right py-2 pr-3">증감액</th>
                      <th className="text-right py-2 w-20">전년비</th>
                    </tr></thead>
                    <tbody>
                      {category1RYoy.map(({ main, curr, ly }) => {
                        const d = curr - ly;
                        const pct = ly > 0 ? (d / ly) * 100 : curr > 0 ? 100 : 0;
                        return (
                          <tr key={main} className="border-b last:border-0 hover:bg-muted/20">
                            <td className="py-2 pr-3 font-medium">{main || "미분류"}</td>
                            <td className="py-2 pr-3 text-right">{fmtMan(curr)}원</td>
                            <td className="py-2 pr-3 text-right text-muted-foreground">{ly > 0 ? `${fmtMan(ly)}원` : "—"}</td>
                            <td className={cn("py-2 pr-3 text-right font-medium", d >= 0 ? "text-emerald-600" : "text-red-500")}>{d >= 0 ? "+" : ""}{fmtMan(d)}원</td>
                            <td className="py-2 text-right">{ly > 0 ? <span className={cn("font-medium text-xs", pct >= 0 ? "text-emerald-600" : "text-red-500")}>{pct >= 0 ? "+" : ""}{pct.toFixed(1)}%</span> : <span className="text-muted-foreground text-xs">신규</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </>
          )}

          {/* 상위 인기품목 1R / 2R */}
          <SectionIntro title={`상위 인기품목 (1R / 2R) — ${VIEW_LABEL[view]}`} className="mt-6 mb-3" />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {([["1R", topProducts1R], ["2R", topProducts2R]] as const).map(([round, products]) => (
              <Card key={round}>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium flex items-center gap-2">
                  <RoundBadge label={round} />{round === "1R" ? "정상상품" : "이월상품"} 상위 10
                </CardTitle></CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 pr-2 w-6">#</th><th className="text-left py-2 pr-2">스타일코드</th>
                      <th className="text-left py-2 pr-2">상품명</th><th className="text-right py-2 pr-2">실판매금액</th><th className="text-right py-2">판가율</th>
                    </tr></thead>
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

          {/* 외부몰 — 채널별 매출상황 (1R/2R) */}
          {view === "EX" && (
            <>
              <SectionIntro title="채널별 매출상황 (1R / 2R)" className="mt-6 mb-3" />
              <Card>
                <CardContent className="pt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 pr-3">판매채널</th><th className="text-right py-2 pr-3">실판매금액</th>
                      <th className="text-right py-2 pr-3">TAG금액</th><th className="text-right py-2 pr-3">판가율</th>
                      <th className="text-right py-2 pr-3">수량</th><th className="text-right py-2">비중</th>
                    </tr></thead>
                    <tbody>
                      {channelBreakdown.map((c) => (
                        <>
                          <tr key={c.name} className="border-b bg-muted/10 font-medium">
                            <td className="py-2 pr-3">{c.name}</td>
                            <td className={`py-2 pr-3 text-right ${c.saleAmount < 0 ? "text-red-500" : ""}`}>{fmt(c.saleAmount)}원</td>
                            <td className="py-2 pr-3 text-right text-muted-foreground">{fmt(c.tagAmount)}원</td>
                            <td className="py-2 pr-3 text-right">{c.priceRate.toFixed(1)}%</td>
                            <td className={`py-2 pr-3 text-right text-muted-foreground ${c.qty < 0 ? "text-red-500" : ""}`}>{c.qty.toLocaleString()}</td>
                            <td className="py-2 text-right"><Badge variant="outline">{c.pct.toFixed(1)}%</Badge></td>
                          </tr>
                          {(["1R", "2R"] as const).map((r) => (
                            <tr key={`${c.name}-${r}`} className="border-b text-xs text-muted-foreground hover:bg-muted/20">
                              <td className="py-1.5 pr-3 pl-4 flex items-center gap-1"><RoundBadge label={r} /><span>{r === "1R" ? "정상" : "이월"}</span></td>
                              <td className="py-1.5 pr-3 text-right">{fmt(c[r].saleAmount)}원</td>
                              <td className="py-1.5 pr-3 text-right">{fmt(c[r].tagAmount)}원</td>
                              <td className="py-1.5 pr-3 text-right">{c[r].priceRate.toFixed(1)}%</td>
                              <td className="py-1.5 pr-3 text-right">{c[r].qty.toLocaleString()}</td>
                              <td className="py-1.5" />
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

          {/* 1R / 2R 요약 */}
          <SectionIntro title="1R / 2R 매출 현황 (전체 기간)" className="mt-6 mb-3" />
          <div className="grid grid-cols-2 gap-4">
            {(["1R", "2R"] as const).map((r) => {
              const s = roundSummary[r];
              return (
                <Card key={r}>
                  <CardContent className="pt-4">
                    <div className="flex items-center gap-2 mb-3"><RoundBadge label={r} /><span className="text-sm text-muted-foreground">{r === "1R" ? "정상상품" : "이월상품"}</span></div>
                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div><p className="text-xs text-muted-foreground mb-0.5">실판매금액</p><p className="font-semibold">{fmtMan(s.saleAmount)}원</p></div>
                      <div><p className="text-xs text-muted-foreground mb-0.5">TAG금액</p><p className="font-semibold">{fmtMan(s.tagAmount)}원</p></div>
                      <div><p className="text-xs text-muted-foreground mb-0.5">판가율</p><p className="font-semibold">{s.priceRate.toFixed(1)}%</p></div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">수량: {s.qty.toLocaleString()}개</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* ═══════════════ 월별매출누적 ═══════════════ */}
      {tab === "월별매출누적" && (
        <>
          {latestMonth && (
            <>
              <SectionIntro title={`${latestMonth.label} 매출 — ${VIEW_LABEL[view]}`} className="mt-0 mb-3" />
              <StatsGrid>
                <StatCard label="실판매금액(V-)" value={`${fmtMan(latestMonth.saleAmount)}원`} description={`TAG ${fmtMan(latestMonth.tagAmount)}원`} icon={TrendingUp} />
                <StatCard label="판가율" value={`${latestMonth.priceRate.toFixed(1)}%`} description="실판매금액 / TAG금액" icon={TrendingUp} />
                <StatCard label="판매수량" value={`${latestMonth.qty.toLocaleString()}개`} description="해당 월 총 판매량" icon={Package} />
                <StatCard label="목표 달성률" value={latestMonth.achievement != null ? `${latestMonth.achievement.toFixed(1)}%` : "목표 없음"}
                  description={latestMonth.target ? `목표 ${fmtMan(latestMonth.target)}원` : ""} icon={latestMonth.achievement && latestMonth.achievement >= 100 ? TrendingUp : TrendingDown} />
              </StatsGrid>
            </>
          )}

          {/* 월별 매출·판가율 흐름 */}
          <SectionIntro title={`월별 매출·판가율 흐름 — ${VIEW_LABEL[view]}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4">
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={months.map((m) => ({ label: m.label, 실판매: m.saleAmount, 판가율: Math.round(m.priceRate * 10) / 10 }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis yAxisId="left" tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} width={45} />
                  <Tooltip formatter={(v: unknown, name: unknown) => name === "판가율" ? [`${Number(v).toFixed(1)}%`, name] : [`${fmt(Number(v))}원`, String(name)]} />
                  <Legend />
                  <Bar yAxisId="left" dataKey="실판매" name="실판매금액" fill="#0d6e6e" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="판가율" name="판가율" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4, fill: "#f59e0b" }} />
                </ComposedChart>
              </ResponsiveContainer>
              <p className="text-xs text-muted-foreground mt-2 text-center">막대 = 실판매금액(좌축), 선 = 판가율(우축) · 금액 V-</p>
            </CardContent>
          </Card>

          {/* 월별 작년비교표 */}
          <SectionIntro title={`월별 작년 비교표 — ${VIEW_LABEL[view]}`} className="mt-6 mb-3" />
          <Card>
            <CardContent className="pt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-muted-foreground text-xs">
                  <th className="text-left py-2 pr-3">월</th><th className="text-right py-2 pr-3">올해(V-)</th>
                  <th className="text-right py-2 pr-3">전년동월(V-)</th><th className="text-right py-2 pr-3">전년비</th>
                  <th className="text-right py-2 pr-3">판가율</th><th className="text-right py-2 pr-3">목표</th><th className="text-right py-2 w-24">달성율</th>
                </tr></thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.label} className="border-b last:border-0 hover:bg-muted/20">
                      <td className="py-2 pr-3 font-medium">{m.label}</td>
                      <td className="py-2 pr-3 text-right">{fmtMan(m.saleAmount)}원</td>
                      <td className="py-2 pr-3 text-right text-muted-foreground">{m.yoy ? `${fmtMan(m.yoy.lyAmount)}원` : "—"}</td>
                      <td className="py-2 pr-3 text-right">{m.yoy ? <span className={cn("font-medium", m.yoy.growthPct >= 0 ? "text-green-600" : "text-red-500")}>{m.yoy.growthPct >= 0 ? "+" : ""}{m.yoy.growthPct.toFixed(1)}%</span> : <span className="text-muted-foreground">—</span>}</td>
                      <td className="py-2 pr-3 text-right">{m.priceRate.toFixed(1)}%</td>
                      <td className="py-2 pr-3 text-right text-muted-foreground">{m.target ? `${fmtMan(m.target)}원` : "—"}</td>
                      <td className="py-2 text-right">{m.achievement != null ? <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold text-white", rateBadgeClass(m.achievement))}>{m.achievement.toFixed(0)}%</span> : <span className="text-muted-foreground">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* 이번달·전달·전년 동기 비교 */}
          {latestMonth && (() => {
            const compItems: { name: string; sub: string; amt: number; fill: string }[] = [
              { name: latestMonth.label, sub: "이번달", amt: latestMonth.saleAmount, fill: "#0d6e6e" },
              ...(prevMonth ? [{ name: prevMonth.label, sub: "전달", amt: prevMonth.saleAmount, fill: "#64748b" }] : []),
              ...(latestMonth.yoy ? [{ name: `${latestMonth.label}('25)`, sub: "전년 동기", amt: latestMonth.yoy.lyAmount, fill: "#7c3aed" }] : []),
            ];
            if (compItems.length < 2) return null;
            return (
              <>
                <SectionIntro title="이번달 · 전달 · 전년 동기 비교" className="mt-6 mb-3" />
                <Card>
                  <CardContent className="pt-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={compItems} barCategoryGap="40%">
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={(v: number) => fmtMan(v)} tick={{ fontSize: 11 }} width={65} />
                        <Tooltip formatter={(v: unknown) => [`${fmt(Number(v))}원`, "실판매금액"]} labelFormatter={(n: unknown) => { const item = compItems.find((d) => d.name === n); return item ? `${item.sub} (${item.name})` : String(n); }} />
                        <Bar dataKey="amt" name="실판매금액" radius={[4, 4, 0, 0]}>{compItems.map((d, i) => <Cell key={i} fill={d.fill} />)}</Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </>
            );
          })()}

          {/* 월별 플랜 */}
          <SectionIntro title={`${latestMonth?.label ?? ""} 월별 플랜`} className="mt-6 mb-3" />
          <Card className={cn(data.monthlyPlan ? "border-primary/20 bg-primary/5" : "")}>
            <CardContent className="pt-5 pb-5">
              {data.monthlyPlan ? (
                <pre className="whitespace-pre-wrap text-sm leading-relaxed font-sans text-foreground">{data.monthlyPlan}</pre>
              ) : (
                <p className="text-sm text-muted-foreground">아직 이번 달 플랜이 등록되지 않았습니다. 플랜 내용을 알려주시면 <code className="text-xs">src/lib/bd-monthly-plan.ts</code>에 등록해 드립니다.</p>
              )}
            </CardContent>
          </Card>

          {/* 외부몰 — 채널별 (월별 탭에서도 제공) */}
          {view === "EX" && (
            <>
              <SectionIntro title="채널별 매출상황 (1R / 2R, 전체 기간)" className="mt-6 mb-3" />
              <Card>
                <CardContent className="pt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 pr-3">판매채널</th><th className="text-right py-2 pr-3">실판매금액</th>
                      <th className="text-right py-2 pr-3">판가율</th><th className="text-right py-2 pr-3">수량</th><th className="text-right py-2">비중</th>
                    </tr></thead>
                    <tbody>
                      {channelBreakdown.map((c) => (
                        <>
                          <tr key={c.name} className="border-b bg-muted/10 font-medium">
                            <td className="py-2 pr-3">{c.name}</td>
                            <td className="py-2 pr-3 text-right">{fmt(c.saleAmount)}원</td>
                            <td className="py-2 pr-3 text-right">{c.priceRate.toFixed(1)}%</td>
                            <td className="py-2 pr-3 text-right text-muted-foreground">{c.qty.toLocaleString()}</td>
                            <td className="py-2 text-right"><Badge variant="outline">{c.pct.toFixed(1)}%</Badge></td>
                          </tr>
                          {(["1R", "2R"] as const).map((r) => (
                            <tr key={`${c.name}-${r}`} className="border-b text-xs text-muted-foreground hover:bg-muted/20">
                              <td className="py-1.5 pr-3 pl-4 flex items-center gap-1"><RoundBadge label={r} /><span>{r === "1R" ? "정상" : "이월"}</span></td>
                              <td className="py-1.5 pr-3 text-right">{fmt(c[r].saleAmount)}원</td>
                              <td className="py-1.5 pr-3 text-right">{c[r].priceRate.toFixed(1)}%</td>
                              <td className="py-1.5 pr-3 text-right">{c[r].qty.toLocaleString()}</td>
                              <td className="py-1.5" />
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
        </>
      )}
      </div>
    </PageShell>
  );
}
