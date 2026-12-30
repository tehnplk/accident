import DashboardHome from "@/components/dashboard-home";
import { loadDashboardSummary, parseDashboardDate } from "@/lib/dashboard-summary";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const selectedDate = parseDashboardDate((await searchParams).date);
  const dashboardData = await loadDashboardSummary(selectedDate);
  return <DashboardHome initialData={dashboardData} selectedDate={selectedDate} />;
}
