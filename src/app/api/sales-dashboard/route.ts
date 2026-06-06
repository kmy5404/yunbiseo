import { NextRequest, NextResponse } from "next/server";
import {
  getSheetRows,
  parseAmount,
  parseDate,
  getISOWeek,
  getISOWeekYear,
} from "@/lib/google-sheets";

type Season = "SS" | "FW" | "사은품" | "기타";
type Channel = "EC" | "B2B" | "사내판매" | "폐쇄몰" | "EX";
type RoundLabel = "1R" | "2R";

interface SaleRow {
  styleCode: string;
  productName: string;
  date: Date;
  channel: Channel;
  season: Season;
  roundLabel: RoundLabel;
  mainCategory: string;
  subCategory: string;
  qty: number;
  saleAmount: number;
  tagAmount: number;
}

function classifyChannel(ch: string, type: string): Channel {
  if (ch.includes("사내판매")) return "사내판매";
  if (ch.includes("폐쇄몰")) return "폐쇄몰";
  if (ch.includes("B2B")) return "B2B";
  if (type === "정상판매") return "EC";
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

// 정상/이월: "0" → 이월 → 1R, "1" → 정상 → 2R
function classifyRound(normalCarry: string): RoundLabel {
  return normalCarry === "1" ? "2R" : "1R";
}

function parseSaleRows(rows: string[][]): SaleRow[] {
  if (rows.length < 2) return [];
  const [header, ...data] = rows;
  const col = (name: string) => header.indexOf(name);

  const iCode = col("품번");
  const iName = col("상품명");
  const iDate = col("판매일자");
  const iCh = col("판매채널");
  const iType = col("판매유형");
  const iMain = col("대분류");
  const iSub = col("중분류");
  const iQty = col("판매량");
  const iSale = col("실판매금액");
  const iTag = col("TAG 금액");
  const iNormal = col("정상/이월");

  return data
    .map((r) => {
      const date = parseDate(r[iDate]);
      if (!date) return null;
      const 품번 = r[iCode] ?? "";
      return {
        styleCode: 품번.slice(0, 10),
        productName: r[iName] ?? "",
        date,
        channel: classifyChannel(r[iCh] ?? "", r[iType] ?? ""),
        season: classifySeason(품번),
        roundLabel: classifyRound(r[iNormal] ?? "0"),
        mainCategory: r[iMain] ?? "",
        subCategory: r[iSub] ?? "",
        qty: Number(r[iQty]) || 0,
        saleAmount: parseAmount(r[iSale]),
        tagAmount: parseAmount(r[iTag]),
      } as SaleRow;
    })
    .filter(Boolean) as SaleRow[];
}

// 판매량·실판매금액·TAG금액 합계
function sumSales(rows: SaleRow[]) {
  return rows.reduce(
    (acc, r) => {
      acc.qty += r.qty;
      acc.saleAmount += r.saleAmount;
      acc.tagAmount += r.tagAmount;
      return acc;
    },
    { qty: 0, saleAmount: 0, tagAmount: 0 }
  );
}

function calcPriceRate(sale: number, tag: number) {
  return tag > 0 ? (sale / tag) * 100 : 0;
}

// 매출목표: 행7=BD전체, 행19=자사몰(EC), 행31=외부몰(EX참고), 단위=백만원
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

function computeViewStats(
  rows: SaleRow[],
  targets: Record<number, { bd: number; ec: number; ex: number }>,
  latestWeek: number,
  latestYear: number,
  progressMonth: number,
  progressYear: number,
  targetKey: "bd" | "ec" | "ex"
) {
  // 주간 집계
  const weekRows = rows.filter(
    (r) => getISOWeek(r.date) === latestWeek && getISOWeekYear(r.date) === latestYear
  );
  const weekSum = sumSales(weekRows);

  // 전년 동일 주차
  const lyRows = rows.filter(
    (r) => getISOWeek(r.date) === latestWeek && getISOWeekYear(r.date) === latestYear - 1
  );
  const lySum = sumSales(lyRows);
  const yoyChange =
    lySum.saleAmount > 0
      ? ((weekSum.saleAmount - lySum.saleAmount) / lySum.saleAmount) * 100
      : null;

  // 최근 8주 추이
  const weeklyTrend = [];
  for (let i = 7; i >= 0; i--) {
    let w = latestWeek - i;
    let y = latestYear;
    if (w <= 0) { w += 52; y -= 1; }
    const ty = rows
      .filter((r) => getISOWeek(r.date) === w && getISOWeekYear(r.date) === y)
      .reduce((s, r) => s + r.saleAmount, 0);
    const ly2 = rows
      .filter((r) => getISOWeek(r.date) === w && getISOWeekYear(r.date) === y - 1)
      .reduce((s, r) => s + r.saleAmount, 0);
    weeklyTrend.push({ label: `${y}-W${String(w).padStart(2, "0")}`, thisYear: ty, lastYear: ly2 });
  }

  // 상위 10개 상품
  const productMap = new Map<string, { name: string; qty: number; saleAmount: number; tagAmount: number }>();
  rows.forEach((r) => {
    const v = productMap.get(r.styleCode) ?? { name: r.productName, qty: 0, saleAmount: 0, tagAmount: 0 };
    v.qty += r.qty;
    v.saleAmount += r.saleAmount;
    v.tagAmount += r.tagAmount;
    productMap.set(r.styleCode, v);
  });
  const topProducts = [...productMap.entries()]
    .map(([code, v]) => ({
      code, name: v.name,
      qty: v.qty, saleAmount: v.saleAmount, tagAmount: v.tagAmount,
      priceRate: calcPriceRate(v.saleAmount, v.tagAmount),
    }))
    .sort((a, b) => b.saleAmount - a.saleAmount)
    .slice(0, 10);

  // 대분류/중분류별 비중
  const totalSale = rows.reduce((s, r) => s + r.saleAmount, 0);
  const catMap = new Map<string, { total: number; tagTotal: number; qty: number; subs: Map<string, { total: number; qty: number }> }>();
  rows.forEach((r) => {
    if (!r.mainCategory) return;
    const main = catMap.get(r.mainCategory) ?? { total: 0, tagTotal: 0, qty: 0, subs: new Map() };
    main.total += r.saleAmount;
    main.tagTotal += r.tagAmount;
    main.qty += r.qty;
    const sub = main.subs.get(r.subCategory) ?? { total: 0, qty: 0 };
    sub.total += r.saleAmount;
    sub.qty += r.qty;
    main.subs.set(r.subCategory, sub);
    catMap.set(r.mainCategory, main);
  });
  const categoryStats = [...catMap.entries()]
    .map(([main, v]) => ({
      main,
      qty: v.qty,
      total: v.total,
      tagTotal: v.tagTotal,
      priceRate: calcPriceRate(v.total, v.tagTotal),
      pct: totalSale > 0 ? (v.total / totalSale) * 100 : 0,
      subs: [...v.subs.entries()]
        .map(([sub, sv]) => ({
          sub, qty: sv.qty, total: sv.total,
          pct: totalSale > 0 ? (sv.total / totalSale) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);

  // 1R / 2R 분리
  const r1Rows = rows.filter((r) => r.roundLabel === "1R");
  const r2Rows = rows.filter((r) => r.roundLabel === "2R");
  const r1Sum = sumSales(r1Rows);
  const r2Sum = sumSales(r2Rows);

  // 월간 진도표
  const monthRows = rows.filter(
    (r) => r.date.getFullYear() === progressYear && r.date.getMonth() + 1 === progressMonth
  );
  const monthSum = sumSales(monthRows);
  const monthR1 = sumSales(monthRows.filter((r) => r.roundLabel === "1R"));
  const monthR2 = sumSales(monthRows.filter((r) => r.roundLabel === "2R"));
  const target = targets[progressMonth]?.[targetKey] ?? null;
  const achievement = target && target > 0 ? (monthSum.saleAmount / target) * 100 : null;

  return {
    thisWeek: { ...weekSum, priceRate: calcPriceRate(weekSum.saleAmount, weekSum.tagAmount) },
    lastYearSameWeek: { ...lySum, priceRate: calcPriceRate(lySum.saleAmount, lySum.tagAmount) },
    yoyChange,
    weeklyTrend,
    topProducts,
    categoryStats,
    roundSummary: {
      "1R": { ...r1Sum, priceRate: calcPriceRate(r1Sum.saleAmount, r1Sum.tagAmount) },
      "2R": { ...r2Sum, priceRate: calcPriceRate(r2Sum.saleAmount, r2Sum.tagAmount) },
    },
    monthlyProgress: {
      year: progressYear,
      month: progressMonth,
      ...monthSum,
      priceRate: calcPriceRate(monthSum.saleAmount, monthSum.tagAmount),
      "1R": { ...monthR1, priceRate: calcPriceRate(monthR1.saleAmount, monthR1.tagAmount) },
      "2R": { ...monthR2, priceRate: calcPriceRate(monthR2.saleAmount, monthR2.tagAmount) },
      target,
      achievement,
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const seasonFilter = (searchParams.get("season") ?? "SS") as "SS" | "FW";

    const rawRows = await getSheetRows("판매내역1R+2R");
    const allRows = parseSaleRows(rawRows);
    const rows = allRows.filter((r) => r.season === seasonFilter);

    const targets = await readTargets();
    const today = new Date();

    const latestDate = rows.reduce((max, r) => (r.date > max ? r.date : max), new Date(0));
    const latestWeek = getISOWeek(latestDate);
    const latestYear = getISOWeekYear(latestDate);

    const currentMonth = today.getMonth() + 1;
    const currentYear = today.getFullYear();
    const hasCurrentMonth = rows.some(
      (r) => r.date.getFullYear() === currentYear && r.date.getMonth() + 1 === currentMonth
    );
    const progressMonth = hasCurrentMonth ? currentMonth : latestDate.getMonth() + 1;
    const progressYear = hasCurrentMonth ? currentYear : latestYear;

    const ecRows = rows.filter((r) => r.channel === "EC");
    const exRows = rows.filter((r) => r.channel === "EX");

    return NextResponse.json({
      season: seasonFilter,
      dataRange: { from: latestDate ? rows.sort((a, b) => a.date.getTime() - b.date.getTime())[0]?.date.toISOString().slice(0, 10) : null, to: latestDate.toISOString().slice(0, 10) },
      latestWeekLabel: `${latestYear}-W${String(latestWeek).padStart(2, "0")}`,
      views: {
        전체: computeViewStats(rows, targets, latestWeek, latestYear, progressMonth, progressYear, "bd"),
        EC: computeViewStats(ecRows, targets, latestWeek, latestYear, progressMonth, progressYear, "ec"),
        EX: computeViewStats(exRows, targets, latestWeek, latestYear, progressMonth, progressYear, "ex"),
      },
    });
  } catch (err) {
    console.error("[sales-dashboard]", err);
    return NextResponse.json({ error: "구글 시트 데이터를 불러오지 못했습니다." }, { status: 500 });
  }
}
