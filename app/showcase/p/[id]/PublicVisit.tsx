"use client";

import { useVisibleVisit } from "@/lib/use-visible-visit";

export default function PublicVisit({ endpoint }: { endpoint: string }) {
  useVisibleVisit(endpoint);
  return null;
}
