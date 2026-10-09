import { createInsertSchema } from "drizzle-zod";
import { date, integer, jsonb, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { vehiclesTable } from "./vehicle";

export type MaintenancePart = {
  name: string;
  price: number;
  isUnitemized?: boolean;
};

export const maintenanceRecordsTable = pgTable("maintenance_records", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id").notNull().references(() => vehiclesTable.id),
  date: date("date", { mode: "string" }).notNull(),
  mileage: integer("mileage").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  provider: text("provider"),
  laborCost: real("labor_cost").notNull().default(0),
  partsCost: real("parts_cost").notNull().default(0),
  partsDetails: jsonb("parts_details").$type<MaintenancePart[]>().notNull().default([]),
  otherCost: real("other_cost").notNull().default(0),
  totalCost: real("total_cost").notNull().default(0),
  currency: text("currency").notNull().default("PLN"),
  isDiy: integer("is_diy").notNull().default(0),
  receiptUrl: text("receipt_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertMaintenanceRecordSchema = createInsertSchema(maintenanceRecordsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertMaintenanceRecord = z.infer<typeof insertMaintenanceRecordSchema>;
export type MaintenanceRecord = typeof maintenanceRecordsTable.$inferSelect;