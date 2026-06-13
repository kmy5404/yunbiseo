import { notFound } from "next/navigation";
import SalesDashboardContent from "@/app/dashboard/sales-report/page";

export default async function ShareSalesDashboard({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!process.env.SALES_SHARE_TOKEN || token !== process.env.SALES_SHARE_TOKEN) {
    notFound();
  }

  return <SalesDashboardContent />;
}
