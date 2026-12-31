"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { type ComposeDraft, EMPTY_DRAFT } from "~/lib/mail";

export type OpenMail = { id: string; from: string; subject: string };

type WorkspaceValue = {
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  /** The page's own side pane: the mail list, or the calendar's mini month. */
  listOpen: boolean;
  setListOpen: (open: boolean) => void;
  /** Whether the current page has such a pane, so its button is only shown when it does something. */
  hasList: boolean;
  setHasList: (has: boolean) => void;
  /** A prompt waiting for the assistant panel to send it. */
  queuedPrompt: string | null;
  askOrion: (prompt: string) => void;
  clearQueuedPrompt: () => void;

  /** The email being read, so the assistant can act on it. */
  openMail: OpenMail | null;
  setOpenMail: (mail: OpenMail | null) => void;

  draft: ComposeDraft | null;
  composeOpen: boolean;
  startDraft: (draft?: ComposeDraft) => void;
  /** Whether an email is being written right now, readable from a callback made earlier. */
  hasDraft: () => boolean;
  updateDraft: (changes: Partial<ComposeDraft>) => void;
  minimizeCompose: () => void;
  discardDraft: () => void;

  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);
const ASSISTANT_KEY = "orion.assistant-open";

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [assistantOpen, setAssistantOpenState] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [listOpen, setListOpen] = useState(true);
  const [hasList, setHasList] = useState(false);
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);
  const [openMail, setOpenMail] = useState<OpenMail | null>(null);
  const [draft, setDraft] = useState<ComposeDraft | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    // Only bring the panel back where it sits beside the mail instead of covering it.
    if (window.innerWidth >= 1280 && localStorage.getItem(ASSISTANT_KEY) === "1") {
      setAssistantOpenState(true);
    }
  }, []);

  const setAssistantOpen = useCallback((open: boolean) => {
    setAssistantOpenState(open);
    localStorage.setItem(ASSISTANT_KEY, open ? "1" : "0");
  }, []);

  const askOrion = useCallback(
    (prompt: string) => {
      setQueuedPrompt(prompt);
      setAssistantOpen(true);
    },
    [setAssistantOpen],
  );
  const clearQueuedPrompt = useCallback(() => setQueuedPrompt(null), []);

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const hasDraft = useCallback(() => draftRef.current !== null, []);

  const startDraft = useCallback(
    (next?: ComposeDraft) => {
      setComposeOpen(true);
      if (draftRef.current && next) {
        toast.message("You already have an email in progress", {
          description: "Send or discard it before starting another.",
        });
        return;
      }
      setDraft((current) => current ?? next ?? EMPTY_DRAFT);
    },
    [],
  );
  const updateDraft = useCallback(
    (changes: Partial<ComposeDraft>) =>
      setDraft((current) => (current ? { ...current, ...changes } : current)),
    [],
  );
  const minimizeCompose = useCallback(() => setComposeOpen(false), []);
  const discardDraft = useCallback(() => {
    setDraft(null);
    setComposeOpen(false);
  }, []);

  const hasText = Boolean(
    draft && (draft.to || draft.subject || draft.body.trim() || draft.files?.length),
  );
  useEffect(() => {
    if (!hasText) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasText]);

  const value = useMemo(
    () => ({
      assistantOpen,
      setAssistantOpen,
      sidebarOpen,
      setSidebarOpen,
      listOpen,
      setListOpen,
      hasList,
      setHasList,
      queuedPrompt,
      askOrion,
      clearQueuedPrompt,
      openMail,
      setOpenMail,
      draft,
      composeOpen,
      startDraft,
      hasDraft,
      updateDraft,
      minimizeCompose,
      discardDraft,
      commandOpen,
      setCommandOpen,
    }),
    [
      assistantOpen,
      setAssistantOpen,
      sidebarOpen,
      listOpen,
      hasList,
      queuedPrompt,
      askOrion,
      clearQueuedPrompt,
      openMail,
      draft,
      composeOpen,
      startDraft,
      hasDraft,
      updateDraft,
      minimizeCompose,
      discardDraft,
      commandOpen,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return context;
}

/** Tell the title bar that this page has a side pane it can open and close. */
export function useListPane() {
  const { listOpen, setListOpen, setHasList } = useWorkspace();
  useEffect(() => {
    setHasList(true);
    return () => setHasList(false);
  }, [setHasList]);
  return { listOpen, setListOpen };
}

/** True when a key press belongs to a text field or an open dialog, not to a page shortcut. */
export function isTypingTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return Boolean(
    target?.closest("input, textarea, select, [contenteditable=true], [role=dialog]") ||
    document.querySelector("[role=dialog][data-state=open]"),
  );
}
