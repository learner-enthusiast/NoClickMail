import { router } from "./trpc";

import { healthRouter } from "./routes/health/route";
import { accountsRouter, bookingRouter, laterRouter } from "./routes/accounts/route";
import { assistantRouter } from "./routes/assistant/route";
import { authRouter } from "./routes/auth/route";
import { connectionsRouter } from "./routes/connections/route";
import { gmailRouter } from "./routes/gmail/route";
import { calendarRouter } from "./routes/calendar/route";
import { agentsRouter } from "./routes/agent/route";
import { corsairApprovalsRouter } from "./routes/corsair-approvals/route";

export const serverRouter = router({
  health: healthRouter,
  accounts: accountsRouter,
  assistant: assistantRouter,
  booking: bookingRouter,
  later: laterRouter,
  auth: authRouter,
  connections: connectionsRouter,
  gmail: gmailRouter,
  calendar: calendarRouter,
  agent: agentsRouter,
  corsairApprovals: corsairApprovalsRouter,
});

export { accountService, laterService } from "./services";
export { createContext } from "./context";
export type ServerRouter = typeof serverRouter;
