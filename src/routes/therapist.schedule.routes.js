import { Router } from "express";
import { prisma } from "../server.js";

const r = Router();

// GET /therapists/:id/schedule?date=YYYY-MM-DD
r.get("/:id/schedule", async (req, res) => {
  const therapistId = req.params.id;
  const { date } = req.query;
  if (!date) return res.status(400).json({ message: "date is required" });

  const dayStart = new Date(date + "T00:00:00.000Z");
  const dayEnd   = new Date(date + "T23:59:59.999Z");

  const appts = await prisma.appointment.findMany({
    where: {
      therapistId,
      status:  { notIn: ["CANCELLED"] },
      startDt: { gte: dayStart, lte: dayEnd }
    },
    include: { service: true, customer: true }
  });

  const blocks = await prisma.availability.findMany({
    where: {
      therapistId,
      date: { gte: dayStart, lte: dayEnd },
      type: "BLOCKED"
    }
  });

  const items = [
    ...appts.map(a => ({
      type:    "BOOKED",
      startDt: a.startDt,
      endDt:   a.endDt,
      status:  a.status,
      title:   `${a.service.name} • ${a.customer.name}`
    })),
    ...blocks.map(b => ({
      type:    "BLOCKED",
      startDt: new Date(date + `T${b.startTime}:00.000Z`),
      endDt:   new Date(date + `T${b.endTime}:00.000Z`),
      title:   "Blocked"
    }))
  ].sort((x, y) => new Date(x.startDt) - new Date(y.startDt));

  res.json(items);
});

export default r;
