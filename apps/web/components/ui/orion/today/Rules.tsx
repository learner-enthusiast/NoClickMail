"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { RouterOutputs } from "@repo/trpc/client";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { collapseRow } from "~/lib/gsap";
import { formatListDate, parseAddress } from "~/lib/mail";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { Entrance } from "../motion/Entrance";
import { OrionBelt } from "../workspace/OrionBelt";

type Plan = RouterOutputs["assistant"]["planRule"];
type Rule = RouterOutputs["assistant"]["rules"][number];

const EXAMPLES = [
  "Archive newsletters I haven’t opened in a month",
  "Star anything with an invoice attached",
  "Label shipping updates as Deliveries",
];

function actionText({ action, labelName }: Pick<Plan, "action" | "labelName">) {
  return {
    archive: "Archive",
    mark_read: "Mark as read",
    star: "Star",
    label: `Label as “${labelName}”`,
  }[action];
}

const countText = (plan: Plan) =>
  `${plan.matchCount}${plan.more ? "+" : ""} email${plan.matchCount === 1 ? "" : "s"}`;

export function Rules() {
  const utils = trpc.useUtils();
  const rules = trpc.assistant.rules.useQuery();
  const plan = trpc.assistant.planRule.useMutation();
  const save = trpc.assistant.saveRule.useMutation();
  const toggle = trpc.assistant.toggleRule.useMutation();
  const remove = trpc.assistant.deleteRule.useMutation();
  const [text, setText] = useState("");

  function preview(description: string) {
    setText(description);
    save.reset();
    if (description.trim().length >= 3) plan.mutate({ description: description.trim() });
  }

  async function turnOn(preview: Plan) {
    try {
      const { description, query, action, labelName } = preview;
      const rule = await save.mutateAsync({ description, query, action, labelName });
      if (rule.lastError)
        toast.error("The rule is saved but didn’t run", { description: rule.lastError });
      else
        toast.success(
          `Rule is on. ${rule.affectedCount} email${rule.affectedCount === 1 ? "" : "s"} changed.`,
        );
      plan.reset();
      setText("");
      void utils.assistant.rules.invalidate();
      void utils.gmail.invalidate();
    } catch {
      // Shown beside the button.
    }
  }

  async function setEnabled(rule: Rule, enabled: boolean) {
    const patch = (value: boolean) =>
      utils.assistant.rules.setData(undefined, (all) =>
        all?.map((item) => (item.id === rule.id ? { ...item, enabled: value } : item)),
      );
    patch(enabled);
    try {
      await toggle.mutateAsync({ id: rule.id, enabled });
    } catch {
      patch(!enabled);
      toast.error("Couldn’t change the rule");
    }
  }

  async function deleteRule(rule: Rule) {
    try {
      await remove.mutateAsync({ id: rule.id });
      await collapseRow(rule.id);
      utils.assistant.rules.setData(undefined, (all) => all?.filter((item) => item.id !== rule.id));
      toast.success("Rule deleted. Emails it changed stay as they are.");
    } catch {
      toast.error("Couldn’t delete the rule");
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Rules</h1>
        <p className="mt-2 max-w-[60ch] text-muted-foreground">
          Say what should happen to your inbox. You’ll see which emails match before anything
          changes. Rules can archive, mark as read, star or label. They never delete or send.
        </p>

        <form
          className="mt-6 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            preview(text);
          }}
        >
          <input
            aria-label="Describe the rule"
            placeholder="Archive newsletters I haven’t opened in a month"
            maxLength={300}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-md border border-border bg-card px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" size="lg" disabled={plan.isPending || text.trim().length < 3}>
            {plan.isPending && <Loader2 className="animate-spin" />}
            {plan.isPending ? "Checking" : "Preview"}
          </Button>
        </form>
        {plan.isError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {plan.error.message}
          </p>
        )}

        {plan.data && (
          <Entrance className="mt-6 rounded-lg border border-ai-accent/25 bg-card p-5">
            <p className="flex items-center gap-2 font-medium">
              <OrionBelt />
              {actionText(plan.data)}: {countText(plan.data)} in your inbox now
            </p>
            <p className="mt-1 text-sm break-words text-muted-foreground">
              Gmail search: {plan.data.query}
            </p>
            {plan.data.samples.length > 0 ? (
              <ul className="mt-4 divide-y divide-border border-y border-border text-sm">
                {plan.data.samples.map((mail) => (
                  <li key={mail.id} className="flex items-baseline gap-3 py-2">
                    <span className="w-32 shrink-0 truncate text-muted-foreground">
                      {parseAddress(mail.from).name}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {mail.subject || "(no subject)"}
                    </span>
                    <time className="shrink-0 text-xs text-muted-foreground">
                      {formatListDate(mail.date)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm">Nothing matches yet. The rule will apply to new mail.</p>
            )}
            {save.isError && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {save.error.message}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <Button size="sm" disabled={save.isPending} onClick={() => void turnOn(plan.data!)}>
                {save.isPending && <Loader2 className="animate-spin" />}
                {save.isPending ? "Turning on" : "Turn on rule"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => plan.reset()}
              >
                Cancel
              </Button>
            </div>
          </Entrance>
        )}

        <section className="mt-12">
          <h2 className="font-semibold">Your rules</h2>
          {rules.isPending ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : rules.isError ? (
            <p className="mt-3 text-sm text-destructive">
              Your rules didn’t load.{" "}
              <button
                type="button"
                className="cursor-pointer underline"
                onClick={() => void rules.refetch()}
              >
                Try again
              </button>
            </p>
          ) : rules.data.length === 0 ? (
            <div className="mt-3 flex flex-col items-start gap-2">
              <p className="mb-1 text-sm text-muted-foreground">None yet. Try one of these:</p>
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => preview(example)}
                  className="cursor-pointer rounded-md border border-border bg-card px-4 py-2.5 text-left text-sm transition-colors outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {example}
                </button>
              ))}
            </div>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {rules.data.map((rule) => (
                  <li
                    key={rule.id}
                    data-mail-id={rule.id}
                    className="flex items-center gap-4 py-3.5"
                  >
                    <Switch
                      label={rule.description}
                      checked={rule.enabled}
                      onChange={(enabled) => void setEnabled(rule, enabled)}
                    />
                    <div className={cn("min-w-0 flex-1", !rule.enabled && "opacity-60")}>
                      <p className="text-sm font-medium">{rule.description}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {rule.lastError ? (
                          <span className="text-destructive">{rule.lastError}</span>
                        ) : (
                          `${actionText(rule)}, ${rule.affectedCount} so far`
                        )}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete rule: ${rule.description}`}
                      title="Delete rule"
                      onClick={() => void deleteRule(rule)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-muted-foreground">
                Rules run when you open Orion and when new mail arrives while it’s open.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        checked ? "bg-primary" : "bg-muted-foreground/35",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform duration-200",
          checked && "translate-x-4",
        )}
      />
    </button>
  );
}
