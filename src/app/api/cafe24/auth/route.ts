import { NextResponse } from "next/server";

export async function GET() {
  const mallId = process.env.CAFE24_MALL_ID!;
  const clientId = process.env.CAFE24_CLIENT_ID!;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  const redirectUri = `${appUrl}/api/cafe24/callback`;

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    state: "looxloo_connect",
    redirect_uri: redirectUri,
    scope: "mall.read_order",
  });

  return NextResponse.redirect(
    `https://${mallId}.cafe24api.com/api/v2/oauth/authorize?${params}`
  );
}
