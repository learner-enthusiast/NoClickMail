import {
  AccountService,
  AssistantService,
  BookingService,
  CalendarService,
  ChatService,
  CorsairAgent,
  CorsairApprovalService,
  FileExtractorService,
  GmailService,
  LaterService,
  presignMessageAttachmentUrls,
  RagService,
  UserService,
} from "@repo/services";

export const userService = new UserService();
export const gmailService = new GmailService();
export const calendarService = new CalendarService();
export const laterService = new LaterService(gmailService);
export const accountService = new AccountService(laterService);
export const bookingService = new BookingService(calendarService);
export const assistantService = new AssistantService(gmailService, calendarService);
export { CorsairAgent };
export const chatService = new ChatService();
export const ragService = new RagService();
export const corsairApprovalService = new CorsairApprovalService();
export const fileExtractorService = new FileExtractorService();
export { presignMessageAttachmentUrls };
