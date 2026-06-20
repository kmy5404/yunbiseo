"use client";

import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface NewsItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
}

const KEYWORDS = ["경제", "AI 교육", "에듀테크", "교육 기술", "이러닝"];

function stripHtml(str: string) {
  return str.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'");
}

function relativeTime(pubDate: string) {
  const diff = Date.now() - new Date(pubDate).getTime();
  const h = Math.floor(diff / 1000 / 60 / 60);
  if (h < 1) return "방금 전";
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}일 전`;
  return new Date(pubDate).toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
}

export function IndustryNewsSection() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState("경제");
  const [error, setError] = useState<string | null>(null);

  const fetchNews = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/news?query=${encodeURIComponent(q)}&display=8`);
      if (!res.ok) throw new Error("API 오류");
      const data = await res.json();
      setNews((data.items ?? []) as NewsItem[]);
    } catch {
      setError("뉴스를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNews(keyword);
  }, [keyword, fetchNews]);

  return (
    <div className="space-y-1.5">
      {/* 섹션 헤더 */}
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Newspaper className="h-3.5 w-3.5" />
          업계 뉴스
        </div>
        <button
          type="button"
          onClick={() => void fetchNews(keyword)}
          disabled={loading}
          className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          aria-label="새로고침"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* 키워드 탭 */}
      <div className="flex flex-wrap gap-1">
        {KEYWORDS.map((kw) => (
          <button
            key={kw}
            type="button"
            onClick={() => setKeyword(kw)}
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
              keyword === kw
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            {kw}
          </button>
        ))}
      </div>

      {/* 뉴스 목록 */}
      <div className="space-y-1">
        {loading && news.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/60 px-2 py-3 text-center text-[11px] text-muted-foreground">
            불러오는 중…
          </div>
        ) : error ? (
          <div className="rounded-md border border-dashed border-border/60 px-2 py-3 text-center text-[11px] text-muted-foreground">
            {error}
          </div>
        ) : news.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/60 px-2 py-3 text-center text-[11px] text-muted-foreground">
            관련 뉴스 없음
          </div>
        ) : (
          news.map((item, i) => (
            <a
              key={i}
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start gap-1.5 rounded-md border border-border/60 bg-background/80 px-2 py-1.5 text-xs hover:bg-accent/50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1">
                  <span className="line-clamp-2 font-medium text-foreground group-hover:text-primary">
                    {stripHtml(item.title)}
                  </span>
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/60" />
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">
                  {relativeTime(item.pubDate)}
                </div>
              </div>
            </a>
          ))
        )}
      </div>
    </div>
  );
}
