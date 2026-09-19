import { Router, type IRouter } from "express";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  fuelEntriesTable,
  maintenanceRecordsTable,
  remindersTable,
  vehiclesTable,
} from "@workspace/db";
import {
  CreateFuelEntryBody,
  CreateFuelEntryResponse,
  CreateMaintenanceRecordBody,
  CreateMaintenanceRecordResponse,
  CreateReminderBody,
  CreateReminderResponse,
  DeleteFuelEntryParams,
  DeleteMaintenanceRecordParams,
  DeleteReminderParams,
  GetActivityQueryParams,
  GetActivityResponse,
  GetDashboardResponse,
  GetFuelEntryParams,
  GetFuelEntryResponse,
  GetMaintenanceRecordParams,
  GetMaintenanceRecordResponse,
  GetVehicleResponse,
  ListFuelEntriesQueryParams,
  ListFuelEntriesResponse,
  ListMaintenanceRecordsQueryParams,
  ListMaintenanceRecordsResponse,
  ListRemindersResponse,
  UpdateFuelEntryBody,
  UpdateFuelEntryParams,
  UpdateFuelEntryResponse,
  UpdateMaintenanceRecordBody,
  UpdateMaintenanceRecordParams,
  UpdateMaintenanceRecordResponse,
  UpdateReminderBody,
  UpdateReminderParams,
  UpdateReminderResponse,
  UpsertVehicleBody,
  UpsertVehicleResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
const VEHICLE_ID = 1;

function dateString(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value;
}

function nowDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function addMonths(dateValue: string, months: number): string {
  const date = new Date(`${dateValue}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

function reminderStatus(
  reminder: typeof remindersTable.$inferSelect,
  currentMileage: number,
): "upcoming" | "due" | "overdue" {
  const today = nowDateString();
  const isOverdue =
    (reminder.nextDueMileage != null && reminder.nextDueMileage < currentMileage) ||
    (reminder.nextDueDate != null && reminder.nextDueDate < today);
  if (isOverdue) return "overdue";
  const isDue =
    (reminder.nextDueMileage != null && reminder.nextDueMileage <= currentMileage + 1000) ||
    (reminder.nextDueDate != null && reminder.nextDueDate <= addMonths(today, 1));
  return isDue ? "due" : "upcoming";
}

async function getVehicle() {
  const [vehicle] = await db
    .select()
    .from(vehiclesTable)
    .where(eq(vehiclesTable.id, VEHICLE_ID))
    .limit(1);
  return vehicle;
}

async function getCurrency(): Promise<string> {
  const vehicle = await getVehicle();
  return vehicle?.currency ?? "PLN";
}

function maintenanceResponse(record: typeof maintenanceRecordsTable.$inferSelect) {
  return {
    ...record,
    isDiy: Boolean(record.isDiy),
  };
}

function fuelResponse(
  record: typeof fuelEntriesTable.$inferSelect,
  economy: number | null = record.calculatedEconomy,
) {
  return {
    ...record,
    isFullTank: Boolean(record.isFullTank),
    calculatedEconomy: economy,
  };
}

function reminderResponse(
  reminder: typeof remindersTable.$inferSelect,
  currentMileage: number,
) {
  return {
    ...reminder,
    status: reminderStatus(reminder, currentMileage),
  };
}

async function fuelWithEconomy() {
  const rows = await db
    .select()
    .from(fuelEntriesTable)
    .where(eq(fuelEntriesTable.vehicleId, VEHICLE_ID))
    .orderBy(asc(fuelEntriesTable.mileage));
  let previousFullTank: typeof rows[number] | undefined;
  return rows.map((row) => {
    let economy: number | null = row.calculatedEconomy;
    if (row.isFullTank && previousFullTank && row.mileage > previousFullTank.mileage) {
      economy = Number(((row.liters / (row.mileage - previousFullTank.mileage)) * 100).toFixed(2));
    }
    if (row.isFullTank) previousFullTank = row;
    return fuelResponse(row, economy);
  });
}

router.get("/vehicle", async (_req, res): Promise<void> => {
  const vehicle = await getVehicle();
  if (!vehicle) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  res.json(GetVehicleResponse.parse(vehicle));
});

router.put("/vehicle", async (req, res): Promise<void> => {
  const parsed = UpsertVehicleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const data = {
    ...parsed.data,
    purchaseDate: dateString(parsed.data.purchaseDate),
    distanceUnit: "km",
  } as const;
  const current = await getVehicle();
  const [vehicle] = current
    ? await db.update(vehiclesTable).set(data).where(eq(vehiclesTable.id, VEHICLE_ID)).returning()
    : await db.insert(vehiclesTable).values({ ...data, id: VEHICLE_ID }).returning();
  res.json(UpsertVehicleResponse.parse(vehicle));
});

router.get("/dashboard", async (_req, res): Promise<void> => {
  const vehicle = await getVehicle();
  const maintenance = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(eq(maintenanceRecordsTable.vehicleId, VEHICLE_ID));
  const fuel = await fuelWithEconomy();
  const reminders = await db
    .select()
    .from(remindersTable)
    .where(eq(remindersTable.vehicleId, VEHICLE_ID))
    .orderBy(asc(remindersTable.nextDueDate));
  const totalMaintenanceCost = maintenance.reduce((sum, row) => sum + Number(row.totalCost), 0);
  const totalFuelCost = fuel.reduce((sum, row) => sum + Number(row.totalCost), 0);
  const economyValues = fuel
    .map((row) => row.calculatedEconomy)
    .filter((value): value is number => value != null);
  const averageEconomy =
    economyValues.length > 0
      ? Number((economyValues.reduce((sum, value) => sum + value, 0) / economyValues.length).toFixed(2))
      : null;
  const currentMileage = vehicle?.currentMileage ?? Math.max(0, ...maintenance.map((row) => row.mileage), ...fuel.map((row) => row.mileage));
  res.json(
    GetDashboardResponse.parse({
      totalMaintenanceCost: Number(totalMaintenanceCost.toFixed(2)),
      totalFuelCost: Number(totalFuelCost.toFixed(2)),
      totalCost: Number((totalMaintenanceCost + totalFuelCost).toFixed(2)),
      averageEconomy,
      currentMileage,
      maintenanceCount: maintenance.length,
      fuelEntryCount: fuel.length,
      upcomingReminders: reminders
        .map((row) => reminderResponse(row, currentMileage))
        .sort((a, b) => (a.status === "overdue" ? -1 : b.status === "overdue" ? 1 : 0)),
    }),
  );
});

router.get("/activity", async (req, res): Promise<void> => {
  const parsed = GetActivityQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const maintenance = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(eq(maintenanceRecordsTable.vehicleId, VEHICLE_ID))
    .orderBy(desc(maintenanceRecordsTable.date))
    .limit(parsed.data.limit);
  const fuel = await db
    .select()
    .from(fuelEntriesTable)
    .where(eq(fuelEntriesTable.vehicleId, VEHICLE_ID))
    .orderBy(desc(fuelEntriesTable.date))
    .limit(parsed.data.limit);
  const currency = await getCurrency();
  const activity = [
    ...maintenance.map((row) => ({
      id: `maintenance-${row.id}`,
      type: "maintenance" as const,
      title: row.title,
      date: row.date,
      amount: Number(row.totalCost),
      currency: row.currency || currency,
      mileage: row.mileage,
    })),
    ...fuel.map((row) => ({
      id: `fuel-${row.id}`,
      type: "fuel" as const,
      title: row.station ? `Fuel at ${row.station}` : "Fuel fill-up",
      date: row.date,
      amount: Number(row.totalCost),
      currency: row.currency || currency,
      mileage: row.mileage,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, parsed.data.limit);
  res.json(GetActivityResponse.parse(activity));
});

router.get("/maintenance-records", async (req, res): Promise<void> => {
  const parsed = ListMaintenanceRecordsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const filters = [eq(maintenanceRecordsTable.vehicleId, VEHICLE_ID)];
  if (parsed.data.category) filters.push(eq(maintenanceRecordsTable.category, parsed.data.category));
  if (parsed.data.search) {
    filters.push(
      or(
        ilike(maintenanceRecordsTable.title, `%${parsed.data.search}%`),
        ilike(maintenanceRecordsTable.description, `%${parsed.data.search}%`),
        ilike(maintenanceRecordsTable.provider, `%${parsed.data.search}%`),
      ) as never,
    );
  }
  const rows = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(and(...filters))
    .orderBy(desc(maintenanceRecordsTable.date), desc(maintenanceRecordsTable.id))
    .limit(parsed.data.limit);
  res.json(ListMaintenanceRecordsResponse.parse(rows.map(maintenanceResponse)));
});

router.post("/maintenance-records", async (req, res): Promise<void> => {
  const parsed = CreateMaintenanceRecordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [record] = await db
    .insert(maintenanceRecordsTable)
    .values({
      vehicleId: VEHICLE_ID,
      date: dateString(parsed.data.date)!,
      mileage: parsed.data.mileage,
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      provider: parsed.data.provider ?? null,
      laborCost: parsed.data.laborCost,
      partsCost: parsed.data.partsCost,
      otherCost: parsed.data.otherCost,
      totalCost: parsed.data.laborCost + parsed.data.partsCost + parsed.data.otherCost,
      currency: await getCurrency(),
      isDiy: parsed.data.isDiy ? 1 : 0,
      receiptUrl: parsed.data.receiptUrl ?? null,
    })
    .returning();
  res.status(201).json(CreateMaintenanceRecordResponse.parse(maintenanceResponse(record)));
});

router.get("/maintenance-records/:id", async (req, res): Promise<void> => {
  const params = GetMaintenanceRecordParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [record] = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(and(eq(maintenanceRecordsTable.id, params.data.id), eq(maintenanceRecordsTable.vehicleId, VEHICLE_ID)));
  if (!record) {
    res.status(404).json({ error: "Maintenance record not found" });
    return;
  }
  res.json(GetMaintenanceRecordResponse.parse(maintenanceResponse(record)));
});

router.patch("/maintenance-records/:id", async (req, res): Promise<void> => {
  const params = UpdateMaintenanceRecordParams.safeParse(req.params);
  const parsed = UpdateMaintenanceRecordBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [record] = await db
    .update(maintenanceRecordsTable)
    .set({
      date: dateString(parsed.data.date)!,
      mileage: parsed.data.mileage,
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      provider: parsed.data.provider ?? null,
      laborCost: parsed.data.laborCost,
      partsCost: parsed.data.partsCost,
      otherCost: parsed.data.otherCost,
      totalCost: parsed.data.laborCost + parsed.data.partsCost + parsed.data.otherCost,
      isDiy: parsed.data.isDiy ? 1 : 0,
      receiptUrl: parsed.data.receiptUrl ?? null,
    })
    .where(and(eq(maintenanceRecordsTable.id, params.data.id), eq(maintenanceRecordsTable.vehicleId, VEHICLE_ID)))
    .returning();
  if (!record) {
    res.status(404).json({ error: "Maintenance record not found" });
    return;
  }
  res.json(UpdateMaintenanceRecordResponse.parse(maintenanceResponse(record)));
});

router.delete("/maintenance-records/:id", async (req, res): Promise<void> => {
  const params = DeleteMaintenanceRecordParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(maintenanceRecordsTable)
    .where(and(eq(maintenanceRecordsTable.id, params.data.id), eq(maintenanceRecordsTable.vehicleId, VEHICLE_ID)))
    .returning({ id: maintenanceRecordsTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Maintenance record not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/fuel-entries", async (req, res): Promise<void> => {
  const parsed = ListFuelEntriesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const rows = await fuelWithEconomy();
  res.json(ListFuelEntriesResponse.parse(rows.slice(0, parsed.data.limit)));
});

router.post("/fuel-entries", async (req, res): Promise<void> => {
  const parsed = CreateFuelEntryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [entry] = await db
    .insert(fuelEntriesTable)
    .values({
      vehicleId: VEHICLE_ID,
      date: dateString(parsed.data.date)!,
      mileage: parsed.data.mileage,
      liters: parsed.data.liters,
      pricePerLiter: parsed.data.pricePerLiter,
      totalCost: Number((parsed.data.liters * parsed.data.pricePerLiter).toFixed(2)),
      currency: await getCurrency(),
      station: parsed.data.station ?? null,
      notes: parsed.data.notes ?? null,
      isFullTank: parsed.data.isFullTank ? 1 : 0,
      calculatedEconomy: null,
    })
    .returning();
  const response = (await fuelWithEconomy()).find((row) => row.id === entry.id) ?? fuelResponse(entry);
  res.status(201).json(CreateFuelEntryResponse.parse(response));
});

router.get("/fuel-entries/:id", async (req, res): Promise<void> => {
  const params = GetFuelEntryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [entry] = await db
    .select()
    .from(fuelEntriesTable)
    .where(and(eq(fuelEntriesTable.id, params.data.id), eq(fuelEntriesTable.vehicleId, VEHICLE_ID)));
  if (!entry) {
    res.status(404).json({ error: "Fuel entry not found" });
    return;
  }
  const response = (await fuelWithEconomy()).find((row) => row.id === entry.id) ?? fuelResponse(entry);
  res.json(GetFuelEntryResponse.parse(response));
});

router.patch("/fuel-entries/:id", async (req, res): Promise<void> => {
  const params = UpdateFuelEntryParams.safeParse(req.params);
  const parsed = UpdateFuelEntryBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [entry] = await db
    .update(fuelEntriesTable)
    .set({
      date: dateString(parsed.data.date)!,
      mileage: parsed.data.mileage,
      liters: parsed.data.liters,
      pricePerLiter: parsed.data.pricePerLiter,
      totalCost: Number((parsed.data.liters * parsed.data.pricePerLiter).toFixed(2)),
      station: parsed.data.station ?? null,
      notes: parsed.data.notes ?? null,
      isFullTank: parsed.data.isFullTank ? 1 : 0,
    })
    .where(and(eq(fuelEntriesTable.id, params.data.id), eq(fuelEntriesTable.vehicleId, VEHICLE_ID)))
    .returning();
  if (!entry) {
    res.status(404).json({ error: "Fuel entry not found" });
    return;
  }
  const response = (await fuelWithEconomy()).find((row) => row.id === entry.id) ?? fuelResponse(entry);
  res.json(UpdateFuelEntryResponse.parse(response));
});

router.delete("/fuel-entries/:id", async (req, res): Promise<void> => {
  const params = DeleteFuelEntryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(fuelEntriesTable)
    .where(and(eq(fuelEntriesTable.id, params.data.id), eq(fuelEntriesTable.vehicleId, VEHICLE_ID)))
    .returning({ id: fuelEntriesTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Fuel entry not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/reminders", async (_req, res): Promise<void> => {
  const vehicle = await getVehicle();
  const rows = await db
    .select()
    .from(remindersTable)
    .where(eq(remindersTable.vehicleId, VEHICLE_ID))
    .orderBy(asc(remindersTable.nextDueDate), asc(remindersTable.nextDueMileage));
  res.json(ListRemindersResponse.parse(rows.map((row) => reminderResponse(row, vehicle?.currentMileage ?? 0))));
});

router.post("/reminders", async (req, res): Promise<void> => {
  const parsed = CreateReminderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [reminder] = await db
    .insert(remindersTable)
    .values({
      vehicleId: VEHICLE_ID,
      title: parsed.data.title,
      category: parsed.data.category,
      intervalKm: parsed.data.intervalKm ?? null,
      intervalMonths: parsed.data.intervalMonths ?? null,
      nextDueMileage: parsed.data.nextDueMileage ?? null,
      nextDueDate: dateString(parsed.data.nextDueDate),
    })
    .returning();
  const vehicle = await getVehicle();
  res.status(201).json(CreateReminderResponse.parse(reminderResponse(reminder, vehicle?.currentMileage ?? 0)));
});

router.patch("/reminders/:id", async (req, res): Promise<void> => {
  const params = UpdateReminderParams.safeParse(req.params);
  const parsed = UpdateReminderBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [reminder] = await db
    .update(remindersTable)
    .set({
      title: parsed.data.title,
      category: parsed.data.category,
      intervalKm: parsed.data.intervalKm ?? null,
      intervalMonths: parsed.data.intervalMonths ?? null,
      nextDueMileage: parsed.data.nextDueMileage ?? null,
      nextDueDate: dateString(parsed.data.nextDueDate),
    })
    .where(and(eq(remindersTable.id, params.data.id), eq(remindersTable.vehicleId, VEHICLE_ID)))
    .returning();
  if (!reminder) {
    res.status(404).json({ error: "Reminder not found" });
    return;
  }
  const vehicle = await getVehicle();
  res.json(UpdateReminderResponse.parse(reminderResponse(reminder, vehicle?.currentMileage ?? 0)));
});

router.delete("/reminders/:id", async (req, res): Promise<void> => {
  const params = DeleteReminderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(remindersTable)
    .where(and(eq(remindersTable.id, params.data.id), eq(remindersTable.vehicleId, VEHICLE_ID)))
    .returning({ id: remindersTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Reminder not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;