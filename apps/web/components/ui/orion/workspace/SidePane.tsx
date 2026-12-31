"use client";

import { useEffect, useRef } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { ResizablePanel } from "~/components/ui/resizable";

type PanelProps = React.ComponentProps<typeof ResizablePanel>;

/**
 * A pane that opens and closes from a button, or by dragging its edge shut. The panel library
 * remembers its width, so opening it again brings back the size you chose.
 */
export function SidePane({
  open,
  onOpenChange,
  children,
  ...props
}: Omit<PanelProps, "collapsible" | "collapsedSize" | "onCollapse" | "onExpand"> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const panelRef = useRef<ImperativePanelHandle>(null);
  const previous = useRef(open);

  useEffect(() => {
    // On arrival the remembered layout wins, and reports itself through onOpenChange.
    if (previous.current === open) return;
    previous.current = open;
    const panel = panelRef.current;
    if (!panel || panel.isExpanded() === open) return;
    if (open) panel.expand();
    else panel.collapse();
  }, [open]);

  return (
    <ResizablePanel
      ref={panelRef}
      collapsible
      collapsedSize={0}
      onCollapse={() => onOpenChange(false)}
      onExpand={() => onOpenChange(true)}
      {...props}
    >
      {children}
    </ResizablePanel>
  );
}
