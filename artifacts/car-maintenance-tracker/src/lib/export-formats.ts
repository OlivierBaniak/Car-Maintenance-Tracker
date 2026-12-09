import type { ExportDataResponse, ExportVehicleData, Reminder, Vehicle } from '@workspace/api-client-react';

export const exportSections = ['vehicle', 'timeline', 'maintenance', 'fuel', 'otherCosts', 'reminders'] as const;
export type ExportSection = typeof exportSections[number];

export type ExportLabels = {
  reportTitle: string;
  generated: string;
  vehicleDetails: string;
  timeline: string;
  maintenance: string;
  fuel: string;
  otherCosts: string;
  reminders: string;
  make: string;
  model: string;
  year: string;
  trim: string;
  licensePlate: string;
  vin: string;
  purchaseDate: string;
  currentMileage: string;
  fuelType: string;
  currency: string;
  date: string;
  mileage: string;
  mileageNotRecorded: string;
  category: string;
  title: string;
  description: string;
  provider: string;
  laborCost: string;
  parts: string;
  part: string;
  price: string;
  otherCost: string;
  totalCost: string;
  diy: string;
  yes: string;
  no: string;
  liters: string;
  pricePerLiter: string;
  station: string;
  notes: string;
  receipt: string;
  fullTank: string;
  economy: string;
  vendor: string;
  amount: string;
  intervalKm: string;
  intervalMonths: string;
  nextDueMileage: string;
  nextDueDate: string;
  status: string;
  reminderStatuses: Record<Reminder['status'], string>;
  noRecords: string;
  fuelTypes: Record<Vehicle['fuelType'], string>;
};

export type ExportFormatters = {
  formatDate: (value?: string | null) => string;
  formatCurrency: (value: number, currency: string) => string;
};

const hasSection = (sections: ExportSection[], section: ExportSection) => sections.includes(section);

type TimelineExportEntry = {
  id: string;
  type: 'maintenance' | 'fuel' | 'other-cost';
  title: string;
  date: string;
  mileage: number | null;
  amount: number;
  currency: string;
};

function getTimelineEntries(bundle: ExportVehicleData): TimelineExportEntry[] {
  return [
    ...bundle.maintenanceRecords.map(record => ({
      id: `maintenance-${record.id}`,
      type: 'maintenance' as const,
      title: record.title,
      date: record.date,
      mileage: record.mileage,
      amount: record.totalCost,
      currency: bundle.vehicle.currency,
    })),
    ...bundle.fuelEntries.map(entry => ({
      id: `fuel-${entry.id}`,
      type: 'fuel' as const,
      title: entry.station ? `Fuel at ${entry.station}` : 'Fuel fill-up',
      date: entry.date,
      mileage: entry.mileage,
      amount: entry.totalCost,
      currency: bundle.vehicle.currency,
    })),
    ...bundle.otherCosts.map(record => ({
      id: `other-cost-${record.id}`,
      type: 'other-cost' as const,
      title: record.title,
      date: record.date,
      mileage: record.mileage,
      amount: record.amount,
      currency: bundle.vehicle.currency,
    })),
  ].sort((left, right) => right.date.localeCompare(left.date) || right.id.localeCompare(left.id));
}

function timelineTypeLabel(type: TimelineExportEntry['type'], labels: ExportLabels): string {
  if (type === 'maintenance') return labels.maintenance;
  if (type === 'fuel') return labels.fuel;
  return labels.otherCosts;
}

function escapeXml(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlElement(name: string, value: unknown): string {
  if (value == null) return `<${name} xsi:nil="true"/>`;
  if (Array.isArray(value)) return `<${name}>${value.map(item => xmlElement('item', item)).join('')}</${name}>`;
  if (typeof value === 'object') {
    return `<${name}>${Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => xmlElement(key, item))
      .join('')}</${name}>`;
  }
  return `<${name}>${escapeXml(value)}</${name}>`;
}

export function buildExportXml(data: ExportDataResponse, sections: ExportSection[]): string {
  const vehicles = data.vehicles.map(bundle => {
    const vehicle = bundle.vehicle;
    const name = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
    const selected: Record<string, unknown> = {};
    if (hasSection(sections, 'vehicle')) selected.vehicleDetails = vehicle;
    if (hasSection(sections, 'timeline')) selected.timeline = getTimelineEntries(bundle);
    if (hasSection(sections, 'maintenance')) selected.maintenanceRecords = bundle.maintenanceRecords;
    if (hasSection(sections, 'fuel')) selected.fuelEntries = bundle.fuelEntries;
    if (hasSection(sections, 'otherCosts')) selected.otherCosts = bundle.otherCosts;
    if (hasSection(sections, 'reminders')) selected.reminders = bundle.reminders;
    return `<vehicle id="${vehicle.id}" name="${escapeXml(name)}">${Object.entries(selected)
      .map(([key, value]) => xmlElement(key, value))
      .join('')}</vehicle>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<carLogbookExport generatedAt="${new Date().toISOString()}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${vehicles}</carLogbookExport>`;
}

function slug(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'car-logbook';
}

export function exportFileName(data: ExportDataResponse, extension: 'xml' | 'pdf'): string {
  const name = data.vehicles.length === 1
    ? `${data.vehicles[0].vehicle.year}-${data.vehicles[0].vehicle.make}-${data.vehicles[0].vehicle.model}`
    : 'selected-cars';
  return `${slug(name)}-logbook-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

export function downloadXml(data: ExportDataResponse, sections: ExportSection[]): void {
  const blob = new Blob([buildExportXml(data, sections)], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = exportFileName(data, 'xml');
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function vehicleTitle(bundle: ExportVehicleData): string {
  return `${bundle.vehicle.year} ${bundle.vehicle.make} ${bundle.vehicle.model}`;
}

function present(value: unknown, fallback = '—'): string {
  return value == null || value === '' ? fallback : String(value);
}

function getVehicleFacts(vehicle: Vehicle, labels: ExportLabels, formatters: ExportFormatters) {
  return [
    [labels.make, vehicle.make],
    [labels.model, vehicle.model],
    [labels.year, vehicle.year],
    [labels.trim, vehicle.trim],
    [labels.licensePlate, vehicle.licensePlate],
    [labels.vin, vehicle.vin],
    [labels.purchaseDate, formatters.formatDate(vehicle.purchaseDate)],
    [labels.currentMileage, `${vehicle.currentMileage} ${vehicle.distanceUnit}`],
    [labels.fuelType, labels.fuelTypes[vehicle.fuelType]],
    [labels.currency, vehicle.currency],
  ] as Array<[string, string | number | null | undefined]>;
}

function addSectionHeading(content: unknown[], title: string, labels: ExportLabels, recordsExist: boolean) {
  content.push({ text: title, style: 'sectionHeading', margin: [0, 12, 0, 5] });
  if (!recordsExist) content.push({ text: labels.noRecords, color: '#64748b', margin: [0, 2, 0, 5] });
}

function addFacts(content: unknown[], facts: Array<[string, unknown]>) {
  for (const [label, value] of facts) {
    if (value == null || value === '') continue;
    content.push({
      text: [{ text: `${label}: `, bold: true }, { text: String(value) }],
      margin: [0, 1, 0, 1],
    });
  }
}

function addRecordTitle(content: unknown[], title: string) {
  content.push({ text: title, style: 'recordTitle', margin: [0, 7, 0, 3] });
}

export async function downloadPdf(
  data: ExportDataResponse,
  sections: ExportSection[],
  labels: ExportLabels,
  formatters: ExportFormatters,
): Promise<void> {
  const [{ default: pdfMake }, { default: pdfFonts }] = await Promise.all([
    import('pdfmake/build/pdfmake.js'),
    import('pdfmake/build/vfs_fonts.js'),
  ]);
  pdfMake.addVirtualFileSystem(pdfFonts);
  pdfMake.addFonts({
    Roboto: {
      normal: 'Roboto-Regular.ttf',
      bold: 'Roboto-Medium.ttf',
      italics: 'Roboto-Italic.ttf',
      bolditalics: 'Roboto-MediumItalic.ttf',
    },
  });

  const content: unknown[] = [
    { text: labels.reportTitle, style: 'reportTitle' },
    { text: `${labels.generated}: ${formatters.formatDate(new Date().toISOString())}`, color: '#64748b', margin: [0, 0, 0, 12] },
  ];

  data.vehicles.forEach((bundle, bundleIndex) => {
    content.push({ text: vehicleTitle(bundle), style: 'vehicleTitle', pageBreak: bundleIndex > 0 ? 'before' : undefined });
    if (hasSection(sections, 'vehicle')) {
      addSectionHeading(content, labels.vehicleDetails, labels, true);
      const rows = getVehicleFacts(bundle.vehicle, labels, formatters)
        .filter(([, value]) => value != null && value !== '')
        .map(([label, value]) => [{ text: label, bold: true }, present(value)]);
      content.push({
        table: { widths: ['34%', '66%'], body: rows },
        layout: 'lightHorizontalLines',
        margin: [0, 2, 0, 4],
      });
    }
    if (hasSection(sections, 'timeline')) {
      const entries = getTimelineEntries(bundle);
      addSectionHeading(content, labels.timeline, labels, entries.length > 0);
      for (const entry of entries) {
        addRecordTitle(content, `${formatters.formatDate(entry.date)} — ${entry.title}`);
        addFacts(content, [
          [labels.category, timelineTypeLabel(entry.type, labels)],
          [labels.mileage, entry.mileage == null ? labels.mileageNotRecorded : `${entry.mileage} ${bundle.vehicle.distanceUnit}`],
          [labels.totalCost, formatters.formatCurrency(entry.amount, entry.currency)],
        ]);
      }
    }
    if (hasSection(sections, 'maintenance')) {
      addSectionHeading(content, labels.maintenance, labels, bundle.maintenanceRecords.length > 0);
      for (const record of bundle.maintenanceRecords) {
        addRecordTitle(content, `${formatters.formatDate(record.date)} — ${record.title}`);
        addFacts(content, [
          [labels.category, record.category],
          [labels.mileage, `${record.mileage} ${bundle.vehicle.distanceUnit}`],
          [labels.provider, record.provider],
          [labels.description, record.description],
          [labels.laborCost, record.laborCost == null ? null : formatters.formatCurrency(record.laborCost, bundle.vehicle.currency)],
          [labels.otherCost, record.otherCost == null ? null : formatters.formatCurrency(record.otherCost, bundle.vehicle.currency)],
          [labels.totalCost, formatters.formatCurrency(record.totalCost, bundle.vehicle.currency)],
          [labels.diy, record.isDiy ? labels.yes : labels.no],
          [labels.parts, record.partsDetails.length
            ? record.partsDetails.map(part => `${part.name}: ${formatters.formatCurrency(part.price, bundle.vehicle.currency)}`).join('; ')
            : record.partsCost == null ? null : formatters.formatCurrency(record.partsCost, bundle.vehicle.currency)],
          [labels.receipt, record.receiptUrl],
        ]);
      }
    }
    if (hasSection(sections, 'fuel')) {
      addSectionHeading(content, labels.fuel, labels, bundle.fuelEntries.length > 0);
      for (const entry of bundle.fuelEntries) {
        addRecordTitle(content, formatters.formatDate(entry.date));
        addFacts(content, [
          [labels.mileage, `${entry.mileage} ${bundle.vehicle.distanceUnit}`],
          [labels.liters, String(entry.liters)],
          [labels.pricePerLiter, formatters.formatCurrency(entry.pricePerLiter, bundle.vehicle.currency)],
          [labels.totalCost, formatters.formatCurrency(entry.totalCost, bundle.vehicle.currency)],
          [labels.station, entry.station],
          [labels.notes, entry.notes],
          [labels.fullTank, entry.isFullTank ? labels.yes : labels.no],
          [labels.economy, entry.calculatedEconomy == null ? null : `${entry.calculatedEconomy} L/100 km`],
        ]);
      }
    }
    if (hasSection(sections, 'otherCosts')) {
      addSectionHeading(content, labels.otherCosts, labels, bundle.otherCosts.length > 0);
      for (const record of bundle.otherCosts) {
        addRecordTitle(content, `${formatters.formatDate(record.date)} — ${record.title}`);
        addFacts(content, [
          [labels.category, record.category],
          [labels.mileage, record.mileage == null ? null : String(record.mileage)],
          [labels.vendor, record.vendor],
          [labels.notes, record.notes],
          [labels.amount, formatters.formatCurrency(record.amount, bundle.vehicle.currency)],
        ]);
      }
    }
    if (hasSection(sections, 'reminders')) {
      addSectionHeading(content, labels.reminders, labels, bundle.reminders.length > 0);
      for (const reminder of bundle.reminders) {
        addRecordTitle(content, reminder.title);
        addFacts(content, [
          [labels.category, reminder.category],
          [labels.status, labels.reminderStatuses[reminder.status]],
          [labels.intervalKm, reminder.intervalKm == null ? null : String(reminder.intervalKm)],
          [labels.intervalMonths, reminder.intervalMonths == null ? null : String(reminder.intervalMonths)],
          [labels.nextDueMileage, reminder.nextDueMileage == null ? null : `${reminder.nextDueMileage} ${bundle.vehicle.distanceUnit}`],
          [labels.nextDueDate, formatters.formatDate(reminder.nextDueDate)],
        ]);
      }
    }
  });

  await pdfMake.createPdf({
    content,
    defaultStyle: { font: 'Roboto', fontSize: 9, color: '#1e293b' },
    pageMargins: [40, 42, 40, 48],
    styles: {
      reportTitle: { fontSize: 21, bold: true, color: '#172535', margin: [0, 0, 0, 7] },
      vehicleTitle: { fontSize: 16, bold: true, color: '#172535', margin: [0, 8, 0, 4] },
      sectionHeading: { fontSize: 12, bold: true, color: '#172535' },
      recordTitle: { fontSize: 10, bold: true, color: '#334155' },
    },
    footer: (currentPage: number, pageCount: number) => ({
      text: `${currentPage} / ${pageCount}`,
      alignment: 'right',
      margin: [0, 0, 40, 0],
      color: '#64748b',
      fontSize: 8,
    }),
  }).download(exportFileName(data, 'pdf'));
}

function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function htmlFacts(facts: Array<[string, unknown]>): string {
  const rows = facts.filter(([, value]) => value != null && value !== '').map(([label, value]) =>
    `<div class="fact"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`,
  );
  return rows.length ? `<dl>${rows.join('')}</dl>` : '';
}

function htmlSection(title: string, records: string[], noRecords: string): string {
  return `<section><h3>${escapeHtml(title)}</h3>${records.length ? records.join('') : `<p class="empty">${escapeHtml(noRecords)}</p>`}</section>`;
}

export function buildPrintHtml(
  data: ExportDataResponse,
  sections: ExportSection[],
  labels: ExportLabels,
  formatters: ExportFormatters,
): string {
  const vehiclesHtml = data.vehicles.map(bundle => {
    const vehicle = bundle.vehicle;
    const sectionsHtml: string[] = [];
    if (hasSection(sections, 'vehicle')) {
      const facts = getVehicleFacts(vehicle, labels, formatters);
      sectionsHtml.push(htmlSection(labels.vehicleDetails, [htmlFacts(facts)], labels.noRecords));
    }
    if (hasSection(sections, 'timeline')) {
      const entries = getTimelineEntries(bundle);
      sectionsHtml.push(htmlSection(labels.timeline, entries.map(entry =>
        `<article><h4>${escapeHtml(`${formatters.formatDate(entry.date)} — ${entry.title}`)}</h4>${htmlFacts([
          [labels.category, timelineTypeLabel(entry.type, labels)],
          [labels.mileage, entry.mileage == null ? labels.mileageNotRecorded : `${entry.mileage} ${vehicle.distanceUnit}`],
          [labels.totalCost, formatters.formatCurrency(entry.amount, entry.currency)],
        ])}</article>`,
      ), labels.noRecords));
    }
    if (hasSection(sections, 'maintenance')) {
      sectionsHtml.push(htmlSection(labels.maintenance, bundle.maintenanceRecords.map(record =>
        `<article><h4>${escapeHtml(`${formatters.formatDate(record.date)} — ${record.title}`)}</h4>${htmlFacts([
          [labels.category, record.category],
          [labels.mileage, `${record.mileage} ${vehicle.distanceUnit}`],
          [labels.provider, record.provider],
          [labels.description, record.description],
          [labels.laborCost, record.laborCost == null ? null : formatters.formatCurrency(record.laborCost, vehicle.currency)],
          [labels.otherCost, record.otherCost == null ? null : formatters.formatCurrency(record.otherCost, vehicle.currency)],
          [labels.totalCost, formatters.formatCurrency(record.totalCost, vehicle.currency)],
          [labels.diy, record.isDiy ? labels.yes : labels.no],
          [labels.parts, record.partsDetails.length
            ? record.partsDetails.map(part => `${part.name}: ${formatters.formatCurrency(part.price, vehicle.currency)}`).join('; ')
            : record.partsCost == null ? null : formatters.formatCurrency(record.partsCost, vehicle.currency)],
          [labels.receipt, record.receiptUrl],
        ])}</article>`,
      ), labels.noRecords));
    }
    if (hasSection(sections, 'fuel')) {
      sectionsHtml.push(htmlSection(labels.fuel, bundle.fuelEntries.map(entry =>
        `<article><h4>${escapeHtml(formatters.formatDate(entry.date))}</h4>${htmlFacts([
          [labels.mileage, `${entry.mileage} ${vehicle.distanceUnit}`],
          [labels.liters, entry.liters],
          [labels.pricePerLiter, formatters.formatCurrency(entry.pricePerLiter, vehicle.currency)],
          [labels.totalCost, formatters.formatCurrency(entry.totalCost, vehicle.currency)],
          [labels.station, entry.station],
          [labels.notes, entry.notes],
          [labels.fullTank, entry.isFullTank ? labels.yes : labels.no],
          [labels.economy, entry.calculatedEconomy == null ? null : `${entry.calculatedEconomy} L/100 km`],
        ])}</article>`,
      ), labels.noRecords));
    }
    if (hasSection(sections, 'otherCosts')) {
      sectionsHtml.push(htmlSection(labels.otherCosts, bundle.otherCosts.map(record =>
        `<article><h4>${escapeHtml(`${formatters.formatDate(record.date)} — ${record.title}`)}</h4>${htmlFacts([
          [labels.category, record.category],
          [labels.mileage, record.mileage],
          [labels.vendor, record.vendor],
          [labels.notes, record.notes],
          [labels.amount, formatters.formatCurrency(record.amount, vehicle.currency)],
        ])}</article>`,
      ), labels.noRecords));
    }
    if (hasSection(sections, 'reminders')) {
      sectionsHtml.push(htmlSection(labels.reminders, bundle.reminders.map(reminder =>
        `<article><h4>${escapeHtml(reminder.title)}</h4>${htmlFacts([
          [labels.category, reminder.category],
          [labels.status, labels.reminderStatuses[reminder.status]],
          [labels.intervalKm, reminder.intervalKm],
          [labels.intervalMonths, reminder.intervalMonths],
          [labels.nextDueMileage, reminder.nextDueMileage == null ? null : `${reminder.nextDueMileage} ${vehicle.distanceUnit}`],
          [labels.nextDueDate, formatters.formatDate(reminder.nextDueDate)],
        ])}</article>`,
      ), labels.noRecords));
    }
    const vehicleHeader = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
    return `<main><h2>${escapeHtml(vehicleHeader)}</h2>${sectionsHtml.join('')}</main>`;
  }).join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(labels.reportTitle)}</title><style>
    @page{size:auto;margin:16mm}*{box-sizing:border-box}body{font:12px/1.5 Arial,sans-serif;color:#1e293b;margin:0}
    h1{font-size:24px;margin:0 0 4px}h2{font-size:19px;margin:24px 0 12px;border-bottom:2px solid #d7dee7;padding-bottom:8px}
    h3{font-size:15px;margin:18px 0 7px;color:#172535}h4{font-size:12px;margin:12px 0 5px}
    .generated,.empty{color:#64748b}.fact{display:grid;grid-template-columns:190px 1fr;gap:8px;padding:3px 0;border-bottom:1px solid #edf0f3}
    dt{font-weight:bold}dd{margin:0;overflow-wrap:anywhere}article{break-inside:avoid;border-bottom:1px solid #d7dee7;padding-bottom:8px}
    @media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}main{break-after:page}main:last-child{break-after:auto}}
  </style></head><body><h1>${escapeHtml(labels.reportTitle)}</h1><p class="generated">${escapeHtml(labels.generated)}: ${escapeHtml(formatters.formatDate(new Date().toISOString()))}</p>${vehiclesHtml}</body></html>`;
}
