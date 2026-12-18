/**
 * The COLLECTION layer: what brings new data in.
 *
 * WHY THIS FILE EXISTS
 * lib/pipeline.ts defines eleven stages that clean, classify, aggregate and
 * verify. Not one of them fetches anything. The nightly timer therefore
 * re-derived the same static snapshot every night — correctly, thoroughly, and
 * pointlessly. A deal published tomorrow by the tax authority would never have
 * entered the database.
 *
 * The collection that used to happen lived on one person's Mac, in two shell
 * scripts (biweekly-refresh.sh, monthly-refresh.sh) plus manual runs of the
 * transaction collectors. None of it moved to the server. This file is that
 * work, expressed as data instead of prose, so a scheduled run can execute it.
 *
 * HOW THIS DIFFERS FROM THE CLEANING PIPELINE — AND WHY
 * The cleaning pipeline is a CHAIN: stage N assumes stage N-1 finished, so the
 * first failure has to stop everything. Collection is a FAN: govmap being down
 * has nothing to do with whether CBS published a new report. Treating it as a
 * chain would mean one unreachable government website silently costing us every
 * other source that night. So each source here is isolated — it fails alone, it
 * is recorded alone, and the run continues.
 *
 * REACHABILITY IS MEASURED, NOT ASSUMED
 * This server sits in Europe and every source is an Israeli government host.
 * Whether they answer from here is a fact about the network, not something to
 * be decided in advance — so each run probes the hosts first and says plainly
 * what answered. That turns "is govmap blocked from the VPS?" from a question
 * somebody has to remember to ask into a line in the log of every run.
 */

export interface CollectorSource {
  /** Stable id — used by --only, --skip and the run log. Never rename casually. */
  id: string;
  /** Command to run. python3 for the CBS completions importer, npx tsx otherwise. */
  cmd: string;
  args: string[];
  /** Hebrew label for the log and the admin UI. */
  label: string;
  /** What this actually brings in, and why it is worth the request budget. */
  why: string;
  /** Host to probe before running. null = reads local files only, nothing to probe. */
  host: string | null;
  /**
   * A REAL request against the endpoint the collector actually uses.
   *
   * ⚠️ WHY A PLAIN HOST PROBE IS NOT ENOUGH — this cost a full collection run.
   * The first version fetched the API base URL and treated any answer as
   * success. govmap returned HTTP 200 for it, the probe went green, and then
   * every single one of 168 cities failed with "Unexpected token '<'" — the
   * endpoint was serving an HTML page where the collector expected JSON. The
   * probe had confirmed that a web server was listening, which is not the
   * question anyone was asking.
   *
   * So a probe now sends the request the collector sends and checks the answer
   * parses as what the collector will try to parse. A green probe means the
   * source is usable, not merely present.
   */
  probe?: {
    url: string;
    method?: "GET" | "POST";
    body?: unknown;
    /** Fail the probe unless the response body parses as JSON. */
    expectJson?: boolean;
  };
  /**
   * Needs a real Chrome that has passed reCAPTCHA (KARNAF_CHROME_URL).
   * Skipped — loudly, never silently — when that is not configured.
   */
  requiresBrowser?: boolean;
  timeoutMs: number;
}

const MINUTE = 60_000;

export const SOURCES: CollectorSource[] = [
  {
    id: "govmap",
    cmd: "npx",
    args: ["tsx", "scripts/collect-govmap-transactions.ts"],
    label: "עסקאות govmap (רשות המסים)",
    why: "The broad multi-year transaction feed — every deal 2016→now, all cities, no browser needed. This is the source that actually keeps the price series current. It skips cities collected within KARNAF_GOVMAP_FRESH_DAYS (default 20), so a nightly run touches a slice of the country rather than all of it. Operating this by hand meant running it daily because deals go missing and a re-run finds them, which argues for a shorter window than the backfill default once we have real timings.",
    host: "https://www.govmap.gov.il/api",
    // The collector's very first call for every city. If this is not JSON,
    // nothing downstream can work — which is exactly what happened.
    probe: {
      url: "https://www.govmap.gov.il/api/search-service/autocomplete",
      method: "POST",
      body: { searchText: "חיפה", language: "he", isAccurate: false, maxResults: 10 },
      expectJson: true,
    },
    timeoutMs: 90 * MINUTE,
  },
  {
    id: "govmap-backfill",
    cmd: "npx",
    args: ["tsx", "scripts/backfill-govmap-addresses.ts"],
    label: "השלמת כתובות מ-govmap לעסקאות קיימות",
    why: "The address campaign: the bulk history was collected by a writer that dropped street/house/floor, so ~60% of deals have no address even though the govmap feed carries one for every deal. This re-walks the feed and UPDATEs the existing rows (COALESCE only, merge's never-guess rules; never inserts — street is part of the deal identity key and an insert would duplicate). Per-city checkpoints in govmap_address_backfill_status make each run resume where the last stopped; once every city is marked ok the run is a fast no-op. Budgeted via KARNAF_BACKFILL_BUDGET_MIN (default 60 min/night).",
    host: "https://www.govmap.gov.il/api",
    // Same probe object as the govmap source — probeTargets dedupes by URL, so
    // this costs zero extra probes and is gated by the same reachability answer.
    probe: {
      url: "https://www.govmap.gov.il/api/search-service/autocomplete",
      method: "POST",
      body: { searchText: "חיפה", language: "he", isAccurate: false, maxResults: 10 },
      expectJson: true,
    },
    timeoutMs: 90 * MINUTE,
  },
  {
    id: "nadlan",
    cmd: "npx",
    args: ["tsx", "scripts/collect-nadlan-transactions.ts"],
    label: "עסקאות nadlan (עם שנת בנייה)",
    why: "The ONLY source of year_built and hok_hamecher — the two fields the sale-channel classifier needs. Their absence is exactly why 95,485 deals sit unclassified and outside the 'all' price series. Needs a real browser: the site gates on reCAPTCHA, and the collector reuses the token the page legitimately produced rather than minting one.",
    host: "https://www.nadlan.gov.il",
    requiresBrowser: true,
    timeoutMs: 120 * MINUTE,
  },
  {
    id: "cbs-reports",
    cmd: "npx",
    args: ["tsx", "lib/check-new-reports.ts"],
    label: "פרסומים חדשים — למ״ס ואגף הכלכלן הראשי",
    why: "Polls the publication pages and records anything new against data/seen_reports.json. Cheap, and it is what makes a new CBS release visible the day it appears instead of whenever someone happens to look.",
    host: "https://www.cbs.gov.il",
    timeoutMs: 10 * MINUTE,
  },
  {
    id: "cbs-extract",
    cmd: "npx",
    args: ["tsx", "scripts/run-refresh.ts"],
    label: "הורדה וחילוץ מפרסומי הלמ״ס והאוצר",
    why: "The step that turns a detected publication into NUMBERS. cbs-reports above only notices that something was published and says so; this one pulls the Chief Economist listing API, walks the CBS rolling publication window, downloads the PDFs, runs pdfplumber over them and writes provenance-tagged city facts. Without it the thirteen CBS and MoF sources are monitored and never read — which was the state until now, and is indistinguishable from them having nothing to say.",
    host: "https://www.gov.il",
    timeoutMs: 45 * MINUTE,
  },
  {
    id: "cbs-starts",
    cmd: "npx",
    args: ["tsx", "scripts/collect-cbs-starts.ts"],
    label: "התחלות בנייה לפי ערים — הודעות הלמ״ס",
    why: "The city table of the CBS releases 'התחלות וגמר בנייה' (לוח א, inside each release's b.docx — no attachment has it), for the city × year table on /national. Lists the releases through the CBS site's own SharePoint list API, downloads only releases it has not stored, keeps every release's numbers as published (the CBS revises starts upward; the page reads the newest vintage). Fails soft: an unreadable release is skipped and nothing stored is touched.",
    host: "https://www.cbs.gov.il",
    timeoutMs: 10 * MINUTE,
  },
  {
    id: "cbs-series",
    cmd: "npx",
    args: ["tsx", "scripts/collect-cbs-series.ts"],
    label: "סדרות ארציות — מדד מחירי הדירות, תשומות בנייה, עסקאות ומלאי (למ״ס)",
    why: "data/cbs_national_series.json from the CBS itself: the price-index API (housing prices, new dwellings, districts, residential construction input) and the latest release 'דירות בעסקאות נדל״ן' (dwellings sold new/second-hand, the trend since 2016, new dwellings still for sale by district and by large city). The file was edited by hand until 12/2026 and stood still from May. Writes only when a new month or release appeared; a thin collection writes nothing. See lib/cbsSeries.ts.",
    host: "https://api.cbs.gov.il",
    // the API's root does not answer; its catalog does, as JSON
    probe: { url: "https://api.cbs.gov.il/index/catalog/subject?id=45&format=json&lang=he", expectJson: true },
    timeoutMs: 10 * MINUTE,
  },
  {
    id: "national-completions",
    cmd: "python3",
    args: ["scripts/import_national_completions.py"],
    label: "גמרי בנייה ארציים (למ״ס)",
    why: "The national construction-completion series behind the supply pages. A separate importer because the source is a spreadsheet the CBS publishes, parsed in python.",
    host: "https://www.cbs.gov.il",
    timeoutMs: 15 * MINUTE,
  },
  {
    id: "urban-renewal",
    cmd: "npx",
    args: ["tsx", "lib/collect-urban-renewal.ts"],
    label: "מתחמי התחדשות עירונית (data.gov.il)",
    why: "The national declared-districts list from the Governmental Authority for Urban Renewal, via the open-data portal's CKAN API. Resource id is discovered at run time (uploads get replaced, ids rot), field names matched by pattern (Hebrew headers drift between revisions). Fails soft: unreachable portal or a suspiciously small fetch leaves the existing table untouched.",
    host: "https://data.gov.il",
    probe: {
      url: "https://data.gov.il/api/3/action/package_search?q=%D7%94%D7%AA%D7%97%D7%93%D7%A9%D7%95%D7%AA&rows=1",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 15 * MINUTE,
  },
  {
    id: "mapi-addresses",
    cmd: "npx",
    args: ["tsx", "scripts/import-mapi-addresses.ts"],
    label: "מאגר הכתובות הלאומי (מפ״י, data.gov.il) → מיקומי בניינים",
    why: "The bulk, free, surveyed source of building coordinates — the Survey of Israel's national address register on the open-data portal, ~half a million numbered addresses. One import geocodes most of the country at once into address_geocodes (keyed by normalised address, so every deal at an address is located by one row), which is what puts deals on the neighbourhood map as pins. Resource discovered at run time and every candidate printed; columns and CRS recognised from the file and refused when they disagree. Self-skips when the last import is younger than KARNAF_MAPI_FRESH_DAYS. The govmap residue pass (scripts/push-geocodes.sh, from a Mac) covers only what this file does not.",
    host: "https://data.gov.il",
    probe: {
      url: "https://data.gov.il/api/3/action/package_search?q=%D7%9B%D7%AA%D7%95%D7%91%D7%95%D7%AA&rows=1",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 40 * MINUTE,
  },
  {
    id: "import-updates",
    cmd: "npx",
    args: ["tsx", "lib/import-updates.ts"],
    label: "ייבוא עדכוני נתונים מקומיים",
    why: "Loads whatever landed in data/*.json into the database. Reads no network — it is the step that makes a file dropped by any other process actually take effect, and it is idempotent, so running it on a night when nothing arrived costs a few seconds.",
    host: null,
    timeoutMs: 10 * MINUTE,
  },
  {
    id: "import-yad2",
    cmd: "npx",
    args: ["tsx", "lib/import-yad2.ts"],
    label: "ייבוא נתוני יד2",
    why: "Imports data/yad2_scrape.json into yad2_market_data. The scrape itself needs a browser and is not automated here yet, so on most nights this is a no-op that simply refreshes nothing — which is the honest behaviour, rather than reporting success for data that did not arrive.",
    host: null,
    timeoutMs: 10 * MINUTE,
  },
  {
    id: "mekarkein-deals",
    cmd: "npx",
    args: ["tsx", "scripts/import-mekarkein-deals.ts", "--nightly"],
    label: "פנקס מיסוי מקרקעין (over.org.il) — עסקאות חדשות עם גוש-חלקה",
    why: "The tax authority's register as published by over.org.il: every deal since 1998 with its gush-helka-sub, reachable from this server (govmap and nadlan.gov.il are not). The first run loads the whole register (~0.7GB, once); after that only rows first seen since the last run, a few MB. Off until KARNAF_MEKARKEIN_ENABLED=1, so nothing is pulled before the publisher has been told. See lib/mekarkein.ts.",
    host: "https://www.over.org.il",
    probe: {
      url: "https://www.over.org.il/api/v1/datasets/fd06f5ae-8a4f-4120-b275-8a514ad23499",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 60 * MINUTE,
  },
  {
    id: "over-addresses",
    cmd: "npx",
    args: ["tsx", "scripts/import-over-addresses.ts"],
    label: "טבלת כתובות לפי חלקה (over.org.il)",
    why: "Every address in the country tied to its gush-helka, republished several times a day; imported weekly. It replaces the per-parcel lookups the register promotion was rationed to (2,000 a night, largest city first), and is the only address source for a new project's parcel that no deal has been reported on yet.",
    host: "https://www.over.org.il",
    timeoutMs: 15 * MINUTE,
  },
  {
    id: "govmap-mirror",
    cmd: "npx",
    args: ["tsx", "scripts/import-govmap-mirror.ts"],
    label: "מראת עסקאות govmap (over.org.il) — כתובות ושכונות",
    why: "govmap's deals layer as republished monthly by over.org.il (2.5M deals, each with gush-helka-sub, street, house, floor and neighbourhood). govmap itself is geo-blocked from the server; this restores what its address campaign used to donate, and gives the tax-register deals their street and neighbourhood by parcel. Runs only when a new version is out.",
    host: "https://www.over.org.il",
    timeoutMs: 40 * MINUTE,
  },
  {
    id: "mekarkein-match",
    cmd: "npx",
    args: ["tsx", "scripts/match-mekarkein.ts", "--nightly"],
    label: "התאמה לפנקס מיסוי מקרקעין → גוש-חלקה וכתובת לעסקאות ישנות",
    why: "Gives our deals the register's parcel (only when exactly one register row matches, and never over a parcel we already hold), then gives deals with a parcel and no street the address of the other deals in the same flat or parcel, when they all agree. A city whose matches contradict more than 2% of our existing parcels is not written. Reads no network; runs after mekarkein-deals.",
    host: null,
    timeoutMs: 30 * MINUTE,
  },
  {
    id: "mekarkein-promote",
    cmd: "npx",
    args: ["tsx", "scripts/promote-mekarkein.ts", "--nightly"],
    label: "עסקאות חדשות מפנקס מיסוי מקרקעין → לאתר, עם כתובת לפי חלקה",
    why: "Register rows that are whole apartments and that no deal of ours reports (±1 day, same amount exact or to the thousand) become deals of ours, source 'mekarkein' — the months our own collectors cannot reach from this server. Address from our deals in the same flat or parcel, else from the govmap mirror's agreed address per flat or parcel (parcel_addresses), else from the parcel→address table (over_parcel_addresses, collector over-addresses) — one unambiguous address only; per-parcel HTTP lookups only when that table is absent. Off until KARNAF_MEKARKEIN_PROMOTE=1 (on top of KARNAF_MEKARKEIN_ENABLED). Runs after mekarkein-match. See lib/mekarkeinPromote.ts.",
    host: "https://www.over.org.il",
    // The register's dataset API, as mekarkein-deals probes it — not the
    // archive's /api/nadlan endpoints: parcels are read from the tables now,
    // and /api/nadlan/stats answering 503 ("the archive is busy", 18.12.2026)
    // skipped the whole run and marked the site unhealthy for nothing.
    probe: {
      url: "https://www.over.org.il/api/v1/datasets/fd06f5ae-8a4f-4120-b275-8a514ad23499",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 45 * MINUTE,
  },
  {
    id: "city-maps",
    cmd: "npx",
    args: ["tsx", "scripts/collect-city-map.ts", "--all", "--budget-min", "45"],
    label: "מפות שכונות מ-OpenStreetMap → כל עיר עם נתוני שכונות",
    why: "The deploy collected the pilot city only, so 164 cities had deals, geocodes and no map to put them on (measured 6.9.2026). --all walks the cities with priced neighbourhoods, biggest first, and skips every city that already has shapes — so the first nights do the work and afterwards it is one cheap query, not one per night. It runs BEFORE osm-addresses, which uses the map's frame when there is one.",
    host: "https://overpass-api.de",
    probe: {
      url: "https://overpass-api.de/api/interpreter?data=%5Bout%3Ajson%5D%3Bnode(1)%3Bout%3B",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 50 * MINUTE,
  },
  {
    id: "city-streets",
    cmd: "npx",
    args: ["tsx", "scripts/collect-city-map.ts", "--streets", "--all", "--budget-min", "30"],
    label: "רחובות מקומיים מ-OpenStreetMap → לכל עיר עם מפה",
    why: "The city map's payload carries the arteries only; zoomed into a neighbourhood the reader needs the residential streets and their names (user feedback 7.9.2026). One Overpass query per mapped city, into the map's own frame, stored with a bounding box per street so the page fetches only the box on screen. Skips a city that already has them; a 30-minute nightly share finishes the country in a few nights and is then a no-op.",
    host: "https://overpass-api.de",
    probe: {
      url: "https://overpass-api.de/api/interpreter?data=%5Bout%3Ajson%5D%3Bnode(1)%3Bout%3B",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 40 * MINUTE,
  },
  {
    id: "osm-addresses",
    cmd: "npx",
    args: ["tsx", "scripts/import-osm-addresses.ts", "--budget-min", "45"],
    label: "מספרי בתים מ-OpenStreetMap → מיקומי בניינים",
    why: "The bulk free source of building coordinates that actually exists: the data.gov.il scan (3.9.2026) found no national address file, so OSM's addr:housenumber tags — one Overpass query per city, the map's own frame where a map exists — fill address_geocodes with source 'osm'. Ranked below govmap and any surveyed file, so a better answer always replaces it. Per-city freshness (KARNAF_OSM_FRESH_DAYS, 60) and a 45-minute budget keep a night's share polite; the whole country takes a few nights and then is a no-op.",
    host: "https://overpass-api.de",
    probe: {
      url: "https://overpass-api.de/api/interpreter?data=%5Bout%3Ajson%5D%3Bnode(1)%3Bout%3B",
      method: "GET",
      expectJson: true,
    },
    timeoutMs: 50 * MINUTE,
  },
  {
    id: "prefetch-deals",
    cmd: "npx",
    args: ["tsx", "lib/prefetch-deals.ts"],
    label: "חימום מטמון העסקאות",
    why: "Writes per-city deal JSON under data/deals_cache so the live UI never waits on govmap. Runs last: it caches what the collectors just brought in, so doing it first would cache the previous night's picture.",
    host: "https://www.govmap.gov.il/api",
    probe: {
      url: "https://www.govmap.gov.il/api/search-service/autocomplete",
      method: "POST",
      body: { searchText: "חיפה", language: "he", isAccurate: false, maxResults: 10 },
      expectJson: true,
    },
    timeoutMs: 60 * MINUTE,
  },
];

export const SOURCE_IDS = SOURCES.map((s) => s.id);

/**
 * One probe per distinct target. Sources that declare a real request get that
 * request; the rest fall back to their host, which only ever proves a server is
 * listening — see the warning on `probe`.
 */
export interface ProbeTarget {
  key: string;
  label: string;
  url: string;
  method: "GET" | "POST";
  body?: unknown;
  expectJson: boolean;
  /** Sources that depend on this target. */
  sources: string[];
}

export function probeTargets(sources: CollectorSource[] = SOURCES): ProbeTarget[] {
  const byKey = new Map<string, ProbeTarget>();
  for (const s of sources) {
    const p = s.probe;
    const url = p?.url ?? s.host;
    if (!url) continue;
    const key = url + (p?.method ?? "GET");
    const existing = byKey.get(key);
    if (existing) { existing.sources.push(s.id); continue; }
    byKey.set(key, {
      key,
      label: p ? `${new URL(url).host}${new URL(url).pathname}` : new URL(url).host,
      url,
      method: p?.method ?? "GET",
      body: p?.body,
      expectJson: p?.expectJson ?? false,
      sources: [s.id],
    });
  }
  return [...byKey.values()];
}

/** The probe key a source depends on, or null when it needs no network. */
export function probeKeyFor(s: CollectorSource): string | null {
  const url = s.probe?.url ?? s.host;
  if (!url) return null;
  return url + (s.probe?.method ?? "GET");
}

/**
 * Select sources by id, preserving the declared order.
 * Throws on an unknown id rather than silently collecting nothing.
 */
export function selectSources(only?: string[], skip?: string[]): CollectorSource[] {
  const known = new Set(SOURCE_IDS);
  for (const id of [...(only ?? []), ...(skip ?? [])]) {
    if (!known.has(id)) throw new Error(`unknown source "${id}". known: ${SOURCE_IDS.join(", ")}`);
  }
  return SOURCES.filter(
    (s) => (!only?.length || only.includes(s.id)) && !(skip ?? []).includes(s.id)
  );
}
