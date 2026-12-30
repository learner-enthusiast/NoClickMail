"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type MailDetail, prepareEmailHtml } from "~/lib/mail";

export function MailBody({ message }: { message: MailDetail }) {
  if (message.bodyHtml) return <HtmlBody html={message.bodyHtml} />;
  return (
    <p className="max-w-[75ch] text-[15px] leading-relaxed break-words whitespace-pre-wrap">
      {message.bodyText ?? message.snippet}
    </p>
  );
}

function HtmlBody({ html }: { html: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);
  const srcDoc = useMemo(() => prepareEmailHtml(html), [html]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let observer: ResizeObserver | undefined;

    function track() {
      observer?.disconnect();
      const body = frame?.contentDocument?.body;
      if (!body) return;
      // Grow with the email (images load late) so the page scrolls, not the frame.
      // Measure the body: the document element never reports less than the frame's own height.
      const measure = () => setHeight(Math.max(40, Math.ceil(body.scrollHeight) + 16));
      observer = new ResizeObserver(measure);
      observer.observe(body);
      measure();
    }

    frame.addEventListener("load", track);
    track();
    return () => {
      frame.removeEventListener("load", track);
      observer?.disconnect();
    };
  }, [srcDoc]);

  // Emails assume a white page, so they keep one in dark mode too.
  return (
    <div className="overflow-hidden rounded-md bg-white p-4 dark:border dark:border-border">
      <iframe
        ref={frameRef}
        title="Email content"
        // Same-origin only so its height can be read. Scripts stay blocked.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={srcDoc}
        style={{ height }}
        className="block w-full"
      />
    </div>
  );
}
