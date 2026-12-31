"use client";

import { useEffect, useState } from "react";
import { Menu, PenLine } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "~/components/ui/button";
import { RealtimeSync } from "~/components/ui/orion/Realtimesync";
import { Chat } from "~/components/ui/orion/dashboard/Chat";
import { cn } from "~/lib/utils";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "~/components/ui/resizable";
import { PageTransition } from "../motion/PageTransition";
import { AppSidebar } from "./AppSidebar";
import { AssistantSyncProvider } from "./AssistantSync";
import { CommandMenu } from "./CommandMenu";
import { Compose } from "./Compose";
import { OrionBelt } from "./OrionBelt";
import { SidePane } from "./SidePane";
import { TitleBar } from "./TitleBar";
import { isTypingTarget, useWorkspace, WorkspaceProvider } from "./WorkspaceProvider";

export function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <RealtimeSync />
      <AssistantSyncProvider>
        <Frame>{children}</Frame>
      </AssistantSyncProvider>
    </WorkspaceProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const {
    assistantOpen,
    setAssistantOpen,
    sidebarOpen,
    setSidebarOpen,
    listOpen,
    setListOpen,
    hasList,
    startDraft,
    commandOpen,
    setCommandOpen,
  } = useWorkspace();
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
        } else if (key === "b") {
          event.preventDefault();
          setSidebarOpen(!sidebarOpen);
        } else if (key === "\\" && hasList) {
          event.preventDefault();
          setListOpen(!listOpen);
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
  }, [
    assistantOpen,
    commandOpen,
    hasList,
    listOpen,
    setAssistantOpen,
    setCommandOpen,
    setListOpen,
    setSidebarOpen,
    sidebarOpen,
    startDraft,
  ]);

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background">
      <TitleBar />
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-sidebar px-2 lg:hidden">
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Open menu"
          onClick={() => setMenuOpen(true)}
        >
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

      {/* On small screens the sidebar is a drawer and the assistant covers the page instead. */}
      <ResizablePanelGroup
        direction="horizontal"
        autoSaveId="orion.frame"
        className="min-h-0 flex-1"
      >
        <SidePane
          id="sidebar"
          order={1}
          defaultSize={16}
          minSize={12}
          maxSize={26}
          open={sidebarOpen}
          onOpenChange={setSidebarOpen}
          className="max-lg:hidden"
        >
          <aside inert={!sidebarOpen} className="h-full min-w-40">
            <AppSidebar />
          </aside>
        </SidePane>
        <ResizableHandle className="max-lg:hidden" />

        <ResizablePanel id="main" order={2} minSize={35} className="min-w-0">
          <main className="h-full overflow-hidden">
            <PageTransition>{children}</PageTransition>
          </main>
        </ResizablePanel>

        <ResizableHandle className="max-xl:hidden" />
        <SidePane
          id="assistant"
          order={3}
          defaultSize={0}
          minSize={20}
          maxSize={45}
          open={assistantOpen}
          // Below this width it covers the page, so a remembered layout must not open it.
          onOpenChange={(open) => window.innerWidth >= 1280 && setAssistantOpen(open)}
          className={cn(
            "max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:w-full max-xl:border-l max-xl:border-border max-xl:bg-background max-xl:shadow-2xl sm:max-xl:w-[420px]",
            !assistantOpen && "max-xl:hidden",
          )}
        >
          <aside aria-label="Orion assistant" inert={!assistantOpen} className="h-full min-w-72">
            {(assistantOpen || assistantUsed) && <Chat />}
          </aside>
        </SidePane>
      </ResizablePanelGroup>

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
