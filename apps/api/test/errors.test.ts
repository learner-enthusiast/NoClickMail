import "./env";
import assert from "node:assert/strict";
import { test } from "node:test";

test("people see what went wrong, but not the details of a crash", async () => {
  const { publicProcedure, router, tRPCContext } = await import(
    "../../../packages/trpc/server/trpc"
  );
  const { AppError } = await import("../../../packages/error/index");
  const caller = tRPCContext.createCallerFactory(
    router({
      known: publicProcedure.query(() => {
        throw new AppError("That time was just taken.", "CONFLICT");
      }),
      google: publicProcedure.query(() => {
        throw Object.assign(new Error("Requested entity was not found."), { status: 404 });
      }),
      crash: publicProcedure.query(() => {
        throw new Error("connect ECONNREFUSED 10.0.0.1");
      }),
    }),
  )({} as never);

  await assert.rejects(caller.known(), { code: "CONFLICT", message: "That time was just taken." });
  await assert.rejects(caller.google(), { code: "NOT_FOUND" });
  await assert.rejects(caller.crash(), { code: "INTERNAL_SERVER_ERROR" });
});
