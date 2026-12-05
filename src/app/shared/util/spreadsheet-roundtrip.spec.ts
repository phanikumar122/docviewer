import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';

describe('spreadsheet import and export formats', () => {
  it('round-trips workbook cells through XLSX', () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ['Product', 'Units'],
      ['Paper', 12],
    ]), 'Inventory');

    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const imported = XLSX.read(bytes, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(imported.Sheets['Inventory'], { header: 1, raw: false, defval: '' });

    expect(rows).toEqual([['Product', 'Units'], ['Paper', '12']]);
  });

  it('parses CSV fields and writes edited CSV output', () => {
    const workbook = XLSX.read('Name,Amount\nRevenue,"$1,234"\nProfit,42\n', { type: 'string' });
    const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets[workbook.SheetNames[0]], {
      header: 1,
      raw: false,
      defval: '',
    }).map((row) => row.map(String));
    rows[1][1] = '$1,250';

    const csv = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(rows));
    const roundTrip = XLSX.read(csv, { type: 'string' });
    const output = XLSX.utils.sheet_to_json<string[]>(roundTrip.Sheets[roundTrip.SheetNames[0]], {
      header: 1,
      raw: false,
      defval: '',
    }).map((row) => row.map(String));

    expect(output).toEqual([['Name', 'Amount'], ['Revenue', '$1,250'], ['Profit', '42']]);
  });
});
