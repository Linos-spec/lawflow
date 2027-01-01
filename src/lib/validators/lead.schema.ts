import {PRACTICE_AREA_KEYS} from "../practice-areas/catalog";
import { safetySchema } from "../contact-safety";
import { z } from "zod";

export const createLeadSchema = z.object({
  aliases:z.array(z.string().trim().min(1).max(150)).max(25).optional(),
  preferredContactMethod:z.enum(["EMAIL","MOBILE_PHONE","WORK_PHONE","HOME_PHONE","MAIL","PORTAL"]).optional(),
  importantDates:z.string().max(500).optional(),
  referralSource:z.string().max(150).optional(),
  familyMatter:z.string().max(100).optional(),
  contactSafety:safetySchema.optional(),
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  source: z
    .enum(["PHONE", "WEBSITE", "REFERRAL", "GOOGLE", "WALK_IN", "OTHER"])
    .default("PHONE"),
  caseType:z.enum(PRACTICE_AREA_KEYS).default("OTHER"),
  description: z.string().optional().or(z.literal("")),
  adverseParties: z.array(z.string()).default([]),
});

export const updateLeadSchema = z.object({
  stage: z
    .enum(["NEW", "QUALIFYING", "QUALIFIED", "CONSULT_SCHEDULED", "ENGAGED", "DISQUALIFIED", "LOST"])
    .optional(),
  conflictStatus: z.never().optional(),
  notes: z.string().optional(),
  nextFollowUpAt: z.string().datetime().optional().or(z.literal("")),
});

export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;
