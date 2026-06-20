"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudLightning, CloudRain, CloudSnow, RefreshCw, Sun, CloudFog } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface DailyWeather {
  time: string[];
  weathercode: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
}

function wmoIcon(code: number) {
  if (code === 0) return <Sun className="h-3.5 w-3.5 text-yellow-500" />;
  if (code <= 3) return <Cloud className="h-3.5 w-3.5 text-slate-400" />;
  if (code <= 48) return <CloudFog className="h-3.5 w-3.5 text-slate-400" />;
  if (code <= 57) return <CloudDrizzle className="h-3.5 w-3.5 text-sky-400" />;
  if (code <= 67) return <CloudRain className="h-3.5 w-3.5 text-blue-500" />;
  if (code <= 77) return <CloudSnow className="h-3.5 w-3.5 text-blue-300" />;
  if (code <= 82) return <CloudRain className="h-3.5 w-3.5 text-blue-500" />;
  if (code <= 86) return <CloudSnow className="h-3.5 w-3.5 text-blue-300" />;
  return <CloudLightning className="h-3.5 w-3.5 text-yellow-600" />;
}

function wmoLabel(code: number) {
  if (code === 0) return "맑음";
  if (code <= 3) return "구름";
  if (code <= 48) return "안개";
  if (code <= 57) return "이슬비";
  if (code <= 67) return "비";
  if (code <= 77) return "눈";
  if (code <= 82) return "소나기";
  if (code <= 86) return "눈소나기";
  return "뇌우";
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function buildCalendar(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const weeks: (number | null)[][] = [];
  let week: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= lastDate; d++) {
    week.push(d);
    if (week.length === 7) { weeks.push(week); week = []; }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return weeks;
}

function pad2(n: number) { return String(n).padStart(2, "0"); }

interface MonthCalendarProps {
  year: number;
  month: number;
  weatherMap: Map<string, { code: number; max: number; min: number }>;
  today: string;
}

function MonthCalendar({ year, month, weatherMap, today }: MonthCalendarProps) {
  const weeks = buildCalendar(year, month);
  const title = `${year}년 ${month + 1}월`;

  return (
    <Card>
      <CardHeader className="pb-2 pt-4">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pb-4">
        {/* 요일 헤더 */}
        <div className="grid grid-cols-7 mb-1">
          {WEEKDAYS.map((w, i) => (
            <div
              key={w}
              className={cn(
                "text-center text-[10px] font-medium py-0.5",
                i === 0 ? "text-rose-500" : i === 6 ? "text-blue-500" : "text-muted-foreground"
              )}
            >
              {w}
            </div>
          ))}
        </div>

        {/* 날짜 행 */}
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7">
            {week.map((day, di) => {
              if (!day) return <div key={di} />;
              const dateStr = `${year}-${pad2(month + 1)}-${pad2(day)}`;
              const wx = weatherMap.get(dateStr);
              const isToday = dateStr === today;
              const isSun = di === 0;
              const isSat = di === 6;

              return (
                <div
                  key={di}
                  className={cn(
                    "flex flex-col items-center gap-0.5 rounded-md py-1 px-0.5",
                    isToday && "bg-primary/10 ring-1 ring-primary/30"
                  )}
                >
                  <span
                    className={cn(
                      "text-[11px] font-medium leading-none",
                      isToday ? "text-primary font-bold" : isSun ? "text-rose-500" : isSat ? "text-blue-500" : "text-foreground"
                    )}
                  >
                    {day}
                  </span>
                  {wx ? (
                    <>
                      <span title={wmoLabel(wx.code)}>{wmoIcon(wx.code)}</span>
                      <span className="text-[9px] text-rose-500 leading-none">{Math.round(wx.max)}°</span>
                      <span className="text-[9px] text-blue-500 leading-none">{Math.round(wx.min)}°</span>
                    </>
                  ) : (
                    <div className="h-[46px]" />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function WeatherCalendar() {
  const [weatherMap, setWeatherMap] = useState<Map<string, { code: number; max: number; min: number }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;

  const thisYear = today.getFullYear();
  const thisMonth = today.getMonth();
  const nextMonth = thisMonth === 11 ? 0 : thisMonth + 1;
  const nextYear = thisMonth === 11 ? thisYear + 1 : thisYear;

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/weather");
      if (!res.ok) throw new Error("날씨 로드 실패");
      const data: { daily: DailyWeather } = await res.json();
      const map = new Map<string, { code: number; max: number; min: number }>();
      data.daily.time.forEach((t, i) => {
        map.set(t, {
          code: data.daily.weathercode[i],
          max: data.daily.temperature_2m_max[i],
          min: data.daily.temperature_2m_min[i],
        });
      });
      setWeatherMap(map);
    } catch {
      setError("날씨 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-semibold">🌤️ 이번 달 · 다음 달 날씨</h2>
          <p className="text-xs text-muted-foreground mt-0.5">서울 기준 · 오늘부터 16일 예보 표시</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-accent disabled:opacity-40"
        >
          <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
          새로고침
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <MonthCalendar year={thisYear} month={thisMonth} weatherMap={weatherMap} today={todayStr} />
          <MonthCalendar year={nextYear} month={nextMonth} weatherMap={weatherMap} today={todayStr} />
        </div>
      )}
    </div>
  );
}
