import cron from "node-cron";
import { prisma } from "../server.js";

// Placeholder — replace with real email/SMS sender
async function sendMessage(_notification) {
  // e.g. await sendEmail(notification.appointment.customer.email, ...)
  return true;
}

export function startReminderWorker() {
  // Runs every minute
  cron.schedule("*/1 * * * *", async () => {
    const now = new Date();

    const jobs = await prisma.notification.findMany({
      where: {
        status:      "PENDING",
        scheduledAt: { lte: now }
      },
      include: {
        appointment: {
          include: { customer: true, service: true }
        }
      },
      take: 20
    });

    for (const job of jobs) {
      try {
        const ok = await sendMessage(job);
        await prisma.notification.update({
          where: { id: job.id },
          data:  { status: ok ? "SENT" : "FAILED", sentAt: new Date() }
        });
      } catch {
        await prisma.notification.update({
          where: { id: job.id },
          data:  { status: "FAILED" }
        });
      }
    }
  });

  console.log("⏰ Reminder worker started (runs every minute)");
}
