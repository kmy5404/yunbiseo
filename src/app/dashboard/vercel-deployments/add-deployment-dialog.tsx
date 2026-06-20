"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { addDeployment } from "./actions";

export function AddDeploymentDialog() {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({
    deployment_id: "",
    url: "",
    commit_message: "",
    state: "READY",
    target: "production",
    deployed_at: new Date().toISOString().slice(0, 16),
    project_name: "assistant",
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.deployment_id.trim() || !form.commit_message.trim()) return;
    startTransition(async () => {
      await addDeployment({
        ...form,
        deployed_at: new Date(form.deployed_at).toISOString(),
      });
      setOpen(false);
      setForm({
        deployment_id: "",
        url: "",
        commit_message: "",
        state: "READY",
        target: "production",
        deployed_at: new Date().toISOString().slice(0, 16),
        project_name: "assistant",
      });
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
      >
        <Plus className="h-4 w-4" />
        배포 수동 추가
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-border/60 bg-white p-6 shadow-xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">배포 수동 추가</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Deployment ID</span>
            <input
              name="deployment_id"
              value={form.deployment_id}
              onChange={handleChange}
              placeholder="dpl_xxxxxxxxxxxx"
              required
              className="mt-1 w-full rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">커밋 메시지</span>
            <textarea
              name="commit_message"
              value={form.commit_message}
              onChange={handleChange}
              rows={2}
              required
              className="mt-1 w-full resize-none rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">프로젝트</span>
            <select
              name="project_name"
              value={form.project_name}
              onChange={handleChange}
              className="mt-1 w-full rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="assistant">윤비서 (assistant)</option>
              <option value="kids-weekend">아이랑 주말 (kids-weekend)</option>
              <option value="kang-doyeon-portfolio">포트폴리오 (kang-doyeon-portfolio)</option>
              <option value="claude-code-windows-guide">Claude 가이드</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">배포 URL (선택)</span>
            <input
              name="url"
              value={form.url}
              onChange={handleChange}
              placeholder="assistant-xxxx-doyeon-s-projects.vercel.app"
              className="mt-1 w-full rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">상태</span>
              <select
                name="state"
                value={form.state}
                onChange={handleChange}
                className="mt-1 w-full rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="READY">READY</option>
                <option value="ERROR">ERROR</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">배포 시각</span>
              <input
                type="datetime-local"
                name="deployed_at"
                value={form.deployed_at}
                onChange={handleChange}
                className="mt-1 w-full rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={isPending}
            className="flex-1 rounded-xl bg-primary py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? "저장 중…" : "저장"}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-xl border border-border/60 px-4 py-2 text-sm text-muted-foreground hover:bg-accent"
          >
            취소
          </button>
        </div>
      </form>
    </div>
  );
}
