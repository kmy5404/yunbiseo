-- project_name 컬럼 추가 (기존 행은 'assistant'로 채움)
ALTER TABLE public.vercel_deployment_notes
  ADD COLUMN IF NOT EXISTS project_name text NOT NULL DEFAULT 'assistant';

-- 기존 윤비서 행 명시적으로 project_name 설정
UPDATE public.vercel_deployment_notes
  SET project_name = 'assistant'
  WHERE project_name = 'assistant';

-- kids-weekend 배포 시드
INSERT INTO public.vercel_deployment_notes (deployment_id, url, commit_message, state, target, deployed_at, project_name) VALUES
  ('dpl_Cspj55CKodABDzGsa23XTXAuTh9m', 'kids-weekend-mhg1v5jbj-doyeon-s-projects.vercel.app', '콘텐츠 구좌 추가 — 카드 3개마다 블로그/인스타 유도 카드 삽입', 'READY', 'production', to_timestamp(1781931261830::bigint / 1000), 'kids-weekend'),
  ('dpl_AfrEYTwQmbCQ7r32NmQDBDVZjGNG', 'kids-weekend-abmw7vten-doyeon-s-projects.vercel.app', '콘텐츠 구좌 추가 — 카드 3개마다 블로그/인스타 유도 카드 삽입', 'READY', 'production', to_timestamp(1781931214533::bigint / 1000), 'kids-weekend'),
  ('dpl_84AUedQ5Pbk249EKNLz8a6c7sPtS', 'kids-weekend-qr6g0edto-doyeon-s-projects.vercel.app', '예약/알아보기 버튼 추가 및 모바일 2열 레이아웃 적용', 'READY', 'production', to_timestamp(1781930107264::bigint / 1000), 'kids-weekend'),
  ('dpl_E53T3dZPsNTGSY9Pox4RDrEZQPST', 'kids-weekend-9tzwo119h-doyeon-s-projects.vercel.app', '예약/알아보기 버튼 추가 및 모바일 2열 레이아웃 적용', 'READY', 'production', to_timestamp(1781929916598::bigint / 1000), 'kids-weekend'),
  ('dpl_9iRaocVBEwt7vNUXeRedPBQLDdZP', 'kids-weekend-7x72xyuqd-doyeon-s-projects.vercel.app', '아이랑 주말: 아이 동반 나들이 장소 앱 초기 버전', 'READY', 'production', to_timestamp(1781873308477::bigint / 1000), 'kids-weekend')
ON CONFLICT (deployment_id) DO NOTHING;

-- kang-doyeon-portfolio 배포 시드
INSERT INTO public.vercel_deployment_notes (deployment_id, url, commit_message, state, target, deployed_at, project_name) VALUES
  ('dpl_A5yYuvwnaF1J6LocyPDSspS4vbLW', 'kang-doyeon-portfolio-erusbxlk0-doyeon-s-projects.vercel.app', '포트폴리오 배포', 'READY', 'production', to_timestamp(1780400676947::bigint / 1000), 'kang-doyeon-portfolio'),
  ('dpl_9B6GXSFwaARSroqqMsY4Z5vgBXCV', 'kang-doyeon-portfolio-gmdbpbsjf-doyeon-s-projects.vercel.app', '포트폴리오 배포', 'READY', 'preview', to_timestamp(1780400627312::bigint / 1000), 'kang-doyeon-portfolio'),
  ('dpl_4qRL7u82hqJVEUxvXjQSMhmgYqdv', 'kang-doyeon-portfolio-hfhurwbow-doyeon-s-projects.vercel.app', '포트폴리오 배포', 'READY', 'production', to_timestamp(1780400243682::bigint / 1000), 'kang-doyeon-portfolio')
ON CONFLICT (deployment_id) DO NOTHING;

-- claude-code-windows-guide 배포 시드
INSERT INTO public.vercel_deployment_notes (deployment_id, url, commit_message, state, target, deployed_at, project_name) VALUES
  ('dpl_EiXgvqKHmYHf7iGYEDUEU7EYFCoD', 'claude-code-windows-guide-h81hocwr7-doyeon-s-projects.vercel.app', 'Claude Code Windows 가이드 초기 배포', 'READY', 'production', to_timestamp(1780120381350::bigint / 1000), 'claude-code-windows-guide')
ON CONFLICT (deployment_id) DO NOTHING;
