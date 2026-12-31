"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Calendar,
  CalendarClock,
  CircleHelp,
  FileText,
  Inbox,
  ListFilter,
  MessageCircleQuestion,
  Moon,
  PenLine,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "~/components/ui/dialog";
import { cn } from "~/lib/utils";
import { announceNavigation } from "../motion/NavProgress";
import { OrionBelt } from "./OrionBelt";
import { useWorkspace } from "./WorkspaceProvider";

type Command = {
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
};

export function CommandMenu() {
  const { commandOpen, setCommandOpen } = useWorkspace();
  return (
    <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
      <DialogContent
        showCloseButton={false}
        className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">
          Type to search your inbox, ask Orion, or jump to a page.
        </DialogDescription>
        <CommandList />
      </DialogContent>
    </Dialog>
  );
}

function CommandList() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { setCommandOpen, startDraft, askOrion, setAssistantOpen } = useWorkspace();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const commands = useMemo<Command[]>(() => {
    const text = query.trim();
    const go = (href: string) => () => {
      announceNavigation(href);
      router.push(href);
    };
    const isDark = resolvedTheme === "dark";
    const fixed: Command[] = [
      { id: "compose", label: "Compose email", hint: "C", icon: PenLine, run: () => startDraft() },
      {
        id: "assistant",
        label: "Open Orion",
        hint: "Ctrl J",
        icon: OrionBelt,
        run: () => setAssistantOpen(true),
      },
      { id: "today", label: "Go to Today", icon: Sun, run: go("/dashboard/today") },
      { id: "inbox", label: "Go to Inbox", icon: Inbox, run: go("/dashboard/inbox") },
      { id: "approvals", label: "Go to Approvals", icon: ShieldCheck, run: go("/approvals") },
      { id: "calendar", label: "Go to Calendar", icon: Calendar, run: go("/dashboard/calendar") },
      {
        id: "ask-mail",
        label: "Go to Ask your mail",
        icon: MessageCircleQuestion,
        run: go("/dashboard/ask"),
      },
      { id: "rules", label: "Go to Rules", icon: ListFilter, run: go("/dashboard/rules") },
      { id: "drafts", label: "Go to Drafts", icon: FileText, run: go("/dashboard/drafts") },
      {
        id: "scheduled",
        label: "Go to Scheduled",
        icon: CalendarClock,
        run: go("/dashboard/scheduled"),
      },
      { id: "sent", label: "Go to Sent", icon: Send, run: go("/dashboard/sent") },
      { id: "trash", label: "Go to Trash", icon: Trash2, run: go("/dashboard/trash") },
      { id: "settings", label: "Go to Settings", icon: Settings, run: go("/dashboard/settings") },
      { id: "help", label: "Go to Help", icon: CircleHelp, run: go("/dashboard/help") },
      {
        id: "theme",
        label: isDark ? "Use light theme" : "Use dark theme",
        icon: isDark ? Sun : Moon,
        run: () => setTheme(isDark ? "light" : "dark"),
      },
    ];
    if (!text) return fixed;
    return [
      ...fixed.filter((command) => command.label.toLowerCase().includes(text.toLowerCase())),
      {
        id: "search",
        label: `Search inbox for “${text}”`,
        icon: Search,
        run: go(`/dashboard/inbox?q=${encodeURIComponent(text)}`),
      },
      {
        id: "ask-mailbox",
        label: `Find the answer in your mail: “${text}”`,
        icon: MessageCircleQuestion,
        run: go(`/dashboard/ask?q=${encodeURIComponent(text)}`),
      },
      { id: "ask", label: `Ask Orion “${text}”`, icon: OrionBelt, run: () => askOrion(text) },
    ];
  }, [query, resolvedTheme, router, setTheme, startDraft, askOrion, setAssistantOpen]);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function run(command: Command | undefined) {
    if (!command) return;
    setCommandOpen(false);
    command.run();
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="command-list"
          aria-activedescendant={commands[active] ? `command-${commands[active].id}` : undefined}
          aria-label="Search your inbox or type a command"
          placeholder="Search your inbox or type a command"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActive((index) => (index + step + commands.length) % commands.length);
            } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              run(commands[active]);
            }
          }}
          className="h-13 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>
      <ul ref={listRef} id="command-list" role="listbox" className="max-h-80 overflow-y-auto p-2">
        {commands.map((command, index) => (
          <li
            key={command.id}
            id={`command-${command.id}`}
            role="option"
            aria-selected={index === active}
            onMouseMove={() => setActive(index)}
            onClick={() => run(command)}
            className={cn(
              "flex h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-sm",
              index === active && "bg-secondary",
            )}
          >
            <command.icon className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{command.label}</span>
            {command.hint && (
              <kbd className="font-sans text-xs text-muted-foreground">{command.hint}</kbd>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
