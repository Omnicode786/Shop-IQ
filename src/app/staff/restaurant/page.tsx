import { Suspense } from "react";
import Restaurant from "@/components/restaurant/workspace";
export default function Page() {
  return (
    <Suspense fallback={<p>Opening restaurant…</p>}>
      <Restaurant role="staff" />
    </Suspense>
  );
}
