import Counter from "@/components/restaurant/pickup";
export const metadata = { title: "Restaurant menu", robots: { index: false, follow: false } };
export default async function Page({
  params: routeInput,
  searchParams: queryInput
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ table?: string | string[] }>;
}) {
  const [params, searchParams] = await Promise.all([routeInput, queryInput]);
  return (
    <Counter
      key={params.code + ":" + (searchParams.table ?? "")}
      code={params.code}
      table={typeof searchParams.table === "string" ? searchParams.table.trim().slice(0, 24) : ""}
    />
  );
}
