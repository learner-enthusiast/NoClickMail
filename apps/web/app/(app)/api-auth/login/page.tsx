"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Card, CardContent } from "~/components/ui/card";
import { GoogleSignInButton } from "~/components/ui/GoogleSignInButton";

import { Entrance } from "~/components/ui/orion/motion/Entrance";
import { useAuth } from "~/components/ui/orion/authProvider";
import { getSupportedAuthenticationProviders } from "~/hooks/api/auth";
export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  const { data: providers, isPending: isLoadingProviders } = getSupportedAuthenticationProviders();

  const googleProvider = providers?.find((provider) => provider.provider === "GOOGLE_OAUTH");

  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (isAuthenticated) router.replace("/dashboard/today");
  }, [isAuthenticated, router]);

  // Coming back with the browser's back button restores the page as it was left.
  useEffect(() => {
    const onShow = () => setLeaving(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  function handleGoogleLogin() {
    if (!googleProvider?.authUrl) return;
    setLeaving(true);
    window.location.href = googleProvider.authUrl;
  }

  return (
    <main className="flex  items-center justify-center px-4 flex-col gap-5 overflow-hidden">
      <Image
        src="/loginBg.png"
        alt=""
        fill
        priority
        className="-z-10 object-cover object-center w-full h-full"
        aria-hidden
      />
      <Image
        src="/loginBg-light.png"
        alt=""
        fill
        priority
        className="-z-10 object-cover object-center w-full h-full dark:hidden"
        aria-hidden
      />
      <Entrance className="flex w-full max-w-md flex-col items-center gap-5" distance={18}>
        <div data-enter className="flex flex-col gap-5 items-center justify-center mt-14">
          <Image src="/orion.png" alt="Logo" width={100} height={100} />
          <p className="text-5xl">Orion</p>
          <p className="text-2xl text-muted-foreground">QUIET INTELLIGENCE</p>
        </div>
        <Card data-enter className="w-full max-w-md items-center justify-center text-center ">
          <CardContent className="space-y-6">
            <p className="text-2xl font-bold">Welcome Back</p>
            <p>Sign in to your account to continue</p>
            <GoogleSignInButton
              onClick={handleGoogleLogin}
              pending={leaving}
              disabled={isLoadingProviders || !googleProvider?.authUrl}
            />
          </CardContent>
        </Card>
      </Entrance>
    </main>
  );
}
