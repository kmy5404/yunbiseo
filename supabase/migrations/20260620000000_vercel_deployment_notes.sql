-- Vercel 배포 기록 + 메모 테이블
CREATE TABLE IF NOT EXISTS public.vercel_deployment_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deployment_id text NOT NULL,
  url text,
  commit_message text,
  state text DEFAULT 'READY',
  target text DEFAULT 'production',
  deployed_at timestamptz,
  memo text DEFAULT '',
  created_at timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT vercel_deployment_notes_deployment_id_unique UNIQUE (deployment_id)
);

ALTER TABLE public.vercel_deployment_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_select_vercel_notes"
  ON public.vercel_deployment_notes FOR SELECT TO authenticated USING (true);

CREATE POLICY "authenticated_insert_vercel_notes"
  ON public.vercel_deployment_notes FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "authenticated_update_vercel_notes"
  ON public.vercel_deployment_notes FOR UPDATE TO authenticated USING (true);

CREATE POLICY "authenticated_delete_vercel_notes"
  ON public.vercel_deployment_notes FOR DELETE TO authenticated USING (true);

-- 기존 배포 이력 시드 (최신 20건)
INSERT INTO public.vercel_deployment_notes (deployment_id, url, commit_message, state, target, deployed_at) VALUES
  ('dpl_8kfPh1ArwNvUoqejXf2CzxYFFkMW', 'assistant-nsk10apix-doyeon-s-projects.vercel.app', '업계 뉴스 패널 및 전략 페이지 날씨 달력 추가', 'READY', 'production', to_timestamp(1781930311348::bigint / 1000)),
  ('dpl_H28Fsj6945gqQEgZNrEmdiFiVEWk', 'assistant-rng8zbqih-doyeon-s-projects.vercel.app', '업계 뉴스 패널 및 전략 페이지 날씨 달력 추가', 'READY', 'production', to_timestamp(1781930126712::bigint / 1000)),
  ('dpl_Gw6t2h9wf6SWe5YHUzpKgniiDeii', 'assistant-2ryyoj88q-doyeon-s-projects.vercel.app', '업계 뉴스 패널 및 전략 페이지 날씨 달력 추가', 'READY', 'production', to_timestamp(1781929927215::bigint / 1000)),
  ('dpl_29MQbBLCBeF2MRpagn2B6H2y71Te', 'assistant-50a4oqxuw-doyeon-s-projects.vercel.app', 'BD 주간매출 메뉴 추가 (소진율·온라인전용·월별플랜)', 'READY', 'production', to_timestamp(1781869872789::bigint / 1000)),
  ('dpl_AG9Ze2bA1cmSHEPMBwo4yb5Qun3d', 'assistant-azem45e3z-doyeon-s-projects.vercel.app', 'BD 주간매출 메뉴 추가 (소진율·온라인전용·월별플랜)', 'READY', 'production', to_timestamp(1781869841868::bigint / 1000)),
  ('dpl_GNHLEiUuCscFnVkKfDyyT8oz5FCU', 'assistant-6m1nsecys-doyeon-s-projects.vercel.app', '주간매출대시보드 전년 비교 섹션 4종 추가', 'READY', 'production', to_timestamp(1781852622392::bigint / 1000)),
  ('dpl_9tm9tCcHhQQ2vMsWpkctbpub2uuF', 'assistant-qf5czg1le-doyeon-s-projects.vercel.app', '주간매출대시보드 전년 비교 섹션 4종 추가', 'READY', 'production', to_timestamp(1781588916264::bigint / 1000)),
  ('dpl_7QNnb8rmTJyM5QgM4turc9ffZoxG', 'assistant-23eqti4vu-doyeon-s-projects.vercel.app', '주간매출대시보드 전년 비교 섹션 4종 추가', 'READY', 'production', to_timestamp(1781588814565::bigint / 1000)),
  ('dpl_8RTUaVGkQNovwpdwFcodsutPSyme', 'assistant-nxfijy0tl-doyeon-s-projects.vercel.app', '앱 아이콘(favicon)을 윤비서 기본에서 로고로 교체', 'READY', 'production', to_timestamp(1781584078584::bigint / 1000)),
  ('dpl_2rHKwFh588TjVpL3BAag1dkqsdtu', 'assistant-c02cwcbh6-doyeon-s-projects.vercel.app', '앱 아이콘(favicon)을 윤비서 기본에서 로고로 교체', 'READY', 'production', to_timestamp(1781568814260::bigint / 1000)),
  ('dpl_99jH7o48M5bAWvpMsWP2Rn5HpkjF', 'assistant-6mkqjjmu3-doyeon-s-projects.vercel.app', '앱 아이콘(favicon)을 윤비서 기본에서 로고로 교체', 'READY', 'production', to_timestamp(1781568705265::bigint / 1000)),
  ('dpl_2chwFD7RhcXKK2VDVqthKYS61zwk', 'assistant-6ooxsdbip-doyeon-s-projects.vercel.app', '앱 아이콘(favicon)을 윤비서 기본에서 로고로 교체', 'BLOCKED', 'production', to_timestamp(1781563424193::bigint / 1000)),
  ('dpl_DnDfyEvAWKnZ2AgivH7465PFEVhq', 'assistant-q6cgvx9f8-doyeon-s-projects.vercel.app', '앱 아이콘(favicon)을 윤비서 기본에서 로고로 교체', 'BLOCKED', 'production', to_timestamp(1781511122237::bigint / 1000)),
  ('dpl_tjxEedwxWgqs8ytJiLsWNKXkAW3V', 'assistant-4due2afki-doyeon-s-projects.vercel.app', '앱 아이콘(favicon)을 윤비서 기본에서 로고로 교체', 'BLOCKED', 'production', to_timestamp(1781510692702::bigint / 1000)),
  ('dpl_96Mm6S9NxGscYRB6KXG9dde8bQWa', 'assistant-i92flzc1g-doyeon-s-projects.vercel.app', '하락 카테고리 분석에 전년 동주 대비 추가', 'BLOCKED', 'production', to_timestamp(1781506790892::bigint / 1000)),
  ('dpl_HbM9LtWZnhRnAfTPJNEetibv85qF', 'assistant-mxoo6ccd5-doyeon-s-projects.vercel.app', '전략 페이지 분리: 차주추천·매출전략을 별도 /strategy 메뉴로 이동', 'READY', 'production', to_timestamp(1781330920789::bigint / 1000)),
  ('dpl_GVZ2fAdaDU84FcxkvnVK67ZjqvYQ', 'assistant-bse96m1s0-doyeon-s-projects.vercel.app', '전략 페이지 분리: 차주추천·매출전략을 별도 /strategy 메뉴로 이동', 'READY', 'production', to_timestamp(1781330918318::bigint / 1000)),
  ('dpl_3rvzoMDzA1VBFM7xvXm5s19T1Ecg', 'assistant-o8h1cbrwf-doyeon-s-projects.vercel.app', 'Cafe24 OAuth 연동 구현: Authorization Code + refresh_token DB 저장 방식으로 전환', 'READY', 'production', to_timestamp(1781330826663::bigint / 1000)),
  ('dpl_Gd83aqkaybZNemhACJeL9ehUwF3v', 'yunbiseo-template-p0dfp0xn3-doyeon-s-projects.vercel.app', 'Cafe24 OAuth 연동 구현: Authorization Code + refresh_token DB 저장 방식으로 전환', 'READY', 'production', to_timestamp(1781330458544::bigint / 1000)),
  ('dpl_HNvHQTrokLSd5VehENQZN4xAHvP7', 'yunbiseo-template-ki5owamw9-doyeon-s-projects.vercel.app', 'looxloo 대시보드 Pie label 타입 오류 수정', 'READY', 'production', to_timestamp(1781330189638::bigint / 1000))
ON CONFLICT (deployment_id) DO NOTHING;
