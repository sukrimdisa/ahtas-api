import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { prisma } from "../server.js";
import { signToken } from "../utils/jwt.js";
import { requireAuth } from "../middlewares/auth.js";

const r = Router();

const registerSchema = z.object({
  name:     z.string().min(2),
  email:    z.string().email(),
  phone:    z.string().optional(),
  password: z.string().min(6),
  role:     z.enum(["CUSTOMER", "THERAPIST", "ADMIN"]).optional()
});

r.post("/register", async (req, res) => {
  const body = registerSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json(body.error);

  const { name, email, phone, password, role } = body.data;

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ message: "Email already exists" });

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { name, email, phone, role: role || "CUSTOMER", passwordHash }
  });

  if (user.role === "THERAPIST") {
    await prisma.therapist.create({ data: { id: user.id } });
  }

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  return res.json({ token });
});

const loginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(1)
});

r.post("/login", async (req, res) => {
  const body = loginSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json(body.error);

  const { email, password } = body.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ message: "Invalid credentials" });

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  return res.json({ token });
});

r.get("/me", requireAuth, async (req, res) => {
  const me = await prisma.user.findUnique({
    where:  { id: req.user.sub },
    select: { id: true, name: true, email: true, role: true, phone: true }
  });
  res.json(me);
});

export default r;
