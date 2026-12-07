# Vantage

**VANTAGE** is a next-generation interactive 3D event and arena ticket booking platform built with Next.js, React Three Fiber, Three.js, and Tailwind CSS.

Explore full-scale 3D venues, inspect individual seats, preview first-person views from any seat, and complete bookings with timed holds and digital QR e-tickets.

---

**Live website** : [https://orbitix.embarko.app/](https://3d-ticketing-system.vercel.app/)

---

## Key Features

- **Cinematic Landing Page** — Animated hero showcase with live 3D arena preview, diagonal neon light beams, and Midnight Indigo + Electric Violet / Neon Cyan styling.
- **Interactive 3D Concert Arena** — Full procedural oval arena (VIP Floor, Front Floor, General Admission, Lower Bowl, Premium Seating, Upper Bowl, stage, LED screens, truss rigging, and spotlights) rendered in real time with Three.js and React Three Fiber.
- **Smooth Camera Navigation** — Orbit, zoom, pan, section-focus fly-to transitions, and first-person **View from Seat** mode.
- **Individual Seat & Section Selection** — Thousands of individually addressable seats with live hover tooltips, pricing, and clear status indicators (Available, Selected, Reserved, Sold, Unavailable).
- **Real-Time 2D ↔ 3D Synchronized Map** — Switch seamlessly between the 3D Arena and an interactive 2D canvas seat map backed by a single deterministic arena geometry source (`src/lib/arena.ts`).
- **Dynamic Pricing Breakdown** — Row-tiered seat pricing with itemized booking fees, taxes, and discounts.
- **Booking Cart & Timed Holds** — 10-minute server-backed seat holds to prevent double bookings.
- **Test Checkout & Razorpay Support** — Built-in test checkout mode alongside optional Razorpay payment gateway integration.
- **Digital QR Ticket Confirmation** — Instant booking confirmation page with a scannable QR code, printable layout, and downloadable PNG e-ticket.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **3D & Graphics:** Three.js, `@react-three/fiber`, `@react-three/drei`
- **Styling & Animation:** Tailwind CSS v4, Framer Motion
- **Database & ORM:** PostgreSQL (`pg`), Drizzle ORM (`drizzle-orm`, `drizzle-kit`)
- **Ticketing:** `qrcode` for digital e-ticket generation

---

## Project Structure

```text
src/
├── app/
│   ├── api/                  # REST endpoints (events, holds, cart, checkout, bookings, health)
│   ├── booking/[ref]/        # Digital QR ticket confirmation & PNG download
│   ├── events/
│   │   ├── page.tsx          # Event listing page
│   │   └── [slug]/
│   │       ├── page.tsx      # 3D/2D seat selection experience
│   │       ├── summary/      # Booking summary & cart review
│   │       └── checkout/     # Customer details & payment/test checkout
│   ├── globals.css           # Midnight Indigo theme tokens & global styles
│   ├── layout.tsx            # Root metadata & fonts
│   └── page.tsx              # Landing page entry
├── components/
│   ├── arena/                # ArenaScene.tsx (3D), ArenaView.tsx, SeatMap2D.tsx (2D)
│   ├── booking/              # BookingExperience.tsx, CartParts.tsx
│   ├── landing/              # Landing.tsx
│   └── ui/                   # Shared.tsx (Navbar, Logo, NeonBackground, TicketIcon, Spinner)
├── db/                       # Drizzle schema and database connection
└── lib/                      # Deterministic arena geometry, pricing, seeding, server/client helpers
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm
- PostgreSQL database (configured via `.env` / `DATABASE_URL` if using persistent DB features)

### Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

3. **Type-check & build for production:**
   ```bash
   npm run typecheck
   npm run build
   npm run start
   ```
