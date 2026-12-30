import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { pool } from "./pg";

export const db = drizzle(pool);
export * from "drizzle-orm";
export default db;
