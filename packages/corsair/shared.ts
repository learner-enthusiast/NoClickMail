import { createCorsairDatabase } from "corsair/db";
import { pool } from "@repo/database/pg";

export { pool };
export const corsairDatabase = createCorsairDatabase(pool);
