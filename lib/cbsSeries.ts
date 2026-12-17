/**
 * The national CBS series (data/cbs_national_series.json), read from the CBS
 * itself instead of maintained by hand.
 *
 * WHY. Until 12/2026 the file was edited by hand — last on 17.5.2026, some
 * rows quoting news sites — so the home page's sales chart, /stats'
 * housing-price and construction-input pages and the unsold-stock figure all
 * stood still for seven months while the CBS kept publishing. Two official
 * sources now feed it, nightly (scripts/collect-cbs-series.ts):
 *
 *  - the CBS price-index API (api.cbs.gov.il/index/data/price): the housing
 *    price index (40010), the new-dwellings index (70000), the district
 *    indices (subject 166) and the residential construction input index
 *    (200010) — month by month, with the CBS's own % changes;
 *  - the latest release "דירות בעסקאות נדל״ן" (monthly): its xlsx tables —
 *    dwellings sold (new / second-hand, original data), the trend series
 *    since 2016, new dwellings still for sale with months of supply, and the
 *    stock by district and by large city.
 *
 * Tables are found by the title written inside them, never by file number
 * (t1, t5, t8 … are renumbered between releases). Pure: no network, no
 * files; pinned in tests/pure.test.ts.
 */

/* ───────────── the price-index API ───────────── */

export interface IndexPoint {
  year: number;
  month: number;
  /** % change on the previous month, as the CBS publishes it */
  mom: number | null;
  /** % change on the same month a year earlier */
  yoy: number | null;
  value: number | null;
  base: string | null;
}

/** `{ month: [{ code, name, date: [...] }] }` → points, oldest first. */
export function parseIndexResponse(body: unknown): { code: number | null; name: string | null; points: IndexPoint[] } {
  const series = (body as { month?: Array<{ code?: number; name?: string; date?: unknown[] }> })?.month?.[0];
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const points: IndexPoint[] = [];
  for (const d of (series?.date ?? []) as Array<Record<string, unknown>>) {
    const year = num(d.year), month = num(d.month);
    if (!year || !month) continue;
    const cur = d.currBase as { value?: unknown; baseDesc?: unknown } | undefined;
    points.push({ year, month, mom: num(d.percent), yoy: num(d.percentYear), value: num(cur?.value), base: cur?.baseDesc ? String(cur.baseDesc) : null });
  }
  points.sort((a, b) => a.year - b.year || a.month - b.month);
  return { code: num(series?.code), name: series?.name ? String(series.name) : null, points };
}

/**
 * Year-on-year where the CBS leaves it empty (the district indices): the
 * level against the same month a year earlier, on the same base only.
 */
export function fillYoy(points: IndexPoint[]): IndexPoint[] {
  const at = new Map(points.map((p) => [`${p.year}-${p.month}`, p]));
  return points.map((p) => {
    if (p.yoy != null || p.value == null) return p;
    const prev = at.get(`${p.year - 1}-${p.month}`);
    if (!prev?.value || prev.base !== p.base) return p;
    return { ...p, yoy: Math.round((p.value / prev.value - 1) * 1000) / 10 };
  });
}

export const ym = (p: { year: number; month: number }) => `${p.year}-${String(p.month).padStart(2, "0")}`;

/**
 * A year's change, as the CBS states it: December on December (the
 * December point's year-on-year). The running year, without a December yet,
 * gets its latest month's year-on-year, marked partial.
 */
export function annualFromIndex(points: IndexPoint[]): Array<{ year: number; pct: number; throughMonth: number | null }> {
  const byYear = new Map<number, IndexPoint[]>();
  for (const p of points) byYear.set(p.year, [...(byYear.get(p.year) ?? []), p]);
  const out: Array<{ year: number; pct: number; throughMonth: number | null }> = [];
  for (const [year, ps] of [...byYear].sort((a, b) => a[0] - b[0])) {
    const dec = ps.find((p) => p.month === 12);
    if (dec?.yoy != null) { out.push({ year, pct: dec.yoy, throughMonth: null }); continue; }
    const last = ps.filter((p) => p.yoy != null).at(-1);
    if (last && year === points.at(-1)!.year) out.push({ year, pct: last.yoy!, throughMonth: last.month });
  }
  return out;
}

/* ───────────── the release tables ───────────── */

export type Cell = string | number | null | undefined;
export type Rows = Cell[][];

const text = (c: Cell) => (c == null ? "" : String(c)).replace(/\s+/g, " ").trim();
const isNum = (c: Cell): c is number => typeof c === "number" && Number.isFinite(c);

/** The first table whose opening rows carry `title`. */
export function findTable<T extends { rows: Rows }>(tables: T[], title: RegExp): T | null {
  return tables.find((t) => t.rows.slice(0, 8).some((r) => title.test(r.map(text).join(" ")))) ?? null;
}

/** The release's own titles for the tables this module reads. */
export const TABLE_TITLES = {
  sold: /לוח\s*1\.?\s*דירות בעסקאות נדל/,
  trend: /סך דירות שנמכרו,? נתוני מגמה/,
  unsold: /דירות חדשות שנותרו למכירה וחודשי היצע/,
  unsoldByDistrict: /דירות שנותרו למכירה לפי מחוז/,
  unsoldByCity: /שנותרו למכירה בערים הגדולות/,
};

/**
 * Data rows of a CBS month table: the month in its own column, the year
 * written only on a year's first row. Columns are found from the data (the
 * one holding 1–12 on most rows, the one holding years) — the header rows
 * differ per table.
 */
function monthYearColumns(rows: Rows): { monthCol: number; yearCol: number } | null {
  const data = rows.filter((r) => r.filter(isNum).length >= 3);
  if (!data.length) return null;
  const width = Math.max(...data.map((r) => r.length));
  let monthCol = -1, yearCol = -1, bestM = 0, bestY = 0;
  for (let c = 0; c < width; c++) {
    let m = 0, y = 0;
    for (const r of data) {
      const v = r[c];
      if (isNum(v) && Number.isInteger(v) && v >= 1 && v <= 12) m++;
      if (isNum(v) && Number.isInteger(v) && v >= 1990 && v <= 2100) y++;
    }
    if (m > bestM) { bestM = m; monthCol = c; }
    if (y > bestY) { bestY = y; yearCol = c; }
  }
  return monthCol >= 0 && yearCol >= 0 && monthCol !== yearCol ? { monthCol, yearCol } : null;
}

/** Each data row with its year and month (null month = an annual row). */
function datedRows(rows: Rows): Array<{ year: number; month: number | null; row: Cell[] }> {
  const cols = monthYearColumns(rows);
  if (!cols) return [];
  const out: Array<{ year: number; month: number | null; row: Cell[] }> = [];
  let year: number | null = null;
  for (const r of rows) {
    if (r.filter(isNum).length < 2) continue;
    const y = r[cols.yearCol], m = r[cols.monthCol];
    if (isNum(y) && y >= 1990 && y <= 2100) year = y;
    if (year == null) continue;
    const month = isNum(m) && Number.isInteger(m) && m >= 1 && m <= 12 ? m : null;
    out.push({ year, month, row: r });
  }
  return out;
}

/** Index of the first cell in a header row matching `re`, at or after `from`. */
function headerCol(rows: Rows, re: RegExp, from = 0): number {
  for (const r of rows.slice(0, 12)) {
    for (let c = from; c < r.length; c++) if (re.test(text(r[c]))) return c;
  }
  return -1;
}

export interface SoldMonth { year: number; month: number; total: number; neww: number; existing: number; subsidized: number | null }
export interface SoldYear { year: number; total: number; neww: number; existing: number; subsidized: number | null }

/**
 * Table 1: dwellings sold. Three groups (second-hand, new, total), each with
 * trend / seasonally adjusted / ORIGINAL columns; only the original data is
 * read — it is what adds up to a year.
 */
export function parseSoldTable(rows: Rows): { months: SoldMonth[]; years: SoldYear[] } {
  const origRow = rows.slice(0, 12).find((r) => r.some((c) => /נתונים מקוריים/.test(text(c))));
  const groupRow = rows.slice(0, 12).find((r) => r.some((c) => /דירות יד שנייה שנמכרו/.test(text(c))));
  if (!origRow || !groupRow) return { months: [], years: [] };
  const origCols = origRow.map((c, i) => (/נתונים מקוריים/.test(text(c)) ? i : -1)).filter((i) => i >= 0);
  const groups = groupRow.map((c, i) => ({ i, t: text(c) })).filter((g) => g.t);
  const groupOf = (col: number) => [...groups].reverse().find((g) => g.i <= col)?.t ?? "";
  const colFor = (re: RegExp) => origCols.find((c) => re.test(groupOf(c))) ?? -1;
  const exCol = colFor(/יד שנייה/), newCol = colFor(/^דירות חדשות שנמכרו/), totCol = colFor(/סה.?כ/);
  const subCol = groups.find((g) => /סיבסוד|סבסוד/.test(g.t))?.i ?? -1;
  if (exCol < 0 || newCol < 0 || totCol < 0) return { months: [], years: [] };

  const months: SoldMonth[] = [], years: SoldYear[] = [];
  for (const { year, month, row } of datedRows(rows)) {
    const total = row[totCol], neww = row[newCol], existing = row[exCol];
    if (!isNum(total) || !isNum(neww) || !isNum(existing)) continue;
    const subsidized = subCol >= 0 && isNum(row[subCol]) ? (row[subCol] as number) : null;
    if (month == null) years.push({ year, total, neww, existing, subsidized });
    else months.push({ year, month, total, neww, existing, subsidized });
  }
  return { months, years };
}

/** The trend chart's data: total / new / second-hand per month since 2016. */
export function parseTrendTable(rows: Rows): Array<{ year: number; month: number; total: number; neww: number; existing: number }> {
  const tot = headerCol(rows, /^סך הכל/), nw = headerCol(rows, /^דירות חדשות/), ex = headerCol(rows, /^דירות יד שנייה/);
  if (tot < 0 || nw < 0 || ex < 0) return [];
  return datedRows(rows)
    .filter((d) => d.month != null && isNum(d.row[tot]) && isNum(d.row[nw]) && isNum(d.row[ex]))
    .map((d) => ({ year: d.year, month: d.month!, total: d.row[tot] as number, neww: d.row[nw] as number, existing: d.row[ex] as number }));
}

/** Table 2: new dwellings still for sale (trend and original) and months of supply. */
export function parseUnsoldTable(rows: Rows): Array<{ year: number; month: number; trend: number | null; original: number | null; monthsSupply: number | null }> {
  const supply = headerCol(rows, /חודשי היצע/), trend = headerCol(rows, /^מגמה/), orig = headerCol(rows, /נתונים מקוריים/);
  if (trend < 0 && orig < 0) return [];
  const at = (r: Cell[], c: number) => (c >= 0 && isNum(r[c]) ? (r[c] as number) : null);
  return datedRows(rows)
    .filter((d) => d.month != null)
    .map((d) => ({
      year: d.year, month: d.month!,
      // the trend column's "data" sits one right of its label in the CBS layout
      trend: at(d.row, trend) ?? at(d.row, trend + 1),
      original: at(d.row, orig), monthsSupply: at(d.row, supply),
    }))
    .filter((r) => r.trend != null || r.original != null);
}

/** Two-column chart data: [name, number] rows (district or city → units). */
export function parseNameValueTable(rows: Rows): Array<{ name: string; value: number }> {
  return rows
    .filter((r) => typeof r[0] === "string" && isNum(r[1]) && !/^(מחוז|שם יישוב)$/.test(text(r[0])))
    .map((r) => ({ name: text(r[0]).replace(/\*+$/, "").replace(/\s*-\s*/g, "-").trim(), value: r[1] as number }));
}

/** "תרשים 5 - … אוקטובר 2026" → "2026-10" (the snapshot a stock table is for). */
const HE_MONTHS = ["ינואר", "פברואר", "מרס", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
export function snapshotOf(rows: Rows): string | null {
  for (const r of rows.slice(0, 6)) {
    const t = r.map(text).join(" ");
    const m = t.match(new RegExp(`(${HE_MONTHS.join("|")}|מרץ)\\s+(\\d{4})(?!.*(${HE_MONTHS.join("|")})\\s+\\d{4})`));
    if (m) {
      const idx = m[1] === "מרץ" ? 2 : HE_MONTHS.indexOf(m[1]);
      return `${m[2]}-${String(idx + 1).padStart(2, "0")}`;
    }
  }
  return null;
}

/* ───────────── merging into the series file ───────────── */

type Row = Record<string, unknown>;
export interface ReleaseRef { no: string; date: string; url: string }

export interface SeriesInputs {
  hpi: IndexPoint[];
  hpiNew: IndexPoint[];
  districts: Array<{ name: string; points: IndexPoint[] }>;
  constructionInput: IndexPoint[];
  sold: { months: SoldMonth[]; years: SoldYear[] };
  trend: Array<{ year: number; month: number; total: number; neww: number; existing: number }>;
  unsold: Array<{ year: number; month: number; trend: number | null; original: number | null; monthsSupply: number | null }>;
  unsoldByDistrict: Array<{ name: string; value: number }>;
  unsoldByCity: Array<{ name: string; value: number }>;
  unsoldSnapshot: string | null;
  release: ReleaseRef;
  apiUrl: string;
  today: string;
}

/** Why a collected set is not fit to replace the file, or null when it is. */
export function inputsProblem(i: SeriesInputs): string | null {
  if (i.hpi.length < 24) return `מדד מחירי הדירות: ${i.hpi.length} חודשים בלבד`;
  if (i.constructionInput.length < 24) return `מדד תשומות הבנייה: ${i.constructionInput.length} חודשים בלבד`;
  if (i.sold.months.length < 6) return "טבלת הדירות שנמכרו לא נקראה";
  if (!i.unsold.length) return "טבלת הדירות שנותרו למכירה לא נקראה";
  return null;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Fresh yearly rows, plus the earlier years the API window no longer reaches, as they were. */
function keepEarlier(prev: unknown, fresh: Row[], fix: (r: Row) => Row = (r) => r): Row[] {
  const have = new Set(fresh.map((r) => Number(r.year)));
  const older = ((prev as Row[] | undefined) ?? []).filter((r) => !have.has(Number(r.year))).map(fix);
  return [...older, ...fresh].sort((a, b) => Number(a.year) - Number(b.year));
}

/**
 * The file as it will be written: every series this collector reads is
 * replaced from the CBS; years the release no longer carries (annual
 * transactions before its window) and fields it does not read
 * (yearly_avg_prices_by_city) are kept as they were.
 */
export function buildSeries(existing: Row, i: SeriesInputs): Row {
  const cbs = "למ״ס";
  const src = { source_url: i.release.url, report_id: i.release.no, confidence: "high" as const };

  // housing price index — annual (Dec on Dec) and the last 12 monthly points
  const hpiAnnual = annualFromIndex(i.hpi).map((a) => ({
    year: a.year, annual_pct_change: a.pct, source_url: i.apiUrl, source_name: `${cbs} — מדד מחירי הדירות`, confidence: "high",
    ...(a.throughMonth ? { note: `עד חודש ${a.throughMonth} (שינוי מול אותו חודש אשתקד)` } : {}),
  }));
  const hpiOut = keepEarlier(existing.housing_price_index_annual, hpiAnnual, (r) =>
    // hand-kept rows wrote the change as annual_yoy_pct; the page reads annual_pct_change
    r.annual_pct_change == null && r.annual_yoy_pct != null ? { ...r, annual_pct_change: r.annual_yoy_pct } : r);
  const lastDistrict = (name: string) => i.districts.find((d) => d.name === name)?.points;
  const monthly = i.hpi.slice(-12).map((p) => {
    const prev = p.month === 1 ? { year: p.year - 1, month: 12 } : { year: p.year, month: p.month - 1 };
    const newP = i.hpiNew.find((q) => q.year === p.year && q.month === p.month);
    return {
      // the CBS index is a two-month moving window, labelled by its second month
      period: `${ym(prev)}/${String(p.month).padStart(2, "0")}`,
      national_mom_pct: p.mom, national_yoy_pct: p.yoy,
      ...(newP?.yoy != null ? { new_dwellings_yoy_pct: newP.yoy } : {}),
      district_breakdown: i.districts
        .map((d) => ({ district: d.name, yoy_pct: lastDistrict(d.name)?.find((q) => q.year === p.year && q.month === p.month)?.yoy ?? null }))
        .filter((d): d is { district: string; yoy_pct: number } => d.yoy_pct != null),
      source_url: i.apiUrl, source_name: `${cbs} — מדד מחירי הדירות`, confidence: "high",
    };
  });

  // construction input index — annual, with the December level when on the current base
  const ci = i.constructionInput;
  const latestBase = ci.at(-1)?.base ?? null;
  const ciAnnual = annualFromIndex(ci).map((a) => {
    const end = ci.filter((p) => p.year === a.year).at(-1);
    return {
      year: a.year,
      ...(a.throughMonth ? { annual_yoy_pct_ytd: a.pct } : { annual_yoy_pct: a.pct }),
      approx_index: end?.base && end.base === latestBase && end.value != null ? end.value : null,
      source_url: i.apiUrl, confidence: "high",
      ...(a.throughMonth ? { note: `עד חודש ${a.throughMonth}` } : {}),
      ...(end?.base === latestBase && latestBase ? { base: latestBase } : {}),
    };
  });

  // transactions — full years from the release, earlier years kept
  const fresh = new Map(i.sold.years.map((y) => [y.year, y]));
  const prevYears = ((existing.transactions_summary_by_year as Row[] | undefined) ?? []).filter((r) => !fresh.has(Number(r.year)));
  const yearsOut = [...prevYears, ...i.sold.years.map((y) => ({
    year: y.year, total_transactions: y.total, new_units: y.neww, existing_units: y.existing,
    ...(y.subsidized != null ? { new_subsidized_units: y.subsidized } : {}), ...src,
  }))].sort((a, b) => Number(a.year) - Number(b.year));
  for (let k = 1; k < yearsOut.length; k++) {
    const a = Number(yearsOut[k - 1].total_transactions), b = Number(yearsOut[k].total_transactions);
    if (a > 0 && b > 0 && Number(yearsOut[k].year) === Number(yearsOut[k - 1].year) + 1) (yearsOut[k] as Row).yoy_pct = round1((b / a - 1) * 100);
  }

  // the latest three months, against the same three a year earlier
  const ms = i.sold.months;
  const last3 = ms.slice(-3);
  const quarters: Row[] = [...((existing.transactions_quarterly_recent as Row[] | undefined) ?? [])];
  if (last3.length === 3) {
    const period = `${ym(last3[0])} to ${ym(last3[2])}`;
    for (let k = quarters.length - 1; k >= 0; k--) if (quarters[k].period === period) quarters.splice(k, 1);
    const sum = (xs: SoldMonth[], k: "total" | "neww" | "existing") => xs.reduce((s, x) => s + x[k], 0);
    const yearAgo = last3.map((m) => ms.find((x) => x.year === m.year - 1 && x.month === m.month)).filter((x): x is SoldMonth => !!x);
    const total = sum(last3, "total");
    quarters.push({
      period,
      total_transactions: total,
      new_units: sum(last3, "neww"), existing_units: sum(last3, "existing"),
      new_share_pct: total ? round1((sum(last3, "neww") / total) * 100) : null,
      yoy_pct: yearAgo.length === 3 ? round1((total / sum(yearAgo, "total") - 1) * 100) : null,
      ...src,
    });
  }

  // unsold new dwellings — the latest month, appended to the history
  const u = i.unsold.at(-1)!;
  const snapshot = ym(u);
  const stock = [...(((existing.stock_unsold_apartments_recent as Row[] | undefined) ?? []).filter((s) => !String(s.snapshot_date).startsWith(snapshot))), {
    snapshot_date: snapshot, national_unsold_new: u.trend ?? u.original, ...(u.original != null ? { original_data: u.original } : {}),
    months_of_inventory: u.monthsSupply,
    ...(i.unsoldByDistrict.length ? { by_district: i.unsoldByDistrict.map((d) => ({ district: d.name, units: d.value })) } : {}),
    ...src, note: "נתוני מגמה של הלמ״ס",
  }];

  return {
    ...existing,
    lastUpdated: i.today,
    source: `${cbs} — API המדדים והודעה ${i.release.no} (${i.release.date})`,
    // a kept year's level is on an older base than the API's — its % change stays, its level does not
    construction_input_index: keepEarlier(existing.construction_input_index, ciAnnual, (r) => ({ ...r, approx_index: null })),
    housing_price_index_annual: hpiOut,
    monthly_price_index_recent: monthly,
    transactions_summary_by_year: yearsOut,
    transactions_quarterly_recent: quarters,
    transactions_monthly_trend: i.trend.map((t) => ({ period: ym(t), total: t.total, new_units: t.neww, existing_units: t.existing })),
    stock_unsold_apartments_recent: stock,
    unsold_by_city: i.unsoldByCity.length
      ? { snapshot_date: i.unsoldSnapshot ?? snapshot, ...src, cities: i.unsoldByCity.map((c) => ({ city: c.name, units: c.value })) }
      : (existing.unsold_by_city ?? null),
  };
}
