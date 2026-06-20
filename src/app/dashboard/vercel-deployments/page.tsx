import { createClient } from "@/lib/supabase/server";
import { PageHeader, PageShell } from "@/components/page-shell";
import { DeploymentCard } from "./deployment-card";
import { AddDeploymentDialog } from "./add-deployment-dialog";
import { ProjectFilter } from "./project-filter";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ project?: string }>;
}

export default async function VercelDeploymentsPage({ searchParams }: Props) {
  const { project } = await searchParams;
  const supabase = await createClient();

  const query = supabase
    .from("vercel_deployment_notes")
    .select("*")
    .order("deployed_at", { ascending: false });

  if (project) query.eq("project_name", project);

  const { data: items, error } = await query;

  // 프로젝트 목록 (필터용)
  const { data: allItems } = await supabase
    .from("vercel_deployment_notes")
    .select("project_name");
  const projects = [...new Set((allItems ?? []).map((i) => i.project_name as string))].sort();

  const readyCount = items?.filter((i) => i.state === "READY").length ?? 0;
  const memoCount = items?.filter((i) => i.memo && i.memo.trim() !== "").length ?? 0;

  return (
    <PageShell>
      <PageHeader
        title="Vercel 배포 메모"
        description="전체 프로젝트 배포 이력을 확인하고 각 배포에 메모를 남깁니다."
      />

      {/* 요약 */}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 rounded-2xl border border-border/60 bg-white/70 px-4 py-3 shadow-sm">
          <span className="text-2xl font-bold text-foreground">{items?.length ?? 0}</span>
          <span className="text-sm text-muted-foreground">총 배포</span>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-sm">
          <span className="text-2xl font-bold text-emerald-700">{readyCount}</span>
          <span className="text-sm text-emerald-600">READY</span>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-border/60 bg-white/70 px-4 py-3 shadow-sm">
          <span className="text-2xl font-bold text-foreground">{memoCount}</span>
          <span className="text-sm text-muted-foreground">메모 작성됨</span>
        </div>
        <div className="ml-auto flex items-center">
          <AddDeploymentDialog />
        </div>
      </div>

      {/* 프로젝트 필터 */}
      <Suspense>
        <ProjectFilter projects={projects} />
      </Suspense>

      {/* 오류 */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          데이터를 불러오지 못했습니다: {error.message}
        </div>
      )}

      {/* 배포 목록 */}
      {!items || items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 py-16 text-center text-sm text-muted-foreground">
          배포 기록이 없습니다.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <DeploymentCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </PageShell>
  );
}
