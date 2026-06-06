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

interface SaleRow {
  styleCode: string;   // 품번 앞 10자리
  productName: string;
  date: Date;
  yearMonth: string;   // "YYYYMM"
  channel: Channel;
  season: Season;
  mainCategory: string;
  subCategory: string;
  qty: number;
  saleAmount: number;  // 실판매금액
  tagAmount: number;   // TAG 금액
  round: string;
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
  const iRound = col("Round");

  return data
    .map((r) => {
      const date = parseDate(r[iDate]);
      if (!date) return null;
      const 품번 = r[iCode] ?? "";
      return {
        styleCode: 품번.slice(0, 10),
        productName: r[iName] ?? "",
        date,
        yearMonth: r[iDate]?.slice(0, 6) ?? "",
        channel: classifyChannel(r[iCh] ?? "", r[iType] ?? ""),
        season: classifySeason(품번),
        mainCategory: r[iMain] ?? "",
        subCategory: r[iSub] ?? "",
        qty: Number(r[iQty]) || 0,
        saleAmount: parseAmount(r[iSale]),
        tagAmount: parseAmount(r[iTag]),
        round: r[iRound] ?? "",
      } as SaleRow;
    })
    .filter(Boolean) as SaleRow[];
}

function sumSales(rows: SaleRow[]) {
  return rows.reduce(
    (acc, r) => {
      acc.saleAmount += r.saleAmount;
      acc.tagAmount += r.tagAmount;
      acc.qty += r.qty;
      return acc;
    },
    { saleAmount: 0, tagAmount: 0, qty: 0 }
  );
}

function priceRate(sale: number, tag: number) {
  return tag > 0 ? (sale / tag) * 100 : 0;
}

// 매출목표 시트: 단위=백만원, 행7=BD전체, 행19=자사몰
async function readTargets() {
  const rows = await getSheetRows("1.매출목표", "A1:P35");
  const header = rows[5] ?? []; // 행6 (0-indexed 5)
  const bdRow = rows[6] ?? [];  // 행7
  const ecRow = rows[18] ?? []; // 행19

  const months: Record<number, { bd: number; ec: number }> = {};
  for (let m = 1; m <= 12; m++) {
    const label = `${m}월`;
    const colIdx = header.indexOf(label);
    if (colIdx < 0) continue;
    const bd = parseAmount(bdRow[colIdx]) * 1_000_000;
    const ec = parseAmount(ecRow[colIdx]) * 1_000_000;
    months[m] = { bd, ec };
  }
  return months;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const seasonFilter = (searchParams.get("season") ?? "SS") as "SS" | "FW";

    const rawRows = await getSheetRows("판매내역1R+2R");
    const allRows = parseSaleRows(rawRows);

    // 시즌 필터 적용 (사은품·기타 제외)
    const rows = allRows.filter((r) => r.season === seasonFilter);

    const targets = await readTargets();

    const today = new Date();
    const currentWeek = getISOWeek(today);
    const currentYear = getISOWeekYear(today);

    // 가장 최근 데이터 주차 파악
    const latestDate = rows.reduce(
      (max, r) => (r.date > max ? r.date : max),
      new Date(0)
    );
    const latestWeek = getISOWeek(latestDate);
    const latestYear = getISOWeekYear(latestDate);

    // 주간 집계 (가장 최근 주 기준)
    const weekRows = rows.filter(
      (r) =>
        getISOWeek(r.date) === latestWeek &&
        getISOWeekYear(r.date) === latestYear
    );
    const weekSum = sumSales(weekRows);

    // 전년 동일 주차
    const lyRows = rows.filter(
      (r) =>
        getISOWeek(r.date) === latestWeek &&
        getISOWeekYear(r.date) === latestYear - 1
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
      weeklyTrend.push({
        label: `${y}-W${String(w).padStart(2, "0")}`,
        thisYear: ty,
        lastYear: ly2,
      });
    }

    // 채널별 합계
    const channels: Channel[] = ["EC", "B2B", "사내판매", "폐쇄몰", "EX"];
    const channelSummary = Object.fromEntries(
      channels.map((ch) => {
        const s = sumSales(rows.filter((r) => r.channel === ch));
        return [ch, { ...s, priceRate: priceRate(s.saleAmount, s.tagAmount) }];
      })
    );

    // 채널별 상위 10개 상품 (전체 기간)
    const topProducts = channels.map((ch) => {
      const chRows = rows.filter((r) => r.channel === ch);
      const map = new Map<string, { name: string; saleAmount: number; tagAmount: number; qty: number }>();
      chRows.forEach((r) => {
        const k = r.styleCode;
        const v = map.get(k) ?? { name: r.productName, saleAmount: 0, tagAmount: 0, qty: 0 };
        v.saleAmount += r.saleAmount;
        v.tagAmount += r.tagAmount;
        v.qty += r.qty;
        map.set(k, v);
      });
      const products = [...map.entries()]
        .map(([code, v]) => ({
          code,
          name: v.name,
          saleAmount: v.saleAmount,
          tagAmount: v.tagAmount,
          priceRate: priceRate(v.saleAmount, v.tagAmount),
          qty: v.qty,
        }))
        .sort((a, b) => b.saleAmount - a.saleAmount)
        .slice(0, 10);
      return { channel: ch, products };
    }).filter((t) => t.products.length > 0);

    // 대분류/중분류별 비중
    const totalSale = rows.reduce((s, r) => s + r.saleAmount, 0);
    const catMap = new Map<string, { total: number; subs: Map<string, number> }>();
    rows.forEach((r) => {
      if (!r.mainCategory) return;
      const main = catMap.get(r.mainCategory) ?? { total: 0, subs: new Map() };
      main.total += r.saleAmount;
      main.subs.set(r.subCategory, (main.subs.get(r.subCategory) ?? 0) + r.saleAmount);
      catMap.set(r.mainCategory, main);
    });
    const categoryStats = [...catMap.entries()]
      .map(([main, v]) => ({
        main,
        total: v.total,
        pct: totalSale > 0 ? (v.total / totalSale) * 100 : 0,
        subs: [...v.subs.entries()]
          .map(([sub, total]) => ({ sub, total, pct: totalSale > 0 ? (total / totalSale) * 100 : 0 }))
          .sort((a, b) => b.total - a.total),
      }))
      .sort((a, b) => b.total - a.total);

    // 월간 판매진도표 (현재월 기준)
    const currentMonth = today.getMonth() + 1;
    // 가장 최근 달에 데이터가 있으면 그걸, 없으면 latestDate 기준 월
    const progressMonth =
      rows.some(
        (r) =>
          r.date.getFullYear() === currentYear &&
          r.date.getMonth() + 1 === currentMonth
      )
        ? currentMonth
        : latestDate.getMonth() + 1;
    const progressYear =
      progressMonth === currentMonth ? currentYear : latestYear;

    const monthRows = rows.filter(
      (r) =>
        r.date.getFullYear() === progressYear &&
        r.date.getMonth() + 1 === progressMonth
    );
    const monthSum = sumSales(monthRows);
    const monthEC = sumSales(monthRows.filter((r) => r.channel === "EC"));
    const target = targets[progressMonth];

    return NextResponse.json({
      season: seasonFilter,
      dataRange: {
        from: rows[0]?.date.toISOString().slice(0, 10),
        to: latestDate.toISOString().slice(0, 10),
      },
      latestWeekLabel: `${latestYear}-W${String(latestWeek).padStart(2, "0")}`,
      thisWeek: {
        ...weekSum,
        priceRate: priceRate(weekSum.saleAmount, weekSum.tagAmount),
      },
      lastYearSameWeek: {
        ...lySum,
        priceRate: priceRate(lySum.saleAmount, lySum.tagAmount),
      },
      yoyChange,
      weeklyTrend,
      channelSummary,
      topProducts,
      categoryStats,
      monthlyProgress: {
        year: progressYear,
        month: progressMonth,
        saleAmount: monthSum.saleAmount,
        tagAmount: monthSum.tagAmount,
        priceRate: priceRate(monthSum.saleAmount, monthSum.tagAmount),
        ecSaleAmount: monthEC.saleAmount,
        ecTagAmount: monthEC.tagAmount,
        ecPriceRate: priceRate(monthEC.saleAmount, monthEC.tagAmount),
        bdTarget: target?.bd ?? null,
        ecTarget: target?.ec ?? null,
        bdAchievement: target?.bd ? (monthSum.saleAmount / target.bd) * 100 : null,
        ecAchievement: target?.ec ? (monthEC.saleAmount / target.ec) * 100 : null,
      },
    });
  } catch (err) {
    console.error("[sales-dashboard]", err);
    return NextResponse.json(
      { error: "구글 시트 데이터를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
