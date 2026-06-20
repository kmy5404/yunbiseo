import { NextResponse } from "next/server";

// Open-Meteo — 완전 무료, 키 불필요, 서울 기준 16일 예보
export async function GET() {
  const url =
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=37.5665&longitude=126.9780" +
    "&daily=weathercode,temperature_2m_max,temperature_2m_min" +
    "&timezone=Asia%2FSeoul&forecast_days=16";

  const res = await fetch(url, { next: { revalidate: 3600 } });
  if (!res.ok) {
    return NextResponse.json({ error: "날씨 API 호출 실패" }, { status: 502 });
  }
  const data = await res.json();
  return NextResponse.json(data);
}
