import Anthropic from "@anthropic-ai/sdk";
import { createRouteAuthErrorResponse, requireRouteUser } from "@/lib/route-auth";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

interface NaverPeriodData {
  period: string;
  ratio: number;
}

interface NaverKeywordResult {
  title: string;
  keywords: string[];
  data: NaverPeriodData[];
}

interface NaverTrendResponse {
  startDate: string;
  endDate: string;
  timeUnit: string;
  results: NaverKeywordResult[];
}

interface KeywordTrendItem {
  keyword: string;
  category: string | null;
  thisWeekRatio: number;
  lastWeekRatio: number;
  changeRate: number;
  data: NaverPeriodData[];
  lastYearData: NaverPeriodData[];
}

function getDateRange(weeksBack: number, weeksSpan: number) {
  const now = new Date();
  const end = new Date(now);
  end.setDate(end.getDate() - (weeksBack * 7));
  const start = new Date(end);
  start.setDate(start.getDate() - (weeksSpan * 7));

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { start: fmt(start), end: fmt(end) };
}

async function fetchNaverDatalab(
  keywords: string[],
  startDate: string,
  endDate: string
): Promise<NaverTrendResponse> {
  // Next.js fetch 래핑 우회 — https 모듈 직접 사용
  const https = await import("https");
  const body = JSON.stringify({
    startDate,
    endDate,
    timeUnit: "week",
    keywordGroups: keywords.map((kw) => ({ groupName: kw, keywords: [kw] })),
  });

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "openapi.naver.com",
        path: "/v1/datalab/search",
        method: "POST",
        headers: {
          "X-Naver-Client-Id": process.env.NAVER_CLIENT_ID!,
          "X-Naver-Client-Secret": process.env.NAVER_CLIENT_SECRET!,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
        timeout: 15000,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk: Buffer) => { data += chunk.toString(); });
        res.on("end", () => {
          if ((res.statusCode ?? 0) >= 400) {
            reject(new Error(`Naver DataLab API 오류 (${res.statusCode}): ${data}`));
            return;
          }
          try { resolve(JSON.parse(data) as NaverTrendResponse); }
          catch { reject(new Error("JSON 파싱 실패: " + data.slice(0, 200))); }
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Naver API 타임아웃")); });
    req.write(body);
    req.end();
  });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchNaverDatalabWithRetry(
  keywords: string[],
  startDate: string,
  endDate: string,
  retries = 2
): Promise<NaverTrendResponse> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchNaverDatalab(keywords, startDate, endDate);
    } catch (e) {
      if (attempt === retries) throw e;
      await delay(1500 * (attempt + 1)); // 재시도 전 점진적 대기
    }
  }
  throw new Error("fetchNaverDatalab 최대 재시도 초과");
}

async function fetchBatchesSequential(
  batches: string[][],
  startDate: string,
  endDate: string
): Promise<NaverTrendResponse[]> {
  const results: NaverTrendResponse[] = [];
  for (const batch of batches) {
    const res = await fetchNaverDatalabWithRetry(batch, startDate, endDate);
    results.push(res);
    await delay(600); // rate limit 방지
  }
  return results;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}

const CACHE_TTL_HOURS = 6;

interface Top10Item { keyword: string; category: string | null; changeRate: number }

async function callAiRecommendations(top30: Top10Item[]): Promise<unknown> {
  if (!process.env.ANTHROPIC_API_KEY || !top30.length) return null;
  const top10 = top30.slice(0, 10);
  const today = new Date();
  const nextMonday = new Date(today);
  nextMonday.setDate(today.getDate() + (8 - today.getDay()) % 7 || 7);
  const weekAfterMonday = new Date(nextMonday);
  weekAfterMonday.setDate(nextMonday.getDate() + 7);
  const fmtKr = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일`;

  const keywordSummary = top10
    .map((k) => `- ${k.keyword} (${k.category ?? "기타"}): 전주 대비 ${k.changeRate > 0 ? "+" : ""}${k.changeRate}%`)
    .join("\n");

  const prompt = `오늘은 ${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일입니다.
아동복 온라인 쇼핑몰 운영자입니다.

이번 주 네이버 검색량 급상승 키워드 TOP 10:
${keywordSummary}

위 데이터를 바탕으로 다음 두 주의 쇼핑몰 기획전 주제를 각각 1개씩 추천해주세요.

반드시 아래 JSON 형식으로만 응답하세요.
{
  "nextWeek": {
    "period": "${fmtKr(nextMonday)} 주",
    "title": "기획전 제목 (이모지 포함, 30자 이내)",
    "keywords": ["핵심키워드1", "핵심키워드2", "핵심키워드3"],
    "rationale": "추천 이유 (50자 이내)"
  },
  "weekAfter": {
    "period": "${fmtKr(weekAfterMonday)} 주",
    "title": "기획전 제목 (이모지 포함, 30자 이내)",
    "keywords": ["핵심키워드1", "핵심키워드2", "핵심키워드3"],
    "rationale": "추천 이유 (50자 이내)"
  }
}`;

  const aiRes = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }],
  });

  const raw = aiRes.content.find((b) => b.type === "text")?.text ?? "";
  const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/) ?? [null, raw];
  return JSON.parse((jsonMatch[1] ?? raw).trim());
}

export async function POST(request: Request) {
  const { supabase, user, authUnavailable } = await requireRouteUser();
  if (!user) return createRouteAuthErrorResponse(authUnavailable);

  const body = await request.json().catch(() => ({})) as { withAi?: boolean; forceRefresh?: boolean };
  const withAi = body.withAi !== false;
  const forceRefresh = body.forceRefresh === true;

  // 이번 주 월요일 (불완전한 현재 주 판별에 사용)
  const currentWeekMonday = (() => {
    const d = new Date();
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  if (!process.env.NAVER_CLIENT_ID || !process.env.NAVER_CLIENT_SECRET) {
    return Response.json(
      { error: "네이버 DataLab API 키가 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  // 캐시 확인 (강제 새로고침이 아닌 경우)
  if (!forceRefresh) {
    const { data: cacheRow } = await supabase
      .from("trend_analysis_cache")
      .select("id, cached_at, data")
      .order("cached_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cacheRow) {
      const ageHours = (Date.now() - new Date(cacheRow.cached_at).getTime()) / 1000 / 3600;
      // 캐시가 유효하고 같은 주에 생성된 경우만 사용 (주가 바뀌면 재계산)
      const cacheWeekMonday = (() => {
        const d = new Date(cacheRow.cached_at);
        const day = d.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diff);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      if (ageHours < CACHE_TTL_HOURS && cacheWeekMonday === currentWeekMonday) {
        const cached = cacheRow.data as { top30?: Top10Item[]; [key: string]: unknown };
        let aiRecommendations = null;
        if (withAi) {
          try { aiRecommendations = await callAiRecommendations(cached.top30 ?? []); } catch { /* AI 실패 무시 */ }
        }
        return Response.json({ ...cached, cachedAt: cacheRow.cached_at, fromCache: true, aiRecommendations });
      }
    }
  }

  // 키워드 풀 조회
  const { data: keywordRows, error: kwError } = await supabase
    .from("trend_keywords")
    .select("keyword, category")
    .order("keyword");

  if (kwError) return Response.json({ error: kwError.message }, { status: 500 });
  if (!keywordRows?.length) {
    return Response.json({ error: "등록된 키워드가 없습니다." }, { status: 400 });
  }

  // 기간 설정: 최근 8주(올해) + 작년 동기 8주
  const thisYear = getDateRange(0, 8);
  const lastYear = (() => {
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const s = new Date(thisYear.start);
    const e = new Date(thisYear.end);
    s.setFullYear(s.getFullYear() - 1);
    e.setFullYear(e.getFullYear() - 1);
    return { start: fmt(s), end: fmt(e) };
  })();

  const keywords = keywordRows.map((r) => r.keyword);
  const batches = chunk(keywords, 5);

  const thisYearResultMap = new Map<string, NaverPeriodData[]>();
  const lastYearResultMap = new Map<string, NaverPeriodData[]>();

  try {
    const thisYearBatches = await fetchBatchesSequential(batches, thisYear.start, thisYear.end);
    await delay(1500);
    const lastYearBatches = await fetchBatchesSequential(batches, lastYear.start, lastYear.end);

    for (const res of thisYearBatches) {
      for (const r of res.results) thisYearResultMap.set(r.title, r.data);
    }
    for (const res of lastYearBatches) {
      for (const r of res.results) lastYearResultMap.set(r.title, r.data);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json({ error: msg }, { status: 502 });
  }

  const trendItems: KeywordTrendItem[] = keywordRows.map((row) => {
    const data = thisYearResultMap.get(row.keyword) ?? [];
    const lastYearData = lastYearResultMap.get(row.keyword) ?? [];
    const sorted = [...data].sort((a, b) => a.period.localeCompare(b.period));

    // 가장 최근 기간이 이번 주(불완전)이면 제외
    const completedSorted =
      sorted.length > 0 && sorted[sorted.length - 1].period >= currentWeekMonday
        ? sorted.slice(0, -1)
        : sorted;

    const len = completedSorted.length;
    const thisWeekRatio = completedSorted[len - 1]?.ratio ?? 0;
    const lastWeekRatio = completedSorted[len - 2]?.ratio ?? 0;
    const changeRate =
      lastWeekRatio > 0
        ? Math.round(((thisWeekRatio - lastWeekRatio) / lastWeekRatio) * 100)
        : 0;

    return {
      keyword: row.keyword,
      category: row.category,
      thisWeekRatio,
      lastWeekRatio,
      changeRate,
      data: completedSorted,
      lastYearData: [...lastYearData].sort((a, b) => a.period.localeCompare(b.period)),
    };
  });

  const sorted = [...trendItems].sort((a, b) => b.changeRate - a.changeRate);
  const top30 = sorted.slice(0, 30);

  // 결과 캐시 저장 (AI 추천 제외)
  const cachePayload = { top30, allKeywords: trendItems, period: thisYear, lastYearPeriod: lastYear };
  const { data: existingCache } = await supabase
    .from("trend_analysis_cache")
    .select("id")
    .order("cached_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingCache?.id) {
    await supabase.from("trend_analysis_cache")
      .update({ cached_at: new Date().toISOString(), data: cachePayload })
      .eq("id", existingCache.id);
  } else {
    await supabase.from("trend_analysis_cache")
      .insert({ data: cachePayload });
  }

  // AI 기획전 추천
  let aiRecommendations = null;
  if (withAi) {
    try { aiRecommendations = await callAiRecommendations(top30); } catch { /* AI 실패 무시 */ }
  }

  return Response.json({
    top30,
    allKeywords: trendItems,
    period: thisYear,
    lastYearPeriod: lastYear,
    aiRecommendations,
    fromCache: false,
    cachedAt: null,
  });
}
