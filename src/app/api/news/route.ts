import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const clientId = process.env.NAVER_NEWS_CLIENT_ID;
  const clientSecret = process.env.NAVER_NEWS_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "NAVER_NEWS_CLIENT_ID / NAVER_NEWS_CLIENT_SECRET 환경변수가 없습니다." }, { status: 500 });
  }

  const query = req.nextUrl.searchParams.get("query") ?? "AI 교육";
  const display = req.nextUrl.searchParams.get("display") ?? "10";

  const url = `https://openapi.naver.com/v1/search/news.json?query=${encodeURIComponent(query)}&display=${display}&sort=date`;

  const res = await fetch(url, {
    headers: {
      "X-Naver-Client-Id": clientId,
      "X-Naver-Client-Secret": clientSecret,
    },
    next: { revalidate: 600 }, // 10분 캐시
  });

  if (!res.ok) {
    return NextResponse.json({ error: "네이버 API 호출 실패", status: res.status }, { status: 502 });
  }

  const data = await res.json();
  return NextResponse.json(data);
}
