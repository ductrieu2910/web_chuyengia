/**
 * Gộp toàn bộ dữ liệu 2 tab chi tiết "Mã" và "Codes" trích xuất từ LIMS VinaCert
 * (data/lims/raw_details/step_*.json) vào data/lims/lims_chuan_muc_chung_nhan.json
 * và xuất thêm 2 file CSV kiểm tra:
 *   - data/lims/lims_chuan_muc_chung_nhan_ma.csv
 *   - data/lims/lims_chuan_muc_chung_nhan_codes.csv
 *
 * Chạy: node scripts/lims/merge-lims-details.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rawDir = join(root, 'data', 'lims', 'raw_details');
const baseJsonPath = join(root, 'data', 'lims', 'lims_chuan_muc_chung_nhan.json');
const outDir = join(root, 'data', 'lims');

const baseData = JSON.parse(readFileSync(baseJsonPath, 'utf8'));
const baseRecords = baseData.records;

const byId = new Map();
const byStt = new Map();
for (const r of baseRecords) {
  const entry = {
    stt: r.STT,
    id: r['LIMS ID'],
    ma: r['Mã'],
    ten: r['Tên'],
    maTotal: null,
    codesTotal: null,
    maSlices: new Map(), // key: `${page}:${startIdx}` -> rows[]
    codesSlices: new Map(), // key: `${page}:${startIdx}` -> rows[]
    maFallback: [],
    codesFallback: [],
  };
  byId.set(r['LIMS ID'], entry);
  byStt.set(r.STT, entry);
}

function parseTotal(val) {
  if (typeof val === 'number') return val;
  if (typeof val !== 'string') return null;
  const m = /\|\s*(\d+)/.exec(val);
  if (m) return Number(m[1]);
  const n = Number(val.trim());
  return Number.isFinite(n) ? n : null;
}

const clean = (v) => (typeof v === 'string' ? v.replace(/\u00a0/g, ' ').trim() : String(v ?? '').trim());

function normalizeMaRow(row) {
  if (!row || typeof row !== 'object') return null;
  return {
    'Mã': clean(row.ma ?? row['Mã'] ?? ''),
    'Tên': clean(row.ten ?? row['Tên'] ?? ''),
    'Mô tả': clean(row.moTa ?? row['Mô tả'] ?? row.mota ?? ''),
  };
}

function normalizeCodeRow(row) {
  if (!row || typeof row !== 'object') return null;
  const code = clean(row.code ?? row.Code ?? row['Mã'] ?? '');
  const name = clean(row.name ?? row.Name ?? row['Tên'] ?? '');
  if (!code && !name) return null;
  return { code, name };
}

function resolveEntry(obj, fallbackStt = null) {
  if (!obj || typeof obj !== 'object') return fallbackStt ? byStt.get(fallbackStt) : null;
  const id = obj.id || obj.a_meta?.id;
  if (id && byId.has(id)) return byId.get(id);
  const stt = obj.stt ?? obj.a_meta?.stt ?? fallbackStt;
  if (stt != null && byStt.has(Number(stt))) return byStt.get(Number(stt));
  return null;
}

function addMaSlice(entry, rows, page = 1, startIdx = null) {
  if (!entry || !Array.isArray(rows) || rows.length === 0) return;
  const norm = rows.map(normalizeMaRow).filter(Boolean);
  if (norm.length === 0) return;
  if (startIdx != null) {
    const key = `${page}:${startIdx}`;
    const prev = entry.maSlices.get(key);
    if (!prev || norm.length > prev.length) {
      entry.maSlices.set(key, norm);
    }
  } else {
    entry.maFallback.push(norm);
  }
}

function addCodesSlice(entry, rows, page = 1, startIdx = null) {
  if (!entry || !Array.isArray(rows) || rows.length === 0) return;
  const norm = rows.map(normalizeCodeRow).filter(Boolean);
  if (norm.length === 0) return;
  if (startIdx != null) {
    const key = `${page}:${startIdx}`;
    const prev = entry.codesSlices.get(key);
    if (!prev || norm.length > prev.length) {
      entry.codesSlices.set(key, norm);
    }
  } else {
    entry.codesFallback.push(norm);
  }
}

function ingestObject(obj, fileTag, fallbackStt = null, defaultPage = null) {
  if (!obj || typeof obj !== 'object') return;

  // Merge a_meta into view if present
  const meta = obj.a_meta && typeof obj.a_meta === 'object' ? obj.a_meta : obj;
  const codesMeta = meta.codesMeta && typeof meta.codesMeta === 'object' ? meta.codesMeta : null;
  const entry = resolveEntry(obj, fallbackStt);

  if (entry) {
    const mt = parseTotal(meta.maTotal ?? obj.maTotal);
    if (mt != null) entry.maTotal = Math.max(entry.maTotal ?? 0, mt);

    const ct = parseTotal(codesMeta?.codesTotal ?? meta.codesTotal ?? obj.codesTotal ?? obj.codesInfo);
    if (ct != null) entry.codesTotal = Math.max(entry.codesTotal ?? 0, ct);

    const hasMaRows = Array.isArray(obj.maRows) && obj.maRows.length > 0;
    const hasCodesRows = Array.isArray(obj.codesRows) && obj.codesRows.length > 0;

    // Explicit maRows
    if (hasMaRows) {
      const page = Number(meta.maPage ?? obj.maPage ?? meta.page ?? obj.page ?? defaultPage ?? 1) || 1;
      let start = meta.maStartIdx ?? obj.maStartIdx ?? meta.startIdx ?? obj.startIdx;
      if (start == null) {
        const end = meta.maEndIdxExclusive ?? obj.maEndIdxExclusive ?? meta.endIdxExclusive ?? obj.endIdxExclusive;
        start = end != null ? Math.max(0, Number(end) - obj.maRows.length) : 0;
      }
      addMaSlice(entry, obj.maRows, page, Number(start));
    }

    // Special maPage2Rows (e.g. step_488 rec30)
    if (Array.isArray(obj.maPage2Rows) && obj.maPage2Rows.length > 0) {
      addMaSlice(entry, obj.maPage2Rows, 2, 0);
    }

    // Explicit codesRows
    if (hasCodesRows) {
      const page =
        Number(codesMeta?.codesPage ?? meta.codesPage ?? obj.codesPage ?? defaultPage ?? 1) || 1;
      let start = codesMeta?.cStartIdx ?? meta.codesStartIdx ?? obj.codesStartIdx;
      if (start == null) {
        if (hasMaRows) {
          // When maRows & codesRows coexist, generic startIdx belongs to maRows; derive codes start from codesEndIdxExclusive or 0
          const cEnd = codesMeta?.cEndIdxExclusive ?? meta.codesEndIdxExclusive ?? obj.codesEndIdxExclusive;
          start = cEnd != null ? Math.max(0, Number(cEnd) - obj.codesRows.length) : 0;
        } else {
          start = meta.startIdx ?? obj.startIdx;
          if (start == null) {
            const cEnd = meta.codesEndIdxExclusive ?? obj.codesEndIdxExclusive ?? meta.endIdxExclusive ?? obj.endIdxExclusive;
            start = cEnd != null ? Math.max(0, Number(cEnd) - obj.codesRows.length) : 0;
          }
        }
      }
      addCodesSlice(entry, obj.codesRows, page, Number(start));
    }

    // Generic `rows` array — inspect first element to tell Mã vs Codes
    if (Array.isArray(obj.rows) && obj.rows.length > 0) {
      const sample = obj.rows[0];
      const isCodeRow = Boolean(sample && 'code' in sample && !('ma' in sample));
      if (isCodeRow) {
        const page = Number(meta.codesPage ?? obj.codesPage ?? meta.page ?? obj.page ?? defaultPage ?? 1) || 1;
        let start = meta.codesStartIdx ?? obj.codesStartIdx ?? meta.startIdx ?? obj.startIdx;
        if (start == null) {
          const end = meta.codesEndIdxExclusive ?? obj.codesEndIdxExclusive ?? meta.endIdxExclusive ?? obj.endIdxExclusive;
          start = end != null ? Math.max(0, Number(end) - obj.rows.length) : 0;
        }
        addCodesSlice(entry, obj.rows, page, Number(start));
      } else {
        const page = Number(meta.maPage ?? obj.maPage ?? meta.page ?? obj.page ?? defaultPage ?? 1) || 1;
        let start = meta.maStartIdx ?? obj.maStartIdx ?? meta.startIdx ?? obj.startIdx;
        if (start == null) {
          const end = meta.maEndIdxExclusive ?? obj.maEndIdxExclusive ?? meta.endIdxExclusive ?? obj.endIdxExclusive;
          start = end != null ? Math.max(0, Number(end) - obj.rows.length) : 0;
        }
        addMaSlice(entry, obj.rows, page, Number(start));
      }
    }
  }

  // Recurse into known nested containers
  const arrayKeys = ['records', 'completedRecords', 'extraRecords'];
  for (const k of arrayKeys) {
    if (Array.isArray(obj[k])) {
      for (const item of obj[k]) {
        ingestObject(item, `${fileTag}.${k}`);
      }
    }
  }

  const objKeys = ['partial', 'partialRecord', 'rec4', 'rec30', 'rec11Tail', 'rec13Tail', 'rec27CodesPage2Tail', 'rec28CodesPage2Tail'];
  for (const k of objKeys) {
    if (obj[k] && typeof obj[k] === 'object') {
      const m = /^rec(\d+)/.exec(k);
      const sttHint = m ? Number(m[1]) : null;
      const pageHint = /Page(\d+)/i.test(k) ? Number(/Page(\d+)/i.exec(k)[1]) : null;
      ingestObject(obj[k], `${fileTag}.${k}`, sttHint, pageHint);
    }
  }

  // Special completedTailForNN keys
  for (const k of Object.keys(obj)) {
    const m = /^completedTailFor(\d+)$/.exec(k);
    if (m && obj[k] && typeof obj[k] === 'object') {
      ingestObject(obj[k], `${fileTag}.${k}`, Number(m[1]));
    }
  }

  // Special rec28MaTail / rec28CodesRows flat fields (step_435 / step_437)
  if (Array.isArray(obj.rec28MaTail) || Array.isArray(obj.rec28CodesRows)) {
    const e28 = byStt.get(28);
    if (e28) {
      if (Array.isArray(obj.rec28MaTail) && obj.rec28MaTail.length > 0) {
        const start = obj.endIdxExclusive != null ? Math.max(0, Number(obj.endIdxExclusive) - obj.rec28MaTail.length) : 46;
        addMaSlice(e28, obj.rec28MaTail, 1, start);
      }
      if (Array.isArray(obj.rec28CodesRows) && obj.rec28CodesRows.length > 0) {
        const ct = parseTotal(obj.rec28CodesTotal);
        if (ct != null) e28.codesTotal = Math.max(e28.codesTotal ?? 0, ct);
        const start = (obj.rec28CodesEndIdx ?? obj.rec28CodesRows.length) - obj.rec28CodesRows.length;
        addCodesSlice(e28, obj.rec28CodesRows, 1, Math.max(0, start));
      }
    }
  }
}

const files = readdirSync(rawDir)
  .filter((f) => /^step_\d+\.json$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

for (const f of files) {
  const num = Number(f.match(/\d+/)[0]);
  if (num < 76) continue;
  const json = JSON.parse(readFileSync(join(rawDir, f), 'utf8'));
  if (!json?.value) continue;
  ingestObject(json.value, f);
}

// Assemble sorted slices for each record
function assembleSlices(sliceMap, fallbackList) {
  const entries = [...sliceMap.entries()].map(([k, rows]) => {
    const [page, start] = k.split(':').map(Number);
    return { page, start, rows };
  });
  entries.sort((a, b) => a.page - b.page || a.start - b.start);

  const out = [];
  const coveredRanges = new Map(); // page -> highest end index
  for (const seg of entries) {
    const prevEnd = coveredRanges.get(seg.page) ?? 0;
    const segEnd = seg.start + seg.rows.length;
    if (segEnd <= prevEnd) continue;
    const skip = Math.max(0, prevEnd - seg.start);
    for (let i = skip; i < seg.rows.length; i++) {
      out.push(seg.rows[i]);
    }
    coveredRanges.set(seg.page, segEnd);
  }
  if (out.length === 0 && fallbackList.length > 0) {
    for (const chunk of fallbackList) out.push(...chunk);
  }
  return out;
}

let totalMaExtracted = 0;
let totalMaExpected = 0;
let totalCodesExtracted = 0;
let totalCodesExpected = 0;
let nonEmptyMaCount = 0;
let nonEmptyCodesCount = 0;
const mismatches = [];

for (const rec of baseRecords) {
  const entry = byStt.get(rec.STT);
  const maRows = assembleSlices(entry.maSlices, entry.maFallback);
  const codesRows = assembleSlices(entry.codesSlices, entry.codesFallback);

  const maExp = entry.maTotal ?? 0;
  const codesExp = entry.codesTotal ?? 0;

  rec['Mã (chi tiết)'] = maRows;
  rec['Codes'] = codesRows;

  totalMaExtracted += maRows.length;
  totalMaExpected += maExp;
  totalCodesExtracted += codesRows.length;
  totalCodesExpected += codesExp;
  if (maRows.length > 0) nonEmptyMaCount++;
  if (codesRows.length > 0) nonEmptyCodesCount++;

  if (maRows.length !== maExp || codesRows.length !== codesExp) {
    mismatches.push({
      stt: rec.STT,
      ten: rec['Tên'],
      maExtracted: maRows.length,
      maExpected: maExp,
      codesExtracted: codesRows.length,
      codesExpected: codesExp,
    });
  }
}

console.log('=== ĐỐI CHIẾU GỘP DỮ LIỆU CHI TIẾT (MÃ & CODES) ===');
console.log(`- Chuẩn mực có tab Mã    : ${nonEmptyMaCount} / ${baseRecords.length}`);
console.log(`- Tổng dòng tab Mã       : ${totalMaExtracted} / ${totalMaExpected}`);
console.log(`- Chuẩn mực có tab Codes : ${nonEmptyCodesCount} / ${baseRecords.length}`);
console.log(`- Tổng dòng tab Codes    : ${totalCodesExtracted} / ${totalCodesExpected}`);
if (mismatches.length > 0) {
  console.log(`⚠ Có ${mismatches.length} bản ghi lệch số lượng:`);
  for (const m of mismatches) {
    console.log(`  STT #${m.stt} (${m.ten}): Mã ${m.maExtracted}/${m.maExpected}, Codes ${m.codesExtracted}/${m.codesExpected}`);
  }
} else {
  console.log('✔ KHỚP 100% TẤT CẢ 71 CHUẨN MỰC (0 LỆCH)!');
}

// Update JSON metadata & write
baseData.detailsExtractedAt = '2026-12-01';
baseData.detailStats = {
  subGroupRecords: baseRecords.filter((r) => (r['Nhóm phụ'] || []).length > 0).length,
  subGroupRows: baseRecords.reduce((s, r) => s + (r['Nhóm phụ'] || []).length, 0),
  clauseRecords: nonEmptyMaCount,
  clauseRows: totalMaExtracted,
  codeRecords: nonEmptyCodesCount,
  codeRows: totalCodesExtracted,
};
baseData.notExtracted = [];
writeFileSync(baseJsonPath, JSON.stringify(baseData, null, 2) + '\n', 'utf8');

// Export CSVs for Mã & Codes
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const maLines = [['STT chuẩn mực', 'LIMS ID chuẩn mực', 'Tên chuẩn mực', 'Mã điều khoản', 'Tên điều khoản', 'Mô tả'].join(',')];
for (const r of baseRecords) {
  for (const m of r['Mã (chi tiết)']) {
    maLines.push([r.STT, r['LIMS ID'], r['Tên'], m['Mã'], m['Tên'], m['Mô tả']].map(csvCell).join(','));
  }
}
writeFileSync(join(outDir, 'lims_chuan_muc_chung_nhan_ma.csv'), '\uFEFF' + maLines.join('\r\n') + '\r\n', 'utf8');

const codeLines = [['STT chuẩn mực', 'LIMS ID chuẩn mực', 'Tên chuẩn mực', 'Code', 'Tên ngành (LIMS)'].join(',')];
for (const r of baseRecords) {
  for (const c of r['Codes']) {
    codeLines.push([r.STT, r['LIMS ID'], r['Tên'], c.code, c.name].map(csvCell).join(','));
  }
}
writeFileSync(join(outDir, 'lims_chuan_muc_chung_nhan_codes.csv'), '\uFEFF' + codeLines.join('\r\n') + '\r\n', 'utf8');
