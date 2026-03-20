import { Router } from "express";
import { prisma } from "../server.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

function minutesBetween(a, b) {
  return Math.max(0, (b.getTime() - a.getTime()) / 60000);
}

function parseHHMM(dateStr, hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(dateStr + "T00:00:00.000Z");
  d.setUTCHours(h, m, 0, 0);
  return d;
}

// GET /admin/metrics?start=YYYY-MM-DD&end=YYYY-MM-DD
r.get("/metrics", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { start, end } = req.query;
  if (!start || !end) return res.status(400).json({ message: "start and end are required" });

  const startDt = new Date(start + "T00:00:00.000Z");
  const endDt   = new Date(end   + "T00:00:00.000Z");

  const appts = await prisma.appointment.findMany({
    where: {
      startDt: { gte: startDt, lt: endDt },
      status:  { notIn: ["CANCELLED"] }
    }
  });

  const totalBookings = appts.length;
  const noShowCount   = appts.filter(a => a.status === "NO_SHOW").length;

  const bookedMinutes = appts
    .filter(a => ["BOOKED", "CONFIRMED", "COMPLETED"].includes(a.status))
    .reduce((sum, a) => sum + minutesBetween(a.startDt, a.endDt), 0);

  const avRows = await prisma.availability.findMany({
    where: { type: "AVAILABLE", date: { gte: startDt, lt: endDt } }
  });

  const availableMinutes = avRows.reduce((sum, row) => {
    const dateStr = row.date.toISOString().slice(0, 10);
    const s = parseHHMM(dateStr, row.startTime);
    const e = parseHHMM(dateStr, row.endTime);
    return sum + minutesBetween(s, e);
  }, 0);

  const utilisation  = availableMinutes > 0 ? (bookedMinutes / availableMinutes) : 0;
  const noShowRate   = totalBookings    > 0 ? (noShowCount   / totalBookings)    : 0;

  const revenue = appts.reduce((sum, a) => sum + Number(a.totalAmount || 0), 0);

  const customerCount = await prisma.user.count({
    where: {
      role: "CUSTOMER",
      appointments: {
        some: {
          startDt: { gte: startDt, lt: endDt },
          status: { notIn: ["CANCELLED"] }
        }
      }
    }
  });

  const therapistBookings = await prisma.appointment.groupBy({
    by: ["therapistId"],
    where: {
      startDt: { gte: startDt, lt: endDt },
      status: { notIn: ["CANCELLED"] }
    },
    _count: { _all: true }
  });

  const therapistUtilisation = therapistBookings.map(t => ({
    therapistId: t.therapistId,
    bookings: t._count._all
  }));

  res.json({
    start,
    end,
    totalBookings,
    noShowCount,
    noShowRate,
    bookedMinutes,
    availableMinutes,
    utilisation,
    revenue,
    customerCount,
    therapistUtilisation
  });
});

export default r;
