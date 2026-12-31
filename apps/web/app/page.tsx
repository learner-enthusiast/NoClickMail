import type { Metadata } from "next";
import { Landing } from "~/components/ui/orion/LandingPage/Landing";

export const metadata: Metadata = {
  title: "Orion, the AI assistant for Gmail and Google Calendar",
  description:
    "Orion sorts your inbox, drafts replies in your style, tracks follow-ups and prepares you for meetings. Nothing is sent until you approve it.",
};

export default function Home() {
  return <Landing />;
}
