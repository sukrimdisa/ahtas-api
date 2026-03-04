import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

import authRoutes             from "./routes/auth.routes.js";
import coreRoutes             from "./routes/core.routes.js";
import therapistRoutes        from "./routes/therapists.routes.js";
import therapistScheduleRoutes from "./routes/therapist.schedule.routes.js";
import therapistWeekRoutes    from "./routes/therapist.week.routes.js";
import availabilityRoutes     from "./routes/availability.routes.js";
import appointmentRoutes      from "./routes/appointments.routes.js";
import adminRoutes            from "./routes/admin.routes.js";

import { startReminderWorker } from "./worker/reminder.worker.js";

dotenv.config();
export const prisma = new PrismaClient();

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/auth",          authRoutes);
app.use("/",              coreRoutes);
app.use("/therapists",    therapistRoutes);           // GET /therapists?serviceId=...
app.use("/therapists",    therapistScheduleRoutes);   // GET /therapists/:id/schedule?date=...
app.use("/therapists",    therapistWeekRoutes);       // GET /therapists/:id/schedule-week?weekStart=...
app.use("/availability",  availabilityRoutes);        // POST /availability, GET /window, GET /slots
app.use("/appointments",  appointmentRoutes);         // POST booking auto-room + suggestions
app.use("/admin",         adminRoutes);               // GET /admin/metrics

startReminderWorker();

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`✅ AHTAS API running on http://localhost:${port}`));
