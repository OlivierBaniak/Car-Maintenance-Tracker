import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity, Bell, CalendarDays, CarFront, ChevronRight, CircleDollarSign, Download, Droplets,
  Gauge, LayoutDashboard, Menu, Moon, Pencil, Plus, Printer, Receipt, Search, Settings2, Sun, Trash2, TrendingUp,
  Wrench, X, Fuel, LogOut, History, UserRound,
} from 'lucide-react';
import {
  getGetActivityQueryKey, getGetDashboardQueryKey, getGetFuelEntryQueryKey, getGetMaintenanceRecordQueryKey, getGetOtherCostQueryKey, getGetFuelStatisticsQueryKey, getGetMaintenanceStatisticsQueryKey, getGetOtherCostStatisticsQueryKey, getGetTimelineQueryKey, getGetVehicleQueryKey,
  getListFuelEntriesQueryKey, getListMaintenanceRecordsQueryKey, getListOtherCostsQueryKey, getListRemindersQueryKey,
  getListVehiclesQueryKey,
  useCreateFuelEntry, useCreateMaintenanceRecord, useCreateOtherCost, useCreateReminder, useDeleteFuelEntry,
  useCreateVehicle, useDeleteVehicle, useDeleteAccount,
  useDeleteMaintenanceRecord, useDeleteOtherCost, useDeleteReminder, useGetActivity, useGetDashboard, useGetTimeline, useGetVehicle,
  useGetFuelEntry, useGetMaintenanceRecord, useGetOtherCost,
  useGetFuelStatistics, useGetMaintenanceStatistics, useGetOtherCostStatistics, useListFuelEntries, useListMaintenanceRecords, useListOtherCosts, useListReminders, useListVehicles, useUpdateFuelEntry,
  useUpdateMaintenanceRecord, useUpdateOtherCost, useUpdateReminder, useUpsertVehicle,
} from '@workspace/api-client-react';
import type { ActivityItem, FuelEntry, FuelStatistics, MaintenancePart, MaintenanceRecord, MaintenanceStatistics, OtherCost, OtherCostStatistics, Reminder, Vehicle } from '@workspace/api-client-react';
import NotFound from '@/pages/not-found';
import ExportPage from '@/pages/data-export';
import { AuthLandingPage } from '@/pages/auth-landing';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { I18nProvider, useI18n, type Locale } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme';

const queryClient = new QueryClient();
const today = () => new Date().toISOString().slice(0, 10);
const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');
const activeVehicleStorageKey = 'car-log-vehicle-id';
const legacyPartsName = '__legacy_parts_total__';
const otherCostCategoryKeys = ['insurance', 'parking', 'tolls', 'registration', 'cleaning', 'other'] as const;
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

type PartDraft = {
  name: string;
  price: string;
  isUnitemized?: boolean;
};
const maintenanceEntryTranslationKeys: Record<string, string> = {
  'Oil & fluids': 'maintenance.entries.categories.oilAndFluids',
  Brakes: 'maintenance.entries.categories.brakes',
  Tires: 'maintenance.entries.categories.tires',
  'Annual service': 'maintenance.entries.annualService.title',
  'Oil, oil filter and cabin filter replaced.': 'maintenance.entries.annualService.description',
  'Front brake pads': 'maintenance.entries.frontBrakePads.title',
  'Replaced front pads and cleaned calipers.': 'maintenance.entries.frontBrakePads.description',
  'Winter tire swap': 'maintenance.entries.winterTireSwap.title',
  'Swapped and balanced winter wheels.': 'maintenance.entries.winterTireSwap.description',
};

function translateMaintenanceEntryText(value: string | null | undefined, t: (key: string) => string) {
  if (!value) return value ?? '';
  const translationKey = maintenanceEntryTranslationKeys[value];
  return translationKey ? t(translationKey) : value;
}

type VehicleSelectionContextValue = {
  activeVehicleId: string | null;
  selectVehicle: (id: string) => void;
};
const VehicleSelectionContext = createContext<VehicleSelectionContextValue | null>(null);

function useVehicleSelection() {
  const context = useContext(VehicleSelectionContext);
  if (!context) throw new Error('useVehicleSelection must be used within VehicleSelectionProvider');
  return context;
}

function VehicleSelectionProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : window.localStorage.getItem(activeVehicleStorageKey),
  );
  const selectVehicle = (id: string) => {
    window.localStorage.setItem(activeVehicleStorageKey, id);
    setActiveVehicleId(id);
    void qc.invalidateQueries();
  };
  return <VehicleSelectionContext.Provider value={{ activeVehicleId, selectVehicle }}>{children}</VehicleSelectionContext.Provider>;
}

function Button({ children, onClick, kind = 'primary', className = '', type = 'button', disabled = false, testId }: {
  children: React.ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'ghost' | 'outline' | 'danger';
  className?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
  testId?: string;
}) {
  return <button data-testid={testId} type={type} disabled={disabled} onClick={onClick} className={cx(
    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50',
    kind === 'primary' && 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:-translate-y-0.5 hover:shadow-lg',
    kind === 'outline' && 'border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:border-[hsl(var(--primary))]',
    kind === 'ghost' && 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]',
    kind === 'danger' && 'text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive))]/10',
    className,
  )}>{children}</button>;
}

function Field({ label, name, value, onChange, type = 'text', placeholder, required = false, min, step }: {
  label: string;
  name: string;
  value: string | number | undefined;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  min?: string;
  step?: string;
}) {
  return <label className="grid gap-1.5 text-sm font-medium text-[hsl(var(--foreground))]">
    <span>{label}</span>
    <input data-testid={`input-${name}`} name={name} value={value ?? ''} onChange={event => onChange(event.target.value)} type={type} placeholder={placeholder} required={required} min={min} step={step} className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3.5 text-sm outline-none transition focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--accent))]/30" />
  </label>;
}

function SelectField({ label, name, value, onChange, options, hint }: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  hint?: string;
}) {
  return <label className="grid gap-1.5 text-sm font-medium text-[hsl(var(--foreground))]">
    <span>{label}</span>
    <select data-testid={`select-${name}`} name={name} value={value} onChange={event => onChange(event.target.value)} className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3.5 text-sm outline-none transition focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--accent))]/30">
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    {hint && <span className="text-xs font-normal text-[hsl(var(--muted-foreground))]">{hint}</span>}
  </label>;
}

function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  return <label className="flex items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-1.5 text-xs text-[hsl(var(--muted-foreground))]">
    <span className="sr-only">{t('language.label')}</span>
    <select aria-label={t('language.label')} value={locale} onChange={event => setLocale(event.target.value as Locale)} className="cursor-pointer bg-transparent font-semibold text-[hsl(var(--foreground))] outline-none">
      <option value="en">{t('language.english')}</option>
      <option value="pl">{t('language.polish')}</option>
    </select>
  </label>;
}

function ThemeSwitcher() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const nextThemeLabel = theme === 'light' ? t('theme.switchToDark') : t('theme.switchToLight');
  const Icon = theme === 'light' ? Moon : Sun;
  return <button
    type="button"
    aria-label={nextThemeLabel}
    title={nextThemeLabel}
    onClick={toggleTheme}
    data-testid="button-toggle-theme"
    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted))]"
  ><Icon size={16} /></button>;
}

function AccountControls() {
  const { t } = useI18n();
  const { user } = useUser();
  const { signOut } = useClerk();
  const email = user?.primaryEmailAddress?.emailAddress;
  return <div className="flex items-center gap-2">
    {email && <span className="hidden max-w-[190px] truncate text-xs text-[hsl(var(--muted-foreground))] xl:block" title={email}>{email}</span>}
    <button
      type="button"
      aria-label={t('auth.signOut')}
      title={t('auth.signOut')}
      onClick={() => void signOut({ redirectUrl: basePath || '/' })}
      data-testid="button-sign-out"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted))]"
    ><LogOut size={16} /></button>
  </div>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t, formatDate } = useI18n();
  const vehicleQuery = useGetVehicle();
  const vehiclesQuery = useListVehicles();
  const { activeVehicleId, selectVehicle } = useVehicleSelection();
  const queriedVehicle = vehicleQuery.data;
  const vehicle = queriedVehicle && (!activeVehicleId || String(queriedVehicle.id) === activeVehicleId) ? queriedVehicle : undefined;
  const vehicles = vehiclesQuery.data ?? [];
  const selectedVehicleId = activeVehicleId ?? (vehicle?.id ? String(vehicle.id) : (vehicles[0] ? String(vehicles[0].id) : ''));
  useEffect(() => {
    if (vehiclesQuery.isLoading || vehiclesQuery.isFetching) return;
    if (!vehicles.length && activeVehicleId) selectVehicle('');
    else if (!activeVehicleId && vehicles[0]) selectVehicle(String(vehicles[0].id));
    else if (activeVehicleId && vehicles.length && !vehicles.some(item => String(item.id) === activeVehicleId)) {
      selectVehicle(String(vehicles[0].id));
    }
  }, [activeVehicleId, vehicles, vehiclesQuery.isFetching, vehiclesQuery.isLoading]);
  const nav = [
    { href: '/', key: 'overview', label: t('navigation.overview'), icon: LayoutDashboard },
    { href: '/timeline', key: 'timeline', label: t('navigation.timeline'), icon: History },
    { href: '/maintenance', key: 'maintenance', label: t('navigation.maintenance'), icon: Wrench },
    { href: '/fuel', key: 'fuel', label: t('navigation.fuel'), icon: Fuel },
    { href: '/other-costs', key: 'otherCosts', label: t('navigation.otherCosts'), icon: Receipt },
    { href: '/export', key: 'export', label: t('navigation.export'), icon: Download },
    { href: '/reminders', key: 'reminders', label: t('navigation.reminders'), icon: Bell },
  ];
  return <div className="texture flex min-h-[100dvh] bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
    <aside className={cx(
      'fixed inset-y-0 left-0 z-30 flex w-[255px] flex-col bg-[hsl(var(--sidebar))] px-5 py-6 text-[hsl(var(--sidebar-foreground))] transition-transform lg:static lg:translate-x-0',
      mobileOpen ? 'translate-x-0' : '-translate-x-full',
    )}>
      <div className="flex items-center justify-between px-2">
        <Link href="/" className="flex items-center gap-3" data-testid="link-brand">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))]"><CarFront size={21} strokeWidth={2.5} /></span>
          <span><strong className="block font-[var(--app-font-serif)] text-[17px] tracking-tight text-[hsl(var(--sidebar-foreground))]">{t('brand.name')}</strong><small className="mono text-[9px] uppercase tracking-[.2em] text-[hsl(var(--sidebar-foreground))]/55">{t('brand.tagline')}</small></span>
        </Link>
        <button aria-label={t('shell.closeMenu')} className="text-[hsl(var(--sidebar-foreground))]/60 lg:hidden" onClick={() => setMobileOpen(false)} data-testid="button-close-menu"><X size={18} /></button>
      </div>
      <div className="my-9 rounded-2xl border border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-accent))] p-4">
        <p className="mono mb-1 text-[9px] uppercase tracking-[.18em] text-[hsl(var(--sidebar-foreground))]/50">{t('shell.yourVehicle')}</p>
        <p className="text-sm font-semibold">{vehicle ? `${vehicle.year} ${vehicle.make}` : t('shell.yourCar')}</p>
        <p className="mt-0.5 text-xs text-[hsl(var(--sidebar-foreground))]/55">{vehicle?.model ?? t('shell.addVehicle')}</p>
        <div className="mt-3 flex items-center gap-2 text-xs text-[hsl(var(--accent))]"><span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--accent))]" /> {t('shell.inYourCare')}</div>
      </div>
      <nav className="grid gap-1">{nav.map(item => {
        const Icon = item.icon;
        const active = location === item.href;
        return <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} data-testid={`link-nav-${item.key}`} className={cx(
          'group flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition',
          active ? 'bg-[hsl(var(--sidebar-primary))] font-semibold text-[hsl(var(--sidebar-primary-foreground))]' : 'text-[hsl(var(--sidebar-foreground))]/65 hover:bg-[hsl(var(--sidebar-accent))] hover:text-[hsl(var(--sidebar-foreground))]',
        )}><Icon size={17} strokeWidth={active ? 2.3 : 1.8} /><span>{item.label}</span>{item.key === 'reminders' && <span className={cx('ml-auto h-2 w-2 rounded-full', active ? 'bg-[hsl(var(--sidebar-primary-foreground))]' : 'bg-[hsl(var(--accent))]')} />}</Link>;
      })}</nav>
      <div className="mt-auto">
        <Link href="/vehicle" data-testid="link-nav-vehicle" className={cx('flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition', location === '/vehicle' ? 'bg-[hsl(var(--sidebar-accent))] text-[hsl(var(--sidebar-foreground))]' : 'text-[hsl(var(--sidebar-foreground))]/60 hover:bg-[hsl(var(--sidebar-accent))]')}><Settings2 size={17} /><span>{t('navigation.vehicle')}</span></Link>
        <Link href="/account" data-testid="link-nav-account" className={cx('flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition', location === '/account' ? 'bg-[hsl(var(--sidebar-accent))] text-[hsl(var(--sidebar-foreground))]' : 'text-[hsl(var(--sidebar-foreground))]/60 hover:bg-[hsl(var(--sidebar-accent))]')}><UserRound size={17} /><span>{t('navigation.account')}</span></Link>
        <div className="mt-6 border-t border-[hsl(var(--sidebar-border))] px-3 pt-5"><p className="text-xs leading-relaxed text-[hsl(var(--sidebar-foreground))]/40">{t('shell.sidebarNote')}</p></div>
      </div>
    </aside>
    {mobileOpen && <button aria-label={t('shell.closeMenu')} className="fixed inset-0 z-20 bg-[hsl(var(--primary))]/30 lg:hidden" onClick={() => setMobileOpen(false)} data-testid="button-overlay-menu" />}
    <main className="min-w-0 flex-1">
      <header className="flex h-[72px] items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--background))]/80 px-5 backdrop-blur md:px-10">
        <button aria-label={t('shell.openMenu')} className="text-[hsl(var(--muted-foreground))] lg:hidden" onClick={() => setMobileOpen(true)} data-testid="button-open-menu"><Menu size={21} /></button>
        <div className="hidden items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] sm:flex"><span className="h-2 w-2 rounded-full bg-[hsl(var(--chart-3))]" /> {t('shell.upToDate')}</div>
        <div className="ml-auto flex items-center gap-3">
          {vehicles.length > 0 && <label className="flex max-w-[180px] items-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-1.5 text-xs text-[hsl(var(--muted-foreground))] sm:max-w-[230px]">
            <span className="sr-only">{t('shell.selectVehicle')}</span>
            <select aria-label={t('shell.selectVehicle')} data-testid="select-active-vehicle" value={selectedVehicleId} onChange={event => selectVehicle(event.target.value)} className="w-full cursor-pointer truncate bg-transparent font-semibold text-[hsl(var(--foreground))] outline-none">
              {vehicles.map(item => <option key={item.id} value={item.id}>{item.year} {item.make} {item.model}</option>)}
            </select>
          </label>}
          <LanguageSwitcher />
          <ThemeSwitcher />
          <div className="hidden items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-xs text-[hsl(var(--muted-foreground))] md:flex"><CalendarDays size={14} /> {formatDate(new Date().toISOString(), { weekday: 'short', day: 'numeric', month: 'short' })}</div>
          <Link href="/vehicle" className="grid h-9 w-9 place-items-center rounded-full bg-[hsl(var(--primary))] text-xs font-bold text-[hsl(var(--accent))]" data-testid="link-header-settings">MC</Link>
          <AccountControls />
        </div>
      </header>
      <div className="mx-auto max-w-[1440px] px-5 py-8 md:px-10 md:py-10">
        {activeVehicleId && (!vehicle || String(vehicle.id) !== activeVehicleId)
          ? <div className="space-y-7" aria-live="polite" aria-busy="true"><Skeleton className="h-28 w-3/4" /><div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div><Skeleton className="h-80" /></div>
          : children}
      </div>
    </main>
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="mono mb-2 text-[10px] font-medium uppercase tracking-[.2em] text-[hsl(var(--muted-foreground))]">{eyebrow}</p><h1 className="font-[var(--app-font-serif)] text-3xl font-semibold tracking-[-.04em] md:text-[40px]">{title}</h1><p className="mt-2 max-w-xl text-sm text-[hsl(var(--muted-foreground))]">{description}</p></div>{action}</div>;
}

function Skeleton({ className = '' }: { className?: string }) { return <div className={cx('animate-pulse rounded-xl bg-[hsl(var(--muted))]', className)} />; }
function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Wrench; title: string; text: string; action?: React.ReactNode }) {
  return <div className="grid place-items-center rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]/60 px-6 py-16 text-center"><div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]"><Icon size={21} /></div><h3 className="font-semibold">{title}</h3><p className="mt-1 max-w-sm text-sm text-[hsl(var(--muted-foreground))]">{text}</p>{action && <div className="mt-5">{action}</div>}</div>;
}

function Overview() {
  const { t, formatNumber, formatDecimal, formatCurrency, formatDate } = useI18n();
  const dashboard = useGetDashboard();
  const vehicle = useGetVehicle();
  const activity = useGetActivity({ limit: 6 });
  const d = dashboard.data;
  const v = vehicle.data;
  if (dashboard.isLoading || vehicle.isLoading) return <div className="space-y-7"><Skeleton className="h-28 w-3/4" /><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div><Skeleton className="h-80" /></div>;
  if (dashboard.isError || vehicle.isError) return <EmptyState icon={CarFront} title={t('overview.errorTitle')} text={t('overview.errorText')} action={<Button onClick={() => { void dashboard.refetch(); void vehicle.refetch(); }}>{t('common.tryAgain')}</Button>} />;
  const currency = v?.currency ?? 'PLN';
  return <div className="space-y-9">
    <PageHeading eyebrow={t('overview.greeting')} title={v ? `${v.make} ${v.model}` : t('overview.title')} description={v ? t('overview.mileageOnClock', { year: v.year, trim: v.trim ? ` ${v.trim}` : '', mileage: formatNumber(v.currentMileage), unit: v.distanceUnit }) : t('overview.addVehiclePrompt')} action={<Link href="/vehicle" data-testid="link-edit-vehicle"><Button kind="outline"><Settings2 size={16} /> {t('overview.vehicleDetails')}</Button></Link>} />
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <div className="card-shadow relative overflow-hidden rounded-2xl bg-[hsl(var(--primary))] p-6 text-[hsl(var(--primary-foreground))]"><div className="absolute -right-7 -top-10 h-40 w-40 rounded-full border-[18px] border-[hsl(var(--accent))]/20" /><p className="mono text-[10px] uppercase tracking-[.18em] text-[hsl(var(--primary-foreground))]/55">{t('overview.totalMotoringCost')}</p><p className="mt-3 font-[var(--app-font-serif)] text-4xl font-semibold tracking-[-.05em]" data-testid="text-total-cost">{formatCurrency(d?.totalCost ?? 0, currency)}</p><div className="mt-5 flex items-center gap-2 text-xs text-[hsl(var(--primary-foreground))]/60"><TrendingUp size={14} /> {t('overview.acrossEntries', { count: (d?.maintenanceCount ?? 0) + (d?.fuelEntryCount ?? 0) + (d?.otherCostCount ?? 0) })}</div></div>
      <Metric title={t('overview.maintenance')} value={formatCurrency(d?.totalMaintenanceCost ?? 0, currency)} detail={t('overview.records', { count: d?.maintenanceCount ?? 0 })} icon={Wrench} tone="yellow" testId="text-maintenance-total" />
      <Metric title={t('overview.fuelSpend')} value={formatCurrency(d?.totalFuelCost ?? 0, currency)} detail={t('overview.fillUps', { count: d?.fuelEntryCount ?? 0 })} icon={Droplets} tone="teal" testId="text-fuel-total" />
      <Metric title={t('navigation.otherCosts')} value={formatCurrency(d?.totalOtherCosts ?? 0, currency)} detail={t('overview.records', { count: d?.otherCostCount ?? 0 })} icon={Receipt} tone="yellow" testId="text-other-cost-total" />
    </div>
    <div className="grid gap-6 xl:grid-cols-[1.3fr_.7fr]">
      <section className="card-shadow rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6 md:p-7"><div className="mb-7 flex items-start justify-between"><div><p className="mono text-[10px] uppercase tracking-[.17em] text-[hsl(var(--muted-foreground))]">{t('overview.yourRhythm')}</p><h2 className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold tracking-[-.03em]">{t('overview.recentActivity')}</h2></div><Link href="/timeline" className="text-xs font-semibold text-[hsl(var(--primary))] hover:underline" data-testid="link-see-history">{t('overview.seeHistory')} <ChevronRight size={13} className="inline" /></Link></div>{activity.isLoading ? <div className="space-y-5"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : activity.data?.length ? <div className="space-y-1">{activity.data.map(item => <div key={item.id} className="group flex items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-[hsl(var(--muted))]" data-testid={`activity-item-${item.id}`}><div className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', item.type === 'fuel' ? 'bg-[hsl(var(--chart-3))]/15 text-[hsl(var(--chart-3))]' : 'bg-[hsl(var(--accent))]/25 text-[hsl(var(--primary))]')}>{item.type === 'fuel' ? <Droplets size={17} /> : <Wrench size={17} />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.type === 'maintenance' ? translateMaintenanceEntryText(item.title, t) : item.title}</p><p className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">{formatDate(item.date, { day: '2-digit', month: 'short' })}{item.mileage ? ` · ${formatNumber(item.mileage)} ${t('common.km')}` : ''}</p></div><p className="mono text-sm font-medium">{formatCurrency(item.amount, item.currency)}</p><ChevronRight size={15} className="text-[hsl(var(--muted-foreground))]/40 transition group-hover:translate-x-1" /></div>)}</div> : <EmptyState icon={Activity} title={t('overview.storyStartsHere')} text={t('overview.addServiceOrFillup')} />} </section>
      <div className="space-y-6"><section className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6"><div className="flex items-start justify-between"><div><p className="mono text-[10px] uppercase tracking-[.17em] text-[hsl(var(--muted-foreground))]">{t('overview.efficiency')}</p><h2 className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold tracking-[-.03em]">{t('overview.fuelEconomy')}</h2></div><Gauge className="text-[hsl(var(--chart-3))]" size={20} /></div><div className="mt-6 flex items-end gap-2"><span className="font-[var(--app-font-serif)] text-5xl font-semibold tracking-[-.06em]" data-testid="text-average-economy">{d?.averageEconomy ? formatDecimal(d.averageEconomy) : '—'}</span><span className="mb-2 text-sm text-[hsl(var(--muted-foreground))]">{t('overview.lPer100Km')}</span></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-[hsl(var(--muted))]"><div className="h-full rounded-full bg-[hsl(var(--chart-3))]" style={{ width: `${Math.min(100, (d?.averageEconomy ?? 0) * 6)}%` }} /></div><p className="mt-3 text-xs text-[hsl(var(--muted-foreground))]">{t('overview.calculatedFromFullTanks')}</p></section><section className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--secondary))]/50 p-6"><p className="mono text-[10px] uppercase tracking-[.17em] text-[hsl(var(--muted-foreground))]">{t('overview.nextOnList')}</p><h2 className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold tracking-[-.03em]">{t('navigation.reminders')}</h2>{d?.upcomingReminders?.length ? <div className="mt-5 space-y-2">{d.upcomingReminders.slice(0, 3).map(r => <ReminderLine key={r.id} reminder={r} />)}</div> : <p className="mt-4 text-sm text-[hsl(var(--muted-foreground))]">{t('overview.nothingNeedsAttention')}</p>}<Link href="/reminders" className="mt-5 inline-flex items-center text-xs font-semibold text-[hsl(var(--primary))]" data-testid="link-all-reminders">{t('overview.allReminders')} <ChevronRight size={14} /></Link></section></div>
    </div>
  </div>;
}

function TimelinePage() {
  const { t, formatDate, formatNumber, formatDecimal, formatCurrency, locale } = useI18n();
  const timeline = useGetTimeline();
  const vehicle = useGetVehicle();
  const dashboard = useGetDashboard();
  const [filter, setFilter] = useState<'all' | ActivityItem['type']>('all');
  const [search, setSearch] = useState('');
  const [addType, setAddType] = useState<'maintenance' | 'fuel' | 'other-cost' | null>(null);
  const [createType, setCreateType] = useState<'maintenance' | 'fuel' | 'other-cost' | null>(null);
  const entries = (timeline.data ?? []).slice().sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const matching = entries.filter(entry => (filter === 'all' || entry.type === filter) && entry.title.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale)));
  const groups = new Map<string, ActivityItem[]>();
  const mileageGaps = new Map<string, number>();
  entries.forEach((entry, index) => {
    const previous = entries[index + 1];
    if (!previous || Number.isNaN(new Date(entry.date).getTime()) || Number.isNaN(new Date(previous.date).getTime())) return;
    if (entry.mileage == null || previous.mileage == null || entry.mileage < previous.mileage) return;
    mileageGaps.set(entry.id, entry.mileage - previous.mileage);
  });
  matching.forEach(entry => {
    const date = new Date(entry.date);
    const key = Number.isNaN(date.getTime()) ? 'unknown' : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  });
  const datedMileage = entries.filter(entry => !Number.isNaN(new Date(entry.date).getTime()) && entry.mileage != null && Number.isFinite(entry.mileage) && entry.mileage! >= 0);
  const mileageValues = datedMileage.map(entry => entry.mileage!);
  const span = mileageValues.length > 1 ? Math.max(...mileageValues) - Math.min(...mileageValues) : 0;
  const currency = vehicle.data?.currency ?? entries[0]?.currency ?? 'PLN';
  const costsPer100 = span > 0 ? ((dashboard.data?.totalCost ?? entries.reduce((sum, item) => sum + item.amount, 0)) / span) * 100 : null;
  const monthLabel = (key: string) => {
    if (key === 'unknown') return t('timeline.undated');
    const [year, month] = key.split('-').map(Number);
    return new Intl.DateTimeFormat(locale === 'pl' ? 'pl-PL' : 'en-GB', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  };

  if (timeline.isLoading) {
    return <div className="space-y-7"><Skeleton className="h-28 w-3/4" /><Skeleton className="h-20" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  }

  if (timeline.isError) {
    return <EmptyState
      icon={History}
      title={t('timeline.unavailableTitle')}
      text={t('timeline.unavailableText')}
      action={<Button onClick={() => void timeline.refetch()}>{t('common.tryAgain')}</Button>}
    />;
  }

  return <div className="space-y-7">
    <PageHeading eyebrow={t('timeline.eyebrow')} title={t('timeline.title')} description={t('timeline.description')} action={<div className="hidden sm:block"><Button onClick={() => setAddType('maintenance')} className="min-h-12 px-5" testId="button-add-timeline-entry"><Plus size={17} />{t('timeline.addEntry')}</Button></div>} />
    <section className="grid gap-px overflow-hidden rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--border))] sm:grid-cols-2 xl:grid-cols-4" aria-label={t('timeline.summary')}>
      <div className="bg-[hsl(var(--card))] p-5 sm:p-6"><p className="text-xs text-[hsl(var(--muted-foreground))]">{t('timeline.totalLoggedCost')}</p><p className="mono mt-2 text-2xl font-semibold tracking-tight" data-testid="text-timeline-total-cost">{formatCurrency(dashboard.data?.totalCost ?? entries.reduce((sum, item) => sum + item.amount, 0), currency)}</p><p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('timeline.entriesCount', { count: entries.length })}</p></div>
      <div className="bg-[hsl(var(--card))] p-5 sm:p-6"><p className="text-xs text-[hsl(var(--muted-foreground))]">{t('timeline.averageConsumption')}</p><p className="mono mt-2 text-2xl font-semibold tracking-tight">{dashboard.data?.averageEconomy != null ? `${formatDecimal(dashboard.data.averageEconomy)} ${t('overview.lPer100Km')}` : <span className="text-[hsl(var(--muted-foreground))]">—</span>}</p><p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('timeline.fromFuelRecords')}</p></div>
      <div className="bg-[hsl(var(--card))] p-5 sm:p-6"><p className="text-xs text-[hsl(var(--muted-foreground))]">{t('timeline.costPer100')}</p><p className="mono mt-2 text-2xl font-semibold tracking-tight">{costsPer100 == null ? <span className="text-[hsl(var(--muted-foreground))]">—</span> : formatCurrency(costsPer100, currency)}</p><p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{span > 0 ? t('timeline.basedOnDistance', { distance: formatNumber(span), unit: vehicle.data?.distanceUnit ?? t('common.km') }) : t('timeline.needsMileageSpan')}</p></div>
      <div className="bg-[hsl(var(--card))] p-5 sm:p-6"><p className="text-xs text-[hsl(var(--muted-foreground))]">{t('timeline.currentMileage')}</p><p className="mono mt-2 text-2xl font-semibold tracking-tight" data-testid="text-timeline-current-mileage">{vehicle.data ? `${formatNumber(vehicle.data.currentMileage)} ${vehicle.data.distanceUnit}` : '—'}</p><p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-timeline-entry-count">{t('timeline.entriesCount', { count: entries.length })}</p></div>
    </section>
    <div className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('timeline.filterEntries')}>
          {(['all', 'maintenance', 'fuel', 'other-cost'] as const).map(type => <button key={type} type="button" aria-pressed={filter === type} onClick={() => setFilter(type)} data-testid={`button-timeline-filter-${type}`} className={cx('min-h-11 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))]', filter === type ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]' : 'border-[hsl(var(--border))] bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]')}>{t(`timeline.filters.${type}`)}</button>)}
        </div>
        <label className="relative block w-full lg:max-w-xs"><Search size={16} className="absolute left-3.5 top-3.5 text-[hsl(var(--muted-foreground))]" /><span className="sr-only">{t('timeline.searchPlaceholder')}</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('timeline.searchPlaceholder')} data-testid="input-timeline-search" className="h-11 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] pl-10 pr-4 text-sm outline-none transition focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--accent))]/30" /></label>
      </div>
    </div>
    {entries.length === 0
      ? <EmptyState icon={History} title={t('timeline.emptyTitle')} text={t('timeline.emptyText')} action={<Button onClick={() => setAddType('maintenance')}><Plus size={16} />{t('timeline.addEntry')}</Button>} />
      : matching.length === 0
        ? <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]/60 px-6 py-12 text-center"><Search className="mx-auto mb-3 text-[hsl(var(--muted-foreground))]" size={22} /><h2 className="font-semibold">{t('timeline.noMatches')}</h2><p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('timeline.noMatchesText')}</p></div>
        : <div className="space-y-8">{Array.from(groups.entries()).map(([key, monthEntries]) => <section key={key} aria-label={monthLabel(key)}>
          <div className="sticky top-0 z-10 -mx-1 mb-3 flex items-center justify-between rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/95 px-4 py-3 backdrop-blur">
            <h2 className="font-[var(--app-font-serif)] text-lg font-semibold capitalize">{monthLabel(key)}</h2>
            <p className="mono text-xs font-medium text-[hsl(var(--muted-foreground))]">{t('timeline.monthSubtotal')} <span className="ml-1 text-[hsl(var(--foreground))]">{formatCurrency(monthEntries.reduce((sum, item) => sum + item.amount, 0), monthEntries[0]?.currency ?? currency)}</span></p>
          </div>
          <div className="space-y-2">{monthEntries.map(entry => <TimelineEntry key={entry.id} entry={entry} displayDate={formatDate(entry.date, { day: 'numeric', month: 'long', year: 'numeric' })} formatNumber={formatNumber} gap={mileageGaps.get(entry.id) ?? null} />)}</div>
        </section>)}</div>}
    <Button onClick={() => setAddType('maintenance')} className="fixed bottom-5 right-5 z-30 min-h-12 rounded-full px-5 shadow-xl sm:hidden" testId="button-add-timeline-entry-mobile"><Plus size={17} />{t('timeline.addEntry')}</Button>
    {addType && <div className="fixed inset-0 z-40 grid place-items-end bg-[hsl(var(--primary))]/35 p-3 backdrop-blur-[2px] sm:place-items-center sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) setAddType(null); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="timeline-add-title" className="w-full max-w-md rounded-3xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between"><div><p className="mono text-[10px] uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">{t('timeline.addEntry')}</p><h2 id="timeline-add-title" className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold">{t('timeline.chooseEntryType')}</h2></div><button type="button" onClick={() => setAddType(null)} aria-label={t('modal.close')} data-testid="button-close-timeline-add" className="grid h-11 w-11 place-items-center rounded-full text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"><X size={18} /></button></div>
        <div className="mt-5 grid gap-2">{(['maintenance', 'fuel', 'other-cost'] as const).map(type => {
          const Icon = type === 'maintenance' ? Wrench : type === 'fuel' ? Droplets : Receipt;
          return <button key={type} type="button" onClick={() => { setAddType(null); setCreateType(type); }} data-testid={`button-add-timeline-${type}`} className="flex min-h-14 items-center gap-3 rounded-xl border border-[hsl(var(--border))] px-4 text-left transition hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--muted))]"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[hsl(var(--accent))]/25 text-[hsl(var(--primary))]"><Icon size={17} /></span><span className="flex-1 text-sm font-semibold">{t(`timeline.filters.${type}`)}</span><ChevronRight size={16} className="text-[hsl(var(--muted-foreground))]" /></button>;
        })}</div>
        <div className="mt-5 flex justify-end"><Button kind="ghost" onClick={() => setAddType(null)}>{t('common.cancel')}</Button></div>
      </div>
    </div>}
    {createType === 'maintenance' && <MaintenanceModal record={null} onClose={() => setCreateType(null)} />}
    {createType === 'fuel' && <FuelModal entry={null} onClose={() => setCreateType(null)} />}
    {createType === 'other-cost' && <OtherCostModal record={null} onClose={() => setCreateType(null)} />}
  </div>;
}

function TimelineEntry({ entry, displayDate, formatNumber, gap }: {
  entry: ActivityItem;
  displayDate: string;
  formatNumber: (value: number) => string;
  gap: number | null;
}) {
  const { t, formatCurrency, formatDecimal } = useI18n();
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const numericId = Number(entry.id.replace(/^\D+/, ''));
  const detailEnabled = expanded || editing;
  const maintenance = useGetMaintenanceRecord(numericId, { query: { enabled: entry.type === 'maintenance' && detailEnabled && numericId > 0, queryKey: getGetMaintenanceRecordQueryKey(numericId) } });
  const fuel = useGetFuelEntry(numericId, { query: { enabled: entry.type === 'fuel' && detailEnabled && numericId > 0, queryKey: getGetFuelEntryQueryKey(numericId) } });
  const otherCost = useGetOtherCost(numericId, { query: { enabled: entry.type === 'other-cost' && detailEnabled && numericId > 0, queryKey: getGetOtherCostQueryKey(numericId) } });
  const delMaintenance = useDeleteMaintenanceRecord();
  const delFuel = useDeleteFuelEntry();
  const delOtherCost = useDeleteOtherCost();
  const Icon = entry.type === 'fuel' ? Droplets : entry.type === 'maintenance' ? Wrench : Receipt;
  const label = entry.type === 'fuel'
    ? t('timeline.fuel')
    : entry.type === 'maintenance'
      ? t('timeline.maintenance')
      : t('timeline.otherCost');
  const detail = entry.type === 'maintenance' ? maintenance.data : entry.type === 'fuel' ? fuel.data : otherCost.data;
  const loadingDetail = detailEnabled && (entry.type === 'maintenance' ? maintenance.isLoading : entry.type === 'fuel' ? fuel.isLoading : otherCost.isLoading);
  const deleteEntry = () => {
    const confirmKey = entry.type === 'maintenance' ? 'maintenance.deleteConfirm' : entry.type === 'fuel' ? 'fuel.deleteConfirm' : 'otherCosts.deleteConfirm';
    if (!window.confirm(t(confirmKey))) return;
    const invalidate = () => {
      void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetActivityQueryKey() });
      if (entry.type === 'maintenance') {
        void qc.invalidateQueries({ queryKey: getListMaintenanceRecordsQueryKey() });
        void qc.invalidateQueries({ queryKey: getGetMaintenanceStatisticsQueryKey() });
      } else if (entry.type === 'fuel') {
        void qc.invalidateQueries({ queryKey: getListFuelEntriesQueryKey() });
        void qc.invalidateQueries({ queryKey: getGetFuelStatisticsQueryKey() });
      } else {
        void qc.invalidateQueries({ queryKey: getListOtherCostsQueryKey() });
      }
    };
    if (entry.type === 'maintenance') delMaintenance.mutate({ id: numericId }, { onSuccess: invalidate });
    if (entry.type === 'fuel') delFuel.mutate({ id: numericId }, { onSuccess: invalidate });
    if (entry.type === 'other-cost') delOtherCost.mutate({ id: numericId }, { onSuccess: invalidate });
  };
  const startEdit = () => setEditing(true);
  return <article className="group rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] transition-colors hover:border-[hsl(var(--border))]" data-testid={`timeline-entry-${entry.id}`}>
    <div className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
      <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', entry.type === 'fuel' ? 'bg-[hsl(var(--chart-3))]/15 text-[hsl(var(--chart-3))]' : entry.type === 'maintenance' ? 'bg-[hsl(var(--accent))]/30 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]')}><Icon size={18} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="text-xs text-[hsl(var(--muted-foreground))]">{displayDate}</p><span className={cx('rounded-full px-2 py-0.5 text-[10px] font-semibold', entry.type === 'fuel' ? 'bg-[hsl(var(--chart-3))]/10 text-[hsl(var(--chart-3))]' : entry.type === 'maintenance' ? 'bg-[hsl(var(--accent))]/25 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))] text-[hsl(var(--secondary-foreground))]')}>{label}</span></div>
        <h3 className="mt-1 break-words font-semibold" data-testid={`text-timeline-title-${entry.id}`}>{entry.type === 'maintenance' ? translateMaintenanceEntryText(entry.title, t) : entry.title}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[hsl(var(--muted-foreground))]">
          {entry.mileage != null && <span className="inline-flex items-center gap-1"><Gauge size={13} />{formatNumber(entry.mileage)} {t('common.km')}</span>}
          {gap != null && <span className="border-l border-[hsl(var(--border))] pl-3">{t('timeline.distanceSincePrevious', { distance: formatNumber(gap), unit: t('common.km') })}</span>}
        </div>
      </div>
      <div className="shrink-0 text-right"><p className="mono text-lg font-semibold tracking-tight sm:text-xl">{formatCurrency(entry.amount, entry.currency)}</p><button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} data-testid={`button-timeline-details-${entry.id}`} className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[hsl(var(--primary))] hover:bg-[hsl(var(--muted))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))]">{expanded ? t('timeline.hideDetails') : t('timeline.viewDetails')}<ChevronRight size={14} className={cx('transition-transform', expanded && 'rotate-90')} /></button></div>
    </div>
    {expanded && <div className="border-t border-[hsl(var(--border))] px-4 py-4 sm:px-5">
      {loadingDetail ? <div className="space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div> : !detail ? <p className="text-sm text-[hsl(var(--muted-foreground))]">{t('timeline.detailUnavailable')}</p> : <div className="grid gap-2 text-sm text-[hsl(var(--muted-foreground))]">
        {entry.type === 'maintenance' && <>
          {maintenance.data?.provider && <p><span className="font-medium text-[hsl(var(--foreground))]">{t('timeline.provider')}:</span> {maintenance.data.provider}</p>}
          {maintenance.data?.description && <p>{translateMaintenanceEntryText(maintenance.data.description, t)}</p>}
          {maintenance.data?.partsDetails?.filter(part => part.name || part.price).map((part, index) => <p key={`${part.name}-${index}`}><span className="font-medium text-[hsl(var(--foreground))]">{part.isUnitemized ? t('maintenance.previouslyRecordedParts') : part.name}</span> · {formatCurrency(part.price, entry.currency)}</p>)}
          {maintenance.data?.receiptUrl && <a href={maintenance.data.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-2 font-medium text-[hsl(var(--primary))] underline-offset-2 hover:underline"><Receipt size={14} />{t('timeline.openReceipt')}</a>}
        </>}
        {entry.type === 'fuel' && <>{fuel.data?.station && <p><span className="font-medium text-[hsl(var(--foreground))]">{t('timeline.station')}:</span> {fuel.data.station}</p>}{fuel.data?.notes && <p><span className="font-medium text-[hsl(var(--foreground))]">{t('timeline.notes')}:</span> {fuel.data.notes}</p>}{fuel.data?.calculatedEconomy != null && <p><span className="font-medium text-[hsl(var(--foreground))]">{t('timeline.consumption')}:</span> {formatDecimal(fuel.data.calculatedEconomy)} {t('overview.lPer100Km')}</p>}</>}
        {entry.type === 'other-cost' && <>{otherCost.data?.vendor && <p><span className="font-medium text-[hsl(var(--foreground))]">{t('timeline.vendor')}:</span> {otherCost.data.vendor}</p>}{otherCost.data?.notes && <p><span className="font-medium text-[hsl(var(--foreground))]">{t('timeline.notes')}:</span> {otherCost.data.notes}</p>}</>}
      </div>}
      <div className="mt-4 flex justify-end gap-2 border-t border-[hsl(var(--border))] pt-3">
        <Button kind="ghost" className="min-h-11" onClick={startEdit} disabled={!detail || loadingDetail} testId={`button-timeline-edit-${entry.id}`}><Pencil size={15} />{t('common.edit')}</Button>
        <Button kind="danger" className="min-h-11" onClick={deleteEntry} disabled={delMaintenance.isPending || delFuel.isPending || delOtherCost.isPending} testId={`button-timeline-delete-${entry.id}`}><Trash2 size={15} />{t('common.delete')}</Button>
      </div>
    </div>}
    {editing && entry.type === 'maintenance' && maintenance.data && <MaintenanceModal record={maintenance.data} onClose={() => setEditing(false)} />}
    {editing && entry.type === 'fuel' && fuel.data && <FuelModal entry={fuel.data} onClose={() => setEditing(false)} />}
    {editing && entry.type === 'other-cost' && otherCost.data && <OtherCostModal record={otherCost.data} onClose={() => setEditing(false)} />}
  </article>;
}

function Metric({ title, value, detail, icon: Icon, tone, testId }: { title: string; value: string; detail: string; icon: typeof Wrench; tone: 'yellow' | 'teal'; testId: string }) {
  return <div className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6"><div className={cx('mb-5 grid h-9 w-9 place-items-center rounded-xl', tone === 'yellow' ? 'bg-[hsl(var(--accent))]/30 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--chart-3))]/15 text-[hsl(var(--chart-3))]')}><Icon size={17} /></div><p className="text-xs text-[hsl(var(--muted-foreground))]">{title}</p><p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold tracking-[-.04em]" data-testid={testId}>{value}</p><p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{detail}</p></div>;
}

function ReminderLine({ reminder }: { reminder: Reminder }) {
  const { t, formatNumber, formatDate } = useI18n();
  return <div className="flex items-center gap-3 rounded-xl bg-[hsl(var(--card))]/70 p-3"><span className={cx('h-2 w-2 rounded-full', reminder.status === 'overdue' ? 'bg-[hsl(var(--destructive))]' : reminder.status === 'due' ? 'bg-[hsl(var(--accent))]' : 'bg-[hsl(var(--chart-3))]')} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{reminder.title}</p><p className="text-xs text-[hsl(var(--muted-foreground))]">{reminder.nextDueMileage ? `${formatNumber(reminder.nextDueMileage)} ${t('common.km')}` : formatDate(reminder.nextDueDate, { day: '2-digit', month: 'short' })}</p></div><ChevronRight size={14} className="text-[hsl(var(--muted-foreground))]" /></div>;
}

function MaintenancePage() {
  const { t, formatNumber, formatCurrency } = useI18n();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [modal, setModal] = useState<MaintenanceRecord | null | 'new'>(null);
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const q = useListMaintenanceRecords({ search: search || undefined, category: category === 'all' ? undefined : category, limit: 100 });
  const statisticsQuery = useGetMaintenanceStatistics();
  const statistics = statisticsQuery.data;
  const currency = useGetVehicle().data?.currency ?? 'PLN';
  const categories = Array.from(new Set((q.data ?? []).map(record => record.category)));
  return <>
    <PageHeading eyebrow={t('maintenance.eyebrow')} title={t('maintenance.title')} description={t('maintenance.description')} action={<Button onClick={() => setModal('new')} testId="button-add-maintenance"><Plus size={17} /> {t('maintenance.addService')}</Button>} />
    <div className="mb-7 grid gap-4 md:grid-cols-3">
      <Metric title={t('maintenance.totalMaintenanceSpend')} value={statistics ? formatCurrency(statistics.totalCost, currency) : '—'} detail={statistics ? t('maintenance.servicesRecorded', { count: statistics.recordCount }) : '—'} icon={CircleDollarSign} tone="yellow" testId="text-maintenance-page-total" />
      <Metric title={t('maintenance.averageServiceCost')} value={statistics?.averageCostPerService == null ? '—' : formatCurrency(statistics.averageCostPerService, currency)} detail={t('maintenance.averageCostDetail')} icon={Wrench} tone="teal" testId="text-maintenance-average-cost" />
      <Metric title={t('maintenance.serviceRecordsTitle')} value={statistics ? formatNumber(statistics.recordCount) : '—'} detail={t('maintenance.serviceRecordsDetail')} icon={Wrench} tone="yellow" testId="text-maintenance-record-count" />
    </div>
    <MaintenanceStatisticsPanel
      statistics={statistics}
      currency={currency}
      period={period}
      onPeriodChange={setPeriod}
      isLoading={statisticsQuery.isLoading}
      isError={statisticsQuery.isError}
    />
    <div className="mb-6 flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1"><Search size={17} className="absolute left-3.5 top-3.5 text-[hsl(var(--muted-foreground))]" /><input aria-label={t('maintenance.searchPlaceholder')} data-testid="input-search-maintenance" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('maintenance.searchPlaceholder')} className="h-11 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] pl-10 pr-4 text-sm outline-none focus:border-[hsl(var(--primary))]" /></div>
      <select aria-label={t('maintenance.allCategories')} data-testid="select-maintenance-category" value={category} onChange={event => setCategory(event.target.value)} className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3 text-sm outline-none"><option value="all">{t('maintenance.allCategories')}</option>{categories.map(value => <option key={value} value={value}>{translateMaintenanceEntryText(value, t)}</option>)}</select>
    </div>
    {q.isLoading ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div> : q.isError ? <EmptyState icon={Wrench} title={t('maintenance.historyUnavailable')} text={t('maintenance.historyUnavailableText')} action={<Button onClick={() => void q.refetch()}>{t('common.tryAgain')}</Button>} /> : q.data?.length ? <div className="overflow-hidden rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))]">{q.data.map(record => <MaintenanceRow key={record.id} record={record} currency={currency} onEdit={() => setModal(record)} />)}</div> : <EmptyState icon={Wrench} title={t('maintenance.noRecords')} text={t('maintenance.noRecordsText')} action={<Button onClick={() => setModal('new')}><Plus size={16} /> {t('maintenance.addFirst')}</Button>} />}
    {modal && <MaintenanceModal record={modal === 'new' ? null : modal} onClose={() => setModal(null)} />}
  </>;
}

function MaintenanceStatisticsPanel({
  statistics,
  currency,
  period,
  onPeriodChange,
  isLoading,
  isError,
}: {
  statistics?: MaintenanceStatistics;
  currency: string;
  period: 'month' | 'year';
  onPeriodChange: (period: 'month' | 'year') => void;
  isLoading: boolean;
  isError: boolean;
}) {
  const { t, formatDate, formatNumber, formatCurrency } = useI18n();
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentYearKey = String(now.getFullYear());
  const thisMonth = statistics?.monthly.find(item => item.period === currentMonthKey);
  const thisYear = statistics?.yearly.find(item => item.period === currentYearKey);
  const chartData = period === 'month'
    ? Array.from({ length: 12 }, (_, index) => {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
      const summary = statistics?.monthly.find(item => item.period === monthKey);
      return {
        label: formatDate(`${monthKey}-01T12:00:00`, { month: 'short', year: '2-digit' }),
        totalCost: summary?.totalCost ?? 0,
      };
    })
    : (statistics?.yearly ?? []).map(item => ({ label: item.period, totalCost: item.totalCost }));

  return <section className="mb-7 rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 sm:p-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">{t('maintenance.eyebrow')}</p>
        <h2 className="mt-1 font-[var(--app-font-serif)] text-xl font-semibold tracking-[-.03em]">{t('maintenance.statisticsTitle')}</h2>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('maintenance.statisticsDescription')}</p>
      </div>
      <div className="flex gap-2" role="group" aria-label={t('maintenance.statisticsTitle')}>
        <Button kind={period === 'month' ? 'primary' : 'outline'} onClick={() => onPeriodChange('month')} testId="button-maintenance-statistics-month">{t('fuel.monthly')}</Button>
        <Button kind={period === 'year' ? 'primary' : 'outline'} onClick={() => onPeriodChange('year')} testId="button-maintenance-statistics-year">{t('fuel.yearly')}</Button>
      </div>
    </div>
    {isLoading ? <Skeleton className="mt-5 h-72" /> : isError || !statistics ? <p role="status" className="mt-5 rounded-xl bg-[hsl(var(--muted))] p-4 text-sm text-[hsl(var(--muted-foreground))]">{t('maintenance.statisticsUnavailable')}</p> : statistics.recordCount === 0 ? <p className="mt-5 rounded-xl bg-[hsl(var(--muted))] p-4 text-sm text-[hsl(var(--muted-foreground))]">{t('maintenance.statisticsEmpty')}</p> : <>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('maintenance.thisMonth')}</p>
          <p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold" data-testid="text-maintenance-this-month-spend">{formatCurrency(thisMonth?.totalCost ?? 0, currency)}</p>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('maintenance.periodDetails', { count: formatNumber(thisMonth?.recordCount ?? 0) })}</p>
        </div>
        <div className="rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('maintenance.thisYear')}</p>
          <p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold" data-testid="text-maintenance-this-year-spend">{formatCurrency(thisYear?.totalCost ?? 0, currency)}</p>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('maintenance.periodDetails', { count: formatNumber(thisYear?.recordCount ?? 0) })}</p>
        </div>
      </div>
      <p className="mt-5 text-xs font-medium text-[hsl(var(--muted-foreground))]">{period === 'month' ? t('maintenance.last12Months') : t('maintenance.yearlyTrend')}</p>
      <div className="mt-2 h-64 w-full" role="img" aria-label={period === 'month' ? t('maintenance.last12Months') : t('maintenance.yearlyTrend')}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis axisLine={false} tickLine={false} width={78} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} tickFormatter={value => formatCurrency(Number(value), currency)} />
            <ChartTooltip
              formatter={value => [formatCurrency(Number(value), currency), t('maintenance.totalMaintenanceSpend')]}
              contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px' }}
              labelStyle={{ color: 'hsl(var(--foreground))' }}
            />
            <Bar dataKey="totalCost" name={t('maintenance.totalMaintenanceSpend')} fill="hsl(var(--chart-3))" radius={[6, 6, 0, 0]} maxBarSize={44} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>}
  </section>;
}

function MaintenanceRow({ record, currency, onEdit }: { record: MaintenanceRecord; currency: string; onEdit: () => void }) {
  const { t, formatNumber, formatDate, formatCurrency } = useI18n();
  const qc = useQueryClient();
  const del = useDeleteMaintenanceRecord();
  return <div className="group flex flex-col gap-4 border-b border-[hsl(var(--border))] p-5 last:border-0 sm:flex-row sm:items-center sm:px-6">
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[hsl(var(--accent))]/25 text-[hsl(var(--primary))]"><Wrench size={18} /></div>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{translateMaintenanceEntryText(record.title, t)}</h3>
        <span className="rounded-full bg-[hsl(var(--muted))] px-2 py-0.5 text-[10px] font-medium text-[hsl(var(--muted-foreground))]">{translateMaintenanceEntryText(record.category, t)}</span>
        {record.isDiy && <span className="rounded-full bg-[hsl(var(--chart-3))]/10 px-2 py-0.5 text-[10px] font-medium text-[hsl(var(--chart-3))]">{t('maintenance.diy')}</span>}
      </div>
      {record.description && <p className="mt-1 line-clamp-2 text-sm text-[hsl(var(--muted-foreground))]">{translateMaintenanceEntryText(record.description, t)}</p>}
      {record.partsDetails.length > 0 && <ul className="mt-2 space-y-1 text-xs text-[hsl(var(--muted-foreground))]">{record.partsDetails.map((part, index) => <li key={`${part.name}-${index}`} className="flex max-w-md justify-between gap-4"><span>{part.isUnitemized ? t('maintenance.previouslyRecordedParts') : part.name}</span><span className="shrink-0">{formatCurrency(part.price, currency)}</span></li>)}</ul>}
      <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{formatDate(record.date, { day: '2-digit', month: 'short' })} · {formatNumber(record.mileage)} {t('common.km')}{record.provider ? ` · ${record.provider}` : ''}</p>
    </div>
    <div className="flex items-center justify-between gap-4 sm:justify-end">
      <span className="mono text-sm font-semibold">{formatCurrency(record.totalCost, currency)}</span>
      <div className="flex opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
        <Button kind="ghost" className="p-2" onClick={onEdit} testId={`button-edit-maintenance-${record.id}`} aria-label={t('common.edit')}><Pencil size={15} /></Button>
        <Button kind="danger" className="p-2" onClick={() => { if (window.confirm(t('maintenance.deleteConfirm'))) del.mutate({ id: record.id }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListMaintenanceRecordsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetMaintenanceStatisticsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() }); } }); }} testId={`button-delete-maintenance-${record.id}`} aria-label={t('maintenance.deleteConfirm')}><Trash2 size={15} /></Button>
      </div>
    </div>
  </div>;
}

function MaintenanceModal({ record, onClose }: { record: MaintenanceRecord | null; onClose: () => void }) {
  const { t, formatCurrency } = useI18n();
  const qc = useQueryClient();
  const create = useCreateMaintenanceRecord();
  const update = useUpdateMaintenanceRecord();
  const v = useGetVehicle().data;
  const existingParts: PartDraft[] = record?.partsDetails.length
    ? record.partsDetails.map(part => ({
      name: part.name,
      price: String(part.price),
      isUnitemized: part.isUnitemized,
    }))
    : record && (record.partsCost ?? 0) > 0
      ? [{ name: legacyPartsName, price: String(record.partsCost ?? 0), isUnitemized: true }]
      : [];
  const [form, setForm] = useState(() => ({
    date: record?.date?.slice(0, 10) ?? today(),
    mileage: String(record?.mileage ?? v?.currentMileage ?? ''),
    category: record?.category ?? t('maintenance.categoryPlaceholder'),
    title: record?.title ?? '',
    description: record?.description ?? '',
    provider: record?.provider ?? '',
    laborCost: String(record?.laborCost ?? 0),
    otherCost: String(record?.otherCost ?? 0),
    parts: existingParts,
    isDiy: record?.isDiy ?? false,
  }));
  const set = (key: 'date' | 'mileage' | 'category' | 'title' | 'description' | 'provider' | 'laborCost' | 'otherCost') =>
    (value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const updatePart = (index: number, key: 'name' | 'price', value: string) => {
    setForm(previous => ({
      ...previous,
      parts: previous.parts.map((part, partIndex) =>
        partIndex === index ? { ...part, [key]: value } : part,
      ),
    }));
  };
  const addPart = () => setForm(previous => ({
    ...previous,
    parts: [...previous.parts, { name: '', price: '' }],
  }));
  const removePart = (index: number) => setForm(previous => ({
    ...previous,
    parts: previous.parts.filter((_, partIndex) => partIndex !== index),
  }));
  const partsCost = form.parts.reduce(
    (sum, part) => sum + Math.round((Number(part.price) || 0) * 100),
    0,
  ) / 100;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const partsDetails: MaintenancePart[] = form.parts.map(part => ({
      name: part.isUnitemized ? legacyPartsName : part.name.trim(),
      price: Math.round(Number(part.price) * 100) / 100,
      ...(part.isUnitemized ? { isUnitemized: true } : {}),
    }));
    const data = {
      date: form.date,
      mileage: Number(form.mileage),
      category: form.category,
      title: form.title,
      description: form.description || null,
      provider: form.provider || null,
      laborCost: Number(form.laborCost),
      partsCost,
      partsDetails,
      otherCost: Number(form.otherCost),
      isDiy: form.isDiy,
      receiptUrl: null,
    };
    const done = () => {
      void qc.invalidateQueries({ queryKey: getListMaintenanceRecordsQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetMaintenanceStatisticsQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() });
      onClose();
    };
    if (record) update.mutate({ id: record.id, data }, { onSuccess: done });
    else create.mutate({ data }, { onSuccess: done });
  };
  return <Modal title={record ? t('maintenance.editService') : t('maintenance.logService')} onClose={onClose}>
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('modal.date')} name="maintenance-date" type="date" value={form.date} onChange={set('date')} required />
        <Field label={t('modal.mileage')} name="maintenance-mileage" type="number" value={form.mileage} onChange={set('mileage')} required min="0" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('maintenance.whatDone')} name="maintenance-title" value={form.title} onChange={set('title')} placeholder={t('maintenance.titlePlaceholder')} required />
        <Field label={t('common.category')} name="maintenance-category" value={form.category} onChange={set('category')} placeholder={t('maintenance.categoryPlaceholder')} required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('maintenance.labour')} name="maintenance-labor" type="number" step="0.01" value={form.laborCost} onChange={set('laborCost')} min="0" />
        <Field label={t('maintenance.other')} name="maintenance-other" type="number" step="0.01" value={form.otherCost} onChange={set('otherCost')} min="0" />
      </div>
      <section className="grid gap-3 rounded-xl border border-[hsl(var(--border))] p-4" aria-label={t('maintenance.parts')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">{t('maintenance.parts')}</h3>
          <Button kind="outline" onClick={addPart} testId="button-add-maintenance-part"><Plus size={15} /> {t('maintenance.addPart')}</Button>
        </div>
        {form.parts.length === 0 && <p className="text-sm text-[hsl(var(--muted-foreground))]">{t('maintenance.noPartsAdded')}</p>}
        {form.parts.map((part, index) => <div key={index} className="grid gap-3 rounded-lg bg-[hsl(var(--muted))]/55 p-3 sm:grid-cols-[minmax(0,1fr)_140px_36px] sm:items-end">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            {t('maintenance.partName')} · {t('maintenance.partLineItem', { number: index + 1 })}
            <input
              data-testid={`input-maintenance-part-name-${index}`}
              value={part.isUnitemized ? t('maintenance.previouslyRecordedParts') : part.name}
              onChange={event => updatePart(index, 'name', event.target.value)}
              placeholder={t('maintenance.partNamePlaceholder')}
              readOnly={Boolean(part.isUnitemized)}
              required
              className="h-10 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3 text-sm font-normal outline-none focus:border-[hsl(var(--primary))] read-only:text-[hsl(var(--muted-foreground))]"
            />
          </label>
          <Field label={t('maintenance.partPrice')} name={`maintenance-part-price-${index}`} type="number" step="0.01" value={part.price} onChange={value => updatePart(index, 'price', value)} required min="0" />
          <Button kind="ghost" className="p-2 text-[hsl(var(--destructive))]" onClick={() => removePart(index)} aria-label={t('maintenance.removePart')} testId={`button-remove-maintenance-part-${index}`}><Trash2 size={16} /></Button>
        </div>)}
        <div className="flex items-center justify-between border-t border-[hsl(var(--border))] pt-3 text-sm">
          <span className="font-medium">{t('maintenance.partsTotal')}</span>
          <span className="mono font-semibold">{formatCurrency(partsCost, v?.currency ?? record?.currency ?? 'PLN')}</span>
        </div>
      </section>
      <Field label={t('modal.provider', { optional: t('common.optional') })} name="maintenance-provider" value={form.provider} onChange={set('provider')} placeholder={t('maintenance.providerPlaceholder')} />
      <label className="flex items-center gap-3 rounded-xl bg-[hsl(var(--muted))] p-3 text-sm"><input data-testid="input-maintenance-diy" type="checkbox" checked={form.isDiy} onChange={event => setForm(previous => ({ ...previous, isDiy: event.target.checked }))} className="h-4 w-4 accent-[hsl(var(--primary))]" /> {t('maintenance.didItYourself')}</label>
      <label className="grid gap-1.5 text-sm font-medium">{t('maintenance.notes')}<textarea aria-label={t('maintenance.notes')} data-testid="input-maintenance-description" value={form.description} onChange={event => setForm(previous => ({ ...previous, description: event.target.value }))} rows={3} placeholder={t('maintenance.notesPlaceholder')} className="resize-none rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] p-3 text-sm outline-none focus:border-[hsl(var(--primary))]" /></label>
      <div className="mt-2 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={create.isPending || update.isPending} testId="button-save-maintenance">{create.isPending || update.isPending ? t('common.saving') : record ? t('common.saveChanges') : t('maintenance.saveService')}</Button>
      </div>
    </form>
  </Modal>;
}

function FuelPage() {
  const { t, formatNumber, formatDecimal, formatCurrency } = useI18n();
  const [modal, setModal] = useState<FuelEntry | null | 'new'>(null);
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const q = useListFuelEntries({ limit: 100 });
  const statisticsQuery = useGetFuelStatistics();
  const v = useGetVehicle().data;
  const entries = q.data ?? [];
  const statistics = statisticsQuery.data;
  const total = statistics?.totalCost ?? entries.reduce((sum, entry) => sum + entry.totalCost, 0);
  const fillUpCount = statistics?.fillUpCount ?? entries.length;
  const economyCount = entries.filter(entry => entry.calculatedEconomy).length;
  const currency = v?.currency ?? entries[0]?.currency ?? 'PLN';
  return <>
    <PageHeading eyebrow={t('fuel.eyebrow')} title={t('fuel.title')} description={t('fuel.description')} action={<Button onClick={() => setModal('new')} testId="button-add-fuel"><Plus size={17} /> {t('fuel.logFillup')}</Button>} />
    <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric title={t('fuel.totalFuelSpend')} value={formatCurrency(total, currency)} detail={t('fuel.fillupsRecorded', { count: fillUpCount })} icon={CircleDollarSign} tone="yellow" testId="text-fuel-page-total" />
      <Metric title={t('fuel.averageEconomy')} value={`${economyCount ? (entries.reduce((sum, entry) => sum + (entry.calculatedEconomy ?? 0), 0) / economyCount).toFixed(1) : '—'} ${t('overview.lPer100Km')}`} detail={t('common.per100Km')} icon={Gauge} tone="teal" testId="text-fuel-page-economy" />
      <Metric title={t('fuel.latestOdometer')} value={formatNumber(entries[0]?.mileage ?? v?.currentMileage ?? 0)} detail={t('common.kilometres')} icon={TrendingUp} tone="yellow" testId="text-fuel-page-mileage" />
      <Metric title={t('fuel.averageFuelPrice')} value={statistics?.averagePricePerLiter == null ? '—' : `${formatCurrency(statistics.averagePricePerLiter, currency)}${t('common.perLitre')}`} detail={t('fuel.averageFuelPriceDetail')} icon={CircleDollarSign} tone="teal" testId="text-fuel-average-price" />
    </div>
    <FuelStatisticsPanel
      statistics={statistics}
      currency={currency}
      period={period}
      onPeriodChange={setPeriod}
      isLoading={statisticsQuery.isLoading}
      isError={statisticsQuery.isError}
    />
    {q.isLoading ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div> : entries.length ? <div className="overflow-hidden rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))]">{entries.map(entry => <FuelRow key={entry.id} entry={entry} currency={currency} onEdit={() => setModal(entry)} />)}</div> : <EmptyState icon={Droplets} title={t('fuel.noFillups')} text={t('fuel.noFillupsText')} action={<Button onClick={() => setModal('new')}><Plus size={16} /> {t('fuel.addFirst')}</Button>} />}
    {modal && <FuelModal entry={modal === 'new' ? null : modal} onClose={() => setModal(null)} />}
  </>;
}

function FuelStatisticsPanel({
  statistics,
  currency,
  period,
  onPeriodChange,
  isLoading,
  isError,
}: {
  statistics?: FuelStatistics;
  currency: string;
  period: 'month' | 'year';
  onPeriodChange: (period: 'month' | 'year') => void;
  isLoading: boolean;
  isError: boolean;
}) {
  const { t, formatDate, formatNumber, formatDecimal, formatCurrency } = useI18n();
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentYearKey = String(now.getFullYear());
  const thisMonth = statistics?.monthly.find(item => item.period === currentMonthKey);
  const thisYear = statistics?.yearly.find(item => item.period === currentYearKey);
  const chartData = period === 'month'
    ? Array.from({ length: 12 }, (_, index) => {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
      const summary = statistics?.monthly.find(item => item.period === monthKey);
      return {
        label: formatDate(`${monthKey}-01T12:00:00`, { month: 'short', year: '2-digit' }),
        totalCost: summary?.totalCost ?? 0,
      };
    })
    : (statistics?.yearly ?? []).map(item => ({ label: item.period, totalCost: item.totalCost }));

  return <section className="mb-7 rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 sm:p-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">{t('fuel.eyebrow')}</p>
        <h2 className="mt-1 font-[var(--app-font-serif)] text-xl font-semibold tracking-[-.03em]">{t('fuel.statisticsTitle')}</h2>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('fuel.statisticsDescription')}</p>
      </div>
      <div className="flex gap-2" role="group" aria-label={t('fuel.statisticsTitle')}>
        <Button kind={period === 'month' ? 'primary' : 'outline'} onClick={() => onPeriodChange('month')} testId="button-fuel-statistics-month">{t('fuel.monthly')}</Button>
        <Button kind={period === 'year' ? 'primary' : 'outline'} onClick={() => onPeriodChange('year')} testId="button-fuel-statistics-year">{t('fuel.yearly')}</Button>
      </div>
    </div>
    {isLoading ? <Skeleton className="mt-5 h-72" /> : isError || !statistics ? <p role="status" className="mt-5 rounded-xl bg-[hsl(var(--muted))] p-4 text-sm text-[hsl(var(--muted-foreground))]">{t('fuel.statisticsUnavailable')}</p> : statistics.fillUpCount === 0 ? <p className="mt-5 rounded-xl bg-[hsl(var(--muted))] p-4 text-sm text-[hsl(var(--muted-foreground))]">{t('fuel.statisticsEmpty')}</p> : <>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('fuel.thisMonth')}</p>
          <p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold" data-testid="text-fuel-this-month-spend">{formatCurrency(thisMonth?.totalCost ?? 0, currency)}</p>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('fuel.periodDetails', { liters: formatDecimal(thisMonth?.totalLiters ?? 0, 2), count: formatNumber(thisMonth?.fillUpCount ?? 0) })}</p>
        </div>
        <div className="rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('fuel.thisYear')}</p>
          <p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold" data-testid="text-fuel-this-year-spend">{formatCurrency(thisYear?.totalCost ?? 0, currency)}</p>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('fuel.periodDetails', { liters: formatDecimal(thisYear?.totalLiters ?? 0, 2), count: formatNumber(thisYear?.fillUpCount ?? 0) })}</p>
        </div>
      </div>
      <p className="mt-5 text-xs font-medium text-[hsl(var(--muted-foreground))]">{period === 'month' ? t('fuel.last12Months') : t('fuel.yearlyTrend')}</p>
      <div className="mt-2 h-64 w-full" role="img" aria-label={period === 'month' ? t('fuel.last12Months') : t('fuel.yearlyTrend')}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis axisLine={false} tickLine={false} width={78} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} tickFormatter={value => formatCurrency(Number(value), currency)} />
            <ChartTooltip
              formatter={value => [formatCurrency(Number(value), currency), t('fuel.totalFuelSpend')]}
              contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px' }}
              labelStyle={{ color: 'hsl(var(--foreground))' }}
            />
            <Bar dataKey="totalCost" name={t('fuel.totalFuelSpend')} fill="hsl(var(--chart-3))" radius={[6, 6, 0, 0]} maxBarSize={44} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>}
  </section>;
}

function FuelRow({ entry: sourceEntry, currency, onEdit }: { entry: FuelEntry; currency: string; onEdit: () => void }) {
  const { t, formatNumber, formatDecimal, formatDate, formatCurrency } = useI18n();
  const qc = useQueryClient();
  const del = useDeleteFuelEntry();
  const entry = { ...sourceEntry, currency };
  return <div className="group flex flex-col gap-4 border-b border-[hsl(var(--border))] p-5 last:border-0 sm:flex-row sm:items-center sm:px-6">
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[hsl(var(--chart-3))]/15 text-[hsl(var(--chart-3))]"><Droplets size={18} /></div>
    <div className="flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{entry.station || t('fuel.fillup')}</h3>
        {entry.isFullTank && <span className="rounded-full bg-[hsl(var(--chart-3))]/10 px-2 py-0.5 text-[10px] font-medium text-[hsl(var(--chart-3))]">{t('fuel.fullTank')}</span>}
      </div>
      <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{formatDate(entry.date, { day: '2-digit', month: 'short' })} · {formatNumber(entry.mileage)} {t('common.km')} · {formatDecimal(entry.liters)} {t('common.litres')} {t('common.at')} {formatCurrency(entry.pricePerLiter, currency)}{t('common.perLitre')}</p>
    </div>
    <div className="flex items-center justify-between gap-4 sm:justify-end">
      <div className="text-right">
        <p className="mono text-sm font-semibold">{formatCurrency(entry.totalCost, currency)}</p>
        <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{entry.calculatedEconomy ? `${formatDecimal(entry.calculatedEconomy)} ${t('overview.lPer100Km')}` : t('fuel.economyPending')}</p>
      </div>
      <div className="flex opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
        <Button kind="ghost" className="p-2" onClick={onEdit} testId={`button-edit-fuel-${entry.id}`} aria-label={t('common.edit')}><Pencil size={15} /></Button>
        <Button kind="danger" className="p-2" onClick={() => { if (window.confirm(t('fuel.deleteConfirm'))) del.mutate({ id: entry.id }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListFuelEntriesQueryKey() }); void qc.invalidateQueries({ queryKey: getGetFuelStatisticsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() }); } }); }} testId={`button-delete-fuel-${entry.id}`} aria-label={t('fuel.deleteConfirm')}><Trash2 size={15} /></Button>
      </div>
    </div>
  </div>;
}

function FuelModal({ entry, onClose }: { entry: FuelEntry | null; onClose: () => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const create = useCreateFuelEntry();
  const update = useUpdateFuelEntry();
  const v = useGetVehicle().data;
  const [form, setForm] = useState({ date: entry?.date?.slice(0, 10) ?? today(), mileage: String(entry?.mileage ?? v?.currentMileage ?? ''), liters: String(entry?.liters ?? ''), price: String(entry?.pricePerLiter ?? ''), station: entry?.station ?? '', notes: entry?.notes ?? '', full: entry?.isFullTank ?? true });
  const set = (key: keyof typeof form) => (value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const submit = (event: React.FormEvent) => { event.preventDefault(); const data = { date: form.date, mileage: Number(form.mileage), liters: Number(form.liters), pricePerLiter: Number(form.price), station: form.station || null, notes: form.notes || null, isFullTank: form.full }; const done = () => { void qc.invalidateQueries({ queryKey: getListFuelEntriesQueryKey() }); void qc.invalidateQueries({ queryKey: getGetFuelStatisticsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getGetActivityQueryKey() }); void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() }); onClose(); }; if (entry) update.mutate({ id: entry.id, data }, { onSuccess: done }); else create.mutate({ data }, { onSuccess: done }); };
  return <Modal title={entry ? t('fuel.editFillup') : t('fuel.logFillup')} onClose={onClose}><form onSubmit={submit} className="grid gap-4"><div className="grid gap-4 sm:grid-cols-2"><Field label={t('modal.date')} name="fuel-date" type="date" value={form.date} onChange={set('date')} required /><Field label={t('modal.mileage')} name="fuel-mileage" type="number" value={form.mileage} onChange={set('mileage')} required min="0" /></div><div className="grid gap-4 sm:grid-cols-2"><Field label={t('modal.litres')} name="fuel-liters" type="number" step="0.01" value={form.liters} onChange={set('liters')} required min="0.01" /><Field label={t('modal.pricePerLitre')} name="fuel-price" type="number" step="0.001" value={form.price} onChange={set('price')} required min="0.01" /></div><Field label={t('modal.station', { optional: t('common.optional') })} name="fuel-station" value={form.station} onChange={set('station')} placeholder={t('fuel.stationPlaceholder')} /><label className="flex items-center gap-3 rounded-xl bg-[hsl(var(--muted))] p-3 text-sm"><input data-testid="input-fuel-fulltank" type="checkbox" checked={form.full} onChange={event => setForm(previous => ({ ...previous, full: event.target.checked }))} className="h-4 w-4 accent-[hsl(var(--primary))]" /> {t('fuel.thisWasFullTank')}</label><label className="grid gap-1.5 text-sm font-medium">{t('maintenance.notes')}<textarea aria-label={t('maintenance.notes')} data-testid="input-fuel-notes" value={form.notes} onChange={event => setForm(previous => ({ ...previous, notes: event.target.value }))} rows={3} placeholder={t('fuel.notesPlaceholder')} className="resize-none rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] p-3 text-sm outline-none focus:border-[hsl(var(--primary))]" /></label><div className="mt-2 flex justify-end gap-2"><Button kind="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" disabled={create.isPending || update.isPending} testId="button-save-fuel">{create.isPending || update.isPending ? t('common.saving') : entry ? t('common.saveChanges') : t('fuel.saveFillup')}</Button></div></form></Modal>;
}

function OtherCostsPage() {
  const { t, formatNumber, formatCurrency } = useI18n();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [modal, setModal] = useState<OtherCost | null | 'new'>(null);
  const currency = useGetVehicle().data?.currency ?? 'PLN';
  const statisticsQuery = useGetOtherCostStatistics();
  const statistics = statisticsQuery.data;
  const q = useListOtherCosts({
    search: search || undefined,
    category: category === 'all' ? undefined : category,
    limit: 100,
  });
  const hasFilters = Boolean(search) || category !== 'all';

  return <>
    <PageHeading
      eyebrow={t('otherCosts.eyebrow')}
      title={t('otherCosts.title')}
      description={t('otherCosts.description')}
      action={<Button onClick={() => setModal('new')} testId="button-add-other-cost"><Plus size={17} /> {t('otherCosts.addExpense')}</Button>}
    />
    <div className="mb-7 grid gap-4 md:grid-cols-3">
      <Metric title={t('otherCosts.totalSpend')} value={statistics ? formatCurrency(statistics.totalCost, currency) : '—'} detail={statistics ? t('otherCosts.recordsRecorded', { count: statistics.recordCount }) : '—'} icon={CircleDollarSign} tone="yellow" testId="text-other-cost-page-total" />
      <Metric title={t('otherCosts.averageExpense')} value={statistics?.averageCostPerRecord == null ? '—' : formatCurrency(statistics.averageCostPerRecord, currency)} detail={t('otherCosts.averageExpenseDetail')} icon={Receipt} tone="teal" testId="text-other-cost-average" />
      <Metric title={t('otherCosts.expenseRecords')} value={statistics ? formatNumber(statistics.recordCount) : '—'} detail={t('otherCosts.expenseRecordsDetail')} icon={Receipt} tone="yellow" testId="text-other-cost-record-count" />
    </div>
    <OtherCostStatisticsPanel
      statistics={statistics}
      currency={currency}
      period={period}
      onPeriodChange={setPeriod}
      isLoading={statisticsQuery.isLoading}
      isError={statisticsQuery.isError}
    />
    <div className="mb-6 flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1">
        <Search size={17} className="absolute left-3.5 top-3.5 text-[hsl(var(--muted-foreground))]" />
        <input
          aria-label={t('otherCosts.searchPlaceholder')}
          data-testid="input-search-other-costs"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder={t('otherCosts.searchPlaceholder')}
          className="h-11 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] pl-10 pr-4 text-sm outline-none focus:border-[hsl(var(--primary))]"
        />
      </div>
      <select
        aria-label={t('otherCosts.allCategories')}
        data-testid="select-other-cost-category"
        value={category}
        onChange={event => setCategory(event.target.value)}
        className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3 text-sm outline-none"
      >
        <option value="all">{t('otherCosts.allCategories')}</option>
        {otherCostCategoryKeys.map(value => <option key={value} value={value}>{t(`otherCosts.categories.${value}`)}</option>)}
      </select>
    </div>
    {q.isLoading
      ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      : q.isError
        ? <EmptyState icon={Receipt} title={t('otherCosts.historyUnavailable')} text={t('otherCosts.historyUnavailableText')} action={<Button onClick={() => void q.refetch()}>{t('common.tryAgain')}</Button>} />
        : q.data?.length
          ? <div className="overflow-hidden rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))]">{q.data.map(record => <OtherCostRow key={record.id} record={record} currency={currency} onEdit={() => setModal(record)} />)}</div>
          : <EmptyState
            icon={Receipt}
            title={hasFilters ? t('otherCosts.noMatchingEntries') : t('otherCosts.noRecords')}
            text={hasFilters ? t('otherCosts.noMatchingEntriesText') : t('otherCosts.noRecordsText')}
            action={!hasFilters && <Button onClick={() => setModal('new')}><Plus size={16} /> {t('otherCosts.addFirst')}</Button>}
          />}
    {modal && <OtherCostModal record={modal === 'new' ? null : modal} onClose={() => setModal(null)} />}
  </>;
}

function OtherCostStatisticsPanel({
  statistics,
  currency,
  period,
  onPeriodChange,
  isLoading,
  isError,
}: {
  statistics?: OtherCostStatistics;
  currency: string;
  period: 'month' | 'year';
  onPeriodChange: (period: 'month' | 'year') => void;
  isLoading: boolean;
  isError: boolean;
}) {
  const { t, formatDate, formatNumber, formatCurrency } = useI18n();
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentYearKey = String(now.getFullYear());
  const thisMonth = statistics?.monthly.find(item => item.period === currentMonthKey);
  const thisYear = statistics?.yearly.find(item => item.period === currentYearKey);
  const chartData = period === 'month'
    ? Array.from({ length: 12 }, (_, index) => {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
      const summary = statistics?.monthly.find(item => item.period === monthKey);
      return {
        label: formatDate(`${monthKey}-01T12:00:00`, { month: 'short', year: '2-digit' }),
        totalCost: summary?.totalCost ?? 0,
      };
    })
    : (statistics?.yearly ?? []).map(item => ({ label: item.period, totalCost: item.totalCost }));

  return <section className="mb-7 rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 sm:p-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">{t('otherCosts.eyebrow')}</p>
        <h2 className="mt-1 font-[var(--app-font-serif)] text-xl font-semibold tracking-[-.03em]">{t('otherCosts.statisticsTitle')}</h2>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('otherCosts.statisticsDescription')}</p>
      </div>
      <div className="flex gap-2" role="group" aria-label={t('otherCosts.statisticsTitle')}>
        <Button kind={period === 'month' ? 'primary' : 'outline'} onClick={() => onPeriodChange('month')} testId="button-other-cost-statistics-month">{t('fuel.monthly')}</Button>
        <Button kind={period === 'year' ? 'primary' : 'outline'} onClick={() => onPeriodChange('year')} testId="button-other-cost-statistics-year">{t('fuel.yearly')}</Button>
      </div>
    </div>
    {isLoading ? <Skeleton className="mt-5 h-72" /> : isError || !statistics ? <p role="status" className="mt-5 rounded-xl bg-[hsl(var(--muted))] p-4 text-sm text-[hsl(var(--muted-foreground))]">{t('otherCosts.statisticsUnavailable')}</p> : statistics.recordCount === 0 ? <p className="mt-5 rounded-xl bg-[hsl(var(--muted))] p-4 text-sm text-[hsl(var(--muted-foreground))]">{t('otherCosts.statisticsEmpty')}</p> : <>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('otherCosts.thisMonth')}</p>
          <p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold" data-testid="text-other-cost-this-month">{formatCurrency(thisMonth?.totalCost ?? 0, currency)}</p>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('otherCosts.periodDetails', { count: formatNumber(thisMonth?.recordCount ?? 0) })}</p>
        </div>
        <div className="rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('otherCosts.thisYear')}</p>
          <p className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold" data-testid="text-other-cost-this-year">{formatCurrency(thisYear?.totalCost ?? 0, currency)}</p>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('otherCosts.periodDetails', { count: formatNumber(thisYear?.recordCount ?? 0) })}</p>
        </div>
      </div>
      <p className="mt-5 text-xs font-medium text-[hsl(var(--muted-foreground))]">{period === 'month' ? t('otherCosts.last12Months') : t('otherCosts.yearlyTrend')}</p>
      <div className="mt-2 h-64 w-full" role="img" aria-label={period === 'month' ? t('otherCosts.last12Months') : t('otherCosts.yearlyTrend')}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis axisLine={false} tickLine={false} width={78} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} tickFormatter={value => formatCurrency(Number(value), currency)} />
            <ChartTooltip formatter={value => [formatCurrency(Number(value), currency), t('otherCosts.totalSpend')]} contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px' }} labelStyle={{ color: 'hsl(var(--foreground))' }} />
            <Bar dataKey="totalCost" name={t('otherCosts.totalSpend')} fill="hsl(var(--chart-3))" radius={[6, 6, 0, 0]} maxBarSize={44} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>}
  </section>;
}

function OtherCostRow({ record, currency, onEdit }: { record: OtherCost; currency: string; onEdit: () => void }) {
  const { t, formatDate, formatNumber, formatCurrency } = useI18n();
  const qc = useQueryClient();
  const del = useDeleteOtherCost();
  return <div className="group flex flex-col gap-4 border-b border-[hsl(var(--border))] p-5 last:border-0 sm:flex-row sm:items-center sm:px-6">
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]"><Receipt size={18} /></div>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{record.title}</h3>
        <span className="rounded-full bg-[hsl(var(--muted))] px-2 py-0.5 text-[10px] font-medium text-[hsl(var(--muted-foreground))]">{t(`otherCosts.categories.${record.category}`)}</span>
      </div>
      {(record.vendor || record.notes) && <p className="mt-1 line-clamp-2 text-sm text-[hsl(var(--muted-foreground))]">{[record.vendor, record.notes].filter(Boolean).join(' · ')}</p>}
      <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{formatDate(record.date, { day: '2-digit', month: 'short', year: 'numeric' })}{record.mileage != null ? ` · ${formatNumber(record.mileage)} ${t('common.km')}` : ''}</p>
    </div>
    <div className="flex items-center justify-between gap-4 sm:justify-end">
      <span className="mono text-sm font-semibold">{formatCurrency(record.amount, currency)}</span>
      <div className="flex opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
        <Button kind="ghost" className="p-2" onClick={onEdit} testId={`button-edit-other-cost-${record.id}`} aria-label={t('common.edit')}><Pencil size={15} /></Button>
        <Button kind="danger" className="p-2" onClick={() => { if (window.confirm(t('otherCosts.deleteConfirm'))) del.mutate({ id: record.id }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListOtherCostsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetOtherCostStatisticsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getGetActivityQueryKey() }); void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() }); } }); }} testId={`button-delete-other-cost-${record.id}`} aria-label={t('otherCosts.deleteConfirm')}><Trash2 size={15} /></Button>
      </div>
    </div>
  </div>;
}

function OtherCostModal({ record, onClose }: { record: OtherCost | null; onClose: () => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const create = useCreateOtherCost();
  const update = useUpdateOtherCost();
  const vehicle = useGetVehicle().data;
  const currency = vehicle?.currency ?? record?.currency ?? 'PLN';
  const [form, setForm] = useState({
    date: record?.date?.slice(0, 10) ?? today(),
    title: record?.title ?? '',
    category: record?.category ?? 'other',
    amount: String(record?.amount ?? ''),
    mileage: String(record?.mileage ?? vehicle?.currentMileage ?? ''),
    vendor: record?.vendor ?? '',
    notes: record?.notes ?? '',
  });
  const set = (key: keyof typeof form) => (value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const data = {
      date: form.date,
      title: form.title.trim(),
      category: form.category,
      amount: Number(form.amount),
      mileage: form.mileage.trim() ? Number(form.mileage) : null,
      vendor: form.vendor.trim() || null,
      notes: form.notes.trim() || null,
    };
    const done = () => {
      void qc.invalidateQueries({ queryKey: getListOtherCostsQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetOtherCostStatisticsQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetActivityQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetTimelineQueryKey() });
      onClose();
    };
    if (record) update.mutate({ id: record.id, data }, { onSuccess: done });
    else create.mutate({ data }, { onSuccess: done });
  };
  return <Modal title={record ? t('otherCosts.editExpense') : t('otherCosts.addExpense')} onClose={onClose}>
    <form onSubmit={submit} className="grid gap-4">
      <Field label={t('modal.date')} name="other-cost-date" type="date" value={form.date} onChange={set('date')} required />
      <Field label={`${t('modal.mileage')} (${t('common.optional')})`} name="other-cost-mileage" type="number" value={form.mileage} onChange={set('mileage')} min="0" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('otherCosts.expenseName')} name="other-cost-title" value={form.title} onChange={set('title')} placeholder={t('otherCosts.titlePlaceholder')} required />
        <label className="grid gap-1.5 text-sm font-medium text-[hsl(var(--foreground))]">
          <span>{t('common.category')}</span>
          <select data-testid="select-other-cost-form-category" value={form.category} onChange={event => set('category')(event.target.value)} className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3.5 text-sm outline-none focus:border-[hsl(var(--primary))]">
            {otherCostCategoryKeys.map(value => <option key={value} value={value}>{t(`otherCosts.categories.${value}`)}</option>)}
          </select>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('otherCosts.amountInCurrency', { currency })} name="other-cost-amount" type="number" step="0.01" value={form.amount} onChange={set('amount')} required min="0" />
        <Field label={t('otherCosts.vendor', { optional: t('common.optional') })} name="other-cost-vendor" value={form.vendor} onChange={set('vendor')} placeholder={t('otherCosts.vendorPlaceholder')} />
      </div>
      <label className="grid gap-1.5 text-sm font-medium">{t('otherCosts.notes')}<textarea aria-label={t('otherCosts.notes')} data-testid="input-other-cost-notes" value={form.notes} onChange={event => setForm(previous => ({ ...previous, notes: event.target.value }))} rows={3} placeholder={t('otherCosts.notesPlaceholder')} className="resize-none rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] p-3 text-sm outline-none focus:border-[hsl(var(--primary))]" /></label>
      <div className="mt-2 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={create.isPending || update.isPending} testId="button-save-other-cost">{create.isPending || update.isPending ? t('common.saving') : t('otherCosts.saveExpense')}</Button>
      </div>
    </form>
  </Modal>;
}

function RemindersPage() {
  const { t } = useI18n();
  const [modal, setModal] = useState<Reminder | null | 'new'>(null);
  const q = useListReminders();
  const reminders = q.data ?? [];
  const overdue = reminders.filter(reminder => reminder.status === 'overdue');
  const due = reminders.filter(reminder => reminder.status === 'due');
  return <><PageHeading eyebrow={t('reminders.eyebrow')} title={t('reminders.title')} description={t('reminders.description')} action={<Button onClick={() => setModal('new')} testId="button-add-reminder"><Plus size={17} /> {t('reminders.addReminder')}</Button>} /><div className="mb-7 grid gap-4 sm:grid-cols-3"><StatusCard label={t('reminders.overdue')} value={overdue.length} tone="danger" /><StatusCard label={t('reminders.dueSoon')} value={due.length} tone="yellow" /><StatusCard label={t('reminders.allTracked')} value={reminders.length} tone="teal" /></div>{q.isLoading ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div> : reminders.length ? <div className="grid gap-4 md:grid-cols-2">{reminders.map(reminder => <ReminderCard key={reminder.id} reminder={reminder} onEdit={() => setModal(reminder)} />)}</div> : <EmptyState icon={Bell} title={t('reminders.noReminders')} text={t('reminders.noRemindersText')} action={<Button onClick={() => setModal('new')}><Plus size={16} /> {t('reminders.addFirst')}</Button>} />}{modal && <ReminderModal reminder={modal === 'new' ? null : modal} onClose={() => setModal(null)} />}</>;
}

function StatusCard({ label, value, tone }: { label: string; value: number; tone: 'danger' | 'yellow' | 'teal' }) {
  return <div className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5"><div className={cx('mb-4 h-2 w-2 rounded-full', tone === 'danger' ? 'bg-[hsl(var(--destructive))]' : tone === 'yellow' ? 'bg-[hsl(var(--accent))]' : 'bg-[hsl(var(--chart-3))]')} /><p className="text-xs text-[hsl(var(--muted-foreground))]">{label}</p><p className="mt-1 font-[var(--app-font-serif)] text-3xl font-semibold">{value}</p></div>;
}

function ReminderCard({ reminder, onEdit }: { reminder: Reminder; onEdit: () => void }) {
  const { t, formatNumber, formatDate } = useI18n();
  const qc = useQueryClient();
  const del = useDeleteReminder();
  const status = reminder.status === 'overdue' ? t('status.overdue') : reminder.status === 'due' ? t('status.due') : t('status.planned');
  return <div className="group rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 transition hover:-translate-y-0.5 hover:shadow-lg"><div className="flex items-start gap-4"><div className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', reminder.status === 'overdue' ? 'bg-[hsl(var(--destructive))]/10 text-[hsl(var(--destructive))]' : 'bg-[hsl(var(--accent))]/25 text-[hsl(var(--primary))]')}><Bell size={17} /></div><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{reminder.title}</h3><span className={cx('rounded-full px-2 py-1 text-[10px] font-semibold capitalize', reminder.status === 'overdue' ? 'bg-[hsl(var(--destructive))]/10 text-[hsl(var(--destructive))]' : reminder.status === 'due' ? 'bg-[hsl(var(--accent))]/35 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--chart-3))]/10 text-[hsl(var(--chart-3))]')}>{status}</span></div><p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{reminder.category} {reminder.nextDueMileage ? `· ${t('common.at')} ${formatNumber(reminder.nextDueMileage)} ${t('common.km')}` : ''}{reminder.nextDueDate ? ` · ${formatDate(reminder.nextDueDate)}` : ''}</p></div></div><div className="mt-5 flex items-center justify-end gap-1 border-t border-[hsl(var(--border))] pt-3 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"><Button kind="ghost" className="p-2" onClick={onEdit} testId={`button-edit-reminder-${reminder.id}`} aria-label={t('common.edit')}><Pencil size={15} /> <span className="sr-only">{t('common.edit')}</span></Button><Button kind="danger" className="p-2" onClick={() => { if (window.confirm(t('reminders.deleteConfirm'))) del.mutate({ id: reminder.id }, { onSuccess: () => void qc.invalidateQueries({ queryKey: getListRemindersQueryKey() }) }); }} testId={`button-delete-reminder-${reminder.id}`} aria-label={t('reminders.deleteConfirm')}><Trash2 size={15} /></Button></div></div>;
}

function ReminderModal({ reminder, onClose }: { reminder: Reminder | null; onClose: () => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const create = useCreateReminder();
  const update = useUpdateReminder();
  const [form, setForm] = useState({ title: reminder?.title ?? '', category: reminder?.category ?? t('reminders.categoryPlaceholder'), km: String(reminder?.intervalKm ?? ''), months: String(reminder?.intervalMonths ?? ''), dueKm: String(reminder?.nextDueMileage ?? ''), dueDate: reminder?.nextDueDate?.slice(0, 10) ?? '' });
  const set = (key: keyof typeof form) => (value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const submit = (event: React.FormEvent) => { event.preventDefault(); const data = { title: form.title, category: form.category, intervalKm: form.km ? Number(form.km) : null, intervalMonths: form.months ? Number(form.months) : null, nextDueMileage: form.dueKm ? Number(form.dueKm) : null, nextDueDate: form.dueDate || null }; const done = () => { void qc.invalidateQueries({ queryKey: getListRemindersQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); onClose(); }; if (reminder) update.mutate({ id: reminder.id, data }, { onSuccess: done }); else create.mutate({ data }, { onSuccess: done }); };
  return <Modal title={reminder ? t('reminders.editReminder') : t('reminders.addReminder')} onClose={onClose}><form onSubmit={submit} className="grid gap-4"><div className="grid gap-4 sm:grid-cols-2"><Field label={t('reminders.whatShouldHappen')} name="reminder-title" value={form.title} onChange={set('title')} placeholder={t('reminders.titlePlaceholder')} required /><Field label={t('common.category')} name="reminder-category" value={form.category} onChange={set('category')} placeholder={t('reminders.categoryPlaceholder')} required /></div><p className="mono -mb-2 text-[10px] uppercase tracking-[.15em] text-[hsl(var(--muted-foreground))]">{t('reminders.repeatNextDue')}</p><div className="grid gap-4 sm:grid-cols-2"><Field label={t('reminders.everyKm')} name="reminder-interval-km" type="number" value={form.km} onChange={set('km')} min="1" /><Field label={t('reminders.everyMonths')} name="reminder-interval-months" type="number" value={form.months} onChange={set('months')} min="1" /><Field label={t('reminders.nextDueKm')} name="reminder-due-km" type="number" value={form.dueKm} onChange={set('dueKm')} min="0" /><Field label={t('reminders.nextDueDate')} name="reminder-due-date" type="date" value={form.dueDate} onChange={set('dueDate')} /></div><div className="mt-2 flex justify-end gap-2"><Button kind="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" disabled={create.isPending || update.isPending} testId="button-save-reminder">{create.isPending || update.isPending ? t('common.saving') : t('reminders.saveReminder')}</Button></div></form></Modal>;
}

function VehiclePage() {
  const { t, formatNumber } = useI18n();
  const q = useGetVehicle();
  const vehiclesQuery = useListVehicles();
  const qc = useQueryClient();
  const { activeVehicleId, selectVehicle } = useVehicleSelection();
  const update = useUpsertVehicle();
  const create = useCreateVehicle();
  const deleteVehicle = useDeleteVehicle();
  const v = q.data && (!activeVehicleId || String(q.data.id) === activeVehicleId) ? q.data : undefined;
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const emptyForm = () => ({ make: '', model: '', year: String(new Date().getFullYear()), trim: '', plate: '', vin: '', purchase: '', mileage: '0', fuelType: 'gasoline', currency: 'PLN' });
  const [form, setForm] = useState(emptyForm);
  const toForm = (vehicle: Vehicle) => ({ make: vehicle.make, model: vehicle.model, year: String(vehicle.year), trim: vehicle.trim ?? '', plate: vehicle.licensePlate ?? '', vin: vehicle.vin ?? '', purchase: vehicle.purchaseDate?.slice(0, 10) ?? '', mileage: String(vehicle.currentMileage), fuelType: vehicle.fuelType, currency: vehicle.currency });
  useEffect(() => {
    if (adding) return;
    if (v) {
      setForm(toForm(v));
      setEditing(false);
    } else if (q.isError && (vehiclesQuery.data?.length ?? 0) === 0) {
      setForm(emptyForm());
      setEditing(true);
    }
  }, [v, activeVehicleId, adding, q.isError, vehiclesQuery.data]);
  const set = (key: keyof typeof form) => (value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const data = { make: form.make, model: form.model, year: Number(form.year), trim: form.trim || null, licensePlate: form.plate || null, vin: form.vin || null, purchaseDate: form.purchase || null, currentMileage: Number(form.mileage), fuelType: form.fuelType as Vehicle['fuelType'], currency: form.currency, distanceUnit: 'km' as const };
    const finish = (vehicle: Vehicle) => {
      setAdding(false);
      setEditing(false);
      void qc.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      selectVehicle(String(vehicle.id));
    };
    if (adding || !v) create.mutate({ data }, { onSuccess: finish });
    else update.mutate({ data }, { onSuccess: () => { setEditing(false); void qc.invalidateQueries(); } });
  };
  const startAdding = () => { setForm(emptyForm()); setAdding(true); setEditing(true); };
  const cancelAdding = () => { setAdding(false); setEditing(false); };
  const busy = q.isLoading || (q.isFetching && !v) || vehiclesQuery.isLoading;
  return <>
    <PageHeading
      eyebrow={t('vehicle.eyebrow')}
      title={t('vehicle.title')}
      description={t('vehicle.description')}
      action={<div className="flex flex-wrap gap-2">
        {v && !editing && <Button kind="outline" onClick={() => setEditing(true)} testId="button-edit-vehicle"><Pencil size={16} /> {t('vehicle.editDetails')}</Button>}
        {!adding && <Button kind={v ? 'primary' : 'outline'} onClick={startAdding} testId="button-add-another-vehicle"><Plus size={16} /> {t('vehicle.addAnotherVehicle')}</Button>}
      </div>}
    />
    {busy ? <Skeleton className="h-96" /> : <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <form onSubmit={submit} className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6 md:p-8">
        <div className="mb-7 flex items-center gap-4 border-b border-[hsl(var(--border))] pb-6">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[hsl(var(--accent))]/30 text-[hsl(var(--primary))]"><CarFront size={26} /></div>
          <div><p className="mono text-[10px] uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">{t('vehicle.identityCard')}</p><h2 className="font-[var(--app-font-serif)] text-2xl font-semibold">{adding ? t('vehicle.addVehicle') : v ? `${v.make} ${v.model}` : t('vehicle.addVehicle')}</h2></div>
        </div>
        <fieldset disabled={!editing} className="grid gap-4 sm:grid-cols-2 disabled:opacity-80">
          <Field label={t('vehicle.make')} name="vehicle-make" value={form.make} onChange={set('make')} placeholder={t('vehicle.makePlaceholder')} required />
          <Field label={t('vehicle.model')} name="vehicle-model" value={form.model} onChange={set('model')} placeholder={t('vehicle.modelPlaceholder')} required />
          <Field label={t('vehicle.year')} name="vehicle-year" type="number" value={form.year} onChange={set('year')} required min="1886" />
          <Field label={t('vehicle.trim', { optional: t('common.optional') })} name="vehicle-trim" value={form.trim} onChange={set('trim')} placeholder={t('vehicle.trimPlaceholder')} />
          <Field label={t('vehicle.currentMileage')} name="vehicle-mileage" type="number" value={form.mileage} onChange={set('mileage')} required min="0" />
          <SelectField label={t('vehicle.fuelType')} name="vehicle-fuel-type" value={form.fuelType} onChange={set('fuelType')} options={[{ value: 'gasoline', label: t('vehicle.fuelTypes.gasoline') }, { value: 'diesel', label: t('vehicle.fuelTypes.diesel') }, { value: 'lpg', label: t('vehicle.fuelTypes.lpg') }, { value: 'hybrid', label: t('vehicle.fuelTypes.hybrid') }]} />
          <SelectField label={t('vehicle.currency')} name="vehicle-currency" value={form.currency} onChange={set('currency')} hint={t('vehicle.currencyHint')} options={[{ value: 'PLN', label: t('vehicle.currencyOptions.pln') }, { value: 'EUR', label: t('vehicle.currencyOptions.eur') }, { value: 'USD', label: t('vehicle.currencyOptions.usd') }, { value: 'GBP', label: t('vehicle.currencyOptions.gbp') }]} />
          <Field label={t('vehicle.licensePlate')} name="vehicle-plate" value={form.plate} onChange={set('plate')} placeholder={t('vehicle.licensePlatePlaceholder')} />
          <Field label={t('vehicle.vin')} name="vehicle-vin" value={form.vin} onChange={set('vin')} placeholder={t('vehicle.vinPlaceholder')} />
          <Field label={t('vehicle.purchaseDate')} name="vehicle-purchase-date" type="date" value={form.purchase} onChange={set('purchase')} />
        </fieldset>
        {editing && <div className="mt-7 flex justify-end gap-2">
          {adding ? <Button kind="ghost" onClick={cancelAdding}>{t('vehicle.cancelAddVehicle')}</Button> : v && <Button kind="ghost" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>}
          <Button type="submit" disabled={create.isPending || update.isPending} testId="button-save-vehicle">{create.isPending || update.isPending ? t('common.saving') : v && !adding ? t('common.saveChanges') : t('vehicle.saveVehicle')}</Button>
        </div>}
      </form>
      <div className="space-y-4">
        <div className="rounded-2xl bg-[hsl(var(--primary))] p-6 text-[hsl(var(--primary-foreground))]"><Gauge className="mb-8 text-[hsl(var(--accent))]" size={22} /><p className="mono text-[10px] uppercase tracking-[.16em] text-[hsl(var(--primary-foreground))]/55">{t('vehicle.currentMileageCard')}</p><p className="mt-2 font-[var(--app-font-serif)] text-4xl font-semibold">{v?.currentMileage !== undefined ? formatNumber(v.currentMileage) : '—'} <span className="text-base font-normal text-[hsl(var(--primary-foreground))]/60">{t('common.km')}</span></p></div>
        <div className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6"><p className="mono text-[10px] uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">{t('vehicle.littleNote')}</p><p className="mt-3 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">{t('vehicle.privateRecord')}</p></div>
        {v && !adding && <section className="rounded-2xl border border-[hsl(var(--destructive))]/35 bg-[hsl(var(--card))] p-6" aria-labelledby="delete-vehicle-heading">
          <h2 id="delete-vehicle-heading" className="font-semibold text-[hsl(var(--destructive))]">{t('vehicle.deleteVehicle')}</h2>
          <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">{t('vehicle.deleteVehicleWarning')}</p>
          <Button kind="danger" className="mt-4 min-h-11 border border-[hsl(var(--destructive))]/30" disabled={deleteVehicle.isPending} onClick={() => {
            const name = `${v.year} ${v.make} ${v.model}`;
            if (!window.confirm(t('vehicle.deleteVehicleConfirm', { name }))) return;
            deleteVehicle.mutate({ id: v.id }, { onSuccess: () => {
              const next = vehiclesQuery.data?.find(item => item.id !== v.id);
              selectVehicle(next ? String(next.id) : '');
              void qc.invalidateQueries();
            } });
          }} testId="button-delete-vehicle"><Trash2 size={16} />{deleteVehicle.isPending ? t('common.saving') : t('vehicle.deleteVehicle')}</Button>
          {deleteVehicle.isError && <p className="mt-3 text-sm text-[hsl(var(--destructive))]" role="status">{t('vehicle.deleteVehicleFailed')}</p>}
        </section>}
      </div>
    </div>}
  </>;
}

function AccountPage() {
  const { t } = useI18n();
  const { user, isLoaded } = useUser();
  type ClerkEmailAddress = NonNullable<typeof user>['emailAddresses'][number];
  const { signOut } = useClerk();
  const deleteAccountMutation = useDeleteAccount();
  const [newEmail, setNewEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [pendingEmail, setPendingEmail] = useState<ClerkEmailAddress | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const currentEmail = user?.primaryEmailAddress?.emailAddress ?? '';

  const requestEmailChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setBusy(true);
    setMessage(null);
    try {
      const email = await user.createEmailAddress({ email: newEmail.trim() });
      await email.prepareVerification({ strategy: 'email_code' });
      setPendingEmail(email);
      setMessage({ kind: 'success', text: t('account.verificationSent') });
    } catch {
      setMessage({ kind: 'error', text: t('account.emailChangeFailed') });
    } finally {
      setBusy(false);
    }
  };

  const verifyEmailChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !pendingEmail) return;
    setBusy(true);
    setMessage(null);
    try {
      const verifiedEmail = await pendingEmail.attemptVerification({ code: verificationCode.trim() });
      if (verifiedEmail.verification.status !== 'verified') {
        setMessage({ kind: 'error', text: t('account.verificationFailed') });
        return;
      }
      await user.update({ primaryEmailAddressId: verifiedEmail.id });
      await user.reload();
      setPendingEmail(null);
      setNewEmail('');
      setVerificationCode('');
      setMessage({ kind: 'success', text: t('account.emailUpdated') });
    } catch {
      setMessage({ kind: 'error', text: t('account.verificationFailed') });
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    if (!user) return;
    if (!window.confirm(t('account.deleteConfirm'))) return;
    setBusy(true);
    setDeleteError('');
    try {
      await deleteAccountMutation.mutateAsync();
    } catch {
      setBusy(false);
      setDeleteError(t('account.deleteDataFailed'));
      return;
    }
    try {
      await signOut({ redirectUrl: basePath || '/' });
    } catch {
      window.location.assign(basePath || '/');
    }
  };

  if (!isLoaded) return <Skeleton className="h-72" />;
  return <>
    <PageHeading eyebrow={t('account.eyebrow')} title={t('account.title')} description={t('account.description')} />
    <div className="grid max-w-4xl gap-6">
      <section className="rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6 md:p-8">
        <h2 className="font-[var(--app-font-serif)] text-2xl font-semibold">{t('account.emailTitle')}</h2>
        <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">{t('account.emailDescription')}</p>
        <div className="mt-5 rounded-xl bg-[hsl(var(--muted))]/55 p-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('account.currentEmail')}</p>
          <p className="mt-1 break-all text-sm font-semibold" data-testid="text-account-current-email">{currentEmail || '—'}</p>
        </div>
        {!pendingEmail ? <form onSubmit={requestEmailChange} className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid gap-1.5 text-sm font-medium">
            <span>{t('account.newEmail')}</span>
            <input type="email" required autoComplete="email" value={newEmail} onChange={event => setNewEmail(event.target.value)} className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3.5 outline-none focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--accent))]/30" data-testid="input-account-new-email" />
          </label>
          <Button type="submit" disabled={busy || !newEmail.trim()} testId="button-account-send-verification">{busy ? t('common.saving') : t('account.sendVerification')}</Button>
        </form> : <form onSubmit={verifyEmailChange} className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid gap-1.5 text-sm font-medium">
            <span>{t('account.verificationCode')}</span>
            <input inputMode="numeric" autoComplete="one-time-code" required value={verificationCode} onChange={event => setVerificationCode(event.target.value)} className="h-11 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3.5 outline-none focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--accent))]/30" data-testid="input-account-verification-code" />
          </label>
          <Button type="submit" disabled={busy || !verificationCode.trim()} testId="button-account-verify-email">{busy ? t('common.saving') : t('account.verifyEmail')}</Button>
        </form>}
        {message && <p className={cx('mt-4 text-sm', message.kind === 'error' ? 'text-[hsl(var(--destructive))]' : 'text-[hsl(var(--chart-3))]')} role="status" data-testid="status-account-action">{message.text}</p>}
      </section>
      <section className="rounded-2xl border border-[hsl(var(--destructive))]/35 bg-[hsl(var(--card))] p-6 md:p-8">
        <h2 className="font-[var(--app-font-serif)] text-2xl font-semibold text-[hsl(var(--destructive))]">{t('account.deleteTitle')}</h2>
        <p className="mt-2 max-w-2xl text-sm text-[hsl(var(--muted-foreground))]">{t('account.deleteDescription')}</p>
        <Button kind="danger" className="mt-5 min-h-11 border border-[hsl(var(--destructive))]/30" onClick={() => void deleteAccount()} disabled={busy} testId="button-delete-account"><Trash2 size={16} />{busy ? t('common.saving') : t('account.deleteButton')}</Button>
        {deleteError && <p className="mt-4 text-sm text-[hsl(var(--destructive))]" role="status" data-testid="status-account-delete">{deleteError}</p>}
      </section>
    </div>
  </>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useI18n();
  return <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--primary))]/45 p-4 backdrop-blur-sm"><div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-6 shadow-2xl md:p-8"><div className="mb-6 flex items-start justify-between"><div><p className="mono text-[10px] uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">{t('modal.logbook')}</p><h2 className="mt-1 font-[var(--app-font-serif)] text-2xl font-semibold tracking-[-.03em]">{title}</h2></div><button aria-label={t('modal.close')} onClick={onClose} className="rounded-lg p-2 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]" data-testid="button-close-modal"><X size={18} /></button></div>{children}</div></div>;
}

function AuthLoading() {
  const { t } = useI18n();
  return <main className="grid min-h-[100dvh] place-items-center bg-[hsl(var(--background))] px-5 text-sm text-[hsl(var(--muted-foreground))]" aria-busy="true" data-testid="status-auth-loading">{t('auth.loading')}</main>;
}

function SignInPage() {
  return <main className="texture grid min-h-[100dvh] place-items-center bg-[hsl(var(--background))] px-4 py-10">
    <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
  </main>;
}

function SignUpPage() {
  return <main className="texture grid min-h-[100dvh] place-items-center bg-[hsl(var(--background))] px-4 py-10">
    <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
  </main>;
}

function HomeRedirect() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <AuthLoading />;
  if (isSignedIn) return <Redirect to="/user-portal" />;
  return <AuthLandingPage />;
}

function TrackerRouter() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <AuthLoading />;
  if (!isSignedIn) return <Redirect to="/" />;
  return <ErrorBoundary resetKey={location.pathname}><Shell><Switch>
    <Route path="/user-portal" component={Overview} />
    <Route path="/timeline" component={TimelinePage} />
    <Route path="/maintenance" component={MaintenancePage} />
    <Route path="/fuel" component={FuelPage} />
    <Route path="/other-costs" component={OtherCostsPage} />
    <Route path="/export" component={ExportPage} />
    <Route path="/reminders" component={RemindersPage} />
    <Route path="/vehicle" component={VehiclePage} />
    <Route path="/account" component={AccountPage} />
    <Route component={NotFound} />
  </Switch></Shell></ErrorBoundary>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (previousUserId.current !== undefined && previousUserId.current !== userId) {
        qc.clear();
      }
      previousUserId.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  const { t } = useI18n();

  if (!clerkPubKey) {
    throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in the app environment.');
  }

  const appearance = {
    theme: shadcn,
    cssLayerName: 'clerk',
    options: {
      logoPlacement: 'inside' as const,
      logoLinkUrl: basePath || '/',
      logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
    },
    variables: {
      colorPrimary: 'hsl(var(--primary))',
      colorForeground: 'hsl(var(--foreground))',
      colorMutedForeground: 'hsl(var(--muted-foreground))',
      colorDanger: 'hsl(var(--destructive))',
      colorBackground: 'hsl(var(--card))',
      colorInput: 'hsl(var(--background))',
      colorInputForeground: 'hsl(var(--foreground))',
      colorNeutral: 'hsl(var(--foreground))',
      fontFamily: 'Plus Jakarta Sans, sans-serif',
      borderRadius: '0.9rem',
    },
    elements: {
      rootBox: 'w-full flex justify-center',
      cardBox: 'bg-card rounded-2xl w-[440px] max-w-full overflow-hidden border border-card-border',
      card: '!shadow-none !border-0 !bg-transparent !rounded-none',
      footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
      headerTitle: 'text-foreground',
      headerSubtitle: 'text-muted-foreground',
      socialButtonsBlockButtonText: 'text-foreground',
      formFieldLabel: 'text-foreground',
      footerActionLink: 'text-foreground font-semibold',
      footerActionText: 'text-muted-foreground',
      dividerText: 'text-muted-foreground',
      identityPreviewEditButton: 'text-primary',
      formFieldSuccessText: 'text-foreground',
      alertText: 'text-foreground',
      logoBox: 'mb-2',
      logoImage: 'max-h-10',
      socialButtonsBlockButton: 'bg-card border border-border text-foreground hover:bg-muted',
      formButtonPrimary: 'bg-primary text-primary-foreground hover:opacity-90',
      formFieldInput: 'bg-background text-foreground border-input',
      footerAction: 'border-border',
      dividerLine: 'bg-border',
      alert: 'bg-muted border-border',
      otpCodeFieldInput: 'bg-background text-foreground border-input',
      formFieldRow: 'text-foreground',
      main: 'text-foreground',
    },
  };
  const stripBase = (path: string) =>
    basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;

  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={appearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    localization={{
      signIn: {
        start: {
          title: t('auth.signInHeading'),
          subtitle: t('auth.signInSubtitle'),
        },
      },
      signUp: {
        start: {
          title: t('auth.signUpHeading'),
          subtitle: t('auth.signUpSubtitle'),
        },
      },
    }}
    routerPush={to => setLocation(stripBase(to))}
    routerReplace={to => setLocation(stripBase(to), { replace: true })}
  >
    <ClerkQueryClientCacheInvalidator />
    <Switch>
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/" component={HomeRedirect} />
      <Route component={TrackerRouter} />
    </Switch>
  </ClerkProvider>;
}

function App() {
  return <QueryClientProvider client={queryClient}>
    <VehicleSelectionProvider>
      <ThemeProvider>
        <I18nProvider>
          <TooltipProvider>
            <WouterRouter base={basePath}>
              <ClerkProviderWithRoutes />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </I18nProvider>
      </ThemeProvider>
    </VehicleSelectionProvider>
  </QueryClientProvider>;
}

export default App;