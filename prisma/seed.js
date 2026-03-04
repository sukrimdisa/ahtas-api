// prisma/seed.js
// Run: node prisma/seed.js  (after npm install & prisma migrate dev)

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding AHTAS database...");

  // ── 1. Users ──────────────────────────────────────────────────────────────
  const customerHash   = await bcrypt.hash("customer123", 10);
  const therapistHash  = await bcrypt.hash("therapist123", 10);
  const adminHash      = await bcrypt.hash("admin123", 10);

  const customer = await prisma.user.upsert({
    where:  { email: "customer@ahtas.com" },
    update: {},
    create: {
      name:         "Ali Customer",
      email:        "customer@ahtas.com",
      phone:        "+60111000001",
      role:         "CUSTOMER",
      passwordHash: customerHash
    }
  });

  const therapistUser = await prisma.user.upsert({
    where:  { email: "therapist@ahtas.com" },
    update: {},
    create: {
      name:         "Siti Therapist",
      email:        "therapist@ahtas.com",
      phone:        "+60111000002",
      role:         "THERAPIST",
      passwordHash: therapistHash
    }
  });

  const adminUser = await prisma.user.upsert({
    where:  { email: "admin@ahtas.com" },
    update: {},
    create: {
      name:         "Admin AHTAS",
      email:        "admin@ahtas.com",
      phone:        "+60111000003",
      role:         "ADMIN",
      passwordHash: adminHash
    }
  });

  // ── 2. Therapist profile ──────────────────────────────────────────────────
  const therapist = await prisma.therapist.upsert({
    where:  { id: therapistUser.id },
    update: {},
    create: {
      id:             therapistUser.id,
      specialization: "Swedish Massage & Deep Tissue",
      isActive:       true
    }
  });

  // ── 3. Services ───────────────────────────────────────────────────────────
  const service1 = await prisma.service.upsert({
    where:  { id: "svc-swedish" },
    update: {},
    create: {
      id:          "svc-swedish",
      name:        "Swedish Massage",
      durationMin: 60,
      bufferMin:   15,
      price:       "120.00",
      isActive:    true
    }
  });

  const service2 = await prisma.service.upsert({
    where:  { id: "svc-deep" },
    update: {},
    create: {
      id:          "svc-deep",
      name:        "Deep Tissue Massage",
      durationMin: 90,
      bufferMin:   15,
      price:       "160.00",
      isActive:    true
    }
  });

  const service3 = await prisma.service.upsert({
    where:  { id: "svc-facial" },
    update: {},
    create: {
      id:          "svc-facial",
      name:        "Facial Treatment",
      durationMin: 45,
      bufferMin:   10,
      price:       "90.00",
      isActive:    true
    }
  });

  // ── 4. Link therapist ↔ services ─────────────────────────────────────────
  for (const svcId of [service1.id, service2.id, service3.id]) {
    await prisma.therapistService.upsert({
      where:  { therapistId_serviceId: { therapistId: therapist.id, serviceId: svcId } },
      update: {},
      create: { therapistId: therapist.id, serviceId: svcId }
    });
  }

  // ── 5. Rooms ──────────────────────────────────────────────────────────────
  const room1 = await prisma.room.upsert({
    where:  { id: "room-01" },
    update: {},
    create: { id: "room-01", name: "Room 1 – Serenity", roomType: "MASSAGE", isActive: true }
  });

  const room2 = await prisma.room.upsert({
    where:  { id: "room-02" },
    update: {},
    create: { id: "room-02", name: "Room 2 – Tranquil", roomType: "MASSAGE", isActive: true }
  });

  const room3 = await prisma.room.upsert({
    where:  { id: "room-03" },
    update: {},
    create: { id: "room-03", name: "Room 3 – Facial Suite", roomType: "FACIAL", isActive: true }
  });

  // ── 6. Availability windows (next 14 days, Mon–Sat 09:00–18:00) ──────────
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let i = 0; i < 14; i++) {
    const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
    const dayOfWeek = d.getUTCDay(); // 0=Sun, 6=Sat
    if (dayOfWeek === 0) continue;   // skip Sunday

    const dateStr = d.toISOString().slice(0, 10);

    // Check if already exists
    const existing = await prisma.availability.findFirst({
      where: {
        therapistId: therapist.id,
        date: d,
        type: "AVAILABLE"
      }
    });

    if (!existing) {
      await prisma.availability.create({
        data: {
          therapistId: therapist.id,
          date:        d,
          startTime:   "09:00",
          endTime:     "18:00",
          type:        "AVAILABLE"
        }
      });
    }
  }

  console.log("✅ Seed complete!");
  console.log("");
  console.log("  Demo accounts:");
  console.log("  customer@ahtas.com   / customer123");
  console.log("  therapist@ahtas.com  / therapist123");
  console.log("  admin@ahtas.com      / admin123");
  console.log("");
  console.log(`  Therapist ID: ${therapist.id}`);
  console.log(`  Services: ${service1.id}, ${service2.id}, ${service3.id}`);
  console.log(`  Rooms: ${room1.id}, ${room2.id}, ${room3.id}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
