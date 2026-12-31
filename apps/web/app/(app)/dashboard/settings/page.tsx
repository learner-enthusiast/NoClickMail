"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Calendar,
  Check,
  Facebook,
  Instagram,
  type LucideIcon,
  Mail,
  Twitter,
  Youtube,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import { toast } from "sonner";
import {
  ConfirmDialog,
  DeleteAccount,
  GoogleAccounts,
} from "~/components/ui/orion/settings/AccountSettings";
import { BookingSettings } from "~/components/ui/orion/settings/BookingSettings";
import { useAuth } from "~/components/ui/orion/authProvider";
import { connectionStatus } from "~/hooks/connections";
import { type ConnectionProvider, connectProvider } from "~/lib/connect";
import { trpc } from "~/trpc/client";

/** What disconnecting each one stops and deletes. */
const DISCONNECT = {
  gmail:
    "Orion forgets how it sorted your mail and pauses your rules. Snoozed emails return to your inbox, and unsent ones stay in Drafts. Your mail isn’t touched.",
  googlecalendar:
    "Your calendar, meeting notes and booking page stop working here. Your events aren’t touched.",
};
type Disconnectable = keyof typeof DISCONNECT;
const canDisconnect = (id: ConnectionProvider): id is Disconnectable => id in DISCONNECT;

const CONNECTIONS: {
  id: ConnectionProvider;
  label: string;
  description: string;
  icon: LucideIcon;
  unavailable?: boolean;
}[] = [
  { id: "gmail", label: "Gmail", description: "Read, send and organize your email", icon: Mail },
  {
    id: "googlecalendar",
    label: "Google Calendar",
    description: "See and schedule events",
    icon: Calendar,
  },
  { id: "facebook", label: "Facebook", description: "Pages you manage", icon: Facebook },
  { id: "instagram", label: "Instagram", description: "Business accounts", icon: Instagram },
  // The installed Corsair plugins for these two have no OAuth settings, so connecting fails.
  { id: "youtube", label: "YouTube", description: "Your channel", icon: Youtube, unavailable: true },
  { id: "twitter", label: "X", description: "Your posts", icon: Twitter, unavailable: true },
];

const THEMES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "Match device" },
];

export default function SettingsPage() {
  const connectError = useSearchParams().get("error");
  const { user, logout, isLoggingOut } = useAuth();
  const { data, isPending, isError, refetch } = connectionStatus();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const utils = trpc.useUtils();
  const disconnect = trpc.accounts.disconnect.useMutation();
  const [leaving, setLeaving] = useState<Disconnectable | null>(null);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-10 px-4 py-8 lg:px-8">
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>

        <GoogleAccounts />

        <section>
          <h2 className="font-medium">Connections</h2>
          {connectError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              The account didn’t connect: {connectError}
            </p>
          )}
          {isError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              Connection status didn’t load.{" "}
              <button type="button" className="cursor-pointer underline" onClick={() => void refetch()}>
                Try again
              </button>
            </p>
          )}
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {CONNECTIONS.map(({ id, label, description, icon: Icon, unavailable }) => (
              <li key={id} className="flex min-h-16 items-center gap-4 py-3">
                <Icon className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{label}</p>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
                {data?.[id] ? (
                  <>
                    <span className="flex items-center gap-1.5 text-sm text-chart-5">
                      <Check className="size-4" />
                      <span className="max-sm:sr-only">Connected</span>
                    </span>
                    {canDisconnect(id) && (
                      <Button variant="ghost" size="sm" onClick={() => setLeaving(id)}>
                        Disconnect
                      </Button>
                    )}
                  </>
                ) : unavailable ? (
                  <span className="text-sm text-muted-foreground">Not available yet</span>
                ) : isPending ? (
                  <span className="text-sm text-muted-foreground">Checking</span>
                ) : isError ? null : (
                  <Button variant="outline" size="sm" onClick={() => connectProvider(id)}>
                    Connect
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <ConfirmDialog
            open={leaving !== null}
            onOpenChange={(open) => !open && setLeaving(null)}
            title={`Disconnect ${leaving === "gmail" ? "Gmail" : "Google Calendar"}?`}
            description={leaving ? DISCONNECT[leaving] : ""}
            action="Disconnect"
            onConfirm={async () => {
              if (!leaving) return;
              await disconnect.mutateAsync({ plugin: leaving });
              setLeaving(null);
              toast.success("Disconnected");
              await utils.invalidate();
            }}
          />
        </section>

        {data?.googlecalendar && <BookingSettings />}

        <section>
          <h2 className="font-medium">Appearance</h2>
          <div role="group" aria-label="Theme" className="mt-3 flex flex-wrap gap-2">
            {THEMES.map(({ id, label }) => (
              <Button
                key={id}
                variant={mounted && theme === id ? "default" : "outline"}
                size="sm"
                aria-pressed={mounted && theme === id}
                onClick={() => setTheme(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-medium">Signed in as</h2>
          <div className="mt-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm">{user?.fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
            </div>
            <Button variant="outline" size="sm" disabled={isLoggingOut} onClick={() => void logout()}>
              {isLoggingOut ? "Logging out" : "Log out"}
            </Button>
          </div>
        </section>

        <DeleteAccount />
      </div>
    </div>
  );
}
