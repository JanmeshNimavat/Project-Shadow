import { buildThreatsCsv, type ThreatRecord } from '@repo/shared';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportThreatsCsv(threats: ThreatRecord[]): void {
  const dateStamp = new Date().toISOString().split('T')[0];
  const csv = buildThreatsCsv(threats);
  triggerDownload(csv, `aegis_soc_report_${dateStamp}.csv`, 'text/csv;charset=utf-8;');
}

export function exportThreatsJson(threats: ThreatRecord[], filename?: string): void {
  const dateStamp = new Date().toISOString().split('T')[0];
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'Aegis Cyber Intelligence Portal',
    threats,
  };
  triggerDownload(
    JSON.stringify(payload, null, 2),
    filename ?? `aegis_backup_${dateStamp}.json`,
    'application/json;charset=utf-8;',
  );
}

export function printDashboardReport(): void {
  window.print();
}
