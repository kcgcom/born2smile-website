import { MonitoringOverview } from "../../components/MonitoringOverview";

export default async function AdminSystemOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { cursor } = await searchParams;
  return <MonitoringOverview cursor={typeof cursor === "string" ? cursor : undefined} />;
}
