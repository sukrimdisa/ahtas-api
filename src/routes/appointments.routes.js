import { Router } from "express";
import { randomUUID } from "crypto";
import { z } from "zod";
import { prisma } from "../server.js";
import { requireAuth } from "../middlewares/auth.js";
import { sendConfirmation } from "../config/mailer.js";
import { backupBookingToSheet } from "../config/google.js";

const r = Router();

function addMinutes(dt, min) {
  return new Date(dt.getTime() + min * 60 * 1000);
}

function parseTimeToDate(dateStr, hhmm) {
  const [hh, mm] = hhmm.split(":").map(Number);
  const d = new Date(dateStr + "T00:00:00.000Z");
  d.setUTCHours(hh, mm, 0, 0);
  return d;
}

function toDateStrUTC(d) {
  return d.toISOString().slice(0, 10);
}

// ── Suggest alternative slots ─────────────────────────────────────────────────
async function suggestSlots({ therapistId, serviceId, startDt, daysAhead = 3, limit = 6, reason = "CONFLICT" }) {
  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service) return [];

  const activeRooms = await prisma.room.findMany({ where: { isActive: true } });
  if (activeRooms.length === 0) return [];

  const SLOT_STEP_MIN = 30;
  const suggestions   = [];
  const startDay      = new Date(Date.UTC(
    startDt.getUTCFullYear(),
    startDt.getUTCMonth(),
    startDt.getUTCDate()
  ));

  for (let dayOffset = 0; dayOffset <= daysAhead; dayOffset++) {
    const day     = new Date(startDay.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const dateStr = toDateStrUTC(day);

    const dayStart = new Date(dateStr + "T00:00:00.000Z");
    const dayEnd   = new Date(dateStr + "T23:59:59.999Z");

    const avails = await prisma.availability.findMany({
      where: { therapistId, date: { gte: dayStart, lte: dayEnd }, type: "AVAILABLE" }
    });
    if (avails.length === 0) continue;

    const therapistAppts = await prisma.appointment.findMany({
      where: { therapistId, status: { notIn: ["CANCELLED"] }, startDt: { lt: dayEnd }, endDt: { gt: dayStart } },
      include: { service: true }
    });
    const therapistBlocked = therapistAppts.map(a => ({
      start: a.startDt,
      end:   addMinutes(a.endDt, a.service.bufferMin)
    }));

    const roomAppts = await prisma.appointment.findMany({
      where: { status: { notIn: ["CANCELLED"] }, startDt: { lt: dayEnd }, endDt: { gt: dayStart } },
      include: { service: true }
    });
    const blockedByRoom = new Map();
    for (const a of roomAppts) {
      const aEndWithBuffer = addMinutes(a.endDt, a.service.bufferMin);
      const arr = blockedByRoom.get(a.roomId) || [];
      arr.push({ start: a.startDt, end: aEndWithBuffer });
      blockedByRoom.set(a.roomId, arr);
    }

    for (const a of avails) {
      const winStart = parseTimeToDate(dateStr, a.startTime);
      const winEnd   = parseTimeToDate(dateStr, a.endTime);

      for (
        let t = new Date(winStart);
        addMinutes(t, service.durationMin + service.bufferMin) <= winEnd;
        t = addMinutes(t, SLOT_STEP_MIN)
      ) {
        if (dayOffset === 0 && t <= startDt) continue;

        const slotStart         = t;
        const slotEnd           = addMinutes(slotStart, service.durationMin);
        const slotEndWithBuffer = addMinutes(slotEnd, service.bufferMin);

        const tConflict = therapistBlocked.some(b => b.start < slotEndWithBuffer && b.end > slotStart);
        if (tConflict) continue;

        let chosenRoomId = null;
        for (const room of activeRooms) {
          const blocked   = blockedByRoom.get(room.id) || [];
          const rConflict = blocked.some(b => b.start < slotEndWithBuffer && b.end > slotStart);
          if (!rConflict) { chosenRoomId = room.id; break; }
        }
        if (!chosenRoomId) continue;

        suggestions.push({
          startDt:         slotStart.toISOString(),
          endDt:           slotEnd.toISOString(),
          allocatedRoomId: chosenRoomId,
          reason
        });

        if (suggestions.length >= limit) break;
      }
      if (suggestions.length >= limit) break;
    }
    if (suggestions.length >= limit) break;
  }

  suggestions.sort((a, b) => new Date(a.startDt) - new Date(b.startDt));
  return suggestions.slice(0, limit);
}

// ── POST /appointments ────────────────────────────────────────────────────────
const createSchema = z.object({
  serviceId:   z.string(),
  therapistId: z.string(),
  startDt:     z.string().datetime()
});

r.post("/", requireAuth, async (req, res) => {
  const body = createSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json(body.error);

  const customerId              = req.user.sub;
  const { serviceId, therapistId } = body.data;
  const startDt                 = new Date(body.data.startDt);

  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service || !service.isActive) return res.status(404).json({ message: "Service not found" });

  const endDt          = addMinutes(startDt, service.durationMin);
  const endWithBuffer  = addMinutes(endDt, service.bufferMin);

  const therapist = await prisma.therapist.findUnique({ where: { id: therapistId } });
  if (!therapist || !therapist.isActive) return res.status(404).json({ message: "Therapist not found/inactive" });

  // ── Therapist conflict check ──────────────────────────────────────────────
  const therapistAppts = await prisma.appointment.findMany({
    where: {
      therapistId,
      status:  { notIn: ["CANCELLED"] },
      startDt: { lt: endWithBuffer },
      endDt:   { gt: startDt }
    },
    include: { service: true }
  });

  const therapistConflict = therapistAppts.some(a => {
    const aEndWithBuffer = addMinutes(a.endDt, a.service.bufferMin);
    return a.startDt < endWithBuffer && aEndWithBuffer > startDt;
  });

  if (therapistConflict) {
    const suggestedSlots = await suggestSlots({ therapistId, serviceId, startDt, reason: "THERAPIST_BUSY" });
    return res.status(409).json({ message: "Therapist is not available", suggestedSlots });
  }

  // ── Auto room allocation ──────────────────────────────────────────────────
  const activeRooms = await prisma.room.findMany({ where: { isActive: true } });
  if (activeRooms.length === 0) return res.status(400).json({ message: "No active rooms configured" });

  const roomAppts = await prisma.appointment.findMany({
    where: {
      status:  { notIn: ["CANCELLED"] },
      startDt: { lt: endWithBuffer },
      endDt:   { gt: startDt }
    },
    include: { service: true }
  });

  const blockedByRoom = new Map();
  for (const a of roomAppts) {
    const aEndWithBuffer = addMinutes(a.endDt, a.service.bufferMin);
    const arr = blockedByRoom.get(a.roomId) || [];
    arr.push({ start: a.startDt, end: aEndWithBuffer });
    blockedByRoom.set(a.roomId, arr);
  }

  let chosenRoomId = null;
  for (const room of activeRooms) {
    const blocked  = blockedByRoom.get(room.id) || [];
    const conflict = blocked.some(b => b.start < endWithBuffer && b.end > startDt);
    if (!conflict) { chosenRoomId = room.id; break; }
  }

  if (!chosenRoomId) {
    const suggestedSlots = await suggestSlots({ therapistId, serviceId, startDt, reason: "ROOM_FULL" });
    return res.status(409).json({ message: "No room available for selected slot", suggestedSlots });
  }

  const amount = Number(service.price || 0);
  const income = amount * Number(therapist.commission ?? 0.7);
  const bookingRef = `AHTAS-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  // ── Create appointment ────────────────────────────────────────────────────
  const appt = await prisma.appointment.create({
    data: {
      bookingRef,
      customerId,
      therapistId,
      roomId:          chosenRoomId,
      serviceId,
      startDt,
      endDt,
      totalAmount:     amount,
      therapistIncome: income,
      paymentStatus:   req.body.paymentStatus || "PENDING",
      status:          "CONFIRMED"
    }
  });

  // ── Schedule reminder (24h before, fallback 2h) ───────────────────────────
  const now      = new Date();
  const t24      = new Date(startDt.getTime() - 24 * 60 * 60 * 1000);
  const t2       = new Date(startDt.getTime() - 2 * 60 * 60 * 1000);
  const scheduleAt = t24 > now ? t24 : (t2 > now ? t2 : null);

  if (scheduleAt) {
    await prisma.notification.create({
      data: { apptId: appt.id, channel: "EMAIL", scheduledAt: scheduleAt }
    });
  }

  const customer = await prisma.user.findUnique({ where: { id: customerId } });
  const therapistUser = await prisma.user.findUnique({ where: { id: therapistId } });

  try {
    await sendConfirmation(customer?.email, {
      bookingRef: appt.bookingRef,
      service: service.name,
      date: startDt.toISOString(),
      therapist: therapistUser?.name || therapistId,
      totalAmount: appt.totalAmount
    });
  } catch (err) {
    console.error("Email confirmation failed:", err?.message || err);
  }

  try {
    await backupBookingToSheet({
      ...appt,
      startDt: appt.startDt.toISOString(),
      endDt: appt.endDt.toISOString(),
      createdAt: appt.createdAt.toISOString()
    });
  } catch (err) {
    console.error("Google Sheets backup failed:", err?.message || err);
  }

  return res.json({ appointment: appt, allocatedRoomId: chosenRoomId, reminderScheduledAt: scheduleAt });
});

// ── GET /appointments/my ──────────────────────────────────────────────────────
r.get("/my", requireAuth, async (req, res) => {
  const data = await prisma.appointment.findMany({
    where:   { customerId: req.user.sub },
    include: { service: true, room: true, therapist: { include: { user: true } } },
    orderBy: { startDt: "desc" }
  });
  res.json(data);
});

export default r;
