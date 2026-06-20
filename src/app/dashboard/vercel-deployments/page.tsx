import { createClient } from "@/lib/supabase/server";
import { PageHeader, PageShell } from "@/components/page-shell";
import { DeploymentCard } from "./deployment-card";
import { AddDeploymentDialog } from "./add-deployment-dialog";

export const dynamic = "force-dynamic";

export default async function VercelDeploymentsPage() {
  const supabase = await createClient();
  const { data: items, error } = await supabase
    .from("vercel_deployment_notes")
    .select("*")
    .order("deployed_at", { ascending: false });

  const readyCount = items?.filter((i) => i.state === "READY").length ?? 0;
  const memoCount = items?.filter((i) => i.memo && i.memo.trim() !== "").length ?? 0;

  return (
    <PageShell>
      <PageHeader
        title="Vercel 배포 메모"
        description="배포 이력을 확인하고 각 배포에 메모를 남깁니다."
      />
      {/* 요약 */}
      <div className="flex flex-wrap gap-3 mb-6">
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

      {/* 오류 */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 mb-4">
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
