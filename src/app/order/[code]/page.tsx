import Counter from "@/components/restaurant/pickup";
export const metadata = { title: "Pickup menu", robots: { index: false, follow: false } };
export default function Page({ params }: { params: { code: string } }) {
  return <Counter code={params.code} />;
}
