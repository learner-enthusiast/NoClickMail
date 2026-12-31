"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatSize, type MailAttachment, saveFile } from "~/lib/mail";
import { trpc } from "~/trpc/client";

export function Attachments({
  messageId,
  files,
}: {
  messageId: string | null;
  files: MailAttachment[];
}) {
  const { client } = trpc.useUtils();
  const [loading, setLoading] = useState<string[]>([]);
  if (files.length === 0) return null;

  async function download(file: MailAttachment) {
    if (!messageId) return;
    setLoading((all) => [...all, file.partId]);
    try {
      saveFile(await client.gmail.attachment.query({ messageId, partId: file.partId }));
    } catch (err) {
      toast.error(`“${file.filename}” didn’t download`, {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading((all) => all.filter((id) => id !== file.partId));
    }
  }

  return (
    <ul aria-label="Attachments" className="mt-5 flex flex-wrap gap-2">
      {files.map((file) => {
        const busy = loading.includes(file.partId);
        return (
          <li key={file.partId} className="max-w-full">
            <button
              type="button"
              disabled={busy || !messageId}
              title={messageId ? `Download ${file.filename}` : file.filename}
              onClick={() => void download(file)}
              className="flex h-10 max-w-full items-center gap-2.5 rounded-md border border-border px-3 text-sm transition-colors outline-none enabled:cursor-pointer enabled:hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring"
            >
              {busy ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
              ) : (
                <Download className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="min-w-0 truncate">{file.filename}</span>
              <span className="shrink-0 text-muted-foreground">{formatSize(file.size)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
