import { NextResponse } from "next/server";
import {
  getSheetRows,
  getSheetNames,
  parseAmount,
  parseDate,
  getISOWeek,
  getISOWeekYear,
} from "@/lib/google-sheets";

interface SaleRow {
  date: Date;
  channel: string;
  productCode: string;
  productName: string;
  styleNo: string;
  qty: number;
  supplyAmount: number;
  saleAmount: number;
  mainCategory: string;
  subCategory: string;
}

function parseSaleRows(rows: string[][]): SaleRow[] {
  if (rows.length < 2) return [];
  const [header, ...data] = rows;
  const idx = (name: string) => header.indexOf(name);

  const iDate = idx("출고일자");
  const iChannel = idx("매출처명");
  const iCode = idx("품번");
  const iName = idx("제품명");
  const iStyle = idx("STYLE-NO");
  const iQty = idx("수량");
  const iSupplyAmt = idx("공급금액");
  const iSaleAmt = idx("판매금액");
  const iMain = idx("대분류");
  const iSub = idx("상품구분");

  return data
    .map((r) => {
      const date = parseDate(r[iDate]);
      if (!date) return null;
      return {
        date,
        channel: r[iChannel] ?? "",
        productCode: r[iCode] ?? "",
        productName: r[iName] ?? "",
        styleNo: r[iStyle] ?? "",
        qty: Number(r[iQty]) || 0,
        supplyAmount: parseAmount(r[iSupplyAmt]),
        saleAmount: parseAmount(r[iSaleAmt]),
        mainCategory: r[iMain] ?? "",
        subCategory: r[iSub] ?? "",
      } as SaleRow;
    })
    .filter(Boolean) as SaleRow[];
}

function weekKey(year: number, week: number) {
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function sumRows(rows: SaleRow[]) {
  return rows.reduce(
    (acc, r) => {
      acc.saleAmount += r.saleAmount;
      acc.supplyAmount += r.supplyAmount;
      acc.qty += r.qty;
      return acc;
    },
    { saleAmount: 0, supplyAmount: 0, qty: 0 }
  );
}

export async function GET() {
  try {
    const sheetNames = await getSheetNames();
    const salesSheet = sheetNames.find((n) =>
      ["매출시트", "시트1", "매출"].includes(n)
    ) ?? sheetNames[0];

    const rawRows = await getSheetRows(salesSheet);
    const rows = parseSaleRows(rawRows);

    const today = new Date();
    const currentWeek = getISOWeek(today);
    const currentYear = getISOWeekYear(today);

    // 주간 매출 집계
    const thisWeekRows = rows.filter(
      (r) =>
        getISOWeek(r.date) === currentWeek &&
        getISOWeekYear(r.date) === currentYear
    );
    const lastYearSameWeekRows = rows.filter(
      (r) =>
        getISOWeek(r.date) === currentWeek &&
        getISOWeekYear(r.date) === currentYear - 1
    );

    const thisWeekSum = sumRows(thisWeekRows);
    const lastYearSum = sumRows(lastYearSameWeekRows);

    const yoyChange =
      lastYearSum.saleAmount > 0
        ? ((thisWeekSum.saleAmount - lastYearSum.saleAmount) /
            lastYearSum.saleAmount) *
          100
        : null;

    // 최근 8주 추이
    const weeklyTrend: {
      key: string;
      label: string;
      thisYear: number;
      lastYear: number;
    }[] = [];
    for (let i = 7; i >= 0; i--) {
      const w = currentWeek - i <= 0 ? currentWeek - i + 52 : currentWeek - i;
      const y = currentWeek - i <= 0 ? currentYear - 1 : currentYear;
      const ty = rows
        .filter((r) => getISOWeek(r.date) === w && getISOWeekYear(r.date) === y)
        .reduce((s, r) => s + r.saleAmount, 0);
      const ly = rows
        .filter(
          (r) => getISOWeek(r.date) === w && getISOWeekYear(r.date) === y - 1
        )
        .reduce((s, r) => s + r.saleAmount, 0);
      weeklyTrend.push({ key: weekKey(y, w), label: `${y}-W${w}`, thisYear: ty, lastYear: ly });
    }

    // 채널별 상위 10개 상품
    const channels = [...new Set(rows.map((r) => r.channel))].filter(Boolean);
    const topProducts = channels.map((ch) => {
      const chRows = rows.filter((r) => r.channel === ch);
      const productMap = new Map<string, { name: string; styleNo: string; total: number; qty: number }>();
      chRows.forEach((r) => {
        const key = r.productCode;
        const existing = productMap.get(key) ?? { name: r.productName, styleNo: r.styleNo, total: 0, qty: 0 };
        existing.total += r.saleAmount;
        existing.qty += r.qty;
        productMap.set(key, existing);
      });
      const products = [...productMap.entries()]
        .map(([code, v]) => ({ code, ...v }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10);
      return { channel: ch, products };
    });

    // 대분류 / 중분류별 매출
    const totalSale = rows.reduce((s, r) => s + r.saleAmount, 0);
    const categoryMap = new Map<string, { sub: Map<string, number>; total: number }>();
    rows.forEach((r) => {
      if (!r.mainCategory) return;
      const main = categoryMap.get(r.mainCategory) ?? { sub: new Map(), total: 0 };
      main.total += r.saleAmount;
      main.sub.set(r.subCategory, (main.sub.get(r.subCategory) ?? 0) + r.saleAmount);
      categoryMap.set(r.mainCategory, main);
    });
    const categoryStats = [...categoryMap.entries()]
      .map(([main, v]) => ({
        main,
        total: v.total,
        percentage: totalSale > 0 ? (v.total / totalSale) * 100 : 0,
        subs: [...v.sub.entries()]
          .map(([sub, total]) => ({
            sub,
            total,
            percentage: totalSale > 0 ? (total / totalSale) * 100 : 0,
          }))
          .sort((a, b) => b.total - a.total),
      }))
      .sort((a, b) => b.total - a.total);

    // 월간 판매진도표
    const currentMonth = today.getMonth() + 1;
    const currentMonthRows = rows.filter(
      (r) =>
        r.date.getFullYear() === currentYear &&
        r.date.getMonth() + 1 === currentMonth
    );
    const monthSaleSum = sumRows(currentMonthRows);
    const priceRate =
      monthSaleSum.supplyAmount > 0
        ? (monthSaleSum.saleAmount / monthSaleSum.supplyAmount) * 100
        : 0;

    // 목표시트 읽기 (없으면 null)
    let monthlyTarget: number | null = null;
    if (sheetNames.includes("목표시트")) {
      try {
        const targetRows = await getSheetRows("목표시트");
        if (targetRows.length > 1) {
          const [th, ...td] = targetRows;
          const iYear = th.indexOf("연도");
          const iMonth = th.indexOf("월");
          const iTarget = th.indexOf("목표금액");
          const found = td.find(
            (r) =>
              Number(r[iYear]) === currentYear &&
              Number(r[iMonth]) === currentMonth
          );
          if (found) monthlyTarget = parseAmount(found[iTarget]);
        }
      } catch {
        // 목표시트 없거나 형식 불일치 시 무시
      }
    }

    const achievement =
      monthlyTarget && monthlyTarget > 0
        ? (monthSaleSum.saleAmount / monthlyTarget) * 100
        : null;

    return NextResponse.json({
      currentWeek: `${currentYear}-W${String(currentWeek).padStart(2, "0")}`,
      thisWeek: { ...thisWeekSum, priceRate: thisWeekSum.supplyAmount > 0 ? (thisWeekSum.saleAmount / thisWeekSum.supplyAmount) * 100 : 0 },
      lastYearSameWeek: { ...lastYearSum, priceRate: lastYearSum.supplyAmount > 0 ? (lastYearSum.saleAmount / lastYearSum.supplyAmount) * 100 : 0 },
      yoyChange,
      weeklyTrend,
      topProducts,
      categoryStats,
      monthlyProgress: {
        year: currentYear,
        month: currentMonth,
        saleAmount: monthSaleSum.saleAmount,
        supplyAmount: monthSaleSum.supplyAmount,
        priceRate,
        target: monthlyTarget,
        achievement,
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
