import { Router, type IRouter, type Request, type Response } from "express";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { clerkClient } from "@clerk/express";
import { db } from "@workspace/db";
import { requireAuth } from "../middlewares/authMiddleware";
import {
  fuelEntriesTable,
  maintenanceRecordsTable,
  otherCostsTable,
  remindersTable,
  vehiclesTable,
} from "@workspace/db";
import {
  CreateFuelEntryBody,
  CreateFuelEntryResponse,
  CreateMaintenanceRecordBody,
  CreateMaintenanceRecordResponse,
  CreateOtherCostBody,
  CreateOtherCostResponse,
  CreateReminderBody,
  CreateReminderResponse,
  CreateVehicleBody,
  CreateVehicleResponse,
  DeleteFuelEntryParams,
  DeleteMaintenanceRecordParams,
  DeleteOtherCostParams,
  DeleteReminderParams,
  ExportVehicleDataResponse,
  ExportVehicleDataBody,
  GetActivityQueryParams,
  GetActivityResponse,
  GetDashboardResponse,
  GetFuelStatisticsResponse,
  GetTimelineResponse,
  GetFuelEntryParams,
  GetFuelEntryResponse,
  GetMaintenanceStatisticsResponse,
  GetMaintenanceRecordParams,
  GetMaintenanceRecordResponse,
  GetOtherCostParams,
  GetOtherCostResponse,
  GetOtherCostStatisticsResponse,
  GetVehicleResponse,
  ListFuelEntriesQueryParams,
  ListFuelEntriesResponse,
  ListMaintenanceRecordsQueryParams,
  ListMaintenanceRecordsResponse,
  ListOtherCostsQueryParams,
  ListOtherCostsResponse,
  ListRemindersResponse,
  ListVehiclesResponse,
  UpdateFuelEntryBody,
  UpdateFuelEntryParams,
  UpdateFuelEntryResponse,
  UpdateMaintenanceRecordBody,
  UpdateMaintenanceRecordParams,
  UpdateMaintenanceRecordResponse,
  UpdateOtherCostBody,
  UpdateOtherCostParams,
  UpdateOtherCostResponse,
  UpdateReminderBody,
  UpdateReminderParams,
  UpdateReminderResponse,
  UpsertVehicleBody,
  UpsertVehicleResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function getActiveVehicleId(req: Request): number {
  return req.activeVehicleId ?? 0;
}

function requireActiveVehicle(req: Request, res: Response): number | null {
  const vehicleId = getActiveVehicleId(req);
  if (vehicleId > 0) return vehicleId;
  res.status(409).json({ error: "Add a vehicle before creating car records" });
  return null;
}

router.use(requireAuth);
router.use(async (req, _res, next): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    next(new Error("Authenticated user is missing"));
    return;
  }

  const [legacyVehicle] = await db
    .select({ id: vehiclesTable.id })
    .from(vehiclesTable)
    .where(isNull(vehiclesTable.ownerUserId))
    .limit(1);
  if (legacyVehicle) {
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('car-maintenance-tracker-legacy-owner'))`,
      );
      await tx
        .update(vehiclesTable)
        .set({ ownerUserId: userId })
        .where(isNull(vehiclesTable.ownerUserId));
    });
  }

  const ownedVehicles = await db
    .select({ id: vehiclesTable.id })
    .from(vehiclesTable)
    .where(eq(vehiclesTable.ownerUserId, userId))
    .orderBy(asc(vehiclesTable.id));
  const requestedVehicleId = Number(req.header("x-vehicle-id"));
  const selectedVehicle = ownedVehicles.find(
    (vehicle) => vehicle.id === requestedVehicleId,
  );
  req.activeVehicleId = selectedVehicle?.id ?? ownedVehicles[0]?.id ?? 0;
  next();
});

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

async function getVehicle(vehicleId: number, ownerUserId: string) {
  const [vehicle] = await db
    .select()
    .from(vehiclesTable)
    .where(
      and(
        eq(vehiclesTable.id, vehicleId),
        eq(vehiclesTable.ownerUserId, ownerUserId),
      ),
    )
    .limit(1);
  return vehicle;
}

async function getCurrency(vehicleId: number, ownerUserId: string): Promise<string> {
  const vehicle = await getVehicle(vehicleId, ownerUserId);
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

async function fuelWithEconomy(vehicleId: number) {
  const rows = await db
    .select()
    .from(fuelEntriesTable)
    .where(eq(fuelEntriesTable.vehicleId, vehicleId))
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

type FuelPeriodTotals = {
  totalCost: number;
  totalLiters: number;
  fillUpCount: number;
};

function toFuelPeriodSummaries(periods: Map<string, FuelPeriodTotals>) {
  return [...periods.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([period, totals]) => ({
      period,
      totalCost: Number(totals.totalCost.toFixed(2)),
      totalLiters: Number(totals.totalLiters.toFixed(2)),
      averagePricePerLiter: Number((totals.totalCost / totals.totalLiters).toFixed(3)),
      fillUpCount: totals.fillUpCount,
    }));
}

type MaintenancePeriodTotals = {
  totalCost: number;
  recordCount: number;
};

function toMaintenancePeriodSummaries(periods: Map<string, MaintenancePeriodTotals>) {
  return [...periods.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([period, totals]) => ({
      period,
      totalCost: Number(totals.totalCost.toFixed(2)),
      recordCount: totals.recordCount,
    }));
}

router.get("/vehicle", async (req, res): Promise<void> => {
  const vehicle = await getVehicle(getActiveVehicleId(req), req.userId!);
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
    ownerUserId: req.userId!,
    purchaseDate: dateString(parsed.data.purchaseDate),
    distanceUnit: "km",
  } as const;
  const vehicleId = getActiveVehicleId(req);
  const current = vehicleId ? await getVehicle(vehicleId, req.userId!) : undefined;
  const [vehicle] = current
    ? await db
        .update(vehiclesTable)
        .set(data)
        .where(and(eq(vehiclesTable.id, vehicleId), eq(vehiclesTable.ownerUserId, req.userId!)))
        .returning()
    : await db.insert(vehiclesTable).values(data).returning();
  res.json(UpsertVehicleResponse.parse(vehicle));
});

router.get("/vehicles", async (req, res): Promise<void> => {
  const vehicles = await db
    .select()
    .from(vehiclesTable)
    .where(eq(vehiclesTable.ownerUserId, req.userId!))
    .orderBy(asc(vehiclesTable.id));
  res.json(ListVehiclesResponse.parse(vehicles));
});

router.post("/vehicles", async (req, res): Promise<void> => {
  const parsed = CreateVehicleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [vehicle] = await db.insert(vehiclesTable).values({
    ...parsed.data,
    ownerUserId: req.userId!,
    purchaseDate: dateString(parsed.data.purchaseDate),
    distanceUnit: "km",
  }).returning();
  res.status(201).json(CreateVehicleResponse.parse(vehicle));
});

router.delete("/vehicles/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "Invalid vehicle ID" });
    return;
  }
  const deleted = await db.transaction(async (tx) => {
    const [vehicle] = await tx.select({ id: vehiclesTable.id })
      .from(vehiclesTable)
      .where(and(eq(vehiclesTable.id, id), eq(vehiclesTable.ownerUserId, req.userId!)))
      .limit(1);
    if (!vehicle) return false;
    await tx.delete(maintenanceRecordsTable).where(eq(maintenanceRecordsTable.vehicleId, id));
    await tx.delete(fuelEntriesTable).where(eq(fuelEntriesTable.vehicleId, id));
    await tx.delete(otherCostsTable).where(eq(otherCostsTable.vehicleId, id));
    await tx.delete(remindersTable).where(eq(remindersTable.vehicleId, id));
    await tx.delete(vehiclesTable)
      .where(and(eq(vehiclesTable.id, id), eq(vehiclesTable.ownerUserId, req.userId!)));
    return true;
  });
  if (!deleted) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  res.sendStatus(204);
});

router.delete("/account", async (req, res): Promise<void> => {
  await db.transaction(async (tx) => {
    const vehicles = await tx.select({ id: vehiclesTable.id })
      .from(vehiclesTable)
      .where(eq(vehiclesTable.ownerUserId, req.userId!));
    const vehicleIds = vehicles.map((vehicle) => vehicle.id);
    if (vehicleIds.length) {
      await tx.delete(maintenanceRecordsTable).where(inArray(maintenanceRecordsTable.vehicleId, vehicleIds));
      await tx.delete(fuelEntriesTable).where(inArray(fuelEntriesTable.vehicleId, vehicleIds));
      await tx.delete(otherCostsTable).where(inArray(otherCostsTable.vehicleId, vehicleIds));
      await tx.delete(remindersTable).where(inArray(remindersTable.vehicleId, vehicleIds));
      await tx.delete(vehiclesTable)
        .where(and(inArray(vehiclesTable.id, vehicleIds), eq(vehiclesTable.ownerUserId, req.userId!)));
    }
    await clerkClient.users.deleteUser(req.userId!);
  });
  res.sendStatus(204);
});

router.post("/export-data", async (req, res): Promise<void> => {
  const parsed = ExportVehicleDataBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const vehicleIds = parsed.data.vehicleIds;
  if (new Set(vehicleIds).size !== vehicleIds.length) {
    res.status(400).json({ error: "Vehicle IDs must not contain duplicates" });
    return;
  }
  const vehicles = await db
    .select()
    .from(vehiclesTable)
    .where(
      and(
        inArray(vehiclesTable.id, vehicleIds),
        eq(vehiclesTable.ownerUserId, req.userId!),
      ),
    );
  if (vehicles.length !== vehicleIds.length) {
    res.status(404).json({ error: "One or more selected vehicles were not found" });
    return;
  }
  const vehiclesById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const [maintenanceRows, fuelGroups, otherCostRows, reminderRows] = await Promise.all([
    db
      .select()
      .from(maintenanceRecordsTable)
      .where(inArray(maintenanceRecordsTable.vehicleId, vehicleIds))
      .orderBy(desc(maintenanceRecordsTable.date), desc(maintenanceRecordsTable.id)),
    Promise.all(vehicles.map(async (vehicle) => ({
      vehicleId: vehicle.id,
      entries: await fuelWithEconomy(vehicle.id),
    }))),
    db
      .select()
      .from(otherCostsTable)
      .where(inArray(otherCostsTable.vehicleId, vehicleIds))
      .orderBy(desc(otherCostsTable.date), desc(otherCostsTable.id)),
    db
      .select()
      .from(remindersTable)
      .where(inArray(remindersTable.vehicleId, vehicleIds))
      .orderBy(asc(remindersTable.nextDueDate), asc(remindersTable.nextDueMileage)),
  ]);
  const fuelByVehicleId = new Map(fuelGroups.map((group) => [group.vehicleId, group.entries]));
  const exportData = vehicleIds.map((vehicleId) => {
    const vehicle = vehiclesById.get(vehicleId)!;
    return {
      vehicle,
      maintenanceRecords: maintenanceRows
        .filter((record) => record.vehicleId === vehicleId)
        .map((record) => ({ ...maintenanceResponse(record), currency: vehicle.currency })),
      fuelEntries: (fuelByVehicleId.get(vehicleId) ?? [])
        .map((entry) => ({ ...entry, currency: vehicle.currency })),
      otherCosts: otherCostRows
        .filter((record) => record.vehicleId === vehicleId)
        .map((record) => ({ ...record, currency: vehicle.currency })),
      reminders: reminderRows
        .filter((reminder) => reminder.vehicleId === vehicleId)
        .map((reminder) => reminderResponse(reminder, vehicle.currentMileage)),
    };
  });

  res.json(ExportVehicleDataResponse.parse({ vehicles: exportData }));
});

router.get("/dashboard", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const vehicle = await getVehicle(vehicleId, req.userId!);
  const maintenance = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(eq(maintenanceRecordsTable.vehicleId, vehicleId));
  const fuel = await fuelWithEconomy(vehicleId);
  const otherCosts = await db
    .select()
    .from(otherCostsTable)
    .where(eq(otherCostsTable.vehicleId, vehicleId));
  const reminders = await db
    .select()
    .from(remindersTable)
    .where(eq(remindersTable.vehicleId, vehicleId))
    .orderBy(asc(remindersTable.nextDueDate));
  const totalMaintenanceCost = maintenance.reduce((sum, row) => sum + Number(row.totalCost), 0);
  const totalFuelCost = fuel.reduce((sum, row) => sum + Number(row.totalCost), 0);
  const totalOtherCosts = otherCosts.reduce((sum, row) => sum + Number(row.amount), 0);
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
      totalOtherCosts: Number(totalOtherCosts.toFixed(2)),
      totalCost: Number((totalMaintenanceCost + totalFuelCost + totalOtherCosts).toFixed(2)),
      averageEconomy,
      currentMileage,
      maintenanceCount: maintenance.length,
      fuelEntryCount: fuel.length,
      otherCostCount: otherCosts.length,
      upcomingReminders: reminders
        .map((row) => reminderResponse(row, currentMileage))
        .sort((a, b) => (a.status === "overdue" ? -1 : b.status === "overdue" ? 1 : 0)),
    }),
  );
});

router.get("/activity", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const parsed = GetActivityQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const maintenance = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(eq(maintenanceRecordsTable.vehicleId, vehicleId))
    .orderBy(desc(maintenanceRecordsTable.date))
    .limit(parsed.data.limit);
  const fuel = await db
    .select()
    .from(fuelEntriesTable)
    .where(eq(fuelEntriesTable.vehicleId, vehicleId))
    .orderBy(desc(fuelEntriesTable.date))
    .limit(parsed.data.limit);
  const otherCosts = await db
    .select()
    .from(otherCostsTable)
    .where(eq(otherCostsTable.vehicleId, vehicleId))
    .orderBy(desc(otherCostsTable.date))
    .limit(parsed.data.limit);
  const currency = await getCurrency(vehicleId, req.userId!);
  const activity = [
    ...maintenance.map((row) => ({
      id: `maintenance-${row.id}`,
      type: "maintenance" as const,
      title: row.title,
      date: row.date,
      amount: Number(row.totalCost),
      currency,
      mileage: row.mileage,
    })),
    ...fuel.map((row) => ({
      id: `fuel-${row.id}`,
      type: "fuel" as const,
      title: row.station ? `Fuel at ${row.station}` : "Fuel fill-up",
      date: row.date,
      amount: Number(row.totalCost),
      currency,
      mileage: row.mileage,
    })),
    ...otherCosts.map((row) => ({
      id: `other-cost-${row.id}`,
      type: "other-cost" as const,
      title: row.title,
      date: row.date,
      amount: Number(row.amount),
      currency,
      mileage: row.mileage,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, parsed.data.limit);
  res.json(GetActivityResponse.parse(activity));
});

router.get("/timeline", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const [maintenance, fuel, otherCosts, currency] = await Promise.all([
    db
      .select()
      .from(maintenanceRecordsTable)
      .where(eq(maintenanceRecordsTable.vehicleId, vehicleId)),
    db
      .select()
      .from(fuelEntriesTable)
      .where(eq(fuelEntriesTable.vehicleId, vehicleId)),
    db
      .select()
      .from(otherCostsTable)
      .where(eq(otherCostsTable.vehicleId, vehicleId)),
    getCurrency(vehicleId, req.userId!),
  ]);
  const entries = [
    ...maintenance.map((row) => ({
      id: `maintenance-${row.id}`,
      type: "maintenance" as const,
      title: row.title,
      date: row.date,
      amount: Number(row.totalCost),
      currency,
      mileage: row.mileage,
    })),
    ...fuel.map((row) => ({
      id: `fuel-${row.id}`,
      type: "fuel" as const,
      title: row.station ? `Fuel at ${row.station}` : "Fuel fill-up",
      date: row.date,
      amount: Number(row.totalCost),
      currency,
      mileage: row.mileage,
    })),
    ...otherCosts.map((row) => ({
      id: `other-cost-${row.id}`,
      type: "other-cost" as const,
      title: row.title,
      date: row.date,
      amount: Number(row.amount),
      currency,
      mileage: row.mileage,
    })),
  ].sort((left, right) =>
    right.date.localeCompare(left.date) || right.id.localeCompare(left.id),
  );

  res.json(GetTimelineResponse.parse(entries));
});

router.get("/maintenance-statistics", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const rows = await db
    .select({
      date: maintenanceRecordsTable.date,
      totalCost: maintenanceRecordsTable.totalCost,
    })
    .from(maintenanceRecordsTable)
    .where(eq(maintenanceRecordsTable.vehicleId, vehicleId));
  const monthly = new Map<string, MaintenancePeriodTotals>();
  const yearly = new Map<string, MaintenancePeriodTotals>();
  let totalCost = 0;

  for (const row of rows) {
    const amount = Number(row.totalCost);
    const monthKey = row.date.slice(0, 7);
    const yearKey = row.date.slice(0, 4);
    totalCost += amount;
    for (const [periods, key] of [[monthly, monthKey], [yearly, yearKey]] as const) {
      const totals = periods.get(key) ?? { totalCost: 0, recordCount: 0 };
      totals.totalCost += amount;
      totals.recordCount += 1;
      periods.set(key, totals);
    }
  }

  res.json(GetMaintenanceStatisticsResponse.parse({
    totalCost: Number(totalCost.toFixed(2)),
    averageCostPerService: rows.length > 0 ? Number((totalCost / rows.length).toFixed(2)) : null,
    recordCount: rows.length,
    monthly: toMaintenancePeriodSummaries(monthly),
    yearly: toMaintenancePeriodSummaries(yearly),
  }));
});

router.get("/other-cost-statistics", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const rows = await db
    .select({ date: otherCostsTable.date, amount: otherCostsTable.amount })
    .from(otherCostsTable)
    .where(eq(otherCostsTable.vehicleId, vehicleId));
  const monthly = new Map<string, MaintenancePeriodTotals>();
  const yearly = new Map<string, MaintenancePeriodTotals>();
  let totalCost = 0;
  for (const row of rows) {
    const amount = Number(row.amount);
    totalCost += amount;
    for (const [periods, key] of [[monthly, row.date.slice(0, 7)], [yearly, row.date.slice(0, 4)]] as const) {
      const totals = periods.get(key) ?? { totalCost: 0, recordCount: 0 };
      totals.totalCost += amount;
      totals.recordCount += 1;
      periods.set(key, totals);
    }
  }
  res.json(GetOtherCostStatisticsResponse.parse({
    totalCost: Number(totalCost.toFixed(2)),
    averageCostPerRecord: rows.length ? Number((totalCost / rows.length).toFixed(2)) : null,
    recordCount: rows.length,
    monthly: toMaintenancePeriodSummaries(monthly),
    yearly: toMaintenancePeriodSummaries(yearly),
  }));
});

router.get("/maintenance-records", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const parsed = ListMaintenanceRecordsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const filters = [eq(maintenanceRecordsTable.vehicleId, vehicleId)];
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
  const vehicleId = requireActiveVehicle(req, res);
  if (vehicleId === null) return;
  const parsed = CreateMaintenanceRecordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const partsDetails = parsed.data.partsDetails ?? [];
  const partsCost = parsed.data.partsDetails
    ? Number(partsDetails.reduce((sum, part) => sum + Math.round(part.price * 100), 0) / 100)
    : parsed.data.partsCost;
  const [record] = await db
    .insert(maintenanceRecordsTable)
    .values({
      vehicleId,
      date: dateString(parsed.data.date)!,
      mileage: parsed.data.mileage,
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      provider: parsed.data.provider ?? null,
      laborCost: parsed.data.laborCost,
      partsCost,
      partsDetails,
      otherCost: parsed.data.otherCost,
      totalCost: Number((parsed.data.laborCost + partsCost + parsed.data.otherCost).toFixed(2)),
      currency: await getCurrency(vehicleId, req.userId!),
      isDiy: parsed.data.isDiy ? 1 : 0,
      receiptUrl: parsed.data.receiptUrl ?? null,
    })
    .returning();
  res.status(201).json(CreateMaintenanceRecordResponse.parse(maintenanceResponse(record)));
});

router.get("/maintenance-records/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = GetMaintenanceRecordParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [record] = await db
    .select()
    .from(maintenanceRecordsTable)
    .where(and(eq(maintenanceRecordsTable.id, params.data.id), eq(maintenanceRecordsTable.vehicleId, vehicleId)));
  if (!record) {
    res.status(404).json({ error: "Maintenance record not found" });
    return;
  }
  res.json(GetMaintenanceRecordResponse.parse(maintenanceResponse(record)));
});

router.patch("/maintenance-records/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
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
  const partsDetails = parsed.data.partsDetails;
  const partsCost = partsDetails
    ? Number(partsDetails.reduce((sum, part) => sum + Math.round(part.price * 100), 0) / 100)
    : parsed.data.partsCost;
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
      partsCost,
      ...(partsDetails ? { partsDetails } : {}),
      otherCost: parsed.data.otherCost,
      totalCost: Number((parsed.data.laborCost + partsCost + parsed.data.otherCost).toFixed(2)),
      isDiy: parsed.data.isDiy ? 1 : 0,
      receiptUrl: parsed.data.receiptUrl ?? null,
    })
    .where(and(eq(maintenanceRecordsTable.id, params.data.id), eq(maintenanceRecordsTable.vehicleId, vehicleId)))
    .returning();
  if (!record) {
    res.status(404).json({ error: "Maintenance record not found" });
    return;
  }
  res.json(UpdateMaintenanceRecordResponse.parse(maintenanceResponse(record)));
});

router.delete("/maintenance-records/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = DeleteMaintenanceRecordParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(maintenanceRecordsTable)
    .where(and(eq(maintenanceRecordsTable.id, params.data.id), eq(maintenanceRecordsTable.vehicleId, vehicleId)))
    .returning({ id: maintenanceRecordsTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Maintenance record not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/fuel-entries", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const parsed = ListFuelEntriesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const rows = await fuelWithEconomy(vehicleId);
  res.json(ListFuelEntriesResponse.parse(rows.slice(0, parsed.data.limit)));
});

router.get("/fuel-statistics", async (req, res): Promise<void> => {
  const entries = await fuelWithEconomy(getActiveVehicleId(req));
  const monthly = new Map<string, FuelPeriodTotals>();
  const yearly = new Map<string, FuelPeriodTotals>();
  let totalCost = 0;
  let totalLiters = 0;

  for (const entry of entries) {
    const keys = [entry.date.slice(0, 7), entry.date.slice(0, 4)];
    totalCost += entry.totalCost;
    totalLiters += entry.liters;
    for (const [periods, key] of [[monthly, keys[0]], [yearly, keys[1]]] as const) {
      const totals = periods.get(key) ?? { totalCost: 0, totalLiters: 0, fillUpCount: 0 };
      totals.totalCost += entry.totalCost;
      totals.totalLiters += entry.liters;
      totals.fillUpCount += 1;
      periods.set(key, totals);
    }
  }

  res.json(GetFuelStatisticsResponse.parse({
    totalCost: Number(totalCost.toFixed(2)),
    totalLiters: Number(totalLiters.toFixed(2)),
    averagePricePerLiter: totalLiters > 0 ? Number((totalCost / totalLiters).toFixed(3)) : null,
    fillUpCount: entries.length,
    monthly: toFuelPeriodSummaries(monthly),
    yearly: toFuelPeriodSummaries(yearly),
  }));
});

router.post("/fuel-entries", async (req, res): Promise<void> => {
  const vehicleId = requireActiveVehicle(req, res);
  if (vehicleId === null) return;
  const parsed = CreateFuelEntryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [entry] = await db
    .insert(fuelEntriesTable)
    .values({
      vehicleId,
      date: dateString(parsed.data.date)!,
      mileage: parsed.data.mileage,
      liters: parsed.data.liters,
      pricePerLiter: parsed.data.pricePerLiter,
      totalCost: Number((parsed.data.liters * parsed.data.pricePerLiter).toFixed(2)),
      currency: await getCurrency(vehicleId, req.userId!),
      station: parsed.data.station ?? null,
      notes: parsed.data.notes ?? null,
      isFullTank: parsed.data.isFullTank ? 1 : 0,
      calculatedEconomy: null,
    })
    .returning();
  const response = (await fuelWithEconomy(vehicleId)).find((row) => row.id === entry.id) ?? fuelResponse(entry);
  res.status(201).json(CreateFuelEntryResponse.parse(response));
});

router.get("/fuel-entries/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = GetFuelEntryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [entry] = await db
    .select()
    .from(fuelEntriesTable)
    .where(and(eq(fuelEntriesTable.id, params.data.id), eq(fuelEntriesTable.vehicleId, vehicleId)));
  if (!entry) {
    res.status(404).json({ error: "Fuel entry not found" });
    return;
  }
  const response = (await fuelWithEconomy(vehicleId)).find((row) => row.id === entry.id) ?? fuelResponse(entry);
  res.json(GetFuelEntryResponse.parse(response));
});

router.patch("/fuel-entries/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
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
    .where(and(eq(fuelEntriesTable.id, params.data.id), eq(fuelEntriesTable.vehicleId, vehicleId)))
    .returning();
  if (!entry) {
    res.status(404).json({ error: "Fuel entry not found" });
    return;
  }
  const response = (await fuelWithEconomy(vehicleId)).find((row) => row.id === entry.id) ?? fuelResponse(entry);
  res.json(UpdateFuelEntryResponse.parse(response));
});

router.delete("/fuel-entries/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = DeleteFuelEntryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(fuelEntriesTable)
    .where(and(eq(fuelEntriesTable.id, params.data.id), eq(fuelEntriesTable.vehicleId, vehicleId)))
    .returning({ id: fuelEntriesTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Fuel entry not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/other-costs", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const parsed = ListOtherCostsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const filters = [eq(otherCostsTable.vehicleId, vehicleId)];
  if (parsed.data.category) filters.push(eq(otherCostsTable.category, parsed.data.category));
  if (parsed.data.search) {
    filters.push(
      or(
        ilike(otherCostsTable.title, `%${parsed.data.search}%`),
        ilike(otherCostsTable.vendor, `%${parsed.data.search}%`),
        ilike(otherCostsTable.notes, `%${parsed.data.search}%`),
      ) as never,
    );
  }
  const rows = await db
    .select()
    .from(otherCostsTable)
    .where(and(...filters))
    .orderBy(desc(otherCostsTable.date), desc(otherCostsTable.id))
    .limit(parsed.data.limit);
  res.json(ListOtherCostsResponse.parse(rows));
});

router.post("/other-costs", async (req, res): Promise<void> => {
  const vehicleId = requireActiveVehicle(req, res);
  if (vehicleId === null) return;
  const parsed = CreateOtherCostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [record] = await db
    .insert(otherCostsTable)
    .values({
      vehicleId,
      date: dateString(parsed.data.date)!,
      title: parsed.data.title,
      category: parsed.data.category,
      amount: parsed.data.amount,
      mileage: parsed.data.mileage ?? null,
      currency: await getCurrency(vehicleId, req.userId!),
      vendor: parsed.data.vendor ?? null,
      notes: parsed.data.notes ?? null,
    })
    .returning();
  res.status(201).json(CreateOtherCostResponse.parse(record));
});

router.get("/other-costs/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = GetOtherCostParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [record] = await db
    .select()
    .from(otherCostsTable)
    .where(and(eq(otherCostsTable.id, params.data.id), eq(otherCostsTable.vehicleId, vehicleId)));
  if (!record) {
    res.status(404).json({ error: "Other cost not found" });
    return;
  }
  res.json(GetOtherCostResponse.parse(record));
});

router.patch("/other-costs/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = UpdateOtherCostParams.safeParse(req.params);
  const parsed = UpdateOtherCostBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [record] = await db
    .update(otherCostsTable)
    .set({
      date: dateString(parsed.data.date)!,
      title: parsed.data.title,
      category: parsed.data.category,
      amount: parsed.data.amount,
      mileage: parsed.data.mileage ?? null,
      currency: await getCurrency(vehicleId, req.userId!),
      vendor: parsed.data.vendor ?? null,
      notes: parsed.data.notes ?? null,
    })
    .where(and(eq(otherCostsTable.id, params.data.id), eq(otherCostsTable.vehicleId, vehicleId)))
    .returning();
  if (!record) {
    res.status(404).json({ error: "Other cost not found" });
    return;
  }
  res.json(UpdateOtherCostResponse.parse(record));
});

router.delete("/other-costs/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = DeleteOtherCostParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(otherCostsTable)
    .where(and(eq(otherCostsTable.id, params.data.id), eq(otherCostsTable.vehicleId, vehicleId)))
    .returning({ id: otherCostsTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Other cost not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/reminders", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const vehicle = await getVehicle(vehicleId, req.userId!);
  const rows = await db
    .select()
    .from(remindersTable)
    .where(eq(remindersTable.vehicleId, vehicleId))
    .orderBy(asc(remindersTable.nextDueDate), asc(remindersTable.nextDueMileage));
  res.json(ListRemindersResponse.parse(rows.map((row) => reminderResponse(row, vehicle?.currentMileage ?? 0))));
});

router.post("/reminders", async (req, res): Promise<void> => {
  const vehicleId = requireActiveVehicle(req, res);
  if (vehicleId === null) return;
  const parsed = CreateReminderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [reminder] = await db
    .insert(remindersTable)
    .values({
      vehicleId,
      title: parsed.data.title,
      category: parsed.data.category,
      intervalKm: parsed.data.intervalKm ?? null,
      intervalMonths: parsed.data.intervalMonths ?? null,
      nextDueMileage: parsed.data.nextDueMileage ?? null,
      nextDueDate: dateString(parsed.data.nextDueDate),
    })
    .returning();
  const vehicle = await getVehicle(vehicleId, req.userId!);
  res.status(201).json(CreateReminderResponse.parse(reminderResponse(reminder, vehicle?.currentMileage ?? 0)));
});

router.patch("/reminders/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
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
    .where(and(eq(remindersTable.id, params.data.id), eq(remindersTable.vehicleId, vehicleId)))
    .returning();
  if (!reminder) {
    res.status(404).json({ error: "Reminder not found" });
    return;
  }
  const vehicle = await getVehicle(vehicleId, req.userId!);
  res.json(UpdateReminderResponse.parse(reminderResponse(reminder, vehicle?.currentMileage ?? 0)));
});

router.delete("/reminders/:id", async (req, res): Promise<void> => {
  const vehicleId = getActiveVehicleId(req);
  const params = DeleteReminderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db
    .delete(remindersTable)
    .where(and(eq(remindersTable.id, params.data.id), eq(remindersTable.vehicleId, vehicleId)))
    .returning({ id: remindersTable.id });
  if (!deleted.length) {
    res.status(404).json({ error: "Reminder not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;