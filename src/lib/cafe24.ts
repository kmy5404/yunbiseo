import { createClient as createServiceClient } from "@supabase/supabase-js";

function db() {
  return createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

let _token: { value: string; expiresAt: number } | null = null;

export async function getCafe24Token(): Promise<string> {
  if (_token && _token.expiresAt > Date.now() + 60_000) return _token.value;

  const supabase = db();
  const { data } = await supabase
    .from("system_settings")
    .select("key, value")
    .in("key", ["cafe24_refresh_token", "cafe24_access_token", "cafe24_token_expires_at"]);

  const settings = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  const refreshToken = settings["cafe24_refresh_token"];

  if (!refreshToken) throw new Error("CAFE24_NOT_CONNECTED");

  // 기존 access token이 아직 유효하면 재사용
  const expiresAt = settings["cafe24_token_expires_at"]
    ? new Date(settings["cafe24_token_expires_at"]).getTime()
    : 0;
  if (settings["cafe24_access_token"] && expiresAt > Date.now() + 60_000) {
    _token = { value: settings["cafe24_access_token"], expiresAt };
    return _token.value;
  }

  const mallId = process.env.CAFE24_MALL_ID!;
  const credentials = Buffer.from(
    `${process.env.CAFE24_CLIENT_ID}:${process.env.CAFE24_CLIENT_SECRET}`
  ).toString("base64");

  const res = await fetch(`https://${mallId}.cafe24api.com/api/v2/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }).toString(),
    cache: "no-store",
  });

  if (!res.ok) throw new Error(`Cafe24 토큰 갱신 실패: ${await res.text()}`);

  const token = await res.json() as {
    access_token: string;
    expires_at: string;
    refresh_token?: string;
  };

  const upserts: { key: string; value: string }[] = [
    { key: "cafe24_access_token",    value: token.access_token },
    { key: "cafe24_token_expires_at", value: token.expires_at },
  ];
  if (token.refresh_token) {
    upserts.push({ key: "cafe24_refresh_token", value: token.refresh_token });
  }
  await supabase.from("system_settings").upsert(upserts);

  const newExpiry = new Date(token.expires_at).getTime();
  _token = { value: token.access_token, expiresAt: newExpiry };
  return token.access_token;
}

export interface Cafe24OrderItem {
  product_no: number;
  product_name: string;
  option_name: string | null;
  quantity: number;
  product_price: string;
  order_price: string;
}

export interface Cafe24Order {
  order_id: string;
  order_date: string;
  order_price: string;
  actual_payment_amount?: string;
  order_from_mobile: "T" | "F";
  items?: Cafe24OrderItem[];
}

export async function fetchCafe24Orders(
  startDate: string,
  endDate: string
): Promise<Cafe24Order[]> {
  const token = await getCafe24Token();
  const mallId = process.env.CAFE24_MALL_ID!;
  const all: Cafe24Order[] = [];
  let offset = 0;
  const limit = 100;

  for (;;) {
    const params = new URLSearchParams({
      start_date: startDate,
      end_date: endDate,
      order_status:
        "payment_complete,preparing_product,preparing_shipping,in_shipping,shipped,standby,collected",
      embed: "items",
      limit: String(limit),
      offset: String(offset),
    });

    const res = await fetch(
      `https://${mallId}.cafe24api.com/api/v2/orders?${params}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-Cafe24-Api-Version": "2024-06-01",
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      if (offset === 0) throw new Error(`Cafe24 주문 조회 실패 (${res.status})`);
      break;
    }

    const data = await res.json() as {
      orders: Cafe24Order[];
      pagination: { total_count: number };
    };

    all.push(...data.orders);
    if (all.length >= data.pagination.total_count || data.orders.length < limit) break;
    offset += limit;
  }

  return all;
}
