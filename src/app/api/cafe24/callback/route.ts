import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";

function serviceClient() {
  return createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET(req: NextRequest) {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  if (error || !code) {
    return NextResponse.redirect(`${appUrl}/dashboard/looxloo?cafe24_error=auth_cancelled`);
  }

  const mallId = process.env.CAFE24_MALL_ID!;
  const credentials = Buffer.from(
    `${process.env.CAFE24_CLIENT_ID}:${process.env.CAFE24_CLIENT_SECRET}`
  ).toString("base64");
  const redirectUri = `${appUrl}/api/cafe24/callback`;

  const res = await fetch(`https://${mallId}.cafe24api.com/api/v2/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }).toString(),
  });

  if (!res.ok) {
    const msg = encodeURIComponent(await res.text());
    return NextResponse.redirect(`${appUrl}/dashboard/looxloo?cafe24_error=${msg}`);
  }

  const data = await res.json() as {
    access_token: string;
    refresh_token: string;
    expires_at: string;
  };

  const supabase = serviceClient();
  await supabase.from("system_settings").upsert([
    { key: "cafe24_access_token",    value: data.access_token },
    { key: "cafe24_refresh_token",   value: data.refresh_token },
    { key: "cafe24_token_expires_at", value: data.expires_at },
  ]);

  return NextResponse.redirect(`${appUrl}/dashboard/looxloo?cafe24_connected=1`);
}
