import { z } from "zod";
import { sendMessageInputModel } from "@repo/gmail/model";

/** Gmail refuses more than 25 MB, and attachments grow by a third when they are encoded. */
export const MAX_ATTACHMENT_BYTES = 18 * 1024 * 1024;

export const accountModel = z.object({
  id: z.string(),
  email: z.string().nullable(),
  /** The account the person signs in with. It can only go when the whole Orion account does. */
  primary: z.boolean(),
});
export type AccountType = z.infer<typeof accountModel>;

export const googlePluginModel = z.enum(["gmail", "googlecalendar"]);
export type GooglePluginType = z.infer<typeof googlePluginModel>;

export const deleteUserInputModel = z.object({ confirmEmail: z.string().max(255) });
export const deleteUserOutputModel = z.object({
  /** False when a file or memory held by another service couldn't be removed. */
  complete: z.boolean(),
});

export const sendLaterInputModel = sendMessageInputModel.extend({
  /** Leave out to send now, with a few seconds to change your mind. */
  sendAt: z.iso.datetime().optional(),
  files: z
    .array(
      z.object({
        filename: z.string().min(1).max(255),
        mimeType: z.string().max(200),
        data: z.base64(),
      }),
    )
    .max(20)
    .default([]),
  /** Attachments of an email being forwarded. The server fetches them itself. */
  forwarded: z
    .array(z.object({ messageId: z.string().max(64), partId: z.string().max(64) }))
    .max(20)
    .default([]),
});
export type SendLaterInputType = z.infer<typeof sendLaterInputModel>;

export const snoozeInputModel = z.object({
  threadId: z.string().max(64),
  messageId: z.string().max(64),
  subject: z.string().max(500),
  person: z.string().max(500),
  until: z.iso.datetime(),
});
export type SnoozeInputType = z.infer<typeof snoozeInputModel>;

export const laterItemModel = z.object({
  id: z.uuid(),
  kind: z.enum(["send", "unsnooze"]),
  runAt: z.string(),
  status: z.enum(["pending", "running", "done", "failed", "cancelled"]),
  subject: z.string(),
  person: z.string(),
  draftId: z.string().nullable(),
  threadId: z.string().nullable(),
  error: z.string().nullable(),
});
export type LaterItemType = z.infer<typeof laterItemModel>;

export const laterIdInputModel = z.object({ id: z.uuid() });
export const cancelLaterInputModel = laterIdInputModel.extend({
  /** Keep the email in Drafts instead of deleting it. */
  keepDraft: z.boolean().default(true),
});

const minute = z.number().int().min(0).max(1440);
export const bookingSettingsInputModel = z
  .object({
    slug: z
      .string()
      .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "Use 3 to 40 small letters, numbers or dashes."),
    title: z.string().trim().min(1).max(80),
    enabled: z.boolean(),
    durationMinutes: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]),
    timeZone: z.string().max(64),
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
    startMinute: minute,
    endMinute: minute,
    noticeHours: z.number().int().min(0).max(168),
    addMeet: z.boolean(),
  })
  .refine((value) => value.endMinute - value.startMinute >= value.durationMinutes, {
    message: "The day has to end after it starts, with room for one meeting.",
  });
export type BookingSettingsType = z.infer<typeof bookingSettingsInputModel>;

export const freeTimesInputModel = z.object({
  timeZone: z.string().max(64),
  durationMinutes: z.number().int().min(15).max(240),
});
export const slotsModel = z.object({ slots: z.array(z.string()) });

export const bookingSlugInputModel = z.object({ slug: z.string().max(64) });
export const publicBookingModel = z.object({
  title: z.string(),
  host: z.string(),
  durationMinutes: z.number().int(),
  timeZone: z.string(),
  addMeet: z.boolean(),
  slots: z.array(z.string()),
});
export const bookInputModel = bookingSlugInputModel.extend({
  start: z.iso.datetime(),
  name: z.string().trim().min(1).max(80),
  email: z.email().max(255),
  note: z.string().trim().max(500).default(""),
});
export type BookInputType = z.infer<typeof bookInputModel>;
