import "./instrument";
import http from "node:http";
import { logger } from "@repo/logger";
import { laterService } from "@repo/trpc/server";
import { app as expressApplication } from "./server";
import { sseHub } from "./sse/hub";

import { env } from "./env";

const server = http.createServer(expressApplication);
const PORT: number = env.PORT ? +env.PORT : 8000;
server.listen(PORT, () => {
  logger.info(`http server is running on PORT ${PORT}`);
  // The only query made at start-up: it finds out when the next scheduled email is due.
  void laterService.start((userId, account) =>
    sseHub.notify(userId, { type: "later.changed", account }),
  );
});
