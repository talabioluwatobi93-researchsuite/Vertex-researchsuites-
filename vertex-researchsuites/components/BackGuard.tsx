"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const PROTECTED = ["/dashboard", "/vault", "/bunker", "/quantitative-analysis", "/qualitative-analysis", "/data-cleaning", "/proposals", "/pilot-study", "/report-restyle", "/voice-transcription", "/receipt", "/referrals", "/wallet"];

export default function BackGuard() {
  const router = useRouter();
  const pathname = usePathname() || "";

  useEffect(() => {
    let off = false;
    async function check() {
      if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"))) return;
      try {
        const { data } = await supabase.auth.getSession();
        if (!off && !data.session) router.replace("/login");
      } catch {}
    }
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) check(); };
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    check();
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      off = true;
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [pathname, router]);

  return null;
}
