"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { useAuth } from "~/components/ui/orion/authProvider";
import { useAccounts } from "~/hooks/accounts";
import { switchAccount } from "~/lib/account";
import { connectProvider } from "~/lib/connect";
import { cn } from "~/lib/utils";

const ROW =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring";

export function AccountSwitcher() {
  const { user } = useAuth();
  const { accounts, current } = useAccounts();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!user) return null;
  return (
    <div ref={ref} className="relative pt-1">
      {open && (
        <div className="absolute inset-x-0 bottom-full mb-1 rounded-lg border border-border bg-popover p-1 shadow-lg">
          {accounts.map((account) => {
            const active = account.id === current?.id;
            return (
              <button
                key={account.id}
                type="button"
                aria-current={active ? "true" : undefined}
                className={cn(ROW, "h-10")}
                onClick={() => {
                  if (active) setOpen(false);
                  else switchAccount(account.primary ? null : account.id);
                }}
              >
                <span className="min-w-0 flex-1 truncate">{account.email}</span>
                {active && <Check className="size-4 shrink-0 text-primary" />}
              </button>
            );
          })}
          <button type="button" className={cn(ROW, "h-10")} onClick={() => connectProvider("gmail", "new")}>
            <Plus className="size-4 shrink-0 text-muted-foreground" />
            Add a Google account
          </button>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-label="Switch account"
        className={cn(ROW, "h-11")}
        onClick={() => setOpen(!open)}
      >
        <Avatar className="size-6">
          {current?.primary && user.profileImageUrl && (
            <AvatarImage src={user.profileImageUrl} alt="" />
          )}
          <AvatarFallback className="bg-sidebar-accent text-xs">
            {(current?.primary === false ? current.email : user.fullName)?.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate leading-tight">{user.fullName}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {current?.email ?? user.email}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </div>
  );
}
