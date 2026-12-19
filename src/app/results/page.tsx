import { ResultsPage } from "@/components/results-page";

export default async function Page({ searchParams }: { searchParams: Promise<{ workspace_id?: string }> }) {
  const params = await searchParams;
  return <ResultsPage workspace={params.workspace_id === "demo" ? "demo" : "sandbox"}/>;
}
