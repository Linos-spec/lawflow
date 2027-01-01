import { z } from "zod";

export const createDeadlineSchema = z.object({
  eventTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  eventZone:z.string().max(80).optional(),eventLocation:z.string().max(500).optional(),
  eventJudge:z.string().max(150).optional(),eventSource:z.string().max(300).optional(),
  title: z.string().min(1, "Deadline title is required"),
  caseId: z.string().min(1, "Related case is required"),
  dueDate: z.union([z.string().date(), z.string().datetime({offset:true})]),
  deadlineType: z.enum([
    "FILING", "COURT_APPEARANCE", "DISCOVERY",
    "STATUTE_OF_LIMITATIONS", "CLIENT_MEETING", "INTERNAL", "OTHER",
  ]).default("OTHER"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  description: z.string().optional().or(z.literal("")),
  notes: z.string().optional().or(z.literal("")),
});

export type CreateDeadlineInput = z.infer<typeof createDeadlineSchema>;
