import { SentryIssueHistory } from "../../components/SentryIssueHistory";

export default async function AdminSystemErrorsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { cursor } = await searchParams;
  return <SentryIssueHistory cursor={typeof cursor === "string" ? cursor : undefined} />;
}
