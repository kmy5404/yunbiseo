import { NextResponse } from "next/server";
import {
  type SaleRow,
  parseSaleRows,
  computeViewData,
  readTargets,
  loadLyRows,
  aggSubCatTop,
  normalizeWeekLabel,
  getKoreanWeekLabel,
} from "@/lib/sales-compute";
import { getSheetRows } from "@/lib/google-sheets";

// ── 서버 in-memory 캐시 (5분 TTL) ──────────────────────────────
const _cache = new Map<string, { data: unknown; ts: number }>();
const CACHE_TTL = 5 * 60 * 1000;
function fromCache<T>(key: string): T | null {
  const e = _cache.get(key);
  if (!e || Date.now() - e.ts > CACHE_TTL) return null;
  return e.data as T;
}
function toCache(key: string, data: unknown) {
  _cache.set(key, { data, ts: Date.now() });
}

export async function GET() {
  try {
    const CACHE_KEY = "sales-dashboard-v1";
    const cached = fromCache<object>(CACHE_KEY);
    if (cached) {
      return NextResponse.json(cached, {
        headers: { "Cache-Control": "private, max-age=300" },
      });
    }

    const lySheetId = process.env.GOOGLE_LAST_YEAR_SHEET_ID;

    // CY 시트, LY 시트, 매출목표 병렬 로딩
    const [rawRows, lyAllRows, targets] = await Promise.all([
      getSheetRows("판매내역1R+2R"),
      lySheetId
        ? loadLyRows(lySheetId).catch((e) => {
            console.warn("[sales-dashboard] 작년 시트 로드 실패:", e);
            return [] as SaleRow[];
          })
        : Promise.resolve([] as SaleRow[]),
      readTargets(),
    ]);

    const rows = parseSaleRows(rawRows);

    const sortedRows = [...rows].sort((a, b) => a.date.getTime() - b.date.getTime());
    const latestDate = rows.reduce((max, r) => (r.date > max ? r.date : max), new Date(0));
    const latestRow = rows.find((r) => r.date.getTime() === latestDate.getTime());
    const latestWeekLabel = latestRow?.weekLabel || getKoreanWeekLabel(latestDate);
    const lyEcRows = lyAllRows.filter((r) => r.channel === "EC");
    const lyExRows = lyAllRows.filter((r) => r.channel === "EX");

    // 차주·차차주 LY 예측 — 작년 동기 주차 순서로 다음 2주 중분류 집계
    const lyWeekMinDate = new Map<string, Date>();
    for (const r of lyAllRows) {
      const label = normalizeWeekLabel(r.weekLabel);
      if (!label) continue;
      const cur = lyWeekMinDate.get(label);
      if (!cur || r.date < cur) lyWeekMinDate.set(label, r.date);
    }
    const sortedLyLabels = [...lyWeekMinDate.entries()]
      .sort(([, a], [, b]) => a.getTime() - b.getTime())
      .map(([label]) => label);
    const currNorm = normalizeWeekLabel(latestWeekLabel);
    const currIdx = sortedLyLabels.indexOf(currNorm);
    const forecastLabels = [sortedLyLabels[currIdx + 1], sortedLyLabels[currIdx + 2]].filter(Boolean) as string[];

    const lyForecast = forecastLabels.map((label) => {
      const wRows = lyAllRows.filter((r) => normalizeWeekLabel(r.weekLabel) === label);
      const ec = wRows.filter((r) => r.channel === "EC");
      const ex = wRows.filter((r) => r.channel === "EX");
      return {
        label,
        EC: {
          "1R": aggSubCatTop(ec.filter((r) => r.roundLabel === "1R")),
          "2R": aggSubCatTop(ec.filter((r) => r.roundLabel === "2R")),
        },
        EX: {
          "1R": aggSubCatTop(ex.filter((r) => r.roundLabel === "1R")),
          "2R": aggSubCatTop(ex.filter((r) => r.roundLabel === "2R")),
        },
      };
    });

    const ecRows = rows.filter((r) => r.channel === "EC");
    const exRows = rows.filter((r) => r.channel === "EX");

    const result = {
      dataRange: {
        from: sortedRows[0]?.date.toISOString().slice(0, 10) ?? null,
        to: latestDate.toISOString().slice(0, 10),
      },
      latestWeekLabel,
      lyForecast,
      views: {
        전체: computeViewData(rows, targets, "bd", lyAllRows),
        EC: computeViewData(ecRows, targets, "ec", lyEcRows),
        EX: computeViewData(exRows, targets, "ex", lyExRows),
      },
    };

    toCache(CACHE_KEY, result);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (err) {
    console.error("[sales-dashboard]", err);
    return NextResponse.json({ error: "구글 시트 데이터를 불러오지 못했습니다." }, { status: 500 });
  }
}
