import { NextRequest, NextResponse } from "next/server";
import { fetchCafe24Orders, type Cafe24Order } from "@/lib/cafe24";

const _cache = new Map<string, { data: unknown; ts: number }>();
const CACHE_TTL = 10 * 60 * 1000;

function fmtKSTDate(date: Date): string {
  const kst = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Seoul" }));
  return `${kst.getFullYear()}-${String(kst.getMonth() + 1).padStart(2, "0")}-${String(kst.getDate()).padStart(2, "0")}`;
}

function parseAmt(s: string | undefined): number {
  return parseFloat(s ?? "0") || 0;
}

function aggregate(orders: Cafe24Order[]) {
  const dailyMap = new Map<string, { revenue: number; orders: number }>();
  const productMap = new Map<number, { name: string; quantity: number; revenue: number }>();
  const channelMap = new Map<string, number>();
  let totalRevenue = 0;

  for (const order of orders) {
    const amount = parseAmt(order.actual_payment_amount ?? order.order_price);
    const date = order.order_date.slice(0, 10);
    totalRevenue += amount;

    const day = dailyMap.get(date) ?? { revenue: 0, orders: 0 };
    dailyMap.set(date, { revenue: day.revenue + amount, orders: day.orders + 1 });

    const ch = order.order_from_mobile === "T" ? "모바일" : "PC웹";
    channelMap.set(ch, (channelMap.get(ch) ?? 0) + amount);

    for (const item of order.items ?? []) {
      const itemRev = parseAmt(item.order_price);
      const prev = productMap.get(item.product_no) ?? {
        name: item.product_name,
        quantity: 0,
        revenue: 0,
      };
      productMap.set(item.product_no, {
        name: prev.name,
        quantity: prev.quantity + item.quantity,
        revenue: prev.revenue + itemRev,
      });
    }
  }

  const dailySales = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, s]) => ({ date, ...s }));

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 15);

  const channelBreakdown = [...channelMap.entries()]
    .sort(([, a], [, b]) => b - a)
    .map(([channel, revenue]) => ({
      channel,
      revenue,
      pct: totalRevenue > 0 ? Math.round((revenue / totalRevenue) * 100) : 0,
    }));

  return {
    summary: {
      totalRevenue,
      orderCount: orders.length,
      avgOrderValue: orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0,
    },
    dailySales,
    topProducts,
    channelBreakdown,
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const today = fmtKSTDate(new Date());
  const startDate = searchParams.get("startDate") ?? today;
  const endDate = searchParams.get("endDate") ?? today;
  const cacheKey = `${startDate}_${endDate}`;

  const cached = _cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL) {
    return NextResponse.json(cached.data);
  }

  try {
    const orders = await fetchCafe24Orders(startDate, endDate);
    const result = { period: { from: startDate, to: endDate }, ...aggregate(orders) };
    _cache.set(cacheKey, { data: result, ts: Date.now() });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
