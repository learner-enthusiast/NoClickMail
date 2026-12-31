"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { GoogleSignInButton } from "~/components/ui/GoogleSignInButton";
import { useAuth } from "~/components/ui/orion/authProvider";
import { FarHills, NearHill, Sky } from "~/components/ui/orion/LandingPage/Scenery";
import { Hush, Whale } from "~/components/ui/orion/mascots";
import { getSupportedAuthenticationProviders } from "~/hooks/api/auth";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";

export default function LoginPage() {
  const ref = useRef<HTMLElement>(null);
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const {
    data: providers,
    isPending: isLoadingProviders,
    refetch,
  } = getSupportedAuthenticationProviders();
  const authUrl = providers?.find(({ provider }) => provider === "GOOGLE_OAUTH")?.authUrl;

  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (isAuthenticated) router.replace("/dashboard/today");
  }, [isAuthenticated, router]);

  useEffect(() => {
    const onShow = () => {
      // Coming back with the browser's back button restores the page as it was left.
      setLeaving(false);
      // The API sends people back with `error` set. Its text comes from the address, so it isn't shown.
      setFailed(new URLSearchParams(window.location.search).has("error"));
    };
    onShow();
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.set("[data-sign]", { opacity: 1, animation: "none" });
      gsap
        .timeline({ defaults: { ease: "power4.out" } })
        .from("[data-hill=far]", { yPercent: 40, duration: 1.1 }, 0)
        .from("[data-hill=mid]", { yPercent: 55, duration: 1.1 }, 0.06)
        .from("[data-near]", { yPercent: 45, duration: 1 }, 0.1)
        .from("[data-sign]", { y: 16, opacity: 0, duration: 0.5, stagger: 0.07 }, 0.1)
        .from("[data-hush]", { yPercent: 90, duration: 1, ease: "back.out(1.4)" }, 0.45)
        .from("[data-whale]", { x: -260, opacity: 0, duration: 2.2, ease: "power2.out" }, 0.3);
    },
    { scope: ref },
  );

  // The gate opens: Hush's lantern turns green and the whale sets off ahead of you.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.to("[data-leave]", {
        x: leaving ? () => window.innerWidth : 0,
        y: leaving ? -90 : 0,
        duration: leaving ? 2.4 : 0,
        ease: "power2.in",
      });
    },
    { scope: ref, dependencies: [leaving] },
  );

  return (
    <section
      ref={ref}
      className="story-art relative isolate flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden"
    >
      <Sky className="-z-10" />
      <div className="mx-auto w-full max-w-6xl px-6 pt-12 md:pt-[14svh]">
        <div className="max-w-sm">
          <h1 data-sign className="reveal text-4xl font-semibold tracking-tight md:text-5xl">
            Sign in to Orion
          </h1>
          <p data-sign className="reveal mt-4 text-lg leading-relaxed text-muted-foreground">
            Use the Google account whose mail and calendar you want help with.
          </p>
          {failed && !leaving && (
            <p role="alert" className="mt-5 text-destructive">
              Google sign-in didn’t finish. Please try again.
            </p>
          )}
          <div data-sign className="reveal mt-7">
            {isLoadingProviders || authUrl ? (
              <GoogleSignInButton
                onClick={() => {
                  if (!authUrl) return;
                  setLeaving(true);
                  window.location.href = authUrl;
                }}
                pending={leaving}
                disabled={!authUrl}
              />
            ) : (
              <div role="alert">
                <p className="text-destructive">
                  Orion’s server didn’t answer, so you can’t sign in yet.
                </p>
                <Button className="mt-3" onClick={() => void refetch()}>
                  Try again
                </Button>
              </div>
            )}
          </div>
          <p data-sign className="reveal mt-5 text-sm leading-relaxed text-muted-foreground">
            Orion never sees your password, and it doesn’t send anything until you approve it.
          </p>
        </div>
      </div>

      <div className="relative mt-auto h-72 shrink-0 md:h-[42svh]">
        <FarHills />
        <div className="absolute top-2 left-[6%] w-32 md:-top-[34%] md:left-[52%] md:w-52 lg:left-[44%]">
          <div data-leave>
            <div data-whale>
              <Whale className="w-full" />
            </div>
          </div>
        </div>
        <div
          data-hush
          className="absolute right-[8%] bottom-9 w-36 md:right-[14%] md:bottom-14 md:w-[min(17rem,34svh)]"
        >
          <Hush approved={leaving} className="w-full" />
        </div>
        <div data-near className="absolute inset-0">
          <NearHill />
        </div>
      </div>
    </section>
  );
}
