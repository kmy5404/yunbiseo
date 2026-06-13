"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Plus, RefreshCw, Sparkles, TrendingDown, TrendingUp, X } from "lucide-react";
import { PageHeader, PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface PeriodData { period: string; ratio: number }

interface KeywordTrendItem {
  keyword: string;
  category: string | null;
  thisWeekRatio: number;
  lastWeekRatio: number;
  changeRate: number;
  data: PeriodData[];
  lastYearData: PeriodData[];
}

interface AiRecommendation {
  period: string;
  title: string;
  keywords: string[];
  rationale: string;
}

interface TrendResult {
  top30: KeywordTrendItem[];
  allKeywords: KeywordTrendItem[];
  period: { start: string; end: string };
  lastYearPeriod: { start: string; end: string };
  aiRecommendations: { nextWeek: AiRecommendation; weekAfter: AiRecommendation } | null;
  fromCache: boolean;
  cachedAt: string | null;
}

interface TrendKeyword { id: string; keyword: string; category: string | null }

const CHART_COLORS = [
  "#0d6e6e", "#b48353", "#4a9d9d", "#d4a06a", "#6bbfbf",
  "#e8c080", "#2d8a8a", "#c49060", "#8fd0d0", "#f0d090",
];

function ChangeRateBadge({ rate }: { rate: number }) {
  if (rate === 0) return <span className="text-xs text-muted-foreground">-</span>;
  const up = rate > 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", up ? "text-emerald-600" : "text-rose-500")}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? "+" : ""}{rate}%
    </span>
  );
}

function buildChartData(items: KeywordTrendItem[]) {
  if (!items.length) return [];
  const periodSet = new Set<string>();
  for (const item of items) {
    for (const d of item.data) periodSet.add(d.period);
  }
  const periods = [...periodSet].sort();
  return periods.map((period) => {
    const row: Record<string, unknown> = { period: period.slice(5) };
    for (const item of items) {
      const found = item.data.find((d) => d.period === period);
      row[item.keyword] = found?.ratio ?? null;
      const ly = item.lastYearData[item.data.findIndex((d) => d.period === period)];
      row[`${item.keyword}_작년`] = ly?.ratio ?? null;
    }
    return row;
  });
}

export default function TrendAnalysisPage() {
  const [result, setResult] = useState<TrendResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);
  const [keywords, setKeywords] = useState<TrendKeyword[]>([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [showKeywordManager, setShowKeywordManager] = useState(false);

  const loadKeywords = useCallback(async () => {
    const res = await fetch("/api/trend-keywords");
    if (res.ok) {
      const json = await res.json() as { data: TrendKeyword[] };
      setKeywords(json.data);
    }
  }, []);

  useEffect(() => { void loadKeywords(); }, [loadKeywords]);

  const runAnalysis = useCallback(async (withAi = false, forceRefresh = false) => {
    if (withAi) setAiLoading(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/trend-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ withAi, forceRefresh }),
      });
      const json = await res.json() as { error?: string } & TrendResult;
      if (!res.ok) { setError(json.error ?? "분석 실패"); return; }
      setResult((prev) => ({
        ...(json as TrendResult),
        // 캐시 응답 시 기존 AI 추천 유지
        aiRecommendations: json.aiRecommendations ?? prev?.aiRecommendations ?? null,
      }));
      if (!selectedKeywords.length && json.top30?.length) {
        setSelectedKeywords(json.top30.slice(0, 5).map((k) => k.keyword));
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
      setAiLoading(false);
    }
  }, [selectedKeywords.length]);

  const addKeyword = async () => {
    if (!newKeyword.trim()) return;
    setAddLoading(true);
    const res = await fetch("/api/trend-keywords", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keyword: newKeyword.trim(), category: newCategory.trim() || null }),
    });
    if (res.ok) {
      setNewKeyword("");
      setNewCategory("");
      await loadKeywords();
    }
    setAddLoading(false);
  };

  const deleteKeyword = async (id: string) => {
    await fetch(`/api/trend-keywords/${id}`, { method: "DELETE" });
    await loadKeywords();
  };

  const toggleKeyword = (kw: string) => {
    setSelectedKeywords((prev) =>
      prev.includes(kw) ? prev.filter((k) => k !== kw) : [...prev, kw]
    );
  };

  const chartItems = result?.allKeywords.filter((k) => selectedKeywords.includes(k.keyword)) ?? [];
  const chartData = buildChartData(chartItems);
  const keywordsByCategory = keywords.reduce<Record<string, TrendKeyword[]>>((acc, kw) => {
    const cat = kw.category ?? "기타";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(kw);
    return acc;
  }, {});

  return (
    <PageShell>
      <PageHeader
        title="트렌드 분석"
        description="네이버 데이터랩 기반 키워드 급상승 현황 및 AI 기획전 추천"
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowKeywordManager((v) => !v)}
            >
              키워드 관리 ({keywords.length})
            </Button>
            {result?.fromCache && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void runAnalysis(false, true)}
                disabled={loading}
              >
                <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", loading && "animate-spin")} />
                강제 새로고침
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => void runAnalysis(false, false)}
              disabled={loading || aiLoading}
            >
              <RefreshCw className={cn("mr-1.5 h-4 w-4", loading && "animate-spin")} />
              {loading ? "분석 중…" : "데이터 불러오기"}
            </Button>
          </div>
        }
      />

      {/* 키워드 관리 패널 */}
      {showKeywordManager && (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="text-sm">관심 키워드 관리</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="키워드 (예: 아동수영복)"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void addKeyword()}
                className="max-w-xs"
              />
              <Input
                placeholder="카테고리 (선택)"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void addKeyword()}
                className="max-w-36"
              />
              <Button size="sm" onClick={() => void addKeyword()} disabled={addLoading}>
                <Plus className="mr-1 h-4 w-4" />추가
              </Button>
            </div>
            <div className="space-y-3">
              {Object.entries(keywordsByCategory).map(([cat, kws]) => (
                <div key={cat}>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{cat}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {kws.map((kw) => (
                      <Badge
                        key={kw.id}
                        variant="secondary"
                        className="cursor-pointer gap-1 pr-1"
                      >
                        {kw.keyword}
                        <button
                          onClick={() => void deleteKeyword(kw.id)}
                          className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 에러 */}
      {error && (
        <Card className="mb-4 border-destructive/40 bg-destructive/5">
          <CardContent className="py-4 text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {/* 미실행 안내 */}
      {!result && !loading && (
        <Card className="flex flex-col items-center justify-center py-16 text-center">
          <CardContent>
            <div className="mb-4 text-5xl">📊</div>
            <p className="mb-2 font-semibold">트렌드 데이터를 불러오세요</p>
            <p className="mb-6 text-sm text-muted-foreground">
              네이버 데이터랩으로 이번 주 급상승 키워드를 분석합니다
            </p>
            <Button onClick={() => void runAnalysis(false)}>
              <RefreshCw className="mr-2 h-4 w-4" />
              지금 분석하기
            </Button>
          </CardContent>
        </Card>
      )}

      {loading && (
        <Card className="flex flex-col items-center justify-center py-16 text-center">
          <CardContent>
            <RefreshCw className="mx-auto mb-4 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">데이터랩에서 키워드 트렌드를 가져오는 중…</p>
          </CardContent>
        </Card>
      )}

      {result && !loading && (
        <div className="space-y-6">

          {/* 기간 표시 + 캐시 상태 */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>분석 기간:</span>
            <span className="font-medium text-foreground">{result.period.start} ~ {result.period.end}</span>
            <span className="text-muted-foreground/60">|</span>
            <span>작년 동기: {result.lastYearPeriod.start} ~ {result.lastYearPeriod.end}</span>
            {result.fromCache && result.cachedAt && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-600">
                캐시됨 · {Math.round((Date.now() - new Date(result.cachedAt).getTime()) / 60000)}분 전 데이터
              </span>
            )}
          </div>

          {/* 급상승 키워드 TOP */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">🔥 급상승 키워드 TOP</CardTitle>
              <p className="text-xs text-muted-foreground">완성된 직전 2주 기준 · 클릭하면 아래 차트에 표시됩니다</p>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                {result.top30.map((item, idx) => {
                  const isSelected = selectedKeywords.includes(item.keyword);
                  const colorIdx = selectedKeywords.indexOf(item.keyword);
                  return (
                    <button
                      key={item.keyword}
                      onClick={() => toggleKeyword(item.keyword)}
                      className={cn(
                        "group relative rounded-2xl border px-3 py-3 text-left transition-all hover:shadow-sm",
                        isSelected
                          ? "border-primary/30 bg-primary/5 shadow-sm"
                          : "border-border bg-card hover:border-primary/20 hover:bg-muted/40"
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between gap-1">
                        <span className="text-[10px] font-medium text-muted-foreground">#{idx + 1}</span>
                        {isSelected && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: CHART_COLORS[colorIdx % CHART_COLORS.length] }}
                          />
                        )}
                      </div>
                      <p className="mb-1.5 text-sm font-semibold leading-tight">{item.keyword}</p>
                      <ChangeRateBadge rate={item.changeRate} />
                      {item.category && (
                        <p className="mt-1 text-[10px] text-muted-foreground">{item.category}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* 트렌드 차트 */}
          {selectedKeywords.length > 0 && chartData.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">📈 키워드 트렌드 (실선: 올해 / 점선: 작년)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={chartData} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                    <Tooltip
                      formatter={(value: unknown, name: string | undefined) => [
                        typeof value === "number" ? value.toFixed(1) : "-",
                        name ?? "",
                      ]}
                    />
                    <Legend />
                    {chartItems.map((item, i) => {
                      const color = CHART_COLORS[i % CHART_COLORS.length];
                      return [
                        <Line
                          key={item.keyword}
                          type="monotone"
                          dataKey={item.keyword}
                          stroke={color}
                          strokeWidth={2}
                          dot={false}
                          connectNulls
                        />,
                        <Line
                          key={`${item.keyword}_작년`}
                          type="monotone"
                          dataKey={`${item.keyword}_작년`}
                          stroke={color}
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          dot={false}
                          connectNulls
                          legendType="none"
                        />,
                      ];
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* AI 기획전 추천 */}
          {!result.aiRecommendations && (
            <Card>
              <CardContent className="flex flex-col items-center py-10 text-center">
                <Sparkles className="mb-3 h-8 w-8 text-amber-500" />
                <p className="mb-1 font-semibold">AI 기획전 추천 받기</p>
                <p className="mb-5 text-sm text-muted-foreground">
                  급상승 키워드 데이터를 바탕으로 다음 주·다다음 주 기획전 주제를 제안해드립니다
                </p>
                <Button
                  onClick={() => void runAnalysis(true)}
                  disabled={aiLoading}
                  className="bg-amber-500 text-white hover:bg-amber-600"
                >
                  <Sparkles className={cn("mr-2 h-4 w-4", aiLoading && "animate-pulse")} />
                  {aiLoading ? "AI 분석 중…" : "AI 기획전 추천 받기"}
                </Button>
              </CardContent>
            </Card>
          )}

          {result.aiRecommendations && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  AI 기획전 추천
                </h2>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void runAnalysis(true)}
                  disabled={aiLoading}
                >
                  <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", aiLoading && "animate-spin")} />
                  재추천
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[result.aiRecommendations.nextWeek, result.aiRecommendations.weekAfter].map((rec, i) => (
                  <Card key={i} className="border-amber-200/60 bg-gradient-to-br from-amber-50/50 to-orange-50/30">
                    <CardHeader className="pb-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">
                        {i === 0 ? "다음 주" : "다다음 주"} · {rec.period}
                      </p>
                      <CardTitle className="text-lg leading-snug">{rec.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {rec.keywords.map((kw) => (
                          <Badge
                            key={kw}
                            variant="secondary"
                            className="border border-amber-200/60 bg-amber-100/60 text-amber-800"
                          >
                            {kw}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">{rec.rationale}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

        </div>
      )}
    </PageShell>
  );
}
