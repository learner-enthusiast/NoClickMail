"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { useAuth } from "~/components/ui/orion/authProvider";
import { useAccounts } from "~/hooks/accounts";
import { setAccount, switchAccount } from "~/lib/account";
import { clearCsrfCookieClient } from "~/lib/clear-csrf-cookie";
import { connectProvider } from "~/lib/connect";
import { trpc } from "~/trpc/client";

/** Ask before something that can't be undone, and show what went wrong without closing. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  action,
  onConfirm,
  disabled = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  action: string;
  onConfirm: () => Promise<void>;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <form
          className="contents"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await onConfirm();
            } catch (err) {
              setError(err instanceof Error ? err.message : "That didn’t work. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Keep it
            </Button>
            <Button type="submit" variant="destructive" disabled={busy || disabled}>
              {busy && <Loader2 className="animate-spin" />}
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GoogleAccounts() {
  const { accounts, current } = useAccounts();
  const [removing, setRemoving] = useState(false);
  const remove = trpc.accounts.remove.useMutation();

  return (
    <section>
      <h2 className="font-medium">Google accounts</h2>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {accounts.map((account) => {
          const active = account.id === current?.id;
          return (
            <li key={account.id} className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-44">
                <p className="truncate text-sm font-medium">{account.email}</p>
                <p className="text-sm text-muted-foreground">
                  {active ? "Open now" : account.primary ? "Your first account" : "Added account"}
                </p>
              </div>
              {!active && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    switchAccount(account.primary ? null : account.id, "/dashboard/settings")
                  }
                >
                  Open
                </Button>
              )}
              {active && !account.primary && (
                <Button size="sm" variant="outline" onClick={() => setRemoving(true)}>
                  Remove
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <Button
        size="sm"
        variant="outline"
        className="mt-4"
        onClick={() => connectProvider("gmail", "new")}
      >
        Add a Google account
      </Button>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`Remove ${current?.email ?? "this account"} from Orion?`}
        description="Its sorting, rules, booking page and scheduled emails are deleted here. Unsent emails stay in Gmail’s Drafts, and your mail isn’t touched."
        action="Remove account"
        onConfirm={async () => {
          await remove.mutateAsync();
          switchAccount(null, "/dashboard/settings");
        }}
      />
    </section>
  );
}

export function DeleteAccount() {
  const id = useId();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const remove = trpc.accounts.deleteUser.useMutation();
  const matches = typed.trim().toLowerCase() === user?.email.toLowerCase();

  return (
    <section>
      <h2 className="font-medium">Delete your Orion account</h2>
      <div className="mt-1 flex flex-wrap items-center gap-4">
        <p className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">
          Deletes your chats, rules and everything else Orion keeps, for every Google account you
          added. Your Google accounts and mail stay as they are.
        </p>
        <Button size="sm" variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
          Delete account
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setTyped("");
        }}
        title="Delete your Orion account?"
        description="This can’t be undone. Scheduled emails won’t be sent. They stay in Gmail’s Drafts."
        action="Delete account"
        disabled={!matches}
        onConfirm={async () => {
          const { complete } = await remove.mutateAsync({ confirmEmail: typed });
          setAccount(null);
          clearCsrfCookieClient();
          if (complete) {
            window.location.assign("/");
            return;
          }
          toast.warning("Your account is deleted, but some uploaded files are left", {
            description: "Write to privacy@arnabsamanta.in and we’ll remove them.",
            duration: Infinity,
            onDismiss: () => window.location.assign("/"),
            action: { label: "OK", onClick: () => window.location.assign("/") },
          });
          setOpen(false);
        }}
      >
        <div>
          <label htmlFor={id} className="text-sm">
            Type <strong className="font-medium">{user?.email}</strong> to confirm
          </label>
          <input
            id={id}
            type="email"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className="mt-1.5 h-9 w-full rounded-md border border-border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </ConfirmDialog>
    </section>
  );
}
