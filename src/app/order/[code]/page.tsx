import Counter from "@/components/restaurant/pickup";
export const metadata = { title: "Restaurant menu", robots: { index: false, follow: false } };
export default function Page({
  params,
  searchParams
}: {
  params: { code: string };
  searchParams: { table?: string | string[] };
}) {
  return (
    <Counter
      key={params.code + ":" + (searchParams.table ?? "")}
      code={params.code}
      table={typeof searchParams.table === "string" ? searchParams.table.trim().slice(0, 24) : ""}
    />
  );
}
