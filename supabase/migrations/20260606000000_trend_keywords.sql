-- 트렌드 분석용 관심 키워드 풀 테이블
CREATE TABLE IF NOT EXISTS public.trend_keywords (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword text NOT NULL,
  category text,
  created_at timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT trend_keywords_keyword_unique UNIQUE (keyword)
);

ALTER TABLE public.trend_keywords ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read_trend_keywords"
  ON public.trend_keywords FOR SELECT TO authenticated USING (true);

CREATE POLICY "authenticated_insert_trend_keywords"
  ON public.trend_keywords FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "authenticated_delete_trend_keywords"
  ON public.trend_keywords FOR DELETE TO authenticated USING (true);

-- 아동복 기본 키워드 시드
INSERT INTO public.trend_keywords (keyword, category) VALUES
  ('아동수영복', '수영복'),
  ('유아수영복', '수영복'),
  ('아동래쉬가드', '수영복'),
  ('키즈래쉬가드', '수영복'),
  ('어린이수영복', '수영복'),
  ('유아원피스', '원피스'),
  ('아동원피스', '원피스'),
  ('키즈원피스', '원피스'),
  ('여아원피스', '원피스'),
  ('아동티셔츠', '상의'),
  ('유아티셔츠', '상의'),
  ('키즈반팔', '상의'),
  ('아동반팔티', '상의'),
  ('유아반바지', '하의'),
  ('아동반바지', '하의'),
  ('키즈반바지', '하의'),
  ('아동청바지', '하의'),
  ('유아청바지', '하의'),
  ('아동패딩', '아우터'),
  ('키즈패딩', '아우터'),
  ('유아패딩', '아우터'),
  ('아동점퍼', '아우터'),
  ('키즈자켓', '아우터'),
  ('아동가디건', '아우터'),
  ('유아가디건', '아우터'),
  ('아동잠옷', '잠옷'),
  ('유아잠옷', '잠옷'),
  ('아동내복', '잠옷'),
  ('키즈내복', '잠옷'),
  ('유아내복', '잠옷')
ON CONFLICT (keyword) DO NOTHING;
