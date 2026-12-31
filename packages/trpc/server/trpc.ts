import { initTRPC, TRPCError } from "@trpc/server";
import { OpenApiMeta } from "trpc-to-openapi";
import * as JWT from "jsonwebtoken";
import { createContext } from "./context";
import {
  AUTHENTICATION_COOKIE_NAME_ACCESS,
  getAuthenticationCookie,
  getCsrfCookie,
} from "./cookie";
import type { GenerateUSerTokenPayload } from "@repo/services/model";
import { ownsAccount } from "@repo/database/accounts";
import { env } from "@repo/services";
import { toTRPCError } from "./map-error";
import { checkRateLimit, type RateLimitOptions } from "./rate-limit";

export const tRPCContext = initTRPC
  .meta<OpenApiMeta>()
  .context<typeof createContext>()
  .create({
    jsonl: {
      pingMs: 15_000,
    },
    errorFormatter({ shape, error }) {
      const isProd = env.NODE_ENV === "production";

      return {
        ...shape,
        message:
          isProd && error.code === "INTERNAL_SERVER_ERROR" ? "Something went wrong" : shape.message,
        data: {
          ...shape.data,
          stack: isProd ? undefined : shape.data.stack,
        },
      };
    },
  });

export const router = tRPCContext.router;

const errorHandlerMiddleware = tRPCContext.middleware(async ({ next }) => {
  // A failed step is returned, not thrown, with whatever it threw wrapped in a generic error.
  const result = await next();
  if (!result.ok && result.error.code === "INTERNAL_SERVER_ERROR" && result.error.cause) {
    throw toTRPCError(result.error.cause);
  }
  return result;
});
export const publicProcedure = tRPCContext.procedure.use(errorHandlerMiddleware);

export const authenticatedProcedure = publicProcedure.use((options) => {
  const { ctx } = options;

  const userToken = getAuthenticationCookie(ctx, AUTHENTICATION_COOKIE_NAME_ACCESS);
  if (!userToken) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Not logged in" });
  }

  try {
    const decoded = JWT.verify(userToken, env.ACCESS_TOKEN_SECRET) as GenerateUSerTokenPayload;
    return options.next({
      ctx: { ...ctx, user: decoded.id },
    });
  } catch {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid or expired token" });
  }
});
export const csrfProtectedProcedure = authenticatedProcedure.use((options) => {
  // Only require CSRF for mutations
  if (options.type !== "mutation") return options.next();

  const csrfCookie = getCsrfCookie(options.ctx);
  const csrfHeader = options.ctx.getHeader("x-csrf-token");

  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    throw new TRPCError({ code: "FORBIDDEN", message: "CSRF token mismatch" });
  }

  return options.next();
});

/** The browser says which of the person's Google accounts it is showing. */
export const ACCOUNT_HEADER = "x-orion-account";

/** Adds `ctx.account`: the Google account to act on, once it is known to belong to this person. */
const chosenAccount = authenticatedProcedure.use(async ({ ctx, next }) => {
  const account = ctx.getHeader(ACCOUNT_HEADER) || ctx.user;
  if (!(await ownsAccount(ctx.user, account))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "That account is no longer in Orion." });
  }
  return next({ ctx: { account } });
});
export const accountProcedure = chosenAccount;
export const accountMutation = csrfProtectedProcedure.concat(chosenAccount);

/** CSRF on mutations without requiring a valid access token (e.g. logout with expired JWT). */
export const csrfProcedure = publicProcedure.use((options) => {
  if (options.type !== "mutation") return options.next();

  const csrfCookie = getCsrfCookie(options.ctx);
  const csrfHeader = options.ctx.getHeader("x-csrf-token");

  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    throw new TRPCError({ code: "FORBIDDEN", message: "CSRF token mismatch" });
  }

  return options.next();
});
function createRateLimitMiddleware(opts: RateLimitOptions) {
  return tRPCContext.middleware(async ({ ctx, next }) => {
    const user = "user" in ctx ? (ctx as { user?: string }).user : undefined;
    const key = opts.key({ ip: ctx.ip, user });
    checkRateLimit(key, opts.max, opts.windowMs);
    return next();
  });
}
export const ipAuthRateLimit = createRateLimitMiddleware({
  max: 5,
  windowMs: 15 * 60 * 1000,
  key: ({ ip }) => `auth:ip:${ip}`,
});
export const userAgentRateLimit = createRateLimitMiddleware({
  max: 20,
  windowMs: 60 * 1000,
  key: ({ user, ip }) => `agent:user:${user ?? ip}`,
});
/** AI features cost money per call. The daily token allowance is the hard limit, this stops bursts. */
export const userAssistantRateLimit = createRateLimitMiddleware({
  max: 60,
  windowMs: 60 * 1000,
  key: ({ user, ip }) => `assistant:user:${user ?? ip}`,
});
/** Pages anyone can open, without an account. */
export const visitorRateLimit = createRateLimitMiddleware({
  max: 30,
  windowMs: 60 * 1000,
  key: ({ ip }) => `visitor:${ip}`,
});
export const visitorWriteRateLimit = createRateLimitMiddleware({
  max: 5,
  windowMs: 60 * 60 * 1000,
  key: ({ ip }) => `visitor-write:${ip}`,
});
export const authPublicProcedure = publicProcedure.use(ipAuthRateLimit);
export const agentProcedure = accountMutation.use(userAgentRateLimit);
export const assistantProcedure = accountMutation.use(userAssistantRateLimit);
