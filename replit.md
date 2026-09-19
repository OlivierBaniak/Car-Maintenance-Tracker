# Car Maintenance Tracker

A mobile-friendly personal logbook for tracking one car's maintenance, repairs, fuel costs, and fuel economy in L/100 km.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/car-maintenance-tracker/src/App.tsx` — responsive app shell and the dashboard, maintenance, fuel, reminder, and vehicle screens
- `artifacts/car-maintenance-tracker/src/i18n/` — English source translations, Polish translations, locale persistence, and formatting helpers
- `artifacts/car-maintenance-tracker/src/index.css` — visual tokens and typography
- `lib/api-spec/openapi.yaml` — source of truth for the API contract
- `artifacts/api-server/src/routes/car.ts` — car, maintenance, fuel, reminder, dashboard, and activity routes
- `lib/db/src/schema/` — Drizzle schema for vehicles, maintenance records, fuel entries, and reminders

## Architecture decisions

- The first interface focuses on one car, but all records carry a `vehicleId` so multiple vehicles can be added later without reshaping the data model.
- Fuel economy is calculated only between full-tank fill-ups to avoid misleading L/100 km values from partial fills.
- Maintenance total cost and fuel total cost are derived on the server from their component values, so dashboard totals stay consistent.
- The frontend is generated from the OpenAPI contract and uses the shared typed React Query client for all persisted operations.
- English is the source locale; Polish covers all static UI copy and the selected locale is persisted in browser storage for future language expansion.
- Dates, currencies, and decimal values use the selected locale's `Intl` formatting rules.

## Product

- Vehicle profile with mileage, identity, and currency settings
- Maintenance and repair history with search, categories, cost breakdowns, DIY status, and notes
- Fuel fill-up log with station, liters, price per liter, total cost, and L/100 km
- Date- and mileage-based reminders with upcoming, due, and overdue states
- Dashboard totals, recent activity, and efficiency summary

## User preferences

- The user wants fuel expenses and fuel economy included in the first version.
- Fuel economy should be shown in L/100 km.
- Start with one car while keeping the app ready for more vehicles later.

## Gotchas

- Run `pnpm --filter @workspace/api-spec run codegen` after changing `lib/api-spec/openapi.yaml`.
- Restart both `artifacts/api-server: API Server` and `artifacts/car-maintenance-tracker: web` after contract or server changes.
- Calendar-only dates are stored as PostgreSQL `date` values and exposed as ISO date strings by the API.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
