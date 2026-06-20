"use client";

import { useState, useTransition } from "react";
import { Check, ExternalLink, Pencil, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { saveMemo, deleteDeployment } from "./actions";

const PROJECT_COLORS: Record<string, string> = {
  assistant: "bg-teal-50 text-teal-700 border-teal-200",
  "kids-weekend": "bg-violet-50 text-violet-700 border-violet-200",
  "kang-doyeon-portfolio": "bg-amber-50 text-amber-700 border-amber-200",
  "claude-code-windows-guide": "bg-sky-50 text-sky-700 border-sky-200",
};

interface DeploymentNote {
  id: string;
  deployment_id: string;
  url: string | null;
  commit_message: string | null;
  state: string | null;
  target: string | null;
  deployed_at: string | null;
  memo: string | null;
  project_name: string | null;
}

function StateBadge({ state }: { state: string | null }) {
  const s = state ?? "UNKNOWN";
  const cls =
    s === "READY"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : s === "BLOCKED"
        ? "bg-red-50 text-red-700 border-red-200"
        : s === "ERROR"
          ? "bg-red-50 text-red-700 border-red-200"
          : "bg-gray-50 text-gray-600 border-gray-200";
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", cls)}>
      {s}
    </span>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DeploymentCard({ item }: { item: DeploymentNote }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.memo ?? "");
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    startTransition(async () => {
      await saveMemo(item.deployment_id, draft);
      setEditing(false);
    });
  }

  function handleCancel() {
    setDraft(item.memo ?? "");
    setEditing(false);
  }

  function handleDelete() {
    if (!confirm("이 배포 기록을 삭제할까요?")) return;
    startTransition(async () => {
      await deleteDeployment(item.deployment_id);
    });
  }

  const shortId = item.deployment_id.replace("dpl_", "").slice(0, 8);
  const projectName = item.project_name ?? "unknown";
  const projectColorCls = PROJECT_COLORS[projectName] ?? "bg-gray-50 text-gray-600 border-gray-200";

  return (
    <div className="rounded-2xl border border-border/60 bg-white/80 p-4 shadow-sm backdrop-blur-sm space-y-2">
      {/* 헤더 행 */}
      <div className="flex flex-wrap items-start gap-2">
        <StateBadge state={item.state} />
        <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", projectColorCls)}>
          {projectName}
        </span>
        <span className="font-mono text-[10px] text-muted-foreground pt-0.5">{shortId}…</span>
        <span className="text-[11px] text-muted-foreground pt-0.5 ml-auto">{formatDate(item.deployed_at)}</span>
      </div>

      {/* 커밋 메시지 */}
      <p className="text-sm font-medium text-foreground leading-snug line-clamp-2">
        {item.commit_message ?? "(커밋 메시지 없음)"}
      </p>

      {/* URL 링크 */}
      {item.url && (
        <a
          href={`https://${item.url}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          {item.url}
        </a>
      )}

      {/* 메모 영역 */}
      <div className="pt-1">
        {editing ? (
          <div className="space-y-1.5">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              placeholder="이 배포에 대한 메모를 입력하세요…"
              className="w-full resize-none rounded-xl border border-border/70 bg-background/80 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleSave}
                disabled={isPending}
                className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                <Check className="h-3 w-3" />
                저장
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={isPending}
                className="flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent"
              >
                <X className="h-3 w-3" />
                취소
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <div className="flex-1 min-h-[2rem]">
              {draft ? (
                <p className="text-sm text-foreground/80 whitespace-pre-wrap">{draft}</p>
              ) : (
                <p className="text-xs text-muted-foreground/60 italic">메모 없음 — 연필 아이콘을 눌러 추가</p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                title="메모 편집"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isPending}
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                title="삭제"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
