import { z } from "zod";
export const safetySchema = z
  .object({
    permitEmail: z.boolean(),
    permitVoicemail: z.boolean(),
    permitText: z.boolean(),
    bestTimeToContact: z.string().trim().max(150),
    communicationRestrictions: z.string().trim().max(500),
  })
  .strict();
export type Safety = z.infer<typeof safetySchema> & {
  preferredContactMethod: string;
};
export const cautious: Safety = {
  preferredContactMethod: "PORTAL",
  permitEmail: false,
  permitVoicemail: false,
  permitText: false,
  bestTimeToContact: "",
  communicationRestrictions: "",
};
export type ContactInfo = Partial<
  Pick<Safety, "permitEmail" | "permitText" | "permitVoicemail">
> & {
  preferredContactMethod?: string | null;
  bestTimeToContact?: string | null;
  communicationRestrictions?: string | null;
};
export function emailBlocked(c: ContactInfo) {
  return c.preferredContactMethod === "PORTAL" || c.permitEmail === false;
}
export const contactSelect = {
  preferredContactMethod: true,
  permitEmail: true,
  permitVoicemail: true,
  permitText: true,
  bestTimeToContact: true,
  communicationRestrictions: true,
} as const;
