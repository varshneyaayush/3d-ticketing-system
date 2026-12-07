import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const venues = pgTable("venues", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  address: text("address").notNull(),
  capacity: integer("capacity").notNull(),
});

export const seatSections = pgTable(
  "seat_sections",
  {
    id: serial("id").primaryKey(),
    venueId: integer("venue_id").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    tier: text("tier").notNull(),
    rowsCount: integer("rows_count").notNull(),
    seatCount: integer("seat_count").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (t) => [uniqueIndex("seat_sections_venue_code").on(t.venueId, t.code)],
);

export const seats = pgTable(
  "seats",
  {
    id: serial("id").primaryKey(),
    venueId: integer("venue_id").notNull(),
    sectionCode: text("section_code").notNull(),
    code: text("code").notNull(),
    row: text("row").notNull(),
    rowIndex: integer("row_index").notNull(),
    number: integer("number").notNull(),
    idx: integer("idx").notNull(),
  },
  (t) => [uniqueIndex("seats_venue_code").on(t.venueId, t.code)],
);

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  venueId: integer("venue_id").notNull(),
  name: text("name").notNull(),
  artist: text("artist").notNull(),
  genre: text("genre").notNull(),
  description: text("description").notNull(),
  image: text("image").notNull(),
  startsAt: timestamp("starts_at").notNull(),
  feeBps: integer("fee_bps").notNull().default(500),
  taxBps: integer("tax_bps").notNull().default(1800),
  bulkMinQty: integer("bulk_min_qty").notNull().default(4),
  bulkDiscountBps: integer("bulk_discount_bps").notNull().default(800),
  maxSeats: integer("max_seats").notNull().default(6),
});

export const eventSectionPrices = pgTable(
  "event_section_prices",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id").notNull(),
    sectionCode: text("section_code").notNull(),
    basePrice: integer("base_price").notNull(),
  },
  (t) => [uniqueIndex("esp_event_section").on(t.eventId, t.sectionCode)],
);

export const eventSeats = pgTable(
  "event_seats",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id").notNull(),
    seatCode: text("seat_code").notNull(),
    sectionCode: text("section_code").notNull(),
    idx: integer("idx").notNull(),
    // available | held | reserved | sold | unavailable
    status: text("status").notNull().default("available"),
    price: integer("price").notNull(),
    holdToken: text("hold_token"),
    holdExpiresAt: timestamp("hold_expires_at"),
    bookingId: integer("booking_id"),
  },
  (t) => [
    uniqueIndex("event_seats_event_code").on(t.eventId, t.seatCode),
    index("event_seats_event_idx").on(t.eventId, t.idx),
    index("event_seats_hold").on(t.eventId, t.holdToken),
  ],
);

export const bookings = pgTable("bookings", {
  id: serial("id").primaryKey(),
  ref: text("ref").notNull().unique(),
  eventId: integer("event_id").notNull(),
  userId: integer("user_id"),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  customerPhone: text("customer_phone").notNull(),
  subtotal: integer("subtotal").notNull(),
  fee: integer("fee").notNull(),
  tax: integer("tax").notNull(),
  discount: integer("discount").notNull(),
  total: integer("total").notNull(),
  // pending | confirmed | cancelled
  status: text("status").notNull().default("pending"),
  clientId: text("client_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const bookingSeats = pgTable("booking_seats", {
  id: serial("id").primaryKey(),
  bookingId: integer("booking_id").notNull(),
  seatCode: text("seat_code").notNull(),
  sectionCode: text("section_code").notNull(),
  row: text("row").notNull(),
  number: integer("number").notNull(),
  price: integer("price").notNull(),
});

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  bookingId: integer("booking_id").notNull(),
  // test | razorpay
  provider: text("provider").notNull(),
  providerOrderId: text("provider_order_id"),
  providerPaymentId: text("provider_payment_id"),
  amount: integer("amount").notNull(),
  // pending | succeeded | failed
  status: text("status").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
