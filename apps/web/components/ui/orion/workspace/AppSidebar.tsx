"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  CircleHelp,
  FileText,
  Inbox,
  type LucideIcon,
  ListFilter,
  MessageCircleQuestion,
  PenLine,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sun,
  Tag,
  Trash2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/components/ui/orion/authProvider";
import { corsairPendingApprovals } from "~/hooks/corsair-approvals.ts";
import { gmailListLabels } from "~/hooks/gmail";
import { FIRST_PAGE } from "~/hooks/gmail/lists";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { OrionLogo } from "../OrionLogo";
import { useWorkspace } from "./WorkspaceProvider";

function NavItem({
  href,
  label,
  icon: Icon,
  count,
  current,
  onNavigate,
  onIntent,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  count?: number;
  current: string;
  onNavigate: (href: string) => void;
  /** The pointer is on its way: a chance to load the page before the click. */
  onIntent?: () => void;
}) {
  const active = current === href || current.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      onClick={() => onNavigate(href)}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon
        className={cn(
          "size-4 shrink-0 transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none",
          active && "text-primary",
        )}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count ? <span className="text-xs tabular-nums">{count > 999 ? "999+" : count}</span> : null}
    </Link>
  );
}

/** Slides a highlight to whichever link inside is current. */
function NavGroup({
  current,
  className,
  children,
}: {
  current: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);

  // Runs after every render: labels load late and move the links around.
  useGSAP(() => {
    const link = ref.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (!link) {
      shown.current = false;
      gsap.to(pillRef.current, { autoAlpha: 0, duration: 0.15 });
      return;
    }
    const jump = !shown.current || prefersReducedMotion();
    shown.current = true;
    gsap.to(pillRef.current, {
      y: link.offsetTop,
      height: link.offsetHeight,
      autoAlpha: 1,
      duration: jump ? 0 : 0.32,
      ease: "power3.out",
      overwrite: true,
    });
  });

  return (
    <div ref={ref} data-current={current} className={cn("relative space-y-0.5", className)}>
      <span
        ref={pillRef}
        aria-hidden
        className="invisible absolute inset-x-0 top-0 rounded-md bg-primary/10 ring-1 ring-primary/15"
      />
      {children}
    </div>
  );
}

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const { draft, startDraft, setCommandOpen } = useWorkspace();
  const { data: labelData } = gmailListLabels();
  const { data: pendingApprovals } = corsairPendingApprovals({ page: 1, pageSize: 1 });

  const { data: triage } = trpc.assistant.triage.useQuery({ category: "needs_reply" });
  const utils = trpc.useUtils();

  // Highlight the clicked page at once instead of when it has finished loading.
  const pathname = usePathname();
  const [target, setTarget] = useState(pathname);
  useEffect(() => setTarget(pathname), [pathname]);
  const nav = {
    current: target,
    onNavigate: (href: string) => {
      setTarget(href);
      onNavigate?.();
    },
  };

  const labels = new Map((labelData?.labels ?? []).map((label) => [label.id, label]));
  const userLabels = (labelData?.labels ?? [])
    .filter((label) => label.type === "user")
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <Link
        href="/dashboard/today"
        onClick={() => nav.onNavigate("/dashboard/today")}
        className="flex h-14 shrink-0 items-center gap-2 px-4 font-semibold"
      >
        <OrionLogo width={32} height={32} className="text-primary" />
        Orion
      </Link>

      <div className="flex gap-2 px-3 pb-3">
        <Button
          className="h-9 flex-1 justify-start"
          onClick={() => {
            onNavigate?.();
            startDraft();
          }}
        >
          <PenLine />
          {draft ? "Continue email" : "Compose"}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Search and commands"
          title="Search and commands (Ctrl K)"
          className="lg:hidden"
          onClick={() => {
            onNavigate?.();
            setCommandOpen(true);
          }}
        >
          <Search />
        </Button>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <NavGroup current={target}>
          <NavItem {...nav} href="/dashboard/today" label="Today" icon={Sun} />
          <NavItem
            {...nav}
            href="/dashboard/inbox"
            label="Inbox"
            icon={Inbox}
            count={triage?.counts.needs_reply}
            onIntent={() => void utils.gmail.inbox.prefetch(FIRST_PAGE)}
          />
          <NavItem {...nav} href="/dashboard/calendar" label="Calendar" icon={Calendar} />
          <NavItem
            {...nav}
            href="/dashboard/ask"
            label="Ask your mail"
            icon={MessageCircleQuestion}
          />
          <NavItem
            {...nav}
            href="/approvals"
            label="Approvals"
            icon={ShieldCheck}
            count={pendingApprovals?.pagination.totalCount}
          />
          <NavItem {...nav} href="/dashboard/rules" label="Rules" icon={ListFilter} />

          <div className="pt-4" />
          <NavItem
            {...nav}
            href="/dashboard/drafts"
            label="Drafts"
            icon={FileText}
            count={labels.get("DRAFT")?.messagesTotal ?? 0}
            onIntent={() => void utils.gmail.listDraftMessages.prefetch(FIRST_PAGE)}
          />
          <NavItem
            {...nav}
            href="/dashboard/sent"
            label="Sent"
            icon={Send}
            onIntent={() => void utils.gmail.listSentMessages.prefetch(FIRST_PAGE)}
          />
          <NavItem
            {...nav}
            href="/dashboard/trash"
            label="Trash"
            icon={Trash2}
            onIntent={() => void utils.gmail.listTrash.prefetch(FIRST_PAGE)}
          />

          {userLabels.length > 0 && (
            <h2 className="px-3 pt-5 pb-1.5 text-xs text-muted-foreground">Labels</h2>
          )}
          {userLabels.map((label) => (
            <NavItem
              key={label.id}
              {...nav}
              href={`/dashboard/label/${encodeURIComponent(label.id)}`}
              label={label.name}
              icon={Tag}
              count={label.messagesUnread ?? 0}
            />
          ))}
        </NavGroup>
      </nav>

      <div className="border-t border-border p-3">
        <NavGroup current={target}>
          <NavItem {...nav} href="/dashboard/help" label="Help" icon={CircleHelp} />
          <NavItem {...nav} href="/dashboard/settings" label="Settings" icon={Settings} />
        </NavGroup>
        {user && (
          <div className="flex items-center gap-2.5 px-3 pt-2">
            <Avatar className="size-6">
              {user.profileImageUrl && <AvatarImage src={user.profileImageUrl} alt="" />}
              <AvatarFallback className="bg-sidebar-accent text-xs">
                {user.fullName?.charAt(0) ?? "?"}
              </AvatarFallback>
            </Avatar>
            <span className="truncate text-sm text-muted-foreground">{user.fullName}</span>
          </div>
        )}
      </div>
    </div>
  );
}
