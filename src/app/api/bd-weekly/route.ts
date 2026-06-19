import { NextResponse } from "next/server";
import {
  type SaleRow,
  parseSaleRows,
  computeViewData,
  readTargets,
  loadLyRows,
  normalizeWeekLabel,
  getKoreanWeekLabel,
} from "@/lib/sales-compute";
import { getSheetRows } from "@/lib/google-sheets";
import { getMonthlyPlan } from "@/lib/bd-monthly-plan";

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

function num(v: string | undefined): number {
  if (!v) return 0;
  return Number(String(v).replace(/[^0-9.-]/g, "")) || 0;
}

// ── 3.아이템 탭 (아이템별 소진율 마스터) ───────────────────────
// 헤더 = 3행. 컬럼(고정 인덱스): 1=LINE, 2=전용상품, 3=GENDER,
// 12=품번, 15=상품명, 16=TAG가, 17=입고수량(전체), 18=EC입고,
// 20=EC판매수량, 25=전체판매수량
interface ItemRow {
  styleCode: string; // 품번 10자리
  line: string;
  dedicated: string; // 전용상품 (EC전용 등)
  inQty: number; // 입고수량(전체)
  ecInQty: number; // EC입고
  saleQty: number; // 전체판매수량
  ecSaleQty: number; // EC판매수량
}

async function readItemMaster(): Promise<ItemRow[]> {
  const rows = await getSheetRows("3.아이템", "A3:AA1100");
  if (rows.length < 2) return [];
  const data = rows.slice(1); // 1행=헤더
  const items: ItemRow[] = [];
  for (const r of data) {
    const code = (r[12] ?? "").trim();
    if (!code || code.length < 6) continue;
    items.push({
      styleCode: code.slice(0, 10),
      line: (r[1] ?? "").trim(),
      dedicated: (r[2] ?? "").replace(/\s+/g, " ").trim(),
      inQty: num(r[17]),
      ecInQty: num(r[18]),
      saleQty: num(r[25]),
      ecSaleQty: num(r[20]),
    });
  }
  return items;
}

function rate(saleQty: number, inQty: number) {
  return inQty > 0 ? (saleQty / inQty) * 100 : 0;
}

function aggSoldThrough(items: ItemRow[]) {
  const inQty = items.reduce((s, i) => s + i.inQty, 0);
  const saleQty = items.reduce((s, i) => s + i.saleQty, 0);
  const ecInQty = items.reduce((s, i) => s + i.ecInQty, 0);
  const ecSaleQty = items.reduce((s, i) => s + i.ecSaleQty, 0);
  return {
    styleCount: items.length,
    inQty, saleQty, rate: rate(saleQty, inQty),
    ecInQty, ecSaleQty, ecRate: rate(ecSaleQty, ecInQty),
  };
}

// 온라인전용 상품 비중 (판매내역 기준) — 뷰별 EC전용 품번 매출/수량 비중
function computeOnlineShare(rows: SaleRow[], ecSet: Set<string>, latestWeekLabel: string) {
  const totalSale = rows.reduce((s, r) => s + r.saleAmount, 0);
  const totalQty = rows.reduce((s, r) => s + r.qty, 0);
  const eRows = rows.filter((r) => ecSet.has(r.styleCode));
  const eSale = eRows.reduce((s, r) => s + r.saleAmount, 0);
  const eQty = eRows.reduce((s, r) => s + r.qty, 0);

  const lwl = normalizeWeekLabel(latestWeekLabel);
  const wkRows = rows.filter((r) => normalizeWeekLabel(r.weekLabel) === lwl);
  const wkTotal = wkRows.reduce((s, r) => s + r.saleAmount, 0);
  const wkE = wkRows.filter((r) => ecSet.has(r.styleCode)).reduce((s, r) => s + r.saleAmount, 0);

  return {
    saleAmount: eSale, qty: eQty, totalSale, totalQty,
    pctAmount: totalSale > 0 ? (eSale / totalSale) * 100 : 0,
    pctQty: totalQty > 0 ? (eQty / totalQty) * 100 : 0,
    latestWeek: { label: latestWeekLabel, saleAmount: wkE, totalSale: wkTotal, pctAmount: wkTotal > 0 ? (wkE / wkTotal) * 100 : 0 },
  };
}

export async function GET() {
  try {
    const CACHE_KEY = "bd-weekly-v1";
    const cached = fromCache<object>(CACHE_KEY);
    if (cached) {
      return NextResponse.json(cached, { headers: { "Cache-Control": "private, max-age=300" } });
    }

    const lySheetId = process.env.GOOGLE_LAST_YEAR_SHEET_ID;

    const [rawRows, lyAllRows, targets, items] = await Promise.all([
      getSheetRows("판매내역1R+2R"),
      lySheetId
        ? loadLyRows(lySheetId).catch((e) => {
            console.warn("[bd-weekly] 작년 시트 로드 실패:", e);
            return [] as SaleRow[];
          })
        : Promise.resolve([] as SaleRow[]),
      readTargets(),
      readItemMaster().catch((e) => {
        console.warn("[bd-weekly] 3.아이템 로드 실패:", e);
        return [] as ItemRow[];
      }),
    ]);

    const rows = parseSaleRows(rawRows);
    const sortedRows = [...rows].sort((a, b) => a.date.getTime() - b.date.getTime());
    const latestDate = rows.reduce((max, r) => (r.date > max ? r.date : max), new Date(0));
    const latestRow = rows.find((r) => r.date.getTime() === latestDate.getTime());
    const latestWeekLabel = latestRow?.weekLabel || getKoreanWeekLabel(latestDate);

    const ecRows = rows.filter((r) => r.channel === "EC");
    const exRows = rows.filter((r) => r.channel === "EX");
    const lyEcRows = lyAllRows.filter((r) => r.channel === "EC");
    const lyExRows = lyAllRows.filter((r) => r.channel === "EX");

    // ── 소진율 (3.아이템) ──
    const onlineItems = items.filter((i) => i.dedicated === "EC전용");
    const bplayItems = onlineItems.filter((i) => i.line === "BPLAY");
    const bdItems = onlineItems.filter((i) => i.line !== "BPLAY");
    const soldThrough = {
      total: aggSoldThrough(items),
      onlineExclusive: {
        all: aggSoldThrough(onlineItems),
        BD: aggSoldThrough(bdItems),
        BPLAY: aggSoldThrough(bplayItems),
      },
    };

    // ── 온라인전용 비중 (판매내역 기준) ──
    const ecSet = new Set(onlineItems.map((i) => i.styleCode));
    const onlineShare = {
      styleCount: onlineItems.length,
      전체: computeOnlineShare(rows, ecSet, latestWeekLabel),
      EC: computeOnlineShare(ecRows, ecSet, latestWeekLabel),
      EX: computeOnlineShare(exRows, ecSet, latestWeekLabel),
    };

    // ── 월별플랜 (최신 데이터 월) ──
    const latestMonth = { year: latestDate.getFullYear(), month: latestDate.getMonth() + 1, label: `${latestDate.getMonth() + 1}월` };
    const monthlyPlan = getMonthlyPlan(latestMonth.year, latestMonth.month);

    const result = {
      dataRange: {
        from: sortedRows[0]?.date.toISOString().slice(0, 10) ?? null,
        to: latestDate.toISOString().slice(0, 10),
      },
      latestWeekLabel,
      latestMonth,
      monthlyPlan,
      soldThrough,
      onlineShare,
      views: {
        전체: computeViewData(rows, targets, "bd", lyAllRows),
        EC: computeViewData(ecRows, targets, "ec", lyEcRows),
        EX: computeViewData(exRows, targets, "ex", lyExRows),
      },
    };

    toCache(CACHE_KEY, result);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (err) {
    console.error("[bd-weekly]", err);
    return NextResponse.json({ error: "구글 시트 데이터를 불러오지 못했습니다." }, { status: 500 });
  }
}
