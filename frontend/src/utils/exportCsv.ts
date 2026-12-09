const FORMULA_PREFIX = /^[=+@\\-\\t\\r]/;

function escapeCsvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const safe = FORMULA_PREFIX.test(raw) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

/** Export tabular data as a UTF-8 CSV file. */
export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const content = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
