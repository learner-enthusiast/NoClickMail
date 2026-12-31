import Image from "next/image";
import Link from "next/link";
import {
  Calendar,
  CalendarClock,
  Inbox,
  MessageCircle,
  DraftingCompass,
  Trash,
  Sparkles,
  Sun,
  ListFilter,
  MessageCircleQuestion,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

const FEATURES = [
  {
    icon: Sun,
    title: "Today",
    description:
      "A short brief of your day: what's due, who is waiting for you, follow-ups to send and your meetings.",
    href: "/dashboard/today",
  },
  {
    icon: MessageCircleQuestion,
    title: "Ask your mail",
    description:
      "Ask a question in plain words. Orion searches your whole mailbox and links to the emails it used.",
    href: "/dashboard/ask",
  },
  {
    icon: ListFilter,
    title: "Rules",
    description:
      "Describe what should happen to certain emails, check the preview, then turn it on. Rules never send or delete.",
    href: "/dashboard/rules",
  },
  {
    icon: Inbox,
    title: "Inbox",
    description:
      "Sorted into Needs reply, Waiting on them, FYI and Noise, with a reason for each. Open one to edit the reply Orion prepared. Search with / and move between emails with J and K.",
    href: "/dashboard/inbox",
  },
  {
    icon: MessageCircle,
    title: "Sent",
    description:
      "Review messages you've already sent. Useful when you need context before replying or drafting with Orion.",
    href: "/dashboard/sent",
  },
  {
    icon: DraftingCompass,
    title: "Drafts",
    description: "See drafts saved in Gmail, and open them there to keep writing.",
    href: "/dashboard/drafts",
  },
  {
    icon: CalendarClock,
    title: "Scheduled",
    description:
      "Emails set to go out later and emails you snoozed. Use the arrow beside Send to pick a time, or press H on an email to snooze it.",
    href: "/dashboard/scheduled",
  },
  {
    icon: Trash,
    title: "Trash",
    description:
      "Browse messages you've deleted from Inbox. Orion keeps these in sync with your Gmail account.",
    href: "/dashboard/trash",
  },
  {
    icon: Calendar,
    title: "Calendar",
    description:
      "Drag events to move them, or drag across empty time to add one. Press M, W, D or A to change view, N for a new event. Open an event to join, answer or prepare for it.",
    href: "/dashboard/calendar",
  },
  {
    icon: Sparkles,
    title: "Orion Intelligence",
    description:
      "The assistant panel helps you summarize threads, draft replies, and rewrite text. Type @ to mention someone from your sent-mail contacts, or use the calendar button to create an invite.",
    href: "/dashboard/inbox",
  },
] as const;

const STEPS = [
  {
    step: "1",
    title: "Sign in",
    body: "Use your Google account to sign in. Orion uses secure cookie-based sessions.",
  },
  {
    step: "2",
    title: "Connect Gmail & Calendar",
    body: "Open Settings and connect Gmail and Google Calendar. Both are required for mail and scheduling features.",
  },
  {
    step: "3",
    title: "Work from the dashboard",
    body: "Use the sidebar to switch between Inbox, Calendar, Drafts, Sent, and Trash. Press Ctrl J to open Orion beside any page.",
  },
  {
    step: "4",
    title: "Let Orion help",
    body: "Ask Orion to summarize an email, draft a reply, or rewrite text. Nothing is sent automatically — you stay in control of what goes out.",
  },
] as const;

const FAQ = [
  {
    q: "Which emails does the AI read?",
    a: "While Orion is open, it reads new inbox mail and mail you recently sent, to sort it and write drafts. It keeps the category, the reason and the draft, not a copy of the email.",
  },
  {
    q: "When do rules and sorting run?",
    a: "When you open Orion, and when new mail arrives while it's open. Nothing runs while it's closed.",
  },
  {
    q: "How long can I undo sending?",
    a: "Nine seconds, from the message at the bottom of the screen. Orion holds every email that long before it goes out.",
  },
  {
    q: "How do I share times I'm free?",
    a: "In a new email, use the calendar button to add free times as text. For a link people can book from, set up a booking page in Settings.",
  },
  {
    q: "Can I add another Google account?",
    a: "Yes. Click your name at the bottom of the sidebar and choose Add a Google account. You can add four.",
  },
  {
    q: "How do I leave?",
    a: "Settings has Disconnect beside Gmail and Calendar, and Delete account at the bottom.",
  },
  {
    q: "Can I hide the panels?",
    a: "Yes. Use the buttons in the top bar, or Ctrl B for the sidebar, Ctrl \\ for the list and Ctrl J for Orion. Drag a divider to resize.",
  },
  {
    q: "Why don't I see any emails?",
    a: "Make sure Gmail is connected in Settings. If you just connected, give sync a moment — new mail also arrives via live updates in the background.",
  },
  {
    q: "Why is the calendar empty?",
    a: "Connect Google Calendar in Settings. Events load for the day, week, or month you're viewing.",
  },
  {
    q: "How do mentions work in chat?",
    a: "Type @ in the Orion chat box to search contacts from your sent mail. Pick someone to insert their email into your prompt.",
  },
  {
    q: "Do changes sync automatically?",
    a: "Yes. When Gmail or Calendar changes, Orion refreshes your inbox and calendar views in the background.",
  },
] as const;

export default function HelpPage() {
  return (
    <div className="mx-auto overflow-y-auto h-full max-w-4xl space-y-10 px-4 py-10 md:px-6">
      {/* Hero */}
      <section className="flex flex-col items-center gap-4 text-center">
        <Image src="/orion.png" alt="Orion" width={56} height={56} className="size-14" />
        <div>
          <h1 className="text-headline-sm font-bold text-foreground">Help &amp; Guide</h1>
          <p className="mt-2 max-w-2xl text-body-md text-muted-foreground">
            Orion is your AI executive assistant for email and calendar — built for professionals
            who want clarity without inbox noise
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/today">
            Go to Today
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </section>

      {/* What it does */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-foreground">What Orion does</h2>
        <p className="text-body-md text-muted-foreground leading-relaxed">
          Orion connects to your Gmail and Google Calendar, keeps them in sync, and gives you an AI
          assistant that can summarize mail, draft responses, rewrite text, and schedule meetings —
          all from one dashboard. Mail lands in your Inbox, calendar events appear in multiple
          views, and Orion Intelligence works beside you on every dashboard page.
        </p>
      </section>

      {/* Getting started */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-foreground">Getting started</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {STEPS.map(({ step, title, body }) => (
            <Card key={step}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-3 text-base">
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {step}
                  </span>
                  {title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="border-dashed">
          <CardContent className="flex items-start gap-3 pt-6">
            <RefreshCw className="mt-0.5 size-5 shrink-0 text-primary" />
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Connections:</span> open Settings to
              connect Gmail and Google Calendar or check their status.
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Features */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-foreground">What you can do</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, description, href }) => (
            <Card key={title}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="size-5 text-primary" />
                  {title}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                <Button variant="link" className="h-auto p-0" asChild>
                  <Link href={href}>Open {title}</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-foreground">Common questions</h2>
        <div className="space-y-3">
          {FAQ.map(({ q, a }) => (
            <Card key={q}>
              <CardContent className="pt-6">
                <p className="font-medium text-foreground">{q}</p>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{a}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Footer CTA */}
      <section className="rounded-xl border border-border bg-secondary/30 px-6 py-8 text-center">
        <p className="text-lg font-semibold text-foreground">Need more help?</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Start in your Inbox and press Ctrl J — it can walk you through summarizing, drafting, and
          scheduling.
        </p>
        <Button className="mt-4" variant="outline" asChild>
          <Link href="/dashboard/today">Back to dashboard</Link>
        </Button>
      </section>
    </div>
  );
}
