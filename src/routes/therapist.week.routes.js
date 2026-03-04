import { Router } from "express";
import { prisma } from "../server.js";

const r = Router();

function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00.000Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// GET /therapists/:id/schedule-week?weekStart=YYYY-MM-DD  (Monday)
r.get("/:id/schedule-week", async (req, res) => {
  const therapistId = req.params.id;
  const { weekStart } = req.query;
  if (!weekStart) return res.status(400).json({ message: "weekStart is required (YYYY-MM-DD)" });

  const start = new Date(weekStart + "T00:00:00.000Z");
  const end   = new Date(addDays(weekStart, 7) + "T00:00:00.000Z");

  const appts = await prisma.appointment.findMany({
    where: {
      therapistId,
      status:  { notIn: ["CANCELLED"] },
      startDt: { gte: start, lt: end }
    },
    include: { service: true, customer: true }
  });

  // Build day buckets Mon–Sun
  const days = {};
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    days[d] = [];
  }

  appts.forEach(a => {
    const day = a.startDt.toISOString().slice(0, 10);
    if (!days[day]) days[day] = [];
    days[day].push({
      id:      a.id,
      startDt: a.startDt,
      endDt:   a.endDt,
      status:  a.status,
      title:   `${a.service.name} • ${a.customer.name}`
    });
  });

  Object.keys(days).forEach(k => {
    days[k].sort((x, y) => new Date(x.startDt) - new Date(y.startDt));
  });

  res.json({ weekStart, days });
});

export default r;
