import { useEffect } from "react";
import { useAuth } from "~/components/ui/orion/authProvider";
import { getAccount, switchAccount } from "~/lib/account";
import { trpc } from "~/trpc/client";

export function useAccounts() {
  const { isAuthenticated } = useAuth();
  const { data } = trpc.accounts.list.useQuery(undefined, { enabled: isAuthenticated });
  const chosen = getAccount();
  const accounts = data ?? [];
  const current = accounts.find((a) => (chosen ? a.id === chosen : a.primary));

  // Removed on another device, or left over from someone else using this browser.
  const gone = Boolean(data && chosen && !current);
  useEffect(() => {
    if (gone) switchAccount(null);
  }, [gone]);

  return { accounts, current };
}
