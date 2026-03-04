import { Router } from "express";
import { prisma } from "../server.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

function parseTimeToDate(dateStr, hhmm) {
  const [hh, mm] = hhmm.split(":").map(Number);
  const d = new Date(dateStr + "T00:00:00.000Z");
  d.setUTCHours(hh, mm, 0, 0);
  return d;
}

function addMinutes(dt, min) {
  return new Date(dt.getTime() + min * 60 * 1000);
}

// POST /availability
r.post("/", requireAuth, requireRole("THERAPIST", "ADMIN"), async (req, res) => {
  const { therapistId, date, startTime, endTime, type } = req.body;
  const tId = therapistId || req.user.sub;

  const row = await prisma.availability.create({
    data: {
      therapistId: String(tId),
      date:        new Date(date + "T00:00:00.000Z"),
      startTime,
      endTime,
      type:        type || "AVAILABLE"
    }
  });

  res.json(row);
});

// GET /availability/window?date=YYYY-MM-DD&therapistId=...
r.get("/window", async (req, res) => {
  const { date, therapistId } = req.query;
  if (!date || !therapistId) {
    return res.status(400).json({ message: "date and therapistId are required" });
  }

  const dayStart = new Date(date + "T00:00:00.000Z");
  const dayEnd   = new Date(date + "T23:59:59.999Z");

  const rows = await prisma.availability.findMany({
    where: {
      therapistId: String(therapistId),
      date:        { gte: dayStart, lte: dayEnd },
      type:        "AVAILABLE"
    },
    orderBy: { startTime: "asc" }
  });

  res.json({ windows: rows.map(r => ({ startTime: r.startTime, endTime: r.endTime })) });
});

// GET /availability/slots?date=...&therapistId=...&serviceId=...
r.get("/slots", async (req, res) => {
  const { date, therapistId, serviceId } = req.query;
  if (!date || !therapistId || !serviceId) {
    return res.status(400).json({ message: "date, therapistId, serviceId are required" });
  }

  const service = await prisma.service.findUnique({ where: { id: String(serviceId) } });
  if (!service) return res.status(404).json({ message: "Service not found" });

  const dayStart = new Date(date + "T00:00:00.000Z");
  const dayEnd   = new Date(date + "T23:59:59.999Z");

  const avails = await prisma.availability.findMany({
    where: {
      therapistId: String(therapistId),
      date:        { gte: dayStart, lte: dayEnd },
      type:        "AVAILABLE"
    }
  });

  if (avails.length === 0) return res.json([]);

  const appts = await prisma.appointment.findMany({
    where: {
      therapistId: String(therapistId),
      status:      { notIn: ["CANCELLED"] },
      startDt:     { lt: dayEnd },
      endDt:       { gt: dayStart }
    },
    include: { service: true }
  });

  const blocked = appts.map(a => ({
    start: a.startDt,
    end:   addMinutes(a.endDt, a.service.bufferMin)
  }));

  const SLOT_STEP_MIN = 30;
  const duration      = service.durationMin;
  const buffer        = service.bufferMin;
  const slots         = [];

  for (const a of avails) {
    const start = parseTimeToDate(date, a.startTime);
    const end   = parseTimeToDate(date, a.endTime);

    for (
      let t = new Date(start);
      addMinutes(t, duration + buffer) <= end;
      t = addMinutes(t, SLOT_STEP_MIN)
    ) {
      const slotStart          = t;
      const slotEnd            = addMinutes(slotStart, duration);
      const slotEndWithBuffer  = addMinutes(slotEnd, buffer);

      const conflict = blocked.some(b => b.start < slotEndWithBuffer && b.end > slotStart);
      if (!conflict) {
        slots.push({ startDt: slotStart.toISOString(), endDt: slotEnd.toISOString() });
      }
    }
  }

  res.json(slots);
});

export default r;
