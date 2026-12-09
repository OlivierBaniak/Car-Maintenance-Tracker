import { createInsertSchema } from "drizzle-zod";
import { date, integer, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { vehiclesTable } from "./vehicle";

export const otherCostsTable = pgTable("other_costs", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id").notNull().references(() => vehiclesTable.id),
  date: date("date", { mode: "string" }).notNull(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  amount: real("amount").notNull(),
  mileage: integer("mileage"),
  currency: text("currency").notNull().default("PLN"),
  vendor: text("vendor"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertOtherCostSchema = createInsertSchema(otherCostsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertOtherCost = z.infer<typeof insertOtherCostSchema>;
export type OtherCost = typeof otherCostsTable.$inferSelect;
