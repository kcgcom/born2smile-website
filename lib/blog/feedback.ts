import { z } from "zod";
import { BLOG_SLUG_REGEX } from "./types";

export type FeedbackAnswer = "solved" | "unresolved";
export const feedbackSchema = z.object({
  slug: z.string().regex(BLOG_SLUG_REGEX),
  visitorId: z.uuid(),
  answer: z.enum(["solved", "unresolved"]),
  // Retained for older clients; the current two-button UI omits this field.
  reason: z.enum(["missing", "difficult", "not_applicable"]).nullable().default(null),
}).strict().refine(value => value.answer === "unresolved" || value.reason === null, { message: "해결된 응답에는 미해결 이유를 저장하지 않습니다." });

export type FeedbackInput = z.infer<typeof feedbackSchema>;
