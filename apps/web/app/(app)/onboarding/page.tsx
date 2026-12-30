"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Google sends people here after they connect an account, with `error` set if it failed. */
export default function OnboardingPage() {
  const router = useRouter();

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("error");
    router.replace(
      error ? `/dashboard/settings?error=${encodeURIComponent(error)}` : "/dashboard/inbox",
    );
  }, [router]);

  return null;
}
