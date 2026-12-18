import type { Metadata } from "next";
import { Suspense } from "react";
import { MathLab } from "@/components/math/MathLab";

export const metadata: Metadata = { title: "Mathematics of Networks" };

export default function MathLabPage() {
  return (
    <Suspense>
      <MathLab />
    </Suspense>
  );
}
