import { createInsertSchema } from "drizzle-zod";
import { integer, pgTable, serial, text, timestamp, date } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const vehiclesTable = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  ownerUserId: text("owner_user_id"),
  make: text("make").notNull(),
  model: text("model").notNull(),
  year: integer("year").notNull(),
  trim: text("trim"),
  licensePlate: text("license_plate"),
  vin: text("vin"),
  purchaseDate: date("purchase_date", { mode: "string" }),
  currentMileage: integer("current_mileage").notNull().default(0),
  fuelType: text("fuel_type").notNull().default("gasoline"),
  currency: text("currency").notNull().default("PLN"),
  distanceUnit: text("distance_unit").notNull().default("km"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertVehicleSchema = createInsertSchema(vehiclesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehiclesTable.$inferSelect;