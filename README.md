# AHTAS API — Backend

Express.js + Prisma + SQLite REST API for the AHTAS Therapy Booking System.

## Quick Start

### 1. Install Node.js (if not installed)
Download from: https://nodejs.org/en/download  
Choose **Node.js v20 LTS** → Windows Installer (.msi)

### 2. Install dependencies
```bash
cd ahtas-api
npm install
```

### 3. Generate Prisma client & migrate database
```bash
npx prisma migrate dev --name init
```
This creates `prisma/dev.db` (SQLite file).

### 4. Seed demo data
```bash
node prisma/seed.js
```
Creates 3 demo users, 1 therapist, 3 services, 3 rooms, and 14 days of availability.

### 5. Start the server
```bash
npm run dev
```
API runs at: **http://localhost:4000**

---

## Demo Accounts (after seed)

| Role      | Email                  | Password      |
|-----------|------------------------|---------------|
| CUSTOMER  | customer@ahtas.com     | customer123   |
| THERAPIST | therapist@ahtas.com    | therapist123  |
| ADMIN     | admin@ahtas.com        | admin123      |

---

## API Endpoints

| Method | Path                                    | Auth     | Description                        |
|--------|-----------------------------------------|----------|------------------------------------|
| GET    | /health                                 | —        | Health check                       |
| POST   | /auth/register                          | —        | Register new user                  |
| POST   | /auth/login                             | —        | Login → returns JWT token          |
| GET    | /auth/me                                | Bearer   | Get current user info              |
| GET    | /services                               | —        | List active services               |
| POST   | /services                               | ADMIN    | Create service                     |
| GET    | /rooms                                  | ADMIN    | List rooms                         |
| POST   | /rooms                                  | ADMIN    | Create room                        |
| GET    | /therapists?serviceId=...               | —        | List therapists for a service      |
| GET    | /therapists/:id/schedule?date=...       | —        | Therapist day view                 |
| GET    | /therapists/:id/schedule-week?weekStart=| —        | Therapist Mon–Sun week view        |
| POST   | /availability                           | THERAPIST| Set availability window            |
| GET    | /availability/window?date=&therapistId= | —        | Get working windows for a day      |
| GET    | /availability/slots?date=&therapistId=&serviceId= | — | Get free booking slots   |
| POST   | /appointments                           | Bearer   | Book appointment (auto-room)       |
| GET    | /appointments/my                        | Bearer   | My bookings                        |
| GET    | /admin/metrics?start=&end=              | ADMIN    | Dashboard metrics                  |

---

## Environment Variables (`.env`)

```
DATABASE_URL="file:./dev.db"
JWT_SECRET="ahtas-super-secret-jwt-key-2025"
PORT=4000
