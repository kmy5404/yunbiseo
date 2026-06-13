import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = {
  title: "DOYEON 매출 대시보드",
};

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b px-6 py-3 flex items-center gap-3 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <Image src="/logo.png" alt="DOYEON" width={32} height={32} className="h-8 w-8 rounded-lg object-cover" />
        <span className="font-semibold text-sm">DOYEON</span>
        <span className="text-muted-foreground text-sm">매출 대시보드</span>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-6">
        {children}
      </main>
    </div>
  );
}
