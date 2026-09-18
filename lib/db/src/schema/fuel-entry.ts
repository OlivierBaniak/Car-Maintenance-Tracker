import { createInsertSchema } from "drizzle-zod";
import { date, integer, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { vehiclesTable } from "./vehicle";

export const fuelEntriesTable = pgTable("fuel_entries", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id").notNull().references(() => vehiclesTable.id),
  date: date("date", { mode: "string" }).notNull(),
  mileage: integer("mileage").notNull(),
  liters: real("liters").notNull(),
  pricePerLiter: real("price_per_liter").notNull(),
  totalCost: real("total_cost").notNull(),
  currency: text("currency").notNull().default("EUR"),
  station: text("station"),
  notes: text("notes"),
  isFullTank: integer("is_full_tank").notNull().default(1),
  calculatedEconomy: real("calculated_economy"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertFuelEntrySchema = createInsertSchema(fuelEntriesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertFuelEntry = z.infer<typeof insertFuelEntrySchema>;
export type FuelEntry = typeof fuelEntriesTable.$inferSelect;