import DictionaryView from "./DictionaryView";

/** "Tra từ": `?q=` (from the home page's quick form or a link) is looked up straight away. */
export default async function DictionaryPage({ searchParams }: PageProps<"/dictionary">) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 60) : "";
  return <DictionaryView key={query} initialQuery={query} />;
}
