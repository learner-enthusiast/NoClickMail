"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { switchAccount } from "~/lib/account";

/** Google sends people here after they connect an account, with `error` set if it failed. */
export default function OnboardingPage() {
  const router = useRouter();

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const error = query.get("error");
    const account = query.get("account");
    if (account && !error) {
      switchAccount(account);
      return;
    }
    router.replace(
      error ? `/dashboard/settings?error=${encodeURIComponent(error)}` : "/dashboard/today",
    );
  }, [router]);

  return null;
}
