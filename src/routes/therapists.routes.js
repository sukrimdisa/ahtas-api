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

export default r;
