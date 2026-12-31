"use client";

import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  SquareSplitHorizontal,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { useAssistantSync } from "./AssistantSync";
import { OrionBelt } from "./OrionBelt";
import { useWorkspace } from "./WorkspaceProvider";

function PaneButton({
  label,
  shortcut,
  open,
  onClick,
  children,
}: {
  label: string;
  shortcut: string;
  open: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`${open ? "Hide" : "Show"} ${label}`}
      aria-pressed={open}
      title={`${open ? "Hide" : "Show"} ${label} (${shortcut})`}
      onClick={onClick}
      className={cn(!open && "text-muted-foreground")}
    >
      {children}
    </Button>
  );
}

/** The strip along the top: what is open on each side, and one place to search from. */
export function TitleBar() {
  const {
    sidebarOpen,
    setSidebarOpen,
    listOpen,
    setListOpen,
    hasList,
    assistantOpen,
    setAssistantOpen,
    setCommandOpen,
  } = useWorkspace();
  const { sorting, remaining } = useAssistantSync();

  return (
    <div className="hidden h-11 shrink-0 grid-cols-[1fr_minmax(0,28rem)_1fr] items-center gap-3 border-b border-border px-2 lg:grid">
      <div className="flex items-center gap-1">
        <PaneButton
          label="sidebar"
          shortcut="Ctrl B"
          open={sidebarOpen}
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          {sidebarOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
        </PaneButton>
        {hasList && (
          <PaneButton
            label="list"
            shortcut="Ctrl \"
            open={listOpen}
            onClick={() => setListOpen(!listOpen)}
          >
            <SquareSplitHorizontal />
          </PaneButton>
        )}
      </div>

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="flex h-7 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-2.5 text-sm text-muted-foreground transition-colors outline-none hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search className="size-3.5" />
        <span className="flex-1 truncate text-left">Search, ask or jump to</span>
        <kbd className="font-sans text-xs">Ctrl K</kbd>
      </button>

      <div className="flex items-center justify-end gap-1">
        <span role="status" className="mr-1 flex items-center gap-2 text-xs text-muted-foreground">
          {sorting && (
            <>
              <OrionBelt busy className="size-3.5" />
              {remaining > 0 ? `Sorting, ${remaining} to go` : "Checking mail"}
            </>
          )}
        </span>
        <PaneButton
          label="Orion"
          shortcut="Ctrl J"
          open={assistantOpen}
          onClick={() => setAssistantOpen(!assistantOpen)}
        >
          {assistantOpen ? <PanelRightClose /> : <PanelRightOpen />}
        </PaneButton>
      </div>
    </div>
  );
}
