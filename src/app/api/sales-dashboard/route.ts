import { NextResponse } from "next/server";
import { getSheetRows, parseAmount, parseDate } from "@/lib/google-sheets";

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

type Season = "SS" | "FW" | "사은품" | "기타";
type Channel = "EC" | "B2B" | "사내판매" | "폐쇄몰" | "EX";
type RoundLabel = "1R" | "2R";

interface SaleRow {
  styleCode: string;
  productName: string;
  date: Date;
  weekLabel: string; // 시트의 "주차" 컬럼값 ("5월4주차" 형식)
  channelName: string; // 원본 판매채널명
  channel: Channel;
  season: Season;
  roundLabel: RoundLabel;
  mainCategory: string;
  subCategory: string;
  subCategory2: string; // 소분류
  qty: number;
  saleAmount: number;
  tagAmount: number; // 기준단가 × 판매량
}

// EC = 자사몰 (채널명 "정상판매"), EX = 외부 온라인채널 전체
function classifyChannel(ch: string, _type: string): Channel {
  if (ch.includes("사내판매")) return "사내판매";
  if (ch.includes("폐쇄몰")) return "폐쇄몰";
  if (ch.includes("B2B")) return "B2B";
  if (ch === "정상판매") return "EC";
  return "EX";
}

function classifySeason(품번: string): Season {
  if (!품번 || 품번.length < 3) return "기타";
  const c = 품번[2];
  if (/\d/.test(c)) return "SS";
  if (/[A-Da-d]/.test(c)) return "FW";
  if (c === "X" || c === "x") return "사은품";
  return "기타";
}

function classifyRound(normalCarry: string): RoundLabel {
  return normalCarry === "1" ? "2R" : "1R";
}

// 해당 날짜가 속한 주의 월요일을 반환
function getMondayDate(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0=일, 1=월 ... 6=토
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

// 월요일 기준으로 "N월M주차" 레이블 생성
function getKoreanWeekLabel(date: Date): string {
  const monday = getMondayDate(date);
  const year = monday.getFullYear();
  const monthIdx = monday.getMonth();

  // 해당 월의 첫 번째 월요일
  const firstOfMonth = new Date(year, monthIdx, 1);
  const dow = firstOfMonth.getDay();
  const daysToFirstMon = dow === 0 ? 1 : dow === 1 ? 0 : 8 - dow;
  const firstMonday = new Date(year, monthIdx, 1 + daysToFirstMon);

  const weekNum = Math.floor((monday.getTime() - firstMonday.getTime()) / (7 * 86400000)) + 1;
  return `${monthIdx + 1}월${weekNum}주차`;
}

// 정렬용 키: 해당 주 월요일의 YYYY-MM-DD
function getWeekSortKey(date: Date): string {
  return getMondayDate(date).toISOString().slice(0, 10);
}

// 2025시트는 "5월4주차", 2026시트는 "5월4주" 형식 — "차" 제거 후 비교
function normalizeWeekLabel(label: string): string {
  return label.replace(/차$/, "").trim();
}

function parseSaleRows(rows: string[][]): SaleRow[] {
  if (rows.length < 2) return [];
  const [header, ...data] = rows;
  const col = (name: string) => header.indexOf(name);

  const iCode = col("품번");
  const iName = col("상품명");
  const iDate = col("판매일자");
  const iWeek = col("주차");       // "5월4주차" 형식 레이블
  const iCh = col("판매채널");
  const iType = col("판매유형");
  const iMain = col("대분류");
  const iSub = col("중분류");
  const iSub2 = col("소분류");
  const iQty = col("판매량");
  const iSale = col("실판매금액");
  const iBasePrice = col("기준단가"); // TAG단가 (기준단가 × 판매량 = TAG금액)
  const iNormal = col("정상/이월");

  return data
    .map((r) => {
      const date = parseDate(r[iDate]);
      if (!date) return null;
      const 품번 = r[iCode] ?? "";
      const qty = Number(r[iQty]) || 0;
      const rawCh = r[iCh] ?? "";
      return {
        styleCode: 품번.slice(0, 10),
        productName: r[iName] ?? "",
        date,
        weekLabel: r[iWeek] ?? "",
        channelName: rawCh,
        channel: classifyChannel(rawCh, r[iType] ?? ""),
        season: classifySeason(품번),
        roundLabel: classifyRound(r[iNormal] ?? "0"),
        mainCategory: r[iMain] ?? "",
        subCategory: r[iSub] ?? "",
        subCategory2: r[iSub2] ?? "",
        qty,
        saleAmount: parseAmount(r[iSale]) / 1.1,           // V- 부가세 제외
        tagAmount: (parseAmount(r[iBasePrice]) * qty) / 1.1, // V- 부가세 제외
      } as SaleRow;
    })
    .filter(Boolean) as SaleRow[];
}

function sumSales(rows: SaleRow[]) {
  return rows.reduce(
    (acc, r) => { acc.qty += r.qty; acc.saleAmount += r.saleAmount; acc.tagAmount += r.tagAmount; return acc; },
    { qty: 0, saleAmount: 0, tagAmount: 0 }
  );
}

function calcPriceRate(sale: number, tag: number) {
  return tag > 0 ? (sale / tag) * 100 : 0;
}

// 매출목표: 행7=BD전체, 행19=자사몰(EC), 행31=외부몰(EX), 단위=백만원
async function readTargets() {
  const rows = await getSheetRows("1.매출목표", "A1:P35");
  const header = rows[5] ?? [];
  const bdRow = rows[6] ?? [];
  const ecRow = rows[18] ?? [];
  const exRow = rows[30] ?? [];

  const result: Record<number, { bd: number; ec: number; ex: number }> = {};
  for (let m = 1; m <= 12; m++) {
    const colIdx = header.indexOf(`${m}월`);
    if (colIdx < 0) continue;
    result[m] = {
      bd: parseAmount(bdRow[colIdx]) * 1_000_000,
      ec: parseAmount(ecRow[colIdx]) * 1_000_000,
      ex: parseAmount(exRow[colIdx]) * 1_000_000,
    };
  }
  return result;
}

type Agg = { qty: number; saleAmount: number; tagAmount: number };
type AggR = Agg & { r1: Agg; r2: Agg };

function emptyAgg(): Agg { return { qty: 0, saleAmount: 0, tagAmount: 0 }; }
function emptyAggR(): AggR { return { qty: 0, saleAmount: 0, tagAmount: 0, r1: emptyAgg(), r2: emptyAgg() }; }
function addRow(agg: Agg, r: SaleRow) { agg.qty += r.qty; agg.saleAmount += r.saleAmount; agg.tagAmount += r.tagAmount; }
function addRowR(agg: AggR, r: SaleRow) {
  addRow(agg, r);
  addRow(r.roundLabel === "1R" ? agg.r1 : agg.r2, r);
}
function toRound(a: Agg) { return { ...a, priceRate: calcPriceRate(a.saleAmount, a.tagAmount) }; }

function computeViewData(
  rows: SaleRow[],
  targets: Record<number, { bd: number; ec: number; ex: number }>,
  targetKey: "bd" | "ec" | "ex",
  lyRows: SaleRow[] = []
) {
  // 전년 동주 집계 (주차 레이블로 매칭)
  const lyWeekByLabel = new Map<
    string,
    { saleAmount: number; qty: number; tagAmount: number;
      r1Amount: number; r1Tag: number; r2Amount: number; r2Tag: number }
  >();
  for (const r of lyRows) {
    const label = normalizeWeekLabel(r.weekLabel);
    if (!label) continue;
    const v = lyWeekByLabel.get(label) ?? {
      saleAmount: 0, qty: 0, tagAmount: 0,
      r1Amount: 0, r1Tag: 0, r2Amount: 0, r2Tag: 0,
    };
    v.saleAmount += r.saleAmount;
    v.qty += r.qty;
    v.tagAmount += r.tagAmount;
    if (r.roundLabel === "1R") { v.r1Amount += r.saleAmount; v.r1Tag += r.tagAmount; }
    else { v.r2Amount += r.saleAmount; v.r2Tag += r.tagAmount; }
    lyWeekByLabel.set(label, v);
  }

  // 전년 동월 집계 (월 번호로 매칭)
  const lyMonthByKey = new Map<string, { saleAmount: number; qty: number; tagAmount: number }>();
  for (const r of lyRows) {
    const key = String(r.date.getMonth() + 1);
    const v = lyMonthByKey.get(key) ?? { saleAmount: 0, qty: 0, tagAmount: 0 };
    v.saleAmount += r.saleAmount; v.qty += r.qty; v.tagAmount += r.tagAmount;
    lyMonthByKey.set(key, v);
  }

  // 주차별 집계 (1R/2R 포함)
  const weekMap = new Map<string, AggR & { label: string }>();
  for (const r of rows) {
    const sortKey = getWeekSortKey(r.date);
    const label = r.weekLabel || getKoreanWeekLabel(r.date);
    const w = weekMap.get(sortKey) ?? { label, ...emptyAggR() };
    addRowR(w, r);
    weekMap.set(sortKey, w);
  }
  const weeks = [...weekMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => {
      const ly = lyWeekByLabel.get(normalizeWeekLabel(v.label));
      return {
        label: v.label, qty: v.qty, saleAmount: v.saleAmount, tagAmount: v.tagAmount,
        priceRate: calcPriceRate(v.saleAmount, v.tagAmount),
        "1R": toRound(v.r1), "2R": toRound(v.r2),
        yoy: ly && ly.saleAmount > 0
          ? {
              lyAmount: ly.saleAmount, lyQty: ly.qty, lyTagAmount: ly.tagAmount,
              lyPriceRate: calcPriceRate(ly.saleAmount, ly.tagAmount),
              growthPct: ((v.saleAmount - ly.saleAmount) / ly.saleAmount) * 100,
              ly1R: { saleAmount: ly.r1Amount, priceRate: calcPriceRate(ly.r1Amount, ly.r1Tag) },
              ly2R: { saleAmount: ly.r2Amount, priceRate: calcPriceRate(ly.r2Amount, ly.r2Tag) },
            }
          : null,
      };
    });

  // 월별 집계 (1R/2R 포함)
  const monthMap = new Map<string, AggR & { label: string; year: number; month: number }>();
  for (const r of rows) {
    const year = r.date.getFullYear();
    const month = r.date.getMonth() + 1;
    const sortKey = `${year}-${String(month).padStart(2, "0")}`;
    const m = monthMap.get(sortKey) ?? { label: `${month}월`, year, month, ...emptyAggR() };
    addRowR(m, r);
    monthMap.set(sortKey, m);
  }
  const months = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => {
      const lyM = lyMonthByKey.get(String(v.month));
      return {
        label: v.label, year: v.year, month: v.month,
        qty: v.qty, saleAmount: v.saleAmount, tagAmount: v.tagAmount,
        priceRate: calcPriceRate(v.saleAmount, v.tagAmount),
        "1R": toRound(v.r1), "2R": toRound(v.r2),
        target: targets[v.month]?.[targetKey] ?? null,
        achievement:
          (targets[v.month]?.[targetKey] ?? 0) > 0
            ? (v.saleAmount / targets[v.month][targetKey]) * 100
            : null,
        yoy: lyM && lyM.saleAmount > 0
          ? { lyAmount: lyM.saleAmount, lyQty: lyM.qty, lyTagAmount: lyM.tagAmount,
              lyPriceRate: calcPriceRate(lyM.saleAmount, lyM.tagAmount),
              growthPct: ((v.saleAmount - lyM.saleAmount) / lyM.saleAmount) * 100 }
          : null,
      };
    });

  // 월별 × 채널 집계 (EC/EX는 목표 포함)
  const mthChAccum = new Map<string, {
    label: string; year: number; month: number;
    chs: Map<string, Agg>;
  }>();
  for (const r of rows) {
    const year = r.date.getFullYear();
    const month = r.date.getMonth() + 1;
    const mKey = `${year}-${String(month).padStart(2, "0")}`;
    if (!mthChAccum.has(mKey)) mthChAccum.set(mKey, { label: `${month}월`, year, month, chs: new Map() });
    const mEntry = mthChAccum.get(mKey)!;
    const v = mEntry.chs.get(r.channel) ?? emptyAgg();
    addRow(v, r);
    mEntry.chs.set(r.channel, v);
  }
  const monthlyChannels = [...mthChAccum.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => {
      const monthTotal = [...v.chs.values()].reduce((s, c) => s + c.saleAmount, 0);
      return {
        label: v.label, year: v.year, month: v.month,
        channels: [...v.chs.entries()]
          .map(([ch, a]) => ({
            channel: ch,
            saleAmount: a.saleAmount, qty: a.qty, tagAmount: a.tagAmount,
            priceRate: calcPriceRate(a.saleAmount, a.tagAmount),
            pct: monthTotal > 0 ? (a.saleAmount / monthTotal) * 100 : 0,
            target: ch === "EC" ? (targets[v.month]?.ec ?? null)
                  : ch === "EX" ? (targets[v.month]?.ex ?? null) : null,
            achievement: ch === "EC" && (targets[v.month]?.ec ?? 0) > 0
              ? (a.saleAmount / targets[v.month].ec) * 100
              : ch === "EX" && (targets[v.month]?.ex ?? 0) > 0
                ? (a.saleAmount / targets[v.month].ex) * 100
                : null,
          }))
          .sort((a, b) => b.saleAmount - a.saleAmount),
      };
    });

  // 판매채널별 집계 (1R/2R 포함)
  const chMap = new Map<string, AggR>();
  for (const r of rows) {
    const v = chMap.get(r.channelName) ?? emptyAggR();
    addRowR(v, r);
    chMap.set(r.channelName, v);
  }
  const totalChSale = [...chMap.values()].reduce((s, v) => s + v.saleAmount, 0);
  const channelBreakdown = [...chMap.entries()]
    .map(([name, v]) => ({
      name, qty: v.qty, saleAmount: v.saleAmount, tagAmount: v.tagAmount,
      priceRate: calcPriceRate(v.saleAmount, v.tagAmount),
      pct: totalChSale > 0 ? (v.saleAmount / totalChSale) * 100 : 0,
      "1R": toRound(v.r1), "2R": toRound(v.r2),
    }))
    .sort((a, b) => b.saleAmount - a.saleAmount);

  // 상위 10개 상품 — 전체 / 1R / 2R 분리
  function buildTopProducts(subset: SaleRow[]) {
    const m = new Map<string, { name: string; qty: number; saleAmount: number; tagAmount: number }>();
    for (const r of subset) {
      const v = m.get(r.styleCode) ?? { name: r.productName, qty: 0, saleAmount: 0, tagAmount: 0 };
      v.qty += r.qty; v.saleAmount += r.saleAmount; v.tagAmount += r.tagAmount;
      m.set(r.styleCode, v);
    }
    return [...m.entries()]
      .map(([code, v]) => ({ code, name: v.name, qty: v.qty, saleAmount: v.saleAmount, tagAmount: v.tagAmount, priceRate: calcPriceRate(v.saleAmount, v.tagAmount) }))
      .sort((a, b) => b.saleAmount - a.saleAmount)
      .slice(0, 10);
  }
  const topProducts = buildTopProducts(rows);
  const topProducts1R = buildTopProducts(rows.filter((r) => r.roundLabel === "1R"));
  const topProducts2R = buildTopProducts(rows.filter((r) => r.roundLabel === "2R"));

  // 카테고리별 비중 (전체 기간)
  const totalSale = rows.reduce((s, r) => s + r.saleAmount, 0);
  const catMap = new Map<string, { total: number; tagTotal: number; qty: number; subs: Map<string, { total: number; qty: number }> }>();
  for (const r of rows) {
    if (!r.mainCategory) continue;
    const main = catMap.get(r.mainCategory) ?? { total: 0, tagTotal: 0, qty: 0, subs: new Map() };
    main.total += r.saleAmount; main.tagTotal += r.tagAmount; main.qty += r.qty;
    const sub = main.subs.get(r.subCategory) ?? { total: 0, qty: 0 };
    sub.total += r.saleAmount; sub.qty += r.qty;
    main.subs.set(r.subCategory, sub);
    catMap.set(r.mainCategory, main);
  }
  const categoryStats = [...catMap.entries()]
    .map(([main, v]) => ({
      main, qty: v.qty, total: v.total, tagTotal: v.tagTotal,
      priceRate: calcPriceRate(v.total, v.tagTotal),
      pct: totalSale > 0 ? (v.total / totalSale) * 100 : 0,
      subs: [...v.subs.entries()]
        .map(([sub, sv]) => ({ sub, qty: sv.qty, total: sv.total, pct: totalSale > 0 ? (sv.total / totalSale) * 100 : 0 }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);

  // 1R(정상) 대분류 매출 — 올해 vs 작년 (전체 기간)
  const cat1RCur = new Map<string, number>();
  const cat1RLy = new Map<string, number>();
  for (const r of rows) if (r.roundLabel === "1R" && r.mainCategory) cat1RCur.set(r.mainCategory, (cat1RCur.get(r.mainCategory) ?? 0) + r.saleAmount);
  for (const r of lyRows) if (r.roundLabel === "1R" && r.mainCategory) cat1RLy.set(r.mainCategory, (cat1RLy.get(r.mainCategory) ?? 0) + r.saleAmount);
  const category1RYoy = [...new Set([...cat1RCur.keys(), ...cat1RLy.keys()])]
    .map((main) => ({ main, curr: cat1RCur.get(main) ?? 0, ly: cat1RLy.get(main) ?? 0 }))
    .sort((a, b) => b.curr - a.curr);

  // 1R / 2R 전체 합계
  const r1Sum = sumSales(rows.filter((r) => r.roundLabel === "1R"));
  const r2Sum = sumSales(rows.filter((r) => r.roundLabel === "2R"));

  // 주차별 카테고리 집계 (대분류 → 중분류 → 소분류, 전주 대비 분석용)
  const wkCatAccum = new Map<string, {
    label: string;
    cats: Map<string, {
      saleAmount: number; qty: number;
      r1Sale: number; r1Qty: number;
      r2Sale: number; r2Qty: number;
      subs: Map<string, {
        saleAmount: number; qty: number;
        sub2s: Map<string, { saleAmount: number; qty: number }>;
      }>;
    }>;
  }>();

  for (const r of rows) {
    const sortKey = getWeekSortKey(r.date);
    const label = r.weekLabel || getKoreanWeekLabel(r.date);
    if (!wkCatAccum.has(sortKey)) wkCatAccum.set(sortKey, { label, cats: new Map() });
    const wk = wkCatAccum.get(sortKey)!;

    if (!wk.cats.has(r.mainCategory)) wk.cats.set(r.mainCategory, { saleAmount: 0, qty: 0, r1Sale: 0, r1Qty: 0, r2Sale: 0, r2Qty: 0, subs: new Map() });
    const cat = wk.cats.get(r.mainCategory)!;
    cat.saleAmount += r.saleAmount; cat.qty += r.qty;
    if (r.roundLabel === "1R") { cat.r1Sale += r.saleAmount; cat.r1Qty += r.qty; }
    else { cat.r2Sale += r.saleAmount; cat.r2Qty += r.qty; }

    if (!cat.subs.has(r.subCategory)) cat.subs.set(r.subCategory, { saleAmount: 0, qty: 0, sub2s: new Map() });
    const sub = cat.subs.get(r.subCategory)!;
    sub.saleAmount += r.saleAmount; sub.qty += r.qty;

    if (!sub.sub2s.has(r.subCategory2)) sub.sub2s.set(r.subCategory2, { saleAmount: 0, qty: 0 });
    const sub2 = sub.sub2s.get(r.subCategory2)!;
    sub2.saleAmount += r.saleAmount; sub2.qty += r.qty;
  }

  const weeklyCategories = [...wkCatAccum.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => ({
      label: v.label,
      categories: [...v.cats.entries()]
        .map(([main, c]) => ({
          main, saleAmount: c.saleAmount, qty: c.qty,
          r1: { saleAmount: c.r1Sale, qty: c.r1Qty },
          r2: { saleAmount: c.r2Sale, qty: c.r2Qty },
          subs: [...c.subs.entries()]
            .map(([sub, s]) => ({
              sub, saleAmount: s.saleAmount, qty: s.qty,
              subSubs: [...s.sub2s.entries()]
                .filter(([name]) => !!name)
                .map(([name, ss]) => ({ name, saleAmount: ss.saleAmount, qty: ss.qty }))
                .sort((a, b) => b.saleAmount - a.saleAmount),
            }))
            .sort((a, b) => b.saleAmount - a.saleAmount),
        }))
        .sort((a, b) => b.saleAmount - a.saleAmount),
    }));

  // 전년 동주(최신 주차와 같은 라벨) 대분류·중분류 집계 — 하락 카테고리 전년 대비 분석용
  const latestWkLabel = weeks.length ? normalizeWeekLabel(weeks[weeks.length - 1].label) : "";
  const lyCatAccum = new Map<string, {
    saleAmount: number; qty: number; r1Sale: number; r2Sale: number;
    subs: Map<string, { saleAmount: number; qty: number }>;
  }>();
  for (const r of lyRows) {
    if (!latestWkLabel || normalizeWeekLabel(r.weekLabel) !== latestWkLabel) continue;
    if (!lyCatAccum.has(r.mainCategory)) lyCatAccum.set(r.mainCategory, { saleAmount: 0, qty: 0, r1Sale: 0, r2Sale: 0, subs: new Map() });
    const c = lyCatAccum.get(r.mainCategory)!;
    c.saleAmount += r.saleAmount; c.qty += r.qty;
    if (r.roundLabel === "1R") c.r1Sale += r.saleAmount; else c.r2Sale += r.saleAmount;
    if (!c.subs.has(r.subCategory)) c.subs.set(r.subCategory, { saleAmount: 0, qty: 0 });
    const s = c.subs.get(r.subCategory)!; s.saleAmount += r.saleAmount; s.qty += r.qty;
  }
  const lyWeekCat = latestWkLabel && lyCatAccum.size > 0
    ? {
        label: latestWkLabel,
        categories: [...lyCatAccum.entries()].map(([main, c]) => ({
          main, saleAmount: c.saleAmount, qty: c.qty,
          r1: { saleAmount: c.r1Sale }, r2: { saleAmount: c.r2Sale },
          subs: [...c.subs.entries()]
            .map(([sub, s]) => ({ sub, saleAmount: s.saleAmount, qty: s.qty }))
            .sort((a, b) => b.saleAmount - a.saleAmount),
        })).sort((a, b) => b.saleAmount - a.saleAmount),
      }
    : null;

  return {
    weeks,
    months,
    monthlyChannels,
    topProducts,
    topProducts1R,
    topProducts2R,
    categoryStats,
    category1RYoy,
    channelBreakdown,
    weeklyCategories,
    lyWeekCat,
    roundSummary: {
      "1R": { ...r1Sum, priceRate: calcPriceRate(r1Sum.saleAmount, r1Sum.tagAmount) },
      "2R": { ...r2Sum, priceRate: calcPriceRate(r2Sum.saleAmount, r2Sum.tagAmount) },
    },
  };
}

function aggSubCatTop(rows: SaleRow[], n = 5) {
  const m = new Map<string, { saleAmount: number; qty: number }>();
  for (const r of rows) {
    const sub = r.subCategory || "미분류";
    const v = m.get(sub) ?? { saleAmount: 0, qty: 0 };
    v.saleAmount += r.saleAmount; v.qty += r.qty;
    m.set(sub, v);
  }
  return [...m.entries()]
    .map(([sub, v]) => ({ sub, saleAmount: v.saleAmount, qty: v.qty }))
    .sort((a, b) => b.saleAmount - a.saleAmount)
    .slice(0, n);
}

async function loadLyRows(sheetId: string): Promise<SaleRow[]> {
  let lyRaw: string[][] = [];
  for (const tabName of ["판매내역1R+2R", "시트1"]) {
    try {
      lyRaw = await getSheetRows(tabName, "A:Z", sheetId);
      if (lyRaw.length > 1) break;
    } catch { /* try next tab */ }
  }
  return parseSaleRows(lyRaw);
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
