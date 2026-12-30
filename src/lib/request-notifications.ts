import { sendEmail } from "./mailer";
import { prisma } from "./prisma";

export async function notifyRequest(id: string) {
  const admins = (process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!admins.length) return false;
  const text =
    "A firm has requested access. Review pending requests at https://legal.linoscore.com/admin";
  const result = await sendEmail({
    to: admins.join(","),
    subject: "Pending Linoscore Legal access request",
    text,
    html: "<p>" + text + "</p>",
  });
  if (result.delivered)
    await prisma.accessRequest.update({
      where: { id },
      data: { notifiedAt: new Date() },
    });
  return result.delivered;
}
