-- 트렌드 분석 결과 캐시 테이블 (반복 API 호출 방지)
CREATE TABLE IF NOT EXISTS public.trend_analysis_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cached_at timestamptz DEFAULT now() NOT NULL,
  data jsonb NOT NULL
);

ALTER TABLE public.trend_analysis_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read_trend_cache"
  ON public.trend_analysis_cache FOR SELECT TO authenticated USING (true);

CREATE POLICY "authenticated_insert_trend_cache"
  ON public.trend_analysis_cache FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "authenticated_update_trend_cache"
  ON public.trend_analysis_cache FOR UPDATE TO authenticated USING (true);

CREATE POLICY "authenticated_delete_trend_cache"
  ON public.trend_analysis_cache FOR DELETE TO authenticated USING (true);
