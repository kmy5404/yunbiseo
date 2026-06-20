"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const PROJECT_LABELS: Record<string, string> = {
  assistant: "윤비서",
  "kids-weekend": "아이랑 주말",
  "kang-doyeon-portfolio": "포트폴리오",
  "claude-code-windows-guide": "Claude 가이드",
};

export function ProjectFilter({ projects }: { projects: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = searchParams.get("project") ?? "all";

  function navigate(p: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (p === "all") params.delete("project");
    else params.set("project", p);
    router.push(`?${params.toString()}`);
  }

  const tabs = ["all", ...projects];

  return (
    <div className="flex flex-wrap gap-1.5">
      {tabs.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => navigate(p)}
          className={cn(
            "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
            current === p
              ? "border-primary/20 bg-primary/10 text-primary"
              : "border-border/60 bg-white/60 text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          {p === "all" ? "전체" : (PROJECT_LABELS[p] ?? p)}
        </button>
      ))}
    </div>
  );
}
