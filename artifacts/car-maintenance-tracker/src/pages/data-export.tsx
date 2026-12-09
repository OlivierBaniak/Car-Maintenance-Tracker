import { useEffect, useState } from 'react';
import { CarFront, Check, Download, FileText, Printer } from 'lucide-react';
import {
  useExportVehicleData,
  useGetVehicle,
  useListVehicles,
} from '@workspace/api-client-react';
import type { Vehicle } from '@workspace/api-client-react';
import { useI18n } from '@/i18n';
import {
  buildPrintHtml,
  downloadPdf,
  downloadXml,
  exportSections,
  type ExportLabels,
  type ExportSection,
} from '@/lib/export-formats';

const panelClass = 'rounded-2xl border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 md:p-6';
const controlClass = 'rounded-lg border border-[hsl(var(--border))] px-3 py-2 text-xs font-semibold text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted))] disabled:opacity-50';

export default function ExportPage() {
  const { t, formatCurrency, formatDate } = useI18n();
  const vehiclesQuery = useListVehicles();
  const activeVehicleQuery = useGetVehicle();
  const exportMutation = useExportVehicleData();
  const vehicles = vehiclesQuery.data ?? [];
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<number[]>([]);
  const [selectedSections, setSelectedSections] = useState<ExportSection[]>([...exportSections]);
  const [selectionInitialized, setSelectionInitialized] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (selectionInitialized || vehiclesQuery.isLoading || activeVehicleQuery.isLoading) return;
    const activeVehicleId = activeVehicleQuery.data?.id;
    setSelectedVehicleIds(activeVehicleId && vehicles.some(vehicle => vehicle.id === activeVehicleId)
      ? [activeVehicleId]
      : []);
    setSelectionInitialized(true);
  }, [activeVehicleQuery.data, activeVehicleQuery.isLoading, selectionInitialized, vehicles, vehiclesQuery.isLoading]);

  const labels: ExportLabels = {
    reportTitle: t('export.reportTitle'),
    generated: t('export.generated'),
    vehicleDetails: t('export.vehicleDetails'),
    timeline: t('export.timeline'),
    maintenance: t('export.maintenance'),
    fuel: t('export.fuel'),
    otherCosts: t('export.otherCosts'),
    reminders: t('export.reminders'),
    make: t('export.make'),
    model: t('export.model'),
    year: t('export.year'),
    trim: t('export.trim'),
    licensePlate: t('export.licensePlate'),
    vin: t('export.vin'),
    purchaseDate: t('export.purchaseDate'),
    currentMileage: t('export.currentMileage'),
    fuelType: t('export.fuelType'),
    currency: t('export.currency'),
    date: t('export.date'),
    mileage: t('export.mileage'),
    mileageNotRecorded: t('timeline.mileageNotRecorded'),
    category: t('export.category'),
    title: t('export.titleLabel'),
    description: t('export.descriptionLabel'),
    provider: t('export.provider'),
    laborCost: t('export.laborCost'),
    parts: t('export.parts'),
    part: t('export.part'),
    price: t('export.price'),
    otherCost: t('export.otherCost'),
    totalCost: t('export.totalCost'),
    diy: t('export.diy'),
    yes: t('export.yes'),
    no: t('export.no'),
    liters: t('export.liters'),
    pricePerLiter: t('export.pricePerLiter'),
    station: t('export.station'),
    notes: t('export.notes'),
    receipt: t('export.receipt'),
    fullTank: t('export.fullTank'),
    economy: t('export.economy'),
    vendor: t('export.vendor'),
    amount: t('export.amount'),
    intervalKm: t('export.intervalKm'),
    intervalMonths: t('export.intervalMonths'),
    nextDueMileage: t('export.nextDueMileage'),
    nextDueDate: t('export.nextDueDate'),
    status: t('export.status'),
    reminderStatuses: {
      overdue: t('status.overdue'),
      due: t('status.due'),
      upcoming: t('status.upcoming'),
    },
    noRecords: t('export.noRecords'),
    fuelTypes: {
      gasoline: t('vehicle.fuelTypes.gasoline'),
      diesel: t('vehicle.fuelTypes.diesel'),
      lpg: t('vehicle.fuelTypes.lpg'),
      hybrid: t('vehicle.fuelTypes.hybrid'),
    },
  };
  const formatters = { formatDate, formatCurrency };
  const sectionOptions: Array<{ value: ExportSection; label: string }> = [
    { value: 'vehicle', label: t('export.vehicleDetails') },
    { value: 'timeline', label: t('export.timeline') },
    { value: 'maintenance', label: t('export.maintenance') },
    { value: 'fuel', label: t('export.fuel') },
    { value: 'otherCosts', label: t('export.otherCosts') },
    { value: 'reminders', label: t('export.reminders') },
  ];

  const toggleVehicle = (vehicleId: number) => {
    setSelectedVehicleIds(current => current.includes(vehicleId)
      ? current.filter(id => id !== vehicleId)
      : [...current, vehicleId]);
  };
  const toggleSection = (section: ExportSection) => {
    setSelectedSections(current => current.includes(section)
      ? current.filter(item => item !== section)
      : [...current, section]);
  };

  const startExport = (kind: 'xml' | 'pdf' | 'print') => {
    setError('');
    if (!selectedVehicleIds.length) {
      setError(t('export.chooseCar'));
      return;
    }
    if (!selectedSections.length) {
      setError(t('export.chooseSection'));
      return;
    }

    const vehicleIds = [...selectedVehicleIds];
    const sections = [...selectedSections];
    let printWindow: Window | null = null;
    if (kind === 'print') {
      printWindow = window.open('', '_blank');
      if (!printWindow) {
        setError(t('export.popupBlocked'));
        return;
      }
      printWindow.opener = null;
    }

    exportMutation.mutate({ data: { vehicleIds } }, {
      onSuccess: data => {
        try {
          if (kind === 'xml') downloadXml(data, sections);
          if (kind === 'pdf') {
            void downloadPdf(data, sections, labels, formatters).catch(() => setError(t('export.exportFailed')));
          }
          if (kind === 'print' && printWindow) {
            printWindow.document.open();
            printWindow.document.write(buildPrintHtml(data, sections, labels, formatters));
            printWindow.document.close();
            window.setTimeout(() => {
              printWindow?.focus();
              printWindow?.print();
            }, 250);
          }
        } catch {
          printWindow?.close();
          setError(t('export.exportFailed'));
        }
      },
      onError: () => {
        printWindow?.close();
        setError(t('export.exportFailed'));
      },
    });
  };

  const loading = vehiclesQuery.isLoading || activeVehicleQuery.isLoading;
  const queryFailed = vehiclesQuery.isError;
  const pending = exportMutation.isPending;

  return <div className="mx-auto max-w-5xl space-y-7">
    <header>
      <p className="mono text-[10px] uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">{t('export.eyebrow')}</p>
      <h1 className="mt-2 font-[var(--app-font-serif)] text-3xl font-semibold tracking-[-.04em] md:text-4xl">{t('export.title')}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">{t('export.description')}</p>
    </header>

    {loading
      ? <div className="grid gap-5 lg:grid-cols-2"><div className={`${panelClass} h-72 animate-pulse`} /><div className={`${panelClass} h-72 animate-pulse`} /></div>
      : queryFailed
        ? <div role="alert" className={`${panelClass} text-sm text-[hsl(var(--destructive))]`}>{t('export.exportFailed')}</div>
        : vehicles.length === 0
          ? <div className={`${panelClass} grid place-items-center py-14 text-center`}>
            <CarFront size={28} className="mb-3 text-[hsl(var(--muted-foreground))]" />
            <h2 className="font-semibold">{t('export.noCars')}</h2>
            <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('export.noCarsText')}</p>
          </div>
          : <>
            <div className="grid gap-5 lg:grid-cols-2">
              <section className={panelClass} aria-labelledby="export-cars-heading">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="export-cars-heading" className="font-semibold">{t('export.carsHeading')}</h2>
                    <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{t('export.selectedCars', { count: selectedVehicleIds.length })}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className={controlClass} onClick={() => setSelectedVehicleIds(vehicles.map(vehicle => vehicle.id))} disabled={pending}>{t('export.selectAllCars')}</button>
                    <button type="button" className={controlClass} onClick={() => setSelectedVehicleIds([])} disabled={pending}>{t('export.clearCars')}</button>
                  </div>
                </div>
                <div className="space-y-2">
                  {vehicles.map(vehicle => <VehicleOption
                    key={vehicle.id}
                    vehicle={vehicle}
                    checked={selectedVehicleIds.includes(vehicle.id)}
                    disabled={pending}
                    onChange={() => toggleVehicle(vehicle.id)}
                  />)}
                </div>
              </section>

              <section className={panelClass} aria-labelledby="export-sections-heading">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 id="export-sections-heading" className="font-semibold">{t('export.sectionsHeading')}</h2>
                  <div className="flex gap-2">
                    <button type="button" className={controlClass} onClick={() => setSelectedSections([...exportSections])} disabled={pending}>{t('export.selectAllSections')}</button>
                    <button type="button" className={controlClass} onClick={() => setSelectedSections([])} disabled={pending}>{t('export.clearSections')}</button>
                  </div>
                </div>
                <div className="space-y-2">
                  {sectionOptions.map(section => <label key={section.value} className="flex cursor-pointer items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/40 p-3 text-sm transition hover:bg-[hsl(var(--muted))]">
                    <input
                      type="checkbox"
                      checked={selectedSections.includes(section.value)}
                      disabled={pending}
                      onChange={() => toggleSection(section.value)}
                      data-testid={`input-export-section-${section.value}`}
                      className="h-4 w-4 accent-[hsl(var(--primary))]"
                    />
                    <span className="flex-1">{section.label}</span>
                    {selectedSections.includes(section.value) && <Check size={15} className="text-[hsl(var(--primary))]" />}
                  </label>)}
                </div>
              </section>
            </div>

            {error && <p role="alert" className="rounded-xl border border-[hsl(var(--destructive))]/30 bg-[hsl(var(--destructive))]/5 px-4 py-3 text-sm text-[hsl(var(--destructive))]">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => startExport('xml')} disabled={pending || !selectedVehicleIds.length || !selectedSections.length} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 text-sm font-semibold text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted))] disabled:cursor-not-allowed disabled:opacity-50" data-testid="button-export-xml">
                <Download size={16} /> {pending ? t('export.preparing') : t('export.downloadXml')}
              </button>
              <button type="button" onClick={() => startExport('pdf')} disabled={pending || !selectedVehicleIds.length || !selectedSections.length} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-4 text-sm font-semibold text-[hsl(var(--primary-foreground))] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50" data-testid="button-export-pdf">
                <FileText size={16} /> {pending ? t('export.preparing') : t('export.downloadPdf')}
              </button>
              <button type="button" onClick={() => startExport('print')} disabled={pending || !selectedVehicleIds.length || !selectedSections.length} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 text-sm font-semibold text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted))] disabled:cursor-not-allowed disabled:opacity-50" data-testid="button-print-export">
                <Printer size={16} /> {pending ? t('export.preparing') : t('export.print')}
              </button>
            </div>
            {exportMutation.isError && !error && <p role="alert" className="text-sm text-[hsl(var(--destructive))]">{t('export.exportFailed')}</p>}
          </>}
  </div>;
}

function VehicleOption({ vehicle, checked, disabled, onChange }: {
  vehicle: Vehicle;
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  return <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/40 p-3 text-sm transition hover:bg-[hsl(var(--muted))]">
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className="h-4 w-4 accent-[hsl(var(--primary))]"
    />
    <span className="min-w-0 flex-1">
      <span className="block truncate font-semibold">{vehicle.year} {vehicle.make} {vehicle.model}</span>
      <span className="mt-0.5 block text-xs text-[hsl(var(--muted-foreground))]">{vehicle.currentMileage.toLocaleString()} {vehicle.distanceUnit} · {vehicle.currency}</span>
    </span>
    {checked && <Check size={15} className="text-[hsl(var(--primary))]" />}
  </label>;
}
