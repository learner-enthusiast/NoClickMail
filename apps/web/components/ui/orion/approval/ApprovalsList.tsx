"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Loader2, Mail, RotateCcw } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Hush } from "~/components/ui/orion/mascots";
import { Skeleton } from "~/components/ui/skeleton";
import { formatListDate } from "~/lib/mail";
import { cn } from "~/lib/utils";
import {
  corsairCompletedApprovals,
  corsairExpiredApprovals,
  corsairFailedApprovals,
  corsairPendingApprovals,
  corsairRejectedApprovals,
} from "~/hooks/corsair-approvals.ts";
import { useApprovalRetry } from "~/hooks/corsair-approvals.ts/use-approval-execution";
import { trpc } from "~/trpc/client";
import type { RouterOutputs } from "@repo/trpc/client";

const PAGE_SIZE = 20;

type ApprovalStatusTab = "pending" | "completed" | "rejected" | "expired" | "failed";

type ApprovalItem = RouterOutputs["corsairApprovals"]["listCompleted"]["items"][number];

const STATUS_TABS: { id: ApprovalStatusTab; label: string }[] = [
  { id: "pending", label: "Waiting for you" },
  { id: "completed", label: "Done" },
  { id: "rejected", label: "Rejected" },
  { id: "expired", label: "Expired" },
  { id: "failed", label: "Failed" },
];

const EMPTY_TEXT: Record<ApprovalStatusTab, string> = {
  pending: "Nothing is waiting for you.",
  completed: "Actions you approve will be listed here.",
  rejected: "You haven’t rejected anything.",
  expired: "Nothing has expired.",
  failed: "Nothing has failed.",
};

function useApprovalsForStatus(status: ApprovalStatusTab, page: number) {
  const input = { page, pageSize: PAGE_SIZE };
  const pending = corsairPendingApprovals(input, status === "pending");
  const completed = corsairCompletedApprovals(input, status === "completed");
  const rejected = corsairRejectedApprovals(input, status === "rejected");
  const expired = corsairExpiredApprovals(input, status === "expired");
  const failed = corsairFailedApprovals(input, status === "failed");

  return useMemo(() => {
    switch (status) {
      case "pending":
        return pending;
      case "completed":
        return completed;
      case "rejected":
        return rejected;
      case "expired":
        return expired;
      case "failed":
        return failed;
    }
  }, [status, pending, completed, rejected, expired, failed]);
}

function RetryButton({ approvalId }: { approvalId: string }) {
  const { runRetry, isRetrying } = useApprovalRetry(approvalId);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={isRetrying}
      // The hook already shows the error.
      onClick={() => void runRetry().catch(() => undefined)}
    >
      {isRetrying ? <Loader2 className="animate-spin" /> : <RotateCcw />}
      Retry
    </Button>
  );
}

function ApprovalRow({ approval, canRetry }: { approval: ApprovalItem; canRetry: boolean }) {
  const Icon = approval.service === "google_calendar" ? Calendar : Mail;
  return (
    <li className="relative flex gap-4 py-4 hover:bg-secondary/50 sm:px-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <Link
            href={`/approval/${approval.id}`}
            // Stretch over the row so all of it is clickable.
            className="truncate text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {approval.title}
          </Link>
          <time className="shrink-0 text-xs text-muted-foreground">
            {formatListDate(approval.updatedAt)}
          </time>
        </div>
        <p className="line-clamp-2 text-sm text-muted-foreground">{approval.description}</p>
        {approval.riskLevel === "high" && (
          <p className="mt-1 text-sm text-destructive">High risk, check it carefully</p>
        )}
        {approval.error && (
          <p className="mt-1 line-clamp-2 text-sm text-destructive">{approval.error}</p>
        )}
        {canRetry && (
          <div className="relative z-10 mt-3 w-fit">
            <RetryButton approvalId={approval.id} />
          </div>
        )}
      </div>
    </li>
  );
}

export function ApprovalsList() {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState<ApprovalStatusTab>("pending");
  const [page, setPage] = useState(1);

  const { data, isError, error } = useApprovalsForStatus(status, page);

  useEffect(() => {
    void utils.corsairApprovals.listPending.invalidate();
    void utils.corsairApprovals.listCompleted.invalidate();
    void utils.corsairApprovals.listRejected.invalidate();
    void utils.corsairApprovals.listExpired.invalidate();
    void utils.corsairApprovals.listFailed.invalidate();
  }, [utils]);

  function selectStatus(next: ApprovalStatusTab) {
    setStatus(next);
    setPage(1);
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
        <h1 className="text-xl font-semibold tracking-tight">Approvals</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Orion asks here before it sends an email or changes your calendar.
        </p>

        <div
          role="group"
          aria-label="Filter approvals"
          className="mt-5 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
        >
          {STATUS_TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={status === id}
              onClick={() => selectStatus(id)}
              className={cn(
                "h-9 shrink-0 cursor-pointer border-b-2 px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                status === id
                  ? "border-primary font-medium"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {isError ? (
          <p role="alert" className="py-6 text-sm text-destructive">
            Approvals didn’t load. {error?.message}
          </p>
        ) : !data ? (
          <div aria-label="Loading approvals" className="space-y-3 py-4">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-14 text-center text-sm text-muted-foreground">
            <Hush approved={status === "completed"} className="w-28" />
            {EMPTY_TEXT[status]}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {data.items.map((approval) => (
              <ApprovalRow key={approval.id} approval={approval} canRetry={status === "failed"} />
            ))}
          </ul>
        )}

        {data && data.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-4">
            <p className="text-sm text-muted-foreground">
              Page {data.pagination.page} of {data.pagination.totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!data.pagination.hasPreviousPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!data.pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
