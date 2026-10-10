"use client";

import { useEffect, useState } from "react";
import { PremiumUpsell } from "@/components/premium-upsell";

/** Listens for API quota events and shows the Premium sheet once. */
export function PremiumHost() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onQuota = () => setOpen(true);
    window.addEventListener("duocards:quota-exceeded", onQuota);
    return () => window.removeEventListener("duocards:quota-exceeded", onQuota);
  }, []);

  return <PremiumUpsell open={open} onClose={() => setOpen(false)} reason="quota" />;
}
