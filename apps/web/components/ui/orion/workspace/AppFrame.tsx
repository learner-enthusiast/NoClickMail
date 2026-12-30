"use client";

import { useEffect, useState } from "react";
import { Menu, PenLine } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "~/components/ui/button";
import { RealtimeSync } from "~/components/ui/orion/Realtimesync";
import { Chat } from "~/components/ui/orion/dashboard/Chat";
import { cn } from "~/lib/utils";
import { AppSidebar } from "./AppSidebar";
import { CommandMenu } from "./CommandMenu";
import { Compose } from "./Compose";
import { OrionBelt } from "./OrionBelt";
import { isTypingTarget, useWorkspace, WorkspaceProvider } from "./WorkspaceProvider";

export function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <RealtimeSync />
      <Frame>{children}</Frame>
    </WorkspaceProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { assistantOpen, setAssistantOpen, startDraft, commandOpen, setCommandOpen } =
    useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);

  // Mount the chat on first use, then keep it so closing the panel never stops an answer.
  const [assistantUsed, setAssistantUsed] = useState(false);
  useEffect(() => {
    if (assistantOpen) setAssistantUsed(true);
  }, [assistantOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
        if (key === "k") {
          event.preventDefault();
          setCommandOpen(!commandOpen);
        } else if (key === "j") {
          event.preventDefault();
          setAssistantOpen(!assistantOpen);
        }
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event)) return;
      if (key === "c") {
        event.preventDefault();
        startDraft();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [assistantOpen, commandOpen, setAssistantOpen, setCommandOpen, startDraft]);

  return (
    <div className="flex h-svh overflow-hidden bg-background">
      <aside className="hidden w-60 shrink-0 border-r border-border lg:block">
        <AppSidebar />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-sidebar px-2 lg:hidden">
          <Button variant="ghost" size="icon-lg" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <span className="flex-1 font-semibold">Orion</span>
          <Button variant="ghost" size="icon-lg" aria-label="Compose" onClick={() => startDraft()}>
            <PenLine className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Open Orion assistant"
            onClick={() => setAssistantOpen(true)}
          >
            <OrionBelt className="size-5" />
          </Button>
        </header>
        <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
      </div>

      {(assistantOpen || assistantUsed) && (
        <aside
          aria-label="Orion assistant"
          className={cn(
            "fixed inset-y-0 right-0 z-40 w-full border-l border-border bg-background shadow-2xl sm:w-[420px] xl:static xl:z-auto xl:w-[400px] xl:shrink-0 xl:shadow-none",
            !assistantOpen && "hidden",
          )}
        >
          <Chat />
        </aside>
      )}

      <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-2xl outline-none lg:hidden"
          >
            <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
            <AppSidebar onNavigate={() => setMenuOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <Compose />
      <CommandMenu />
    </div>
  );
}
