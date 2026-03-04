import { Router } from "express";
import { prisma } from "../server.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

r.get("/services", async (_req, res) => {
  const services = await prisma.service.findMany({ where: { isActive: true } });
  res.json(services);
});

r.post("/services", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const s = await prisma.service.create({
    data: {
      name:        req.body.name,
      durationMin: Number(req.body.durationMin),
      bufferMin:   Number(req.body.bufferMin || 0),
      price:       req.body.price
    }
  });
  res.json(s);
});

r.get("/rooms", requireAuth, requireRole("ADMIN"), async (_req, res) => {
  const rooms = await prisma.room.findMany();
  res.json(rooms);
});

r.post("/rooms", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const room = await prisma.room.create({
    data: { name: req.body.name, roomType: req.body.roomType, isActive: true }
  });
  res.json(room);
});

export default r;
