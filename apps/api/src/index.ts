import "./instrument";
import http from "node:http";
import { logger } from "@repo/logger";
import { app as expressApplication } from "./server";

import { env } from "./env";

// Starting up does not touch the database: hosts restart this process daily, and each query would
// wake a sleeping serverless database. Migrations check the connection on every deploy.
const server = http.createServer(expressApplication);
const PORT: number = env.PORT ? +env.PORT : 8000;
server.listen(PORT, () => {
  logger.info(`http server is running on PORT ${PORT}`);
});
