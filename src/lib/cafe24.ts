let _token: { value: string; expiresAt: number } | null = null;

export async function getCafe24Token(): Promise<string> {
  if (_token && _token.expiresAt > Date.now() + 60_000) return _token.value;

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
    body: "grant_type=client_credentials&scope=mall.read_order",
    cache: "no-store",
  });

  if (!res.ok) throw new Error(`Cafe24 인증 실패: ${await res.text()}`);

  const data = await res.json() as { access_token: string; expires_at: string };
  _token = { value: data.access_token, expiresAt: new Date(data.expires_at).getTime() };
  return data.access_token;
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
