import Counter from "@/components/restaurant/pickup";
export const metadata = { title: "Pickup menu", robots: { index: false, follow: false } };
export default async function Page({ params: pendingParams }: { params: Promise<{ code: string }> }) {
  const params = await pendingParams;
  return <Counter code={params.code} />;
}
