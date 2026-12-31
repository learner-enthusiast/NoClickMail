"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { Button } from "~/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { useAuth } from "~/components/ui/orion/authProvider";
import { ThemeToggle } from "~/components/ui/orion/ThemeToggle";
import { cn } from "~/lib/utils";
import { OrionLogo } from "./OrionLogo";

const ALL_NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard/today" },
  { label: "Chat", href: "/chat" },
  { label: "Approvals", href: "/approvals" },
] as const;

const isProd = process.env.NODE_ENV === "production";

const NAV_ITEMS = ALL_NAV_ITEMS.filter((item) => !(isProd && item.href === "/chat"));
const DASHBOARD_ITEMS = [
  { label: "Try it", href: "#try-it" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Questions", href: "#faq" },
  { label: "Pricing", href: "#pricing" },
] as const;

function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const isHash = href.startsWith("#");
  const isActive = !isHash && (pathname === href || pathname.startsWith(`${href}/`));

  const className = cn(
    "relative pb-1 text-sm font-medium transition-colors",
    isActive
      ? "text-foreground after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:rounded-full after:bg-primary-accent"
      : "text-muted-foreground hover:text-foreground",
  );

  if (isHash) {
    return (
      <a href={href} className={className}>
        {label}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}

function LandingNav() {
  const navRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const items = navRef.current?.querySelectorAll("[data-nav-item]");
    if (!items?.length) return;
    gsap.set(items, { opacity: 0, x: -18 });
  }, []);

  useEffect(() => {
    const items = navRef.current?.querySelectorAll("[data-nav-item]");
    if (!items?.length) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      gsap.set(items, { opacity: 1, x: 0 });
      return;
    }

    const tween = gsap.to(items, {
      opacity: 1,
      x: 0,
      duration: 0.55,
      ease: "power3.out",
      stagger: 0.07,
      delay: 0.12,
    });

    return () => {
      tween.kill();
    };
  }, []);

  return (
    <nav
      ref={navRef}
      className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-5 whitespace-nowrap md:flex lg:gap-10"
    >
      {DASHBOARD_ITEMS.map((item) => (
        <span key={item.href} data-nav-item className="inline-block will-change-transform">
          <NavLink {...item} />
        </span>
      ))}
    </nav>
  );
}

export function Header() {
  const { isAuthenticated, user, isLoading } = useAuth();
  const pathname = usePathname();
  const isRoot = pathname === "/";
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        {/* Left — logo + brand */}
        <Link href="/" className="flex items-center gap-2.5">
          <OrionLogo width={64} height={64} className="text-primary" />
          <span className="text-lg font-semibold tracking-tight text-foreground">Orion</span>
        </Link>

        {/* Center — nav (authenticated only) */}

        {isRoot && !isAuthenticated && DASHBOARD_ITEMS.length > 0 && <LandingNav />}

        {isAuthenticated && (
          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-5 whitespace-nowrap md:flex lg:gap-10">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.href} {...item} />
            ))}
          </nav>
        )}

        {/* Right — actions */}
        <div className="flex items-center gap-1">
          {!isLoading && isAuthenticated ? (
            <>
              <Avatar className="ml-1 size-9">
                {user?.profileImageUrl ? (
                  <AvatarImage src={user.profileImageUrl} alt={user.fullName} />
                ) : null}
                <AvatarFallback className="bg-surface-bright text-xs text-foreground">
                  {user?.fullName?.charAt(0) ?? "?"}
                </AvatarFallback>
              </Avatar>
            </>
          ) : (
            !isLoading && (
              <Button asChild size="sm">
                <Link href="/api-auth/login">Sign in</Link>
              </Button>
            )
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
