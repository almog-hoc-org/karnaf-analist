#!/usr/bin/env tsx
/**
 * data/cbs_national_series.json from the CBS, nightly — the housing price
 * index, the construction input index, dwellings sold and new dwellings
 * still for sale. See lib/cbsSeries.ts for what is read and why.
 *
 *   npx tsx scripts/collect-cbs-series.ts [--dry-run] [--force]
 *
 * Writes only when something new was published (the latest index month or
 * the release number changed since the last write), or with --force. A
 * thin or unreadable collection writes nothing and exits 1: the existing
 * file stays, the night's report says why.
 */
import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import {
  buildSeries, fillYoy, findTable, inputsProblem, parseIndexResponse, parseNameValueTable, parseSoldTable, parseTrendTable,
  parseUnsoldTable, snapshotOf, TABLE_TITLES, ym, type IndexPoint, type Rows, type SeriesInputs,
} from "../lib/cbsSeries";

const DATA_DIR = path.resolve(process.env.KARNAF_DATA_DIR ?? "./data");
const OUT = path.join(DATA_DIR, "cbs_national_series.json");
const STATUS = path.join(DATA_DIR, "cbs_series_status.json");
const API = "https://api.cbs.gov.il/index";
const SITE = "https://www.cbs.gov.il";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const DRY = process.argv.includes("--dry-run");
const FORCE = process.argv.includes("--force");
/** the two national series reach back years; the others are read only for the last 12 months (and fail on long ranges) */
const MONTHS_BACK = 150;
const MONTHS_RECENT = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** cbs.gov.il resets connections now and then; a retry a few seconds later works (as in collect-cbs-starts). */
async function get(url: string, accept: string): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept }, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return res;
      last = new Error(`HTTP ${res.status}`);
      if (res.status === 404) break;
    } catch (e) { last = e; }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`${url}: ${last instanceof Error ? last.message : String(last)}`);
}

async function index(code: number, months = MONTHS_BACK): Promise<IndexPoint[]> {
  const url = `${API}/data/price?id=${code}&format=json&download=false&lang=he&last=${months}`;
  return fillYoy(parseIndexResponse(await (await get(url, "application/json")).json()).points);
}

/** The district indices: their codes come from the catalog, not from here. */
async function districtIndices(): Promise<Array<{ name: string; points: IndexPoint[] }>> {
  const cat = (await (await get(`${API}/catalog/subject?id=166&format=json&lang=he`, "application/json")).json()) as {
    code?: Array<{ codeId: number; codeName: string }>;
  };
  const out: Array<{ name: string; points: IndexPoint[] }> = [];
  for (const c of cat.code ?? []) {
    try { out.push({ name: c.codeName.trim(), points: await index(c.codeId, MONTHS_RECENT) }); } catch (e) {
      console.log(`  ⚠ מדד מחוז ${c.codeName}: ${e instanceof Error ? e.message : e}`);
    }
    await sleep(500);
  }
  return out;
}

interface Release { no: string; date: string; title: string; folder: string }

/** The newest "דירות בעסקאות נדל״ן" release, from the CBS site's own list API. */
async function latestSalesRelease(): Promise<Release> {
  const q = new URLSearchParams({
    $select: "Title,CbsDataPublishDate,CbsPubNumber,CbsPublishingFolderLevel1,CbsPublishingFolderLevel2",
    $filter: "substringof('בעסקאות',Title)",
    $orderby: "CbsDataPublishDate desc",
    $top: "20",
  });
  const url = `${SITE}/he/mediarelease/_api/web/lists/GetByTitle('${encodeURIComponent("דפים")}')/items?${q}`;
  const body = (await (await get(url, "application/json;odata=nometadata")).json()) as {
    value: Array<{ Title: string; CbsDataPublishDate: string; CbsPubNumber: string; CbsPublishingFolderLevel1: string; CbsPublishingFolderLevel2: string }>;
  };
  const r = body.value.find((v) => /^\s*דירות בעסקאות נדל/.test(v.Title) && v.CbsPublishingFolderLevel1 && v.CbsPublishingFolderLevel2);
  if (!r) throw new Error("no 'דירות בעסקאות נדל״ן' release in the CBS list");
  return {
    no: r.CbsPubNumber, date: r.CbsDataPublishDate.slice(0, 10), title: r.Title.trim(),
    folder: `/he/mediarelease/DocLib/${r.CbsPublishingFolderLevel1}/${String(r.CbsPublishingFolderLevel2).padStart(3, "0")}`,
  };
}

async function releaseTables(r: Release): Promise<Array<{ name: string; url: string; rows: Rows }>> {
  const list = (await (await get(
    `${SITE}/he/mediarelease/_api/web/GetFolderByServerRelativeUrl('${r.folder}')/Files?$select=Name,ServerRelativeUrl`,
    "application/json;odata=nometadata",
  )).json()) as { value: Array<{ Name: string; ServerRelativeUrl: string }> };
  const out: Array<{ name: string; url: string; rows: Rows }> = [];
  for (const f of list.value.filter((x) => /\.xlsx$/i.test(x.Name))) {
    const url = `${SITE}${f.ServerRelativeUrl}`;
    const wb = XLSX.read(Buffer.from(await (await get(url, "*/*")).arrayBuffer()));
    const ws = wb.Sheets[wb.SheetNames[0]];
    out.push({ name: f.Name, url, rows: XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false }) as Rows });
    await sleep(400);
  }
  return out;
}

async function main() {
  console.log("סדרות הלמ״ס: מדדים מה-API + הודעת ״דירות בעסקאות נדל״ן״ האחרונה");
  const [hpi, hpiNew, constructionInput] = [await index(40010), await index(70000, MONTHS_RECENT), await index(200010)];
  const districts = await districtIndices();
  console.log(`  מדד מחירי הדירות עד ${hpi.at(-1) ? ym(hpi.at(-1)!) : "—"} · תשומות בנייה עד ${constructionInput.at(-1) ? ym(constructionInput.at(-1)!) : "—"} · ${districts.length} מחוזות`);

  const release = await latestSalesRelease();
  const tables = await releaseTables(release);
  const t = (re: RegExp) => findTable(tables, re);
  const soldT = t(TABLE_TITLES.sold), trendT = t(TABLE_TITLES.trend), unsoldT = t(TABLE_TITLES.unsold);
  const byDistrictT = t(TABLE_TITLES.unsoldByDistrict), byCityT = t(TABLE_TITLES.unsoldByCity);
  // the release's own document: DocLib/2026/398 → 04_26_398b.pdf
  const [year, num] = release.folder.split("/").slice(-2);
  const mainUrl = `${SITE}${release.folder}/04_${year.slice(2)}_${num}b.pdf`;

  const inputs: SeriesInputs = {
    hpi, hpiNew, districts, constructionInput,
    sold: soldT ? parseSoldTable(soldT.rows) : { months: [], years: [] },
    trend: trendT ? parseTrendTable(trendT.rows) : [],
    unsold: unsoldT ? parseUnsoldTable(unsoldT.rows) : [],
    unsoldByDistrict: byDistrictT ? parseNameValueTable(byDistrictT.rows) : [],
    unsoldByCity: byCityT ? parseNameValueTable(byCityT.rows) : [],
    unsoldSnapshot: byCityT ? snapshotOf(byCityT.rows) : null,
    release: { no: release.no, date: release.date, url: mainUrl },
    apiUrl: "https://www.cbs.gov.il/he/subjects/Pages/מדד-מחירי-דירות.aspx",
    today: new Date().toISOString().slice(0, 10),
  };
  const lastSold = inputs.sold.months.at(-1), lastUnsold = inputs.unsold.at(-1);
  console.log(`  ${release.no} (${release.date}) ${release.title}`);
  console.log(`  נמכרו: ${inputs.sold.months.length} חודשים, ${inputs.sold.years.length} שנים מלאות · אחרון ${lastSold ? `${ym(lastSold)}: ${lastSold.total.toLocaleString("he-IL")}` : "—"}`);
  console.log(`  מגמה: ${inputs.trend.length} חודשים · נותרו למכירה ${lastUnsold ? `${ym(lastUnsold)}: ${(lastUnsold.trend ?? lastUnsold.original)?.toLocaleString("he-IL")} (${lastUnsold.monthsSupply} חודשי היצע)` : "—"}`);
  console.log(`  מלאי לפי מחוז: ${inputs.unsoldByDistrict.length} · לפי עיר: ${inputs.unsoldByCity.length} (${inputs.unsoldSnapshot ?? "—"})`);

  const problem = inputsProblem(inputs);
  if (problem) { console.error(`✗ ${problem} — הקובץ הקיים נשאר`); process.exit(1); }

  const key = `${ym(hpi.at(-1)!)}|${ym(constructionInput.at(-1)!)}|${release.no}`;
  let prev: { key?: string } = {};
  try { prev = JSON.parse(fs.readFileSync(STATUS, "utf8")); } catch { /* first run */ }
  if (!FORCE && prev.key === key) { console.log(`↷ אין פרסום חדש (${key}) — לא נכתב דבר`); return; }

  let existing: Record<string, unknown> = {};
  try { existing = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch { /* first write */ }
  const next = buildSeries(existing, inputs);
  if (DRY) { console.log("(יבש) לא נכתב דבר"); return; }

  const tmp = `${OUT}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n");
  fs.renameSync(tmp, OUT);
  fs.writeFileSync(STATUS, JSON.stringify({ key, at: new Date().toISOString() }, null, 2) + "\n");
  console.log(`✓ ${path.relative(process.cwd(), OUT)} עודכן (${key})`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
