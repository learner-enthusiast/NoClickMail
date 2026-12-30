"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  CircleHelp,
  FileText,
  Inbox,
  type LucideIcon,
  PenLine,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/components/ui/orion/authProvider";
import { corsairPendingApprovals } from "~/hooks/corsair-approvals.ts";
import { gmailListLabels } from "~/hooks/gmail";
import { cn } from "~/lib/utils";
import { OrionLogo } from "../OrionLogo";
import { useWorkspace } from "./WorkspaceProvider";

function NavItem({
  href,
  label,
  icon: Icon,
  count,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  count?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-3 rounded-md px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-sidebar-accent font-medium text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count ? <span className="text-xs tabular-nums">{count > 999 ? "999+" : count}</span> : null}
    </Link>
  );
}

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const { draft, startDraft, setCommandOpen } = useWorkspace();
  const { data: labelData } = gmailListLabels();
  const { data: pendingApprovals } = corsairPendingApprovals({ page: 1, pageSize: 1 });

  const labels = new Map((labelData?.labels ?? []).map((label) => [label.id, label]));
  const userLabels = (labelData?.labels ?? [])
    .filter((label) => label.type === "user")
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <Link
        href="/dashboard/inbox"
        onClick={onNavigate}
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
          onClick={() => {
            onNavigate?.();
            setCommandOpen(true);
          }}
        >
          <Search />
        </Button>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        <NavItem
          href="/dashboard/inbox"
          label="Inbox"
          icon={Inbox}
          count={labels.get("INBOX")?.messagesUnread ?? 0}
          onNavigate={onNavigate}
        />
        <NavItem
          href="/approvals"
          label="Approvals"
          icon={ShieldCheck}
          count={pendingApprovals?.pagination.totalCount}
          onNavigate={onNavigate}
        />
        <NavItem href="/dashboard/calendar" label="Calendar" icon={Calendar} onNavigate={onNavigate} />
        <NavItem
          href="/dashboard/drafts"
          label="Drafts"
          icon={FileText}
          count={labels.get("DRAFT")?.messagesTotal ?? 0}
          onNavigate={onNavigate}
        />
        <NavItem href="/dashboard/sent" label="Sent" icon={Send} onNavigate={onNavigate} />
        <NavItem href="/dashboard/trash" label="Trash" icon={Trash2} onNavigate={onNavigate} />

        {userLabels.length > 0 && (
          <div className="pt-5">
            <h2 className="px-3 pb-1.5 text-xs text-muted-foreground">Labels</h2>
            {userLabels.map((label) => (
              <NavItem
                key={label.id}
                href={`/dashboard/label/${encodeURIComponent(label.id)}`}
                label={label.name}
                icon={Tag}
                count={label.messagesUnread ?? 0}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        )}
      </nav>

      <div className="space-y-0.5 border-t border-border p-3">
        <NavItem href="/dashboard/help" label="Help" icon={CircleHelp} onNavigate={onNavigate} />
        <NavItem href="/dashboard/settings" label="Settings" icon={Settings} onNavigate={onNavigate} />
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
