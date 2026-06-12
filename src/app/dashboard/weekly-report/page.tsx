"use client";

import { PageHeader, PageShell } from "@/components/page-shell";
import { FileSpreadsheet } from "lucide-react";

export default function WeeklyReportPage() {
  return (
    <PageShell>
      <PageHeader title="주간장표" description="주차별 매출 현황 장표" />
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-muted-foreground">
        <FileSpreadsheet className="w-12 h-12 opacity-30" />
        <p className="text-sm">구글 시트 연동 준비 중입니다.</p>
      </div>
    </PageShell>
  );
}
