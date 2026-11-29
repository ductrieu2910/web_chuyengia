import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const excelPath = join(root, 'data', '1. anzsic_-2006_code_08.3.2024.xls');
const outPath = join(root, 'src', 'mock', 'codes.json');

const COL = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
  F: 5,
  G: 6,
};

const workbook = XLSX.read(readFileSync(excelPath), { type: 'buffer' });
const sheet = workbook.Sheets.Classes;

if (!sheet) {
  throw new Error('Không tìm thấy sheet "Classes".');
}

const rows = XLSX.utils.sheet_to_json(sheet, {
  header: 1,
  defval: '',
  raw: true,
});

console.log('Sheets:', workbook.SheetNames.join(', '));
console.log('Sheet Classes, tổng số dòng (kể cả tiêu đề):', rows.length);
console.log('\nTên cột (theo vị trí thực tế trên sheet Classes):');
console.log('  A (0): không dùng cho phân cấp');
console.log('  B (1): Division code (1 chữ cái, ví dụ A)');
console.log('  C (2): Division name (khi có B) | Subdivision code (2 chữ số)');
console.log('  D (3): Subdivision name (khi C là mã 2 số) | Group code (3 chữ số)');
console.log('  E (4): Group name (khi D là mã 3 số) | Class code (4 chữ số)');
console.log('  F (5): Class name');
console.log('  G (6): Tên tiếng Việt (nếu có)');

console.log('\n10 dòng đầu:');
for (let i = 0; i < Math.min(10, rows.length); i += 1) {
  const row = rows[i] ?? [];
  console.log(
    JSON.stringify({
      row: i + 1,
      A: row[COL.A],
      B: row[COL.B],
      C: row[COL.C],
      D: row[COL.D],
      E: row[COL.E],
      F: row[COL.F],
      G: row[COL.G],
    }),
  );
}

function text(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  return String(value).replace(/\s+/g, ' ').trim();
}

function isDivisionCode(value) {
  return /^[A-Z]$/.test(text(value));
}

function isSubdivisionCode(value) {
  return /^\d{2}$/.test(text(value));
}

function isGroupCode(value) {
  return /^\d{3}$/.test(text(value));
}

function classCodeFromCell(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(Math.trunc(value)).padStart(4, '0');
  }
  const raw = text(value);
  if (/^\d{4}$/.test(raw)) {
    return raw;
  }
  return '';
}

function extraNameParts(row, skipIndexes) {
  const skip = new Set(skipIndexes);
  const parts = [];
  for (let i = COL.B; i <= COL.G; i += 1) {
    if (skip.has(i)) {
      continue;
    }
    const part = text(row[i]);
    if (part) {
      parts.push(part);
    }
  }
  return parts.join(' ').trim();
}

function appendName(current, field, extra) {
  if (!extra) {
    return;
  }
  const prev = current[field];
  current[field] = prev ? `${prev} ${extra}` : extra;
}

const current = {
  divisionCode: '',
  divisionName: '',
  subdivisionCode: '',
  subdivisionName: '',
  groupCode: '',
  groupName: '',
};

/** @type {'division' | 'subdivision' | 'group' | 'class' | null} */
let lastLevel = null;
/** @type {Array<Record<string, string>>} */
const codes = [];

for (const row of rows) {
  const cells = row ?? [];
  const colB = cells[COL.B];
  const colC = cells[COL.C];
  const colD = cells[COL.D];
  const colE = cells[COL.E];
  const colF = cells[COL.F];
  const colG = cells[COL.G];

  if (isDivisionCode(colB)) {
    current.divisionCode = text(colB);
    current.divisionName = text(colC);
    current.subdivisionCode = '';
    current.subdivisionName = '';
    current.groupCode = '';
    current.groupName = '';
    lastLevel = 'division';
    continue;
  }

  if (isSubdivisionCode(colC)) {
    current.subdivisionCode = text(colC);
    current.subdivisionName = text(colD);
    current.groupCode = '';
    current.groupName = '';
    lastLevel = 'subdivision';
    continue;
  }

  if (isGroupCode(colD)) {
    current.groupCode = text(colD);
    current.groupName = text(colE);
    lastLevel = 'group';
    continue;
  }

  const classCode = classCodeFromCell(colE);
  if (classCode) {
    const className = text(colF);
    const vietnameseName = text(colG);
    const item = {
      divisionCode: current.divisionCode,
      divisionName: current.divisionName,
      subdivisionCode: current.subdivisionCode,
      subdivisionName: current.subdivisionName,
      groupCode: current.groupCode,
      groupName: current.groupName,
      classCode,
      className,
    };
    if (vietnameseName) {
      item.vietnameseName = vietnameseName;
    }
    codes.push(item);
    lastLevel = 'class';
    continue;
  }

  const extra = extraNameParts(cells, [COL.A, COL.G]);
  if (!extra || lastLevel === null) {
    continue;
  }

  if (lastLevel === 'class') {
    const last = codes[codes.length - 1];
    if (!last) {
      continue;
    }
    const nameExtra = extraNameParts(cells, [COL.A, COL.G]);
    const vnExtra = text(colG);
    if (nameExtra) {
      last.className = last.className ? `${last.className} ${nameExtra}` : nameExtra;
    }
    if (vnExtra) {
      last.vietnameseName = last.vietnameseName ? `${last.vietnameseName} ${vnExtra}` : vnExtra;
    }
    continue;
  }

  if (lastLevel === 'division') {
    appendName(current, 'divisionName', extra);
  } else if (lastLevel === 'subdivision') {
    appendName(current, 'subdivisionName', extra);
  } else if (lastLevel === 'group') {
    appendName(current, 'groupName', extra);
  }
}

const divisionCount = new Set(codes.map((item) => item.divisionCode)).size;
const subdivisionCount = new Set(
  codes.map((item) => `${item.divisionCode}|${item.subdivisionCode}`),
).size;
const groupCount = new Set(
  codes.map((item) => `${item.divisionCode}|${item.subdivisionCode}|${item.groupCode}`),
).size;

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(codes, null, 2)}\n`, 'utf8');

console.log('\nĐã ghi', outPath);
console.log('Division:', divisionCount);
console.log('Subdivision:', subdivisionCount);
console.log('Group:', groupCount);
console.log('Class:', codes.length);
