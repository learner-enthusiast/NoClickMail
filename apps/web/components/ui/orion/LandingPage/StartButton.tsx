"use client";

import Link from "next/link";
import { Button } from "~/components/ui/button";
import { useAuth } from "../authProvider";

export function StartButton() {
  const { isAuthenticated } = useAuth();
  return (
    <Button size="lg" asChild>
      <Link href={isAuthenticated ? "/dashboard/today" : "/api-auth/login"}>
        {isAuthenticated ? "Open Orion" : "Sign in with Google"}
      </Link>
    </Button>
  );
}
