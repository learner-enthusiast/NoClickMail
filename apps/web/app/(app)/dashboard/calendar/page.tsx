"use client";

import dynamic from "next/dynamic";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import Loading from "../loading";

// The calendar library is large, so only this page downloads it.
const CalendarView = dynamic(() => import("~/components/ui/orion/calendar/CalendarView"), {
  ssr: false,
  loading: () => <Loading />,
});

export default function CalendarPage() {
  return (
    <RequireConnection require="googlecalendar">
      <CalendarView />
    </RequireConnection>
  );
}
