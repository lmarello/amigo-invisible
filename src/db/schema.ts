import {
  date,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
  uuid,
} from "drizzle-orm/pg-core";

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const draws = pgTable(
  "draws",
  {
    id: uuid("id").primaryKey(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    // ID aleatorio del link que recibe la familia.
    publicId: text("public_id").notNull().unique(),
    status: text("status", { enum: ["active", "cancelled"] }).notNull().default("active"),
    title: text("title").notNull(),
    eventDate: date("event_date", { mode: "string" }),
    budget: integer("budget"),
    message: text("message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("draws_group_idx").on(t.groupId)],
);

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").primaryKey(),
    drawId: uuid("draw_id")
      .notNull()
      .references(() => draws.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    // ID cifrado de la persona a la que le regala. Nunca se guarda en claro.
    sealedResult: text("sealed_result").notNull(),
    revealedAt: timestamp("revealed_at", { withTimezone: true }),
    // No se borra: deja a la vista que el organizador rehabilitó a esta persona.
    reenabledAt: timestamp("reenabled_at", { withTimezone: true }),
    retryHash: text("retry_hash"),
    retryUntil: timestamp("retry_until", { withTimezone: true }),
  },
  (t) => [uniqueIndex("participants_draw_name_idx").on(t.drawId, t.nameKey)],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});
