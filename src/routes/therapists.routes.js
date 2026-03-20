import { Router } from "express";
import { prisma } from "../server.js";

const r = Router();

// GET /therapists?serviceId=...
r.get("/", async (req, res) => {
  const { serviceId } = req.query;
  if (!serviceId) return res.status(400).json({ message: "serviceId is required" });

  const therapists = await prisma.therapist.findMany({
    where: {
      isActive: true,
      therapistServices: { some: { serviceId: String(serviceId) } }
    },
    include: { user: { select: { id: true, name: true } } }
  });

  res.json(
    therapists.map(t => ({
      id:             t.id,
      name:           t.user.name,
      specialization: t.specialization
    }))
  );
});

// GET /therapists/:id/income?start=YYYY-MM-DD&end=YYYY-MM-DD
r.get("/:id/income", async (req, res) => {
  const therapistId = req.params.id;
  const { start, end } = req.query;

  const where = {
    therapistId,
    status: { notIn: ["CANCELLED"] }
  };

  if (start || end) {
    where.startDt = {};
    if (start) where.startDt.gte = new Date(String(start) + "T00:00:00.000Z");
    if (end) where.startDt.lt = new Date(String(end) + "T23:59:59.999Z");
  }

  const bookings = await prisma.appointment.findMany({ where });
  const totalIncome = bookings.reduce((sum, b) => sum + Number(b.therapistIncome || 0), 0);
  const totalAmount = bookings.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0);

  res.json({
    therapistId,
    totalBookings: bookings.length,
    totalAmount,
    totalIncome,
    bookings
  });
});

export default r;
