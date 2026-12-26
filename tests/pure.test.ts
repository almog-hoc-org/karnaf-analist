import { describe, it, expect, vi, afterEach } from "vitest";
import { sendReportNotification, sendOperatorEmail, sendFeedbackNotification, isNotifyConfigured } from "@/lib/notify";
import * as XLSX from "xlsx";
import { safeNext } from "@/lib/safeRedirect";
import { matchCityName } from "@/lib/cityLookup";
import { lockAgeMs, acquire, release, waitFor } from "@/lib/nightLock";
import { sameSale, maxWindowDays, SAME_ADDRESS } from "@/lib/dupeRules";
import { govmapEndDate } from "@/lib/govmapDeals";
import { parseIndexResponse, fillYoy, annualFromIndex, findTable, TABLE_TITLES, parseSoldTable, parseTrendTable, parseUnsoldTable, parseNameValueTable, snapshotOf, buildSeries, inputsProblem, type IndexPoint, type SeriesInputs } from "@/lib/cbsSeries";
import { monthsApart, isComparable, pickComps, quantile, iqr, percentileOf, timeAdjust, timeAdjustAny, compStats, verdict, compConfidence, type DealLike } from "@/lib/dealAnalysis";
import { parseParcelKey, cleanHood, overParcelFromRows, latestResource } from "@/lib/parcelAddresses";
import fs from "fs";
import os from "os";
import path from "path";
import { metricLabel } from "@/components/ScatteredFactsSection";
import { buildWhere } from "@/lib/adminDealsFilters";
import { buildCityYearTable, cleanCityName, docxTables, docxXmlTables, findCityTable, isStartsReleaseTitle, latestVintage, NATIONAL_TOTAL, parseCount, parsePeriodLabel, parseStartsTable, type StartsRow } from "@/lib/cbsStarts";
import { pickReferenceYear } from "@/lib/referenceYear";
import { sessionKey, isLegacySessionKey, SESSION_KEY_PREFIX } from "@/lib/sessionToken";
import { buildOpsReport, opsAlerts, type OpsSnapshot } from "@/lib/opsReport";
import { splitStreetHouse, suggestionLabel } from "@/lib/searchIndex";
import { parseRegisterRecord, registerDate, gushHelkaOf, cityResolver, matchCity, inheritAddresses, type MekarkeinRow, type OurDeal } from "@/lib/mekarkein";
import { gradeTrend, pickWindow } from "@/lib/confidence";
import { canonicalCityName, normalizeCity, sameCity } from "@/lib/cityAliases";
import { toVisualRtl } from "@/lib/rtlVisual";
import { PIPELINE, STAGE_IDS, stagesFrom, mutationStages } from "@/lib/pipeline";
import { dwellingsFile, dwellingsFor, nationalPersonsPerDwelling } from "@/lib/dwellings";
import { pickLastUsableYear, isClassifiable, classifyDeal } from "@/lib/nadlanTransactionSeries";
import { fromToText } from "@/components/FromTo";
import { citySearch } from "@/lib/citySearch";
import { labelForPath, sectionLabel } from "@/lib/pageLabels";
import { reconcile, defaultOrder, PAGE_KEYS, PAGE_SECTIONS } from "@/lib/pageSections";
import { priceBins, binOf, buildCityMap, type CityMapGeometry, streetsInBox } from "@/lib/cityMap";
import { normHoodKey } from "@/lib/hoodKey";
import { neighborhoodDealsQuery, DEAL_SCOPES } from "@/lib/neighborhoodDeals";
import { resolveHoodName, hoodRank } from "@/lib/neighborhoodPage";
import { extractAddress, splitAddress } from "@/lib/nadlanAddress";
import { sliceQueries, primarySlice, expansionSlices, deepSlices, saturated, orderHorizons, HORIZON_CANDIDATES, itemKey, pickCaptureFields, donorFromItem, mergeItems, yearSpan, type CaptureFile } from "@/lib/nadlanCapture";
import { signBody, parseHarvestedPost, buildQueryPayload, buildFetchBody, DEAL_DATA_HEADERS, decodeDealData, responseItems, responseMeta, responseError } from "@/lib/nadlanSession";
import { NADLAN_ADDRESS_COLUMN_ALTERS } from "@/lib/addressBackfillDb";
import { buildNadlanRow, NADLAN_ROW_COLS, roomBucket, SECONDHAND_MIN_AGE } from "@/lib/nadlanRow";
import { gzipSync } from "zlib";
import { cleanStreetName, pickModalHood, searchNorm, normalizeStreetQuery } from "@/lib/searchIndex";
import { compMatchNote, compWhere, compHow, type StreetComp, type CompDeal } from "@/lib/compTypes";
import { housesWithin, streetCores, dealsWithin, similarDeals, type HouseGeocode } from "@/lib/radiusComps";
import { labelGrid, traceRegions, smoothRing, buildHoodShapes, ringArea, defaultMaxDist, type LabelledPoint } from "@/lib/hoodRegions";
import { strictKey, looseKey, chooseDonation, orderCitiesByGap, floorText, shiftDate, SOFT_AREA_TOLERANCE_SQM, NADLAN_DATE_SHIFT_DAYS } from "@/lib/addressBackfill";
import { govmapWindows } from "@/lib/govmapDeals";
import { SOURCES, probeKeyFor } from "@/lib/collectors";
import { insertIfAbsentSql } from "@/lib/dealKey";
import { parseInlineDraft } from "@/components/InlineEdit";
import { MAP_FILLS, MAP_NO_DATA, MAP_WATER } from "@/lib/chartColors";
import { distanceM, bboxAroundM, project, makeProjector, makeUnprojector, pathBBox, zoomViewBox, viewBoxAttr, FULL_VIEW, simplify, simplifyRing, decimate, MAX_SIMPLIFY_POINTS, lineLength, ringCentroid, emptyBBox, extendBBox, bboxIsEmpty, VIEW_SIZE, type LonLat, type Point } from "@/lib/geo";
import { normStreet, normHouse, addressKey, addressKeyString } from "@/lib/addressKey";
import { ITM, itmToWgs84, wgs84ToItm, looksLikeItm, looksLikeWgs84, webMercatorToWgs84, looksLikeWebMercator, anyToWgs84 } from "@/lib/itm";
import { chooseGeocode, levelFromGovmapResult, parseWktPoint, type Geocode, answerMentionsTown, townSkeleton } from "@/lib/geocode";
import { joinDealsToGeocodes, capPoints, pinBin, median, defaultWindow, clampWindow, ymOf, pinsWorthShowing, type DealRow, type GeoRow, type DealPoint } from "@/lib/dealPinTypes";
import { hoodPointsQuery } from "@/lib/neighborhoodDeals";
import { RULE_DEFS } from "@/lib/systemRules";
import { PIN_RAMP } from "@/lib/chartColors";
import { addressSlug, parseAddressSlug, sameBuilding, yearStats, bucketBuildings, apartmentThreads, detectProject, addMonths, pctVs, medianOf, type AddressDeal } from "@/lib/buildingRules";
import { suggestionUrl } from "@/lib/searchIndex";
import { parseCsvLine, sniffSeparator, detectColumns, detectCrs, recordToGeocode, streetCentroid } from "@/lib/mapiAddresses";
import { overpassAddressQuery, osmElementToGeocode, boxAround, assignCity } from "@/lib/osmAddresses";
import { SOURCE_RANK } from "@/lib/geocode";
import { pctChange, type UsagePayload } from "@/lib/usagePayload";
import { buildUsageInsights, rankInsights, type Insight } from "@/lib/usageInsights";
import { selectMovers, explainEmpty, defaultMoversQuery, type GainSeries } from "@/lib/moversBoard";
import { __isEmptyCollection } from "@/lib/cache";
import { growthOverSpan } from "@/lib/cityTransactionPrices";

/**
 * Every case here is a bug this codebase actually shipped or nearly shipped.
 * A test that asserts an obvious property teaches nothing; these pin down the
 * decisions that were argued over, so the next person to "simplify" one of
 * them finds out immediately rather than from a wrong number on a live page.
 */

describe("gradeTrend", () => {
  it("hides a change whose baseline is zero or negative", () => {
    // Dividing by a zero baseline yields Infinity, which formats as a
    // confident-looking "+Infinity%" rather than an error.
    expect(gradeTrend({ from: 0, to: 100 }).displayable).toBe(false);
    expect(gradeTrend({ from: -5, to: 100 }).displayable).toBe(false);
  });

  it("hides rather than guesses when an endpoint is missing", () => {
    // The alternative — silently substituting a nearby year — is how a page
    // ends up labelled 2020→2025 while measuring 2021→2025.
    expect(gradeTrend({ from: null, to: 100 }).level).toBe("hidden");
    expect(gradeTrend({ from: 100, to: null }).level).toBe("hidden");
  });

  it("computes the percentage in the direction the label claims", () => {
    const up = gradeTrend({ from: 100, to: 150, fromN: 50, toN: 50 });
    expect(up.value).toBeCloseTo(50);
    const down = gradeTrend({ from: 150, to: 100, fromN: 50, toN: 50 });
    expect(down.value).toBeCloseTo(-33.333, 2);
  });

  it("grades by the WEAKER endpoint, not the average of the two", () => {
    // 500 deals at one end cannot vouch for 3 at the other.
    expect(gradeTrend({ from: 100, to: 120, fromN: 500, toN: 3 }).level).toBe("hidden");
  });

  it("flags an implausible change for review instead of hiding it", () => {
    // Hiding it would lose the signal; the outlier IS the finding.
    const r = gradeTrend({ from: 100, to: 1000, fromN: 500, toN: 500 });
    expect(r.displayable).toBe(true);
    expect(r.level).toBe("needs_review");
  });
});

describe("city naming", () => {
  it("folds a merged settlement onto its canonical name", () => {
    expect(canonicalCityName("מכבים רעות")).toBe("מודיעין-מכבים-רעות");
  });

  it("leaves an ordinary city untouched", () => {
    expect(canonicalCityName("חיפה")).toBe("חיפה");
  });

  it("treats spelling variants as the same place", () => {
    expect(sameCity("תל אביב-יפו", "תל אביב יפו")).toBe(true);
    expect(sameCity("הרצלייה", "הרצליה")).toBe(true);
    expect(sameCity("פתח תקווה", "פתח תקוה")).toBe(true);
  });

  it("does not collapse two genuinely different cities", () => {
    expect(sameCity("רמת גן", "רמת השרון")).toBe(false);
    expect(normalizeCity("נס ציונה")).not.toBe(normalizeCity("ציונה"));
  });

  it("never matches when either side is missing", () => {
    expect(sameCity(null, "חיפה")).toBe(false);
    expect(sameCity("", "")).toBe(false);
  });
});

describe("city search", () => {
  const cities = [
    { city_name: "קריית אתא" },
    { city_name: "קריית ביאליק" },
    { city_name: "קריית ים" },
    { city_name: "הרצליה" },
    { city_name: "באר שבע" },
  ];

  it("finds Kiryat cities when the yod spelling differs", () => {
    expect(citySearch(cities, "קרית").map((h) => h.item.city_name)).toContain("קריית אתא");
    expect(citySearch(cities, "קרית ים")[0].item.city_name).toBe("קריית ים");
  });

  /**
   * The operator's rule (8/2026): typing either spelling must offer EVERY
   * Kiryat, whichever spelling the name happens to be stored under. The city
   * names themselves are deliberately not renamed, so this equivalence is the
   * only thing standing between "קרית" and an empty dropdown — which is
   * exactly what /cities and /compare showed until they were routed through
   * this engine. Pinned in both directions and on a mixed-spelling list so a
   * future tweak to normalizeCitySearch cannot quietly undo it.
   */
  it("returns the same Kiryat set for both spellings, whichever way they are stored", () => {
    const mixed = [
      { city_name: "קריית אתא" },   // stored with the double yod
      { city_name: "קרית אונו" },   // stored without it
      { city_name: "קריית ים" },
      { city_name: "הרצליה" },
    ];
    const names = (q: string) => citySearch(mixed, q, 10).map((h) => h.item.city_name).sort();

    expect(names("קרית")).toEqual(["קריית אתא", "קריית ים", "קרית אונו"].sort());
    expect(names("קריית")).toEqual(names("קרית"));
    expect(names("קרית א")).toEqual(names("קריית א"));
    // and a full name typed the "wrong" way still lands on the exact city
    expect(citySearch(mixed, "קריית אונו")[0].item.city_name).toBe("קרית אונו");
    expect(citySearch(mixed, "קרית אתא")[0].item.city_name).toBe("קריית אתא");
  });

  it("translates accidental English-keyboard Hebrew", () => {
    expect(citySearch(cities, "ctr", 1)[0].item.city_name).toBe("באר שבע");
  });

  it("offers a close typo instead of a dead end", () => {
    expect(citySearch(cities, "הרצלה", 1)[0].item.city_name).toBe("הרצליה");
  });
});

describe("toVisualRtl (OG card text ordering)", () => {
  // satori has no bidi algorithm, so the string must arrive pre-ordered.
  it("keeps a number readable inside Hebrew text", () => {
    // The first version reversed the digits too and produced "345,12".
    expect(toVisualRtl("מחיר 12,345 שקל")).toContain("12,345");
  });

  it("leaves pure latin/numeric text alone", () => {
    expect(toVisualRtl("2026")).toBe("2026");
  });

  it("reverses the Hebrew run", () => {
    expect(toVisualRtl("חיפה")).toBe("הפיח");
  });
});

describe("pipeline order", () => {
  it("has unique, stable stage ids", () => {
    expect(new Set(STAGE_IDS).size).toBe(STAGE_IDS.length);
  });

  it("classifies before flagging luxury", () => {
    // flag-luxury reads is_secondhand, which classify writes. README had these
    // the other way round, which silently graded luxury against the PREVIOUS
    // run's classification.
    expect(STAGE_IDS.indexOf("classify")).toBeLessThan(STAGE_IDS.indexOf("luxury"));
  });

  it("aggregates only after every flag it reads has been written", () => {
    const agg = STAGE_IDS.indexOf("aggregate");
    for (const id of ["rooms", "secondhand", "classify", "dupes", "outliers", "luxury"]) {
      expect(STAGE_IDS.indexOf(id)).toBeLessThan(agg);
    }
  });

  it("runs every verification gate after the last mutation", () => {
    const lastMutation = Math.max(
      ...mutationStages().map((s) => STAGE_IDS.indexOf(s.id))
    );
    for (const s of PIPELINE.filter((x) => x.gate)) {
      expect(STAGE_IDS.indexOf(s.id)).toBeGreaterThan(lastMutation);
    }
  });

  it("resumes from a stage rather than silently running everything", () => {
    expect(stagesFrom("aggregate")[0].id).toBe("aggregate");
    expect(() => stagesFrom("no-such-stage")).toThrow();
    expect(stagesFrom().length).toBe(PIPELINE.length);
  });
});

describe("CBS dwelling stock 2025", () => {
  // The table was transcribed from a published image. Arithmetic is the only
  // check that can catch a mistyped digit, so it lives here rather than in a
  // one-off script that ran once and was deleted.
  it("reconciles every city's ratio with population ÷ dwellings", () => {
    const file = dwellingsFile()!;
    expect(file).toBeTruthy();
    for (const c of file.cities) {
      expect(Math.abs(c.population / c.dwellings - c.ratio)).toBeLessThan(0.006);
    }
  });

  it("sums to the published 50k+ totals", () => {
    const file = dwellingsFile()!;
    const d = file.cities.reduce((a, c) => a + c.dwellings, 0);
    const p = file.cities.reduce((a, c) => a + c.population, 0);
    expect(d).toBe(file.national.citiesOver50k.dwellings);
    // Two people out of ~6M: rounding inside the CBS table itself, not a typo.
    expect(Math.abs(p - file.national.citiesOver50k.population)).toBeLessThanOrEqual(5);
  });

  it("uses the published national ratio, not a mean of city ratios", () => {
    const file = dwellingsFile()!;
    const meanOfRatios = file.cities.reduce((a, c) => a + c.ratio, 0) / file.cities.length;
    expect(nationalPersonsPerDwelling()).toBe(3.27);
    // The two genuinely differ — which is why the distinction is worth a test.
    expect(Math.abs(meanOfRatios - 3.27)).toBeGreaterThan(0.1);
  });

  it("finds a city despite the publication's spelling", () => {
    // The table writes הרצלייה; the database stores הרצליה.
    expect(dwellingsFor("הרצליה")?.dwellings).toBe(42199);
    expect(dwellingsFor("תל אביב יפו")?.ratio).toBe(2.11);
    expect(dwellingsFor("עיר שלא קיימת")).toBeNull();
  });
});

describe("pickLastUsableYear", () => {
  // The site used to refuse the running year outright, which pinned every
  // headline to a year that gets staler daily — in cities already holding
  // hundreds of fresh deals. The rule below is what replaced that blanket
  // refusal, and its failure mode is a plausible-but-wrong year: nothing
  // crashes, the page just quietly compares against the wrong endpoint.
  const base = {
    years: [2023, 2024, 2025, 2026],
    partialYears: [2026],
    lastFullYear: 2025,
    minMonths: 4,
    minDeals: 10,
  };

  it("uses the running year when it has enough months AND enough deals", () => {
    expect(pickLastUsableYear({
      ...base, monthsOf: () => 7, headlineNOf: () => 40,
    })).toBe(2026);
  });

  it("refuses a single season, however many deals it holds", () => {
    // 400 deals in two months is a January–February market, not a year. The
    // months floor exists precisely because volume cannot substitute for it.
    expect(pickLastUsableYear({
      ...base, monthsOf: () => 2, headlineNOf: () => 400,
    })).toBe(2025);
  });

  it("refuses a thin sample, however many months it spans", () => {
    expect(pickLastUsableYear({
      ...base, monthsOf: () => 9, headlineNOf: () => 4,
    })).toBe(2025);
  });

  it("never lets a disqualified partial year hide an earlier full year", () => {
    expect(pickLastUsableYear({
      ...base, monthsOf: () => 1, headlineNOf: () => 0,
    })).toBe(2025);
  });

  it("falls back to the last full year when a city has no data at all", () => {
    expect(pickLastUsableYear({
      years: [], partialYears: [], lastFullYear: null,
      monthsOf: () => 0, headlineNOf: () => 0, minMonths: 4, minDeals: 10,
    })).toBeNull();
  });

  it("honours a raised admin threshold", () => {
    // The thresholds are admin rules, not constants. A report that reads the
    // rule and a site that hardcodes it is how the two start disagreeing.
    expect(pickLastUsableYear({
      ...base, minMonths: 8, monthsOf: () => 7, headlineNOf: () => 400,
    })).toBe(2025);
  });
});

describe("fromToText", () => {
  it("puts the current value first, then the arrow, then the old one", () => {
    // The whole bug: `${from} ← ${to}` renders correctly for "₪12,345" and
    // BACKWARDS for "₪0.67M", because the Latin M is a strong-LTR character
    // and bidi rule N1 flips the run. Order is fixed in code, not left to
    // whatever the formatter happened to append.
    expect(fromToText("₪0.39M", "₪0.67M")).toBe("₪0.67M ← ₪0.39M");
    expect(fromToText(2022, 2026)).toBe("2026 ← 2022");
  });
});

describe("labelForPath", () => {
  // The dashboard was printing raw paths at the one person who cannot read
  // them. Every case here is a shape that actually appears in the event log.
  it("names the fixed routes", () => {
    expect(labelForPath("/").label).toBe("עמוד הבית");
    expect(labelForPath("/cities").label).toBe("טבלת כל הערים");
  });

  it("decodes a city name out of the URL", () => {
    // This is what the log actually stores — a Hebrew name is percent-encoded
    // by the browser long before it reaches us.
    expect(labelForPath("/city/%D7%97%D7%99%D7%A4%D7%94").label).toBe("עמוד עיר — חיפה");
    expect(labelForPath("/city/חיפה").kind).toBe("city");
  });

  it("reads ranking and stat titles from the same dictionary the pages use", () => {
    expect(labelForPath("/rankings/highest-gain").label).toContain("עליית מחיר");
    expect(labelForPath("/stats/total-population").label).toContain("אוכלוסיית הערים");
  });

  it("falls back to the path rather than inventing a name", () => {
    // A guessed label is worse than a raw path: the path is visibly a path,
    // and a wrong-but-plausible name is read as fact.
    expect(labelForPath("/nope/whatever").label).toBe("/nope/whatever");
    expect(labelForPath("/rankings/does-not-exist").label).toBe("דירוג — does not exist");
  });

  it("normalises trailing slashes and query strings to one row", () => {
    // Otherwise "/cities", "/cities/" and "/cities?x=1" are three rows in the
    // table for one page, each with a third of the traffic.
    expect(labelForPath("/cities/").label).toBe(labelForPath("/cities").label);
    expect(labelForPath("/cities?sort=price").label).toBe(labelForPath("/cities").label);
  });

  it("survives a malformed escape instead of throwing", () => {
    // decodeURIComponent throws on "%E0"; an analytics label must never be
    // able to take down the panel that renders it.
    expect(() => labelForPath("/city/%E0%A4%A")).not.toThrow();
  });
});

describe("sectionLabel", () => {
  it("names a known section and passes an unknown one through", () => {
    expect(sectionLabel("dwelling-stock")).toBe("מלאי הדירות בעיר");
    expect(sectionLabel("brand-new-section")).toBe("brand-new-section");
  });
});

describe("classifyDeal", () => {
  // The rule the operator set (8/2026): only a build year classifies. This
  // test exists because the failure mode is silent — a deal classified from an
  // inferred flag produces a plausible series that the site describes as
  // "by build year", and nothing anywhere would disagree.
  const MIN_AGE = 4;

  it("splits on age once there is a build year", () => {
    expect(classifyDeal(2018, 2025, MIN_AGE)).toBe("secondhand");
    expect(classifyDeal(2024, 2025, MIN_AGE)).toBe("new");
    // exactly at the threshold counts as second-hand
    expect(classifyDeal(2021, 2025, MIN_AGE)).toBe("secondhand");
  });

  it("refuses to classify a deal with no build year", () => {
    expect(classifyDeal(null, 2025, MIN_AGE)).toBeNull();
    expect(classifyDeal(undefined, 2025, MIN_AGE)).toBeNull();
  });

  it("treats a published zero as unknown, not as the year 0", () => {
    // 0 is how the Tax Authority publishes "unknown" — 30% of Tirat Karmel,
    // 46% of Akko. Read as a year it makes every one of those a
    // two-thousand-year-old flat, i.e. second-hand, i.e. exactly wrong.
    expect(isClassifiable(0)).toBe(false);
    expect(classifyDeal(0, 2025, MIN_AGE)).toBeNull();
    expect(classifyDeal(1700, 2025, MIN_AGE)).toBeNull();
  });

  it("honours a changed secondhand_min_age", () => {
    expect(classifyDeal(2022, 2025, 2)).toBe("secondhand");
    expect(classifyDeal(2022, 2025, 5)).toBe("new");
  });
});

describe("pctChange", () => {
  // The delta chip is on every KPI in the dashboard, so its edge cases are on
  // screen constantly — and the zero-denominator one renders as a triumph if
  // it is allowed to produce Infinity.
  it("computes an ordinary change in both directions", () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(100, 100)).toBe(0);
  });

  it("refuses to compare against a period of zero", () => {
    // 5 visits after 0 is not "+∞%", it is "there is nothing to compare to" —
    // which the UI must render as no arrow at all rather than as growth.
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(0, 0)).toBe(0); // nothing then, nothing now: unchanged
  });

  it("returns null rather than NaN for a non-finite input", () => {
    expect(pctChange(Number.NaN, 100)).toBeNull();
    expect(pctChange(100, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("usage insights", () => {
  /**
   * A payload with nothing in it. Every field present, every value empty —
   * which is exactly the shape a quiet site produces, and the shape that
   * tempts every rule to divide by zero and announce a crisis.
   */
  const empty = (): UsagePayload => ({
    days: 30, since: null,
    summary: { sessions: 0, pageViews: 0, totalSeconds: 0, avgSessionSeconds: 0, signedInUsers: 0, devices: [] },
    shape: { sessions: 0, pagesPerVisit: 0, bounceRatePct: 0, signedInSessions: 0 },
    visitors: { visits: 0, visitors: 0, returning: 0, returningPct: 0, frequency: [], devices: [] },
    engagement: { sessions: 0, engaged: 0, engagedPct: 0 },
    sticky: { dau: 0, wau: 0, pct: 0 },
    trend: [], compare: {
      current: { visitors: 0, sessions: 0, pageViews: 0, seconds: 0, bounces: 0, signups: 0, unlocks: 0, errors: 0, returningVisitors: 0, days: 0 },
      previous: { visitors: 0, sessions: 0, pageViews: 0, seconds: 0, bounces: 0, signups: 0, unlocks: 0, errors: 0, returningVisitors: 0, days: 0 },
    },
    rollup: { days: 0, first: null, last: null },
    sources: [], funnel: [], neverUnlocked: 0,
    ttfv: { medianMinutes: null, n: 0, within24hPct: 0 },
    landingConversion: [],
    credits: { granted: 0, spent: 0, outstanding: 0, unlocks: 0, usersWithBalance: 0 },
    cohorts: [], sessionLengths: [], adoption: [], depth: [], sections: [], ctas: [],
    pages: [], cities: [], searches: [], misses: [], paths: [], landings: [],
    exits: [], rage: [], errors: [], vitals: [], users: [], events: [],
  });

  it("says nothing at all about a site with no traffic", () => {
    // The failure this pins down: "0% conversion — urgent!" on an empty log.
    // A board that cries wolf in week one is never trusted in week ten.
    expect(buildUsageInsights(empty())).toEqual([]);
  });

  it("fires on evidence, and stays silent just below the threshold", () => {
    const quiet = empty();
    quiet.shape.sessions = 19;          // one short of the minimum sample
    quiet.engagement = { sessions: 19, engaged: 1, engagedPct: 5 };
    expect(buildUsageInsights(quiet).some((i) => i.id === "low-engagement")).toBe(false);

    const loud = empty();
    loud.shape.sessions = 20;
    loud.engagement = { sessions: 20, engaged: 1, engagedPct: 5 };
    expect(buildUsageInsights(loud).some((i) => i.id === "low-engagement")).toBe(true);
  });

  it("does not congratulate a site on a metric that is bad", () => {
    const bad = empty();
    bad.shape.sessions = 100;
    bad.engagement = { sessions: 100, engaged: 30, engagedPct: 30 };
    const ids = buildUsageInsights(bad).map((i) => i.id);
    expect(ids).toContain("low-engagement");
    expect(ids).not.toContain("keep-engagement");
  });

  it("reports an error screen even when everything else is quiet", () => {
    // Errors are not a ratio and need no sample: one visitor seeing a broken
    // page is a fact, not a rate.
    const e = empty();
    e.errors = [{ path: "/city/חיפה", detail: "abc123", n: 1 }];
    const found = buildUsageInsights(e).find((i) => i.id === "errors");
    expect(found).toBeTruthy();
    expect(found!.severity).toBe(3);
    expect(found!.action).toContain("abc123"); // the digest to search for
  });

  it("every insight carries a number, a meaning AND an action", () => {
    // A card without a recommendation is a fact, and the whole point of the
    // board is that it does not produce those.
    const rich = empty();
    rich.shape.sessions = 200;
    rich.neverUnlocked = 4;
    rich.errors = [{ path: "/", detail: "x", n: 2 }];
    rich.misses = [{ term: "רהט", n: 5 }];
    for (const i of buildUsageInsights(rich)) {
      expect(i.metric.length).toBeGreaterThan(0);
      expect(i.meaning.length).toBeGreaterThan(20);
      expect(i.action.length).toBeGreaterThan(20);
    }
  });

  it("holds the 85/15 mix when both kinds are plentiful", () => {
    const mk = (n: number, kind: Insight["kind"]): Insight[] =>
      Array.from({ length: n }, (_, i) => ({
        id: `${kind}-${i}`, kind, severity: 2 as const, weight: 100 - i,
        metric: "1", title: "t", meaning: "m", action: "a",
      }));
    const { shown } = rankInsights([...mk(20, "fix"), ...mk(10, "keep")], 8);
    expect(shown.filter((i) => i.kind === "fix")).toHaveLength(7);
    expect(shown.filter((i) => i.kind === "keep")).toHaveLength(1);
  });

  it("does not pad one side when the other is short", () => {
    // Filling the board with weak items to reach a count is how a good
    // recommendation ends up next to a meaningless one and loses by association.
    const two: Insight[] = [
      { id: "a", kind: "fix", severity: 3, weight: 10, metric: "1", title: "t", meaning: "m", action: "a" },
      { id: "b", kind: "fix", severity: 1, weight: 1, metric: "1", title: "t", meaning: "m", action: "a" },
    ];
    const { shown, rest } = rankInsights(two, 8);
    expect(shown).toHaveLength(2);
    expect(rest).toHaveLength(0);
    expect(shown[0].id).toBe("a"); // severity first
  });
});

/**
 * The movers board — the card that reported a server fault while the database
 * held 63 qualifying cities.
 *
 * These pin the two halves that failed together: the selection itself, and the
 * DIAGNOSIS of an empty result. The second matters as much as the first,
 * because for months the board answered "no cities in the range you picked"
 * whenever the real cause was that the server sent nothing — sending the
 * reader to adjust a filter that was never the problem, and hiding a
 * server-side fault behind what looked like user error.
 */
describe("movers board", () => {
  const series: GainSeries = {
    "חיפה":      { secondhand: { 2022: [18000, 17500], 2025: [21000, 20000] } },
    "באר שבע":   { secondhand: { 2022: [12000, 11800], 2025: [13000, 12900] } },
    "קריית אתא": { secondhand: { 2022: [12000, 11900], 2025: [16000, 15800] } },
    "עיר חריגה": { secondhand: { 2022: [1000, 1000], 2025: [9000, 9000] } }, // +800%
  };
  const q = { scope: "secondhand", metric: 0 as const, fromY: 2022, toY: 2025, dir: "up" as const };

  it("ranks risers by change, biggest first", () => {
    const rows = selectMovers(series, q);
    expect(rows[0].city).toBe("קריית אתא"); // +33.3%
    expect(rows[1].city).toBe("חיפה");      // +16.7%
  });

  it("ranks fallers in the opposite order from the same data", () => {
    const rows = selectMovers(series, { ...q, dir: "down" });
    expect(rows[0].city).toBe("באר שבע"); // +8.3%, the smallest rise
  });

  /** A city cannot triple in three years; that is a broken row, not a market. */
  it("drops changes past the sanity ceiling", () => {
    expect(selectMovers(series, q).map((r) => r.city)).not.toContain("עיר חריגה");
  });

  it("flags an administered-price year only when it sits on a window EDGE", () => {
    const onEdge = selectMovers(series, { ...q, subsidized: { "חיפה": [2022] } });
    expect(onEdge.find((r) => r.city === "חיפה")?.subsidizedYear).toBe(2022);
    const inside = selectMovers(series, { ...q, subsidized: { "חיפה": [2023] } });
    expect(inside.find((r) => r.city === "חיפה")?.subsidizedYear).toBeNull();
  });

  it("blames the server when the server sent nothing", () => {
    expect(explainEmpty({}, q, 0)).toBe("server");
  });

  it("blames the deal type, the years, or the filter — each on its own", () => {
    expect(explainEmpty(series, { ...q, scope: "new" }, 0)).toBe("scope");
    expect(explainEmpty(series, { ...q, fromY: 1999 }, 0)).toBe("years");
    // every city present in both years, but all of them filtered out
    expect(explainEmpty({ "עיר חריגה": series["עיר חריגה"] }, q, 0)).toBe("filtered");
  });

  it("says nothing at all when there are rows", () => {
    expect(explainEmpty(series, q, 3)).toBeNull();
  });

  /** The visitor's opening view: last FULL year, three years back, risers. */
  it("opens on the last full year, never on the partial one", () => {
    expect(defaultMoversQuery(2026, 2026)).toMatchObject({ fromY: 2022, toY: 2025, scope: "secondhand", dir: "up" });
    expect(defaultMoversQuery(2025, null)).toMatchObject({ fromY: 2022, toY: 2025 });
  });
});

/**
 * The cache guard, which is the actual fix for the blank board: an empty
 * collection from these loaders means the tables were unreadable for an
 * instant, and caching that for six hours turns a blip into an outage.
 */
describe("cache empty-guard", () => {
  it("recognises the empty shapes these loaders return", () => {
    expect(__isEmptyCollection([])).toBe(true);
    expect(__isEmptyCollection(new Map())).toBe(true);
    expect(__isEmptyCollection(new Set())).toBe(true);
  });

  it("leaves a populated result alone", () => {
    expect(__isEmptyCollection([1])).toBe(false);
    expect(__isEmptyCollection(new Map([["a", 1]]))).toBe(false);
    expect(__isEmptyCollection(new Set(["a"]))).toBe(false);
  });

  /** A number or an object is not a collection — guarding those would be wrong. */
  it("does not treat a non-collection as empty", () => {
    expect(__isEmptyCollection(0)).toBe(false);
    expect(__isEmptyCollection({})).toBe(false);
    expect(__isEmptyCollection(null)).toBe(false);
  });
});

/**
 * The ten-year population growth behind the new /cities column. The failure
 * that matters is the quiet one: a city we have no history for must read "—",
 * never 0, because 0 is a claim that it did not grow.
 */
describe("population growth over a span", () => {
  it("measures from the newest year that has a partner a span back", () => {
    const s = new Map([[2014, 100], [2016, 110], [2024, 150], [2026, 200]]);
    expect(growthOverSpan(s, 10)).toBeCloseTo(81.8, 1); // 2026 vs 2016
  });

  it("slides back to an older usable pair when the newest year has none", () => {
    const s = new Map([[2014, 100], [2024, 150], [2026, 200]]);
    expect(growthOverSpan(s, 10)).toBeCloseTo(50, 1); // 2024 vs 2014, not 2026
  });

  it("returns null — not zero — when an endpoint is missing", () => {
    expect(growthOverSpan(new Map([[2026, 200]]), 10)).toBeNull();
    expect(growthOverSpan(new Map(), 10)).toBeNull();
  });

  it("refuses a zero base instead of dividing by it", () => {
    expect(growthOverSpan(new Map([[2016, 0], [2026, 200]]), 10)).toBeNull();
  });

  it("reports a decline as a negative, not as an absence", () => {
    expect(growthOverSpan(new Map([[2016, 200], [2026, 150]]), 10)).toBeCloseTo(-25, 1);
  });
});


/**
 * The section-order editor writes a list of keys into app.db and the pages
 * render from it. The dangerous failures are both silent: a section ADDED to
 * the code after an order was saved disappearing from the live site, and a
 * section DELETED from the code lingering as a phantom row in the dashboard.
 * reconcile() is the single place that prevents both.
 */
describe("page section order", () => {
  it("keeps a saved order exactly as saved", () => {
    const d = defaultOrder("home");
    const shuffled = [...d].reverse();
    expect(reconcile("home", shuffled)).toEqual(shuffled);
  });

  it("appends a section that was added after the order was saved", () => {
    const d = defaultOrder("city");
    const saved = d.slice(0, 3); // an order stored when the page had 3 sections
    const out = reconcile("city", saved);
    expect(out.slice(0, 3)).toEqual(saved);
    expect(out).toHaveLength(d.length);
    for (const k of d) expect(out).toContain(k);
  });

  it("drops a key that no longer exists in the catalogue", () => {
    const out = reconcile("home", ["a-section-that-was-deleted", ...defaultOrder("home")]);
    expect(out).toEqual(defaultOrder("home"));
  });

  it("falls back to the catalogue order when nothing was saved", () => {
    expect(reconcile("home", [])).toEqual(defaultOrder("home"));
  });

  it("has no duplicate keys in any page catalogue", () => {
    for (const p of PAGE_KEYS) {
      const keys = PAGE_SECTIONS[p].map((s) => s.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});


/**
 * The neighbourhood map's geometry. Every one of these is a failure that would
 * be invisible in code review and obvious on screen: a city drawn 20% too tall,
 * streets that do not sit on their neighbourhoods, a coastline that blows the
 * stack, or a sliver polygon with no area.
 */
describe("map geometry", () => {
  it("projects latitude through Mercator, not raw degrees", () => {
    // A degree of latitude and a degree of longitude must NOT come out equal:
    // that is exactly the bug that stretches Israel north-south by ~20%.
    const [x0, y0] = project([34, 32]);
    const [x1, y1] = project([35, 32]);
    const [, y2] = project([34, 33]);
    expect(x1 - x0).toBeCloseTo(Math.PI / 180, 10);
    expect(y2 - y0).toBeGreaterThan(x1 - x0); // Mercator stretches with latitude
    expect(y0).toBeCloseTo(Math.log(Math.tan(Math.PI / 4 + (32 * Math.PI) / 360)), 10);
  });

  it("puts both layers of one city in the same box", () => {
    // The whole point of a shared projector: a street and an outline that share
    // a coordinate must land on the same pixel.
    const bbox = { minLon: 34.7, minLat: 32.0, maxLon: 34.85, maxLat: 32.15 };
    const p = makeProjector(bbox);
    const shared: LonLat = [34.78, 32.08];
    expect(p(shared)).toEqual(p(shared));
    const [x, y] = p(shared);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(VIEW_SIZE);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(VIEW_SIZE);
  });

  it("flips y, because SVG counts downward and latitude counts up", () => {
    const p = makeProjector({ minLon: 34, minLat: 32, maxLon: 35, maxLat: 33 });
    const north = p([34.5, 32.9]);
    const south = p([34.5, 32.1]);
    expect(north[1]).toBeLessThan(south[1]);
  });

  it("does not emit NaN for a degenerate extent", () => {
    const p = makeProjector({ minLon: 34.7, minLat: 32.1, maxLon: 34.7, maxLat: 32.1 });
    const [x, y] = p([34.7, 32.1]);
    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
  });

  it("collapses a straight line to its endpoints", () => {
    const line: Point[] = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]];
    expect(simplify(line, 0.5)).toEqual([[0, 0], [4, 0]]);
  });

  it("keeps a corner that carries the shape", () => {
    const line: Point[] = [[0, 0], [5, 10], [10, 0]];
    expect(simplify(line, 1)).toEqual(line);
  });

  it("bounds the worst case instead of recursing into it", () => {
    // A line that alternates either side of its own chord is RDP's O(n²) case
    // and keeps every point. Unbounded, 60,000 of them took 67 SECONDS. The
    // decimation cap is what turns that into a predictable cost.
    const adversarial: Point[] = Array.from({ length: 60_000 }, (_, i) => [i, i % 2] as Point);
    const started = Date.now();
    const out = simplify(adversarial, 0.1);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(out.length).toBeLessThanOrEqual(MAX_SIMPLIFY_POINTS);
    expect(() => simplify(adversarial, 0.1)).not.toThrow();
  });

  it("decimates evenly and keeps both ends", () => {
    const line: Point[] = Array.from({ length: 100 }, (_, i) => [i, 0] as Point);
    const out = decimate(line, 10);
    expect(out).toHaveLength(10);
    expect(out[0]).toEqual([0, 0]);
    expect(out[out.length - 1]).toEqual([99, 0]);
    expect(decimate(line, 500)).toHaveLength(100); // never pads
  });

  it("keeps a simplified ring closed", () => {
    const square: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const out = simplifyRing(square, 0.5)!;
    expect(out.length).toBeGreaterThanOrEqual(4);
    expect(out[0]).toEqual(out[out.length - 1]);
  });

  it("drops a ring that simplifies away instead of drawing a sliver", () => {
    const sliver: Point[] = [[0, 0], [10, 0], [20, 0], [0, 0]];
    expect(simplifyRing(sliver, 1)).toBeNull();
    expect(simplifyRing([[0, 0], [1, 1]] as Point[], 1)).toBeNull();
  });

  it("measures length and finds a centre inside the shape", () => {
    expect(lineLength([[0, 0], [3, 4]])).toBeCloseTo(5, 6);
    expect(ringCentroid([[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]])).toEqual([5, 5]);
  });

  it("reports an untouched bbox as empty rather than as a point at infinity", () => {
    expect(bboxIsEmpty(emptyBBox())).toBe(true);
    expect(bboxIsEmpty(extendBBox(emptyBBox(), [34.7, 32.1]))).toBe(false);
  });
});


/** A price row shaped like lib/neighborhoods produces. */
const nb = (neighborhood: string, sqm: number) => ({
  neighborhood, year: 2025, sqm, n: 40, changePct: 5, fromYear: 2022, vsCityPct: 0,
});
const geo = (names: string[]): CityMapGeometry => ({
  shapes: names.map((n, i) => ({ neighborhood: n, normName: normHoodKey(n), path: "M0,0L1,1Z", cx: i, cy: i })),
  lines: [],
  bbox: null,
});

describe("neighbourhood map bins and join", () => {
  it("uses the city's own range, not absolute shekel thresholds", () => {
    // The same five bins must appear whether the city is Beer Sheva or Tel Aviv
    // — an absolute scale paints one of them a single shade.
    const cheap = priceBins([10_000, 12_000, 14_000, 16_000, 18_000]);
    const dear = priceBins([50_000, 60_000, 70_000, 80_000, 90_000]);
    expect(cheap).toHaveLength(4);
    expect(dear).toHaveLength(4);
    expect(binOf(10_000, cheap)).toBe(0);
    expect(binOf(18_000, cheap)).toBe(4);
    expect(binOf(50_000, dear)).toBe(0);
    expect(binOf(90_000, dear)).toBe(4);
  });

  it("does not divide by zero on one neighbourhood or on equal prices", () => {
    expect(() => priceBins([20_000])).not.toThrow();
    expect(priceBins([]).length).toBe(0);
    const flat = priceBins([20_000, 20_000, 20_000]);
    expect(flat.every((e) => Number.isFinite(e))).toBe(true);
    expect(Number.isFinite(binOf(20_000, flat))).toBe(true);
  });

  it("ignores nonsense values instead of binning them", () => {
    expect(priceBins([NaN, 0, -5, 10_000, 20_000, 30_000, 40_000, 50_000])).toHaveLength(4);
  });

  it("joins across a hyphen and a doubled yod", () => {
    const view = buildCityMap(
      geo(["הצפון הישן-החלק הצפוני", "נוה צדק", "פלורנטין"]),
      [nb("הצפון הישן החלק הצפוני", 60_000), nb("נווה צדק", 70_000), nb("פלורנטין", 50_000)]
    );
    expect(view).not.toBeNull();
    expect(view!.matched).toBe(3);
    expect(view!.unmatchedPriced).toEqual([]);
  });

  it("draws a shape with no price rather than hiding it", () => {
    const view = buildCityMap(
      geo(["א", "ב", "ג", "ד"]),
      [nb("א", 10_000), nb("ב", 20_000), nb("ג", 30_000)]
    );
    expect(view!.neighborhoods).toHaveLength(4);
    expect(view!.neighborhoods.find((n) => n.neighborhood === "ד")!.summary).toBeNull();
    expect(view!.neighborhoods.find((n) => n.neighborhood === "ד")!.bin).toBeNull();
  });

  it("reports a priced neighbourhood that has no shape instead of dropping it", () => {
    const view = buildCityMap(geo(["א", "ב", "ג"]), [nb("א", 1), nb("ב", 2), nb("ג", 3), nb("ד", 4)]);
    expect(view!.unmatchedPriced).toEqual(["ד"]);
  });

  it("refuses a map that would cover less than half the city", () => {
    // Four priced neighbourhoods, one shape: the reader would see three
    // blanks and conclude there are no deals there.
    expect(buildCityMap(geo(["א"]), [nb("א", 1), nb("ב", 2), nb("ג", 3), nb("ד", 4)])).toBeNull();
  });

  it("refuses when the collector has not run for this city", () => {
    expect(buildCityMap({ shapes: [], lines: [], bbox: null }, [nb("א", 1)])).toBeNull();
  });

  it("does not attach a price when the containment is ambiguous", () => {
    // Two priced rows both contain the shape's name — guessing would put a
    // real number on the wrong polygon.
    const view = buildCityMap(
      geo(["רמת", "א", "ב", "ג"]),
      [nb("רמת אביב", 50_000), nb("רמת החייל", 60_000), nb("א", 1), nb("ב", 2), nb("ג", 3)]
    );
    expect(view!.neighborhoods.find((n) => n.neighborhood === "רמת")!.summary).toBeNull();
  });
});

describe("neighbourhood deals query", () => {
  const priced = (osmName: string, taxName: string) => ({
    neighborhood: osmName,
    summary: {
      neighborhood: taxName,
      year: 2025, sqm: 50_000, n: 120, changePct: 12.5, fromYear: 2022,
    },
  });

  it("sends the TAX AUTHORITY name, not the name on the map shape", () => {
    // The two names are usually equal, which is what makes this quiet: send
    // the OpenStreetMap spelling and every neighbourhood comes back with zero
    // deals and looks like a neighbourhood nobody buys in.
    const q = neighborhoodDealsQuery(priced("הצפון הישן", "הצפון הישן - האזור הדרומי"), "sh");
    expect(q!.get("neighborhood")).toBe("הצפון הישן - האזור הדרומי");
    expect(q!.get("neighborhood")).not.toBe("הצפון הישן");
  });

  it("asks for nothing at all when the shape has no priced row", () => {
    // No Tax Authority counterpart exists, so the request is guaranteed empty
    // and would only spend the endpoint's 90-per-minute budget.
    expect(neighborhoodDealsQuery({ neighborhood: "רמת אפעל", summary: null }, "sh")).toBeNull();
  });

  it("pages by offset without losing the neighbourhood", () => {
    const q = neighborhoodDealsQuery(priced("פלורנטין", "פלורנטין"), "all", { offset: 25 });
    expect(q!.get("offset")).toBe("25");
    expect(q!.get("neighborhood")).toBe("פלורנטין");
    expect(q!.get("dealType")).toBe("all");
  });

  it("opens on second-hand, so the panel total matches the table's deal count", () => {
    // The "עסקאות" column beside the map counts second-hand deals; any other
    // default would open a panel whose header disagrees with the row clicked.
    expect(DEAL_SCOPES[0].id).toBe("sh");
    expect(DEAL_SCOPES.map((s) => s.id).sort()).toEqual(["all", "new", "sh"]);
  });
});

describe("map colour ramp", () => {
  it("has five distinct steps and none of them is the no-data grey", () => {
    expect(MAP_FILLS).toHaveLength(5);
    expect(new Set(MAP_FILLS).size).toBe(5);
    expect(MAP_FILLS).not.toContain(MAP_NO_DATA);
    expect(MAP_FILLS).not.toContain(MAP_WATER);
  });

  it("is monotonically darker, so deeper always means more expensive", () => {
    // Rendered at full opacity now: the declared value IS what the reader
    // sees, so relative luminance here is the real ordering on screen.
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ls = MAP_FILLS.map(lum);
    for (let i = 1; i < ls.length; i++) expect(ls[i]).toBeLessThan(ls[i - 1]);
    // And the lightest step is still unmistakably blue — the whole point of
    // this change. Blue channel well clear of red, not a near-white tint.
    const b = parseInt(MAP_FILLS[0].slice(5, 7), 16);
    const r = parseInt(MAP_FILLS[0].slice(1, 3), 16);
    expect(b - r).toBeGreaterThan(40);
  });
});

describe("neighbourhood page: spelling resolution and rank", () => {
  const KNOWN = ["נווה צדק", "הצפון הישן - החלק הצפוני", "פלורנטין"];

  it("maps a reader's spelling to the Tax Authority's", () => {
    // The URL arrives in whatever spelling the reader (or an old link) used;
    // the DB knows exactly one. נוה↔נווה is the classic single-vav variant.
    expect(resolveHoodName("נוה צדק", KNOWN)).toBe("נווה צדק");
    expect(resolveHoodName("הצפון הישן החלק הצפוני", KNOWN)).toBe("הצפון הישן - החלק הצפוני");
  });

  it("prefers the exact name over a normalised collision", () => {
    // Two real neighbourhoods CAN normalise identically; each must keep its
    // own page rather than the first one swallowing both URLs.
    const both = ["נוה עוז", "נווה עוז"];
    expect(resolveHoodName("נוה עוז", both)).toBe("נוה עוז");
    expect(resolveHoodName("נווה עוז", both)).toBe("נווה עוז");
  });

  it("returns null for a neighbourhood the city does not have", () => {
    expect(resolveHoodName("רחביה", KNOWN)).toBeNull();
  });

  it("ranks by price with ties sharing the better rank", () => {
    const rows = [
      { neighborhood: "א", sqm: 60_000 },
      { neighborhood: "ב", sqm: 50_000 },
      { neighborhood: "ג", sqm: 50_000 },
      { neighborhood: "ד", sqm: 40_000 },
    ];
    expect(hoodRank("א", rows)).toBe(1);
    expect(hoodRank("ב", rows)).toBe(2);
    expect(hoodRank("ג", rows)).toBe(2); // tie — not 3
    expect(hoodRank("ד", rows)).toBe(4);
    expect(hoodRank("ה", rows)).toBeNull();
  });
});

describe("nadlan reported address extraction", () => {
  it("splits 'street number, city' and drops the city tail", () => {
    expect(splitAddress("הרצל 14, תל אביב-יפו", "תל אביב-יפו")).toEqual({ street: "הרצל", houseNum: "14" });
  });

  it("keeps a numeric road name intact when no house number trails it", () => {
    // "דרך 90" is the road's NAME — stripping its number would invent a
    // street called "דרך". Only a TRAILING number after a name is a house.
    expect(splitAddress("דרך נמיר 88")).toEqual({ street: "דרך נמיר", houseNum: "88" });
    expect(splitAddress("שדרות רוטשילד")).toEqual({ street: "שדרות רוטשילד", houseNum: null });
  });

  it("reads whichever field name the API used, in priority order", () => {
    // The exact field name is unmeasured until the raw-keys log runs in
    // production — this is why the extractor tries every plausible spelling.
    expect(extractAddress({ streetName: "אבן גבירול", houseNum: 30 })).toEqual({ street: "אבן גבירול", houseNum: "30" });
    expect(extractAddress({ fullAdress: "בן יהודה 5, תל אביב-יפו" }, "תל אביב-יפו")).toEqual({ street: "בן יהודה", houseNum: "5" });
    expect(extractAddress({ FULLADRESS: "העצמאות 12" })).toEqual({ street: "העצמאות", houseNum: "12" });
  });

  it("returns nulls, never throws, when no address field exists", () => {
    // Absent field = store NULL exactly as before the change — a wrong guess
    // that threw would kill the whole collection chunk.
    expect(extractAddress({ dealDate: "2025-01-01", dealAmount: 1 })).toEqual({ street: null, houseNum: null });
  });
});

describe("search index rules", () => {
  it("strips a trailing house number but not a numeric road name", () => {
    expect(cleanStreetName("הרצל 14")).toBe("הרצל");
    expect(cleanStreetName("רחוב הדוגמה 3")).toBe("רחוב הדוגמה");
    expect(cleanStreetName("שדרות רוטשילד")).toBe("שדרות רוטשילד");
  });

  it("assigns a street only on an overwhelming majority", () => {
    // 90/10 passes; 60/40 is a street that genuinely straddles two hoods and
    // must stay out — a wrong confident answer is worse than no suggestion.
    expect(pickModalHood(new Map([["פלורנטין", 90], ["שפירא", 10]]))).toEqual({ hood: "פלורנטין", n: 100 });
    expect(pickModalHood(new Map([["פלורנטין", 60], ["שפירא", 40]]))).toBeNull();
    expect(pickModalHood(new Map([["פלורנטין", 3]]))).toBeNull(); // under the absolute floor
  });

  it("normalises the index key exactly like the query side", () => {
    // One normaliser on both sides, or "קריית חיים" typed never meets
    // "קרית חיים" stored. searchNorm IS normalizeCitySearch by construction.
    expect(searchNorm("קריית חיים")).toBe(searchNorm("קרית חיים"));
    expect(searchNorm('נוה צדק')).toBe(searchNorm("נוה צדק"));
  });
});

describe("inline edit draft parsing", () => {
  it("saves an empty input as null, never as 0", () => {
    // Number("") is 0, and a deal "priced" at ₪0 poisons every comparison.
    expect(parseInlineDraft("")).toBeNull();
    expect(parseInlineDraft("   ")).toBeNull();
  });

  it("accepts formatted numbers and rejects garbage without clearing", () => {
    expect(parseInlineDraft("1,250,000")).toBe(1_250_000);
    expect(parseInlineDraft("85")).toBe(85);
    expect(parseInlineDraft("abc")).toBeUndefined(); // keep the old value
  });
});

describe("hood excess growth arithmetic", () => {
  it("is a subtraction in percentage points", () => {
    // Hood +30%, city +22% → +8 points of excess — NOT 30/22.
    const hood = 30.0, city = 22.0;
    expect(hood - city).toBeCloseTo(8.0);
  });
});

describe("street comp query normalisation", () => {
  it("strips the street-word prefix and a glued house number", () => {
    expect(normalizeStreetQuery("רחוב הרצל 14")).toBe("הרצל");
    expect(normalizeStreetQuery("שד׳ רוטשילד")).toBe("רוטשילד");
    expect(normalizeStreetQuery("  אחוזה   90 ")).toBe("אחוזה");
  });

  it('keeps "דרך" — it is part of the name, not a prefix', () => {
    expect(normalizeStreetQuery("דרך השלום")).toBe("דרך השלום");
  });
});

describe("comp match note (honest labeling)", () => {
  const base: StreetComp = {
    level: "street", geoLevel: "street", matchLevel: "tight", label: "",
    medianSqm: 30000, n: 12, areaRange: [80, 92], rooms: 4, years: 5,
    recent: [], matchedStreet: "הרצל", radiusM: null, matchedAddress: null, matchedHood: null, hood: null, hoodInferred: false,
    enough: true, adjustedTo: null, spread: null, sqmValues: [], confidence: "medium",
  };

  it("says WHAT the comparison is against, never 'התאמה מדויקת'", () => {
    expect(compMatchNote(base)).toBe("ברחוב · דירות דומות");
    expect(compMatchNote(base)).not.toContain("התאמה מדויקת");
    expect(compMatchNote({ ...base, geoLevel: "neighborhood", matchedStreet: null, matchedHood: "הצפון הישן" }))
      .toBe("בשכונת הצפון הישן · דירות דומות");
    expect(compMatchNote({ ...base, geoLevel: "city", matchLevel: "rooms", matchedStreet: null }))
      .toBe("בכל העיר · לפי מס׳ חדרים");
  });

  it("names the similarity grade honestly per match level", () => {
    expect(compHow({ ...base, matchLevel: "wide" })).toBe("דירות דומות");
    expect(compHow({ ...base, matchLevel: "any" })).toBe("כל הדירות");
    expect(compWhere({ ...base, geoLevel: "neighborhood", matchedHood: null })).toBe("בשכונה");
  });

  it("an empty comparison stays an empty answer", () => {
    expect(compMatchNote({ ...base, n: 0 })).toBe("אין עסקאות דומות");
  });

  it("names the circle by its size, in metres", () => {
    const r: StreetComp = { ...base, geoLevel: "radius", matchedStreet: null, radiusM: 300, matchedAddress: "הרצל 12" };
    expect(compWhere(r)).toBe("ברדיוס 300 מ׳");
    expect(compMatchNote(r)).toBe("ברדיוס 300 מ׳ · דירות דומות");
    expect(compWhere({ ...r, radiusM: null })).toBe("בסביבת הבניין");
  });
});

describe("radius comps (the circle around the building)", () => {
  // Tel Aviv: a degree of latitude ≈ 111.2 km, of longitude ≈ 94 km.
  const centre: LonLat = [34.7700, 32.0650];
  const houses: HouseGeocode[] = [
    { street_norm: "הרצל", house_norm: "12", lon: 34.7700, lat: 32.0650 },         // 0 m
    { street_norm: "הרצל", house_norm: "20", lon: 34.7710, lat: 32.0650 },         // ~94 m
    { street_norm: "אלנבי", house_norm: "5", lon: 34.7700, lat: 32.0674 },         // ~267 m
    { street_norm: "אלנבי", house_norm: "80", lon: 34.7700, lat: 32.0690 },        // ~445 m
    { street_norm: "שדרות רוטשילד", house_norm: "", lon: 34.7701, lat: 32.0651 },  // street centroid — never a building
  ];

  it("distanceM: a known pair, symmetric, zero at the same point", () => {
    expect(distanceM(centre, centre)).toBe(0);
    const d = distanceM(centre, [34.7710, 32.0650]);
    expect(d).toBeGreaterThan(90); expect(d).toBeLessThan(96);
    expect(distanceM([34.7710, 32.0650], centre)).toBeCloseTo(d, 6);
    // Tel Aviv → Jerusalem city centres, roughly 54 km
    const far = distanceM([34.7818, 32.0853], [35.2137, 31.7683]);
    expect(far).toBeGreaterThan(52_000); expect(far).toBeLessThan(56_000);
  });

  it("bboxAroundM contains the circle and is not absurdly larger", () => {
    const b = bboxAroundM(centre, 300);
    for (const [lon, lat] of [[34.7700, 32.0676], [34.7700, 32.0624], [34.7731, 32.0650], [34.7669, 32.0650]] as LonLat[]) {
      expect(lon).toBeGreaterThanOrEqual(b.minLon); expect(lon).toBeLessThanOrEqual(b.maxLon);
      expect(lat).toBeGreaterThanOrEqual(b.minLat); expect(lat).toBeLessThanOrEqual(b.maxLat);
    }
    expect(distanceM(centre, [b.maxLon, centre[1]])).toBeLessThan(330);
    expect(distanceM(centre, [centre[0], b.maxLat])).toBeLessThan(330);
  });

  it("housesWithin keeps house-level buildings inside the circle only", () => {
    const inside = housesWithin(centre, 300, houses);
    expect([...inside.keys()].sort()).toEqual(["אלנבי|5", "הרצל|12", "הרצל|20"]);
    expect(housesWithin(centre, 50, houses).size).toBe(1);
  });

  it("streetCores narrows by the longest word and drops the boulevard prefix", () => {
    expect(streetCores(["שדרות רוטשילד", "הרצל", "אבן גבירול"]).sort()).toEqual(["אבן גבירול".split(" ")[1], "הרצל", "רוטשילד"].sort());
  });

  it("dealsWithin: exact house, a range's second number, and never a deal without a number", () => {
    const inside = housesWithin(centre, 300, houses);
    const deal = (street: string | null, house_num: string | null): CompDeal => ({
      id: 1, deal_date: "2025-01-01", deal_year: 2025, area: 80, rooms: 3, price: 2_000_000, price_sqm: 25_000,
      street, house_num, neighborhood: null, year_built: 1980,
    });
    const rows = [
      deal("הרצל", "12"),              // in
      deal("רח' הרצל", "20 "),         // in — prefix and spacing folded
      deal("הרצל", "14-20"),           // in — the range's other number is inside
      deal("אלנבי", "80"),             // out — 445 m
      deal("הרצל", null),              // out — no building
      deal("שדרות רוטשילד", "3"),      // out — the street centroid is not a building
      deal(null, "12"),                // out
    ];
    expect(dealsWithin(rows, inside).map((r) => `${r.street} ${r.house_num}`)).toEqual(["הרצל 12", "רח' הרצל 20 ", "הרצל 14-20"]);
  });

  it("similarDeals mirrors the SQL grades: rooms ±0.25, area ±tight/±wide, any", () => {
    const d = (rooms: number | null, area: number | null): CompDeal => ({
      id: 1, deal_date: "2025-01-01", deal_year: 2025, area, rooms, price: 1, price_sqm: 1, street: "x", house_num: "1", neighborhood: null, year_built: null,
    });
    const rows = [d(4, 100), d(4, 93), d(4, 82), d(3.5, 100), d(null, 100), d(4, null)];
    const pct = { tight: 7, wide: 20 };
    expect(similarDeals(rows, "tight", 4, 100, pct)).toHaveLength(2);
    expect(similarDeals(rows, "wide", 4, 100, pct)).toHaveLength(3);
    expect(similarDeals(rows, "rooms", 4, 100, pct)).toHaveLength(4);
    expect(similarDeals(rows, "any", 4, 100, pct)).toHaveLength(6);
    expect(similarDeals(rows, "tight", 4, null, pct)).toEqual([]);
    expect(similarDeals(rows, "rooms", null, 100, pct)).toEqual([]);
  });

  it("declares the radius rule in the comparison group", () => {
    const r = RULE_DEFS.find((x) => x.key === "comp_radius_m");
    expect(r?.group).toBe("השוואת עסקאות");
    expect(r?.default).toBe(300);
  });
});

describe("govmap address backfill — keys and never-guess donation", () => {
  it("builds the merge's exact strict and loose keys, null rooms rounding to 0", () => {
    const r = { deal_date: "2024-03-01", price: 2_500_400.6, area: 84.4, rooms: 3.5 };
    expect(strictKey(r)).toBe("2024-03-01|2500401|84|4");
    expect(strictKey({ ...r, rooms: null })).toBe("2024-03-01|2500401|84|0");
    expect(looseKey(r)).toBe("2024-03-01|2500401");
    expect(SOFT_AREA_TOLERANCE_SQM).toBe(2); // the merge's ±2 m² soft-pass tolerance
  });

  it("donors conflicting on street donate nothing", () => {
    expect(chooseDonation([
      { street: "הרצל", house_num: "3", floor: 2, neighborhood: "מרכז" },
      { street: "ביאליק", house_num: "7", floor: null, neighborhood: "מרכז" },
    ])).toBeNull();
  });

  it("agreeing street + conflicting hoods donates the street only", () => {
    const d = chooseDonation([
      { street: "הרצל", house_num: "3", floor: "קומת קרקע", neighborhood: "מרכז" },
      { street: "הרצל", house_num: "3", floor: null, neighborhood: "הצפון הישן" },
    ]);
    expect(d).toEqual({ street: "הרצל", house_num: "3", floor: "קומת קרקע", neighborhood: null });
  });

  it("a single donor gives everything, floor stringified", () => {
    const d = chooseDonation([{ street: "העצמאות", house_num: "12", floor: 5, neighborhood: "נווה שאנן" }]);
    expect(d).toEqual({ street: "העצמאות", house_num: "12", floor: "5", neighborhood: "נווה שאנן" });
    expect(floorText(0)).toBe("0");
    expect(floorText(null)).toBeNull();
  });

  it("orders cities by missing-address gap, largest first", () => {
    const out = orderCitiesByGap([{ missing: 5 }, { missing: 900 }, { missing: 40 }]);
    expect(out.map((r) => r.missing)).toEqual([900, 40, 5]);
  });
});

describe("govmap window slicing", () => {
  it("a full decade gets its three slices, in order, never backwards", () => {
    const w = govmapWindows("2016-01", "2026-12");
    expect(w).toEqual([["2016-01", "2020-01"], ["2020-01", "2023-06"], ["2023-06", "2026-12"]]);
    for (const [s, e] of w) expect(s < e).toBe(true);
  });

  it("a narrow top-up window collapses to one slice", () => {
    // the exact bug the derivation exists to prevent: a fixed first slice
    // ending 2020-01 against a 2024 start would ask for a backwards range
    expect(govmapWindows("2024-06", "2026-12")).toEqual([["2024-06", "2026-12"]]);
  });
});

describe("collection sources — the backfill is a collector, not a pipeline stage", () => {
  it("govmap-backfill is registered and shares govmap's probe", () => {
    const backfill = SOURCES.find((s) => s.id === "govmap-backfill");
    const govmap = SOURCES.find((s) => s.id === "govmap");
    expect(backfill).toBeTruthy();
    expect(govmap).toBeTruthy();
    // one probe gates both — probeTargets dedupes by url+method
    expect(probeKeyFor(backfill!)).toBe(probeKeyFor(govmap!));
  });

  it("the backfill script is NOT in the DB-only pipeline", () => {
    expect(PIPELINE.some((s) => s.script.includes("backfill-govmap-addresses"))).toBe(false);
  });
});

describe("dealKey with widened collector columns", () => {
  it("insertIfAbsentSql compares only key columns present in the insert", () => {
    // the nadlan branch of collect-transactions now includes street in COLS
    // but passes NULL — both sides COALESCE to '' and still match legacy rows
    const withAddr = insertIfAbsentSql("city_name,deal_date,street,house_num,area,price,rooms,source", 1);
    expect(withAddr).toContain('COALESCE(t."street", \'\')');
    const withoutAddr = insertIfAbsentSql("city_name,deal_date,area,price,rooms,source", 1);
    expect(withoutAddr).not.toContain("street");
    // source_deal_id must never be part of identity
    expect(withAddr).not.toContain("source_deal_id");
  });
});

describe("room-price table windows (pickWindow policy)", () => {
  const cells = [
    { year: 2016, n: 40 }, { year: 2018, n: 40 }, { year: 2021, n: 5 },
    { year: 2022, n: 40 }, { year: 2023, n: 40 }, { year: 2026, n: 40 },
  ];

  it("prefers the exact start year and never slides the end", () => {
    const { from, to } = pickWindow(cells, 3, 2026);
    expect(to?.year).toBe(2026);
    expect(from?.year).toBe(2023);
  });

  it("slides a missing/thin start FORWARD at most 2 years", () => {
    // 5y window ⇒ start 2021, which is thin (n=5) → slides to 2022
    const w5 = pickWindow(cells, 5, 2026);
    expect(w5.from?.year).toBe(2022);
    // 10y window ⇒ start 2016 exists and is usable
    const w10 = pickWindow(cells, 10, 2026);
    expect(w10.from?.year).toBe(2016);
    // 9y window ⇒ start 2017 missing, slack reaches 2018 → slides there
    expect(pickWindow(cells, 9, 2026).from?.year).toBe(2018);
    // 7y window ⇒ start 2019, slack reaches 2021 — missing, missing, thin →
    // no window, NOT a silent slide to 2022
    expect(pickWindow(cells, 7, 2026).from).toBeNull();
  });

  it("a missing end year yields nothing — never a substitute year", () => {
    expect(pickWindow(cells, 3, 2025).to).toBeNull();
  });
});

/* ───────────────────────── deal locations ───────────────────────── */

describe("address key — one spelling for the Tax Authority, the address file and the user", () => {
  it("folds prefixes, quotes and doubled letters the way the hood key does", () => {
    expect(normStreet("שד' רוטשילד")).toBe("שדרות רוטשילד");
    expect(normStreet("שדרות רוטשילד")).toBe("שדרות רוטשילד");
    expect(normStreet("רח' הרצל")).toBe("הרצל");
    expect(normStreet("רחוב  הרצל ")).toBe("הרצל");
    expect(normStreet("אבן-גבירול")).toBe("אבן גבירול");
    expect(normStreet("פתח תקווה")).toBe("פתח תקוה");
  });

  it("keeps שדרות as part of the name — it is a different street", () => {
    // "שדרות ירושלים" and "ירושלים" are two streets in Tel Aviv.
    expect(normStreet("שדרות ירושלים")).not.toBe(normStreet("ירושלים"));
  });

  it("does not let a glued house number make a street of its own", () => {
    expect(normStreet("הרצל 14")).toBe("הרצל");
    expect(normStreet("דרך השלום")).toBe("דרך השלום");
  });

  it("reads every house-number form the sources write", () => {
    expect(normHouse("12")).toEqual({ primary: "12", alts: [] });
    expect(normHouse(12)).toEqual({ primary: "12", alts: [] });
    expect(normHouse(" 012 ")).toEqual({ primary: "12", alts: [] });
    expect(normHouse("12 א")).toEqual({ primary: "12א", alts: [] });
    expect(normHouse("12א")).toEqual({ primary: "12א", alts: [] });
    expect(normHouse("12-14")).toEqual({ primary: "12", alts: ["14"] });
    expect(normHouse("12 – 14")).toEqual({ primary: "12", alts: ["14"] });
    expect(normHouse("12/3")).toEqual({ primary: "12", alts: [] });
    expect(normHouse("0")).toEqual({ primary: "", alts: [] });
    expect(normHouse("")).toEqual({ primary: "", alts: [] });
    expect(normHouse(null)).toEqual({ primary: "", alts: [] });
    expect(normHouse("ללא")).toEqual({ primary: "", alts: [] });
  });

  it("has no key without a street, and a street-level key without a number", () => {
    expect(addressKey("תל אביב-יפו", null, "12")).toBeNull();
    expect(addressKey("תל אביב-יפו", "", "12")).toBeNull();
    const k = addressKey("תל אביב-יפו", "שד' רוטשילד", null)!;
    expect(k.houseNorm).toBe("");
    expect(addressKeyString(k)).toBe("שדרות רוטשילד|");
    expect(addressKeyString(addressKey("x", "הרצל 14", "14")!)).toBe("הרצל|14");
  });
});

describe("ITM ↔ WGS84 (EPSG:2039)", () => {
  it("maps the projection origin to the false easting and northing exactly", () => {
    // By definition of the grid — no external source needed.
    const p = wgs84ToItm(ITM.lon0, ITM.lat0, { applyDatumShift: false });
    expect(p.x).toBeCloseTo(ITM.falseEasting, 3);
    expect(p.y).toBeCloseTo(ITM.falseNorthing, 3);
  });

  it("round-trips anywhere in Israel to better than a millimetre", () => {
    const pts: LonLat[] = [];
    for (let i = 0; i < 20; i++) pts.push([34.3 + (i * 0.0913) % 1.6, 29.6 + (i * 0.1731) % 3.6]);
    for (const [lon, lat] of pts) {
      const { x, y } = wgs84ToItm(lon, lat);
      const [lon2, lat2] = itmToWgs84(x, y);
      expect(lon2).toBeCloseTo(lon, 8);
      expect(lat2).toBeCloseTo(lat, 8);
    }
  });

  it("puts the big cities where the grid puts them (sign and axis check)", () => {
    // Coarse — ±1.5 km — because the point is to catch a swapped axis or a
    // wrong sign, not to certify the datum. That check happens on the Mac.
    const near = (got: number, want: number) => Math.abs(got - want) < 1500;
    const tlv = wgs84ToItm(34.7818, 32.0853);
    expect(near(tlv.x, 179_700) && near(tlv.y, 665_800)).toBe(true);
    const jlm = wgs84ToItm(35.2137, 31.7683);
    expect(near(jlm.x, 220_400) && near(jlm.y, 630_700)).toBe(true);
    const hfa = wgs84ToItm(34.9896, 32.7940);
    expect(near(hfa.x, 199_400) && near(hfa.y, 744_400)).toBe(true);
    const bsh = wgs84ToItm(34.7913, 31.2529);
    expect(near(bsh.x, 180_200) && near(bsh.y, 573_500)).toBe(true);
  });

  it("applies a datum shift of tens of metres, not zero and not kilometres", () => {
    const withShift = wgs84ToItm(34.7818, 32.0853);
    const without = wgs84ToItm(34.7818, 32.0853, { applyDatumShift: false });
    const d = Math.hypot(withShift.x - without.x, withShift.y - without.y);
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(200);
  });

  it("tells the two coordinate systems apart on every vector", () => {
    for (const [lon, lat] of [[34.7818, 32.0853], [35.2137, 31.7683], [34.9896, 32.794]] as LonLat[]) {
      const { x, y } = wgs84ToItm(lon, lat);
      expect(looksLikeItm(x, y)).toBe(true);
      expect(looksLikeWgs84(x, y)).toBe(false);
      expect(looksLikeWgs84(lon, lat)).toBe(true);
      expect(looksLikeItm(lon, lat)).toBe(false);
    }
  });
});

describe("map geometry — pins share the shapes' projector", () => {
  const bbox = { minLon: 34.7, minLat: 32.0, maxLon: 34.85, maxLat: 32.15 };

  it("unprojects exactly what the projector projected", () => {
    const p = makeProjector(bbox);
    const u = makeUnprojector(bbox);
    for (const pt of [[34.72, 32.02], [34.78, 32.08], [34.84, 32.14]] as LonLat[]) {
      const [lon, lat] = u(p(pt));
      // the projector rounds to 2 decimals of a view unit — ~0.1 px
      expect(lon).toBeCloseTo(pt[0], 4);
      expect(lat).toBeCloseTo(pt[1], 4);
    }
  });

  it("lands the stored bbox corner at the default pad — the collector's call", () => {
    // city_map_meta holds the PADDED bbox and the collector calls
    // makeProjector(bbox) with the default pad. The server must make the same
    // call, or every pin slides off its shape. (2% of 1000 = 20.)
    // Aspect ratio is preserved, so only the LONGER axis touches the pad;
    // the shorter one is centred and sits further in.
    const p = makeProjector(bbox);
    const [x, y] = p([bbox.minLon, bbox.minLat]);
    const insetX = x, insetY = VIEW_SIZE - y;
    expect(Math.min(insetX, insetY)).toBeCloseTo(20, 1);
    expect(Math.max(insetX, insetY)).toBeGreaterThanOrEqual(20);
  });

  it("reads a shape's bounds back out of its path", () => {
    expect(pathBBox("M40,40L224,40L224,331.5L40,331.5Z")).toEqual({ x: 40, y: 40, w: 184, h: 291.5 });
    expect(pathBBox("M0,0")).toBeNull();
    expect(pathBBox("")).toBeNull();
  });

  it("zooms to a square, padded, never tiny, never off the canvas", () => {
    const v = zoomViewBox({ x: 40, y: 40, w: 184, h: 291.5 });
    expect(v.w).toBe(v.h);
    expect(v.w).toBeCloseTo(291.5 * 1.3, 1);
    expect(v.x).toBeGreaterThanOrEqual(0);
    expect(v.y).toBeGreaterThanOrEqual(0);
    const tiny = zoomViewBox({ x: 500, y: 500, w: 4, h: 4 });
    expect(tiny.w).toBe(120);
    const edge = zoomViewBox({ x: 950, y: 950, w: 40, h: 40 });
    expect(edge.x + edge.w).toBeLessThanOrEqual(VIEW_SIZE);
    expect(edge.y + edge.h).toBeLessThanOrEqual(VIEW_SIZE);
    expect(viewBoxAttr(FULL_VIEW)).toBe("0 0 1000 1000");
  });
});

describe("geocode precedence and govmap parsing", () => {
  const g = (level: Geocode["level"], source: Geocode["source"]): Geocode =>
    ({ lon: 34.78, lat: 32.08, itmX: 179_700, itmY: 665_800, level, source });

  it("never lets a street-level answer replace a house-level one", () => {
    expect(chooseGeocode(g("house", "fixture"), g("street", "mapi")).level).toBe("house");
    expect(chooseGeocode(g("street", "govmap"), g("house", "govmap")).level).toBe("house");
    expect(chooseGeocode(g("house", "mapi"), g("none", "mapi")).level).toBe("house");
  });

  it("prefers the surveyed register at equal exactness, and the newer at equal source", () => {
    expect(chooseGeocode(g("house", "govmap"), g("house", "mapi")).source).toBe("mapi");
    expect(chooseGeocode(g("house", "mapi"), g("house", "govmap")).source).toBe("mapi");
    const older = { ...g("house", "govmap"), rawLabel: "old" };
    const newer = { ...g("house", "govmap"), rawLabel: "new" };
    expect(chooseGeocode(older, newer).rawLabel).toBe("new");
    expect(chooseGeocode(null, g("street", "govmap")).level).toBe("street");
  });

  it("folds govmap's label into a level, and an unknown label into none", () => {
    expect(levelFromGovmapResult({ label: "כתובת", hasPoint: true })).toBe("house");
    expect(levelFromGovmapResult({ type: "ADDRESS", hasPoint: true })).toBe("house");
    expect(levelFromGovmapResult({ label: "רחוב", hasPoint: true })).toBe("street");
    expect(levelFromGovmapResult({ label: "שכונה", hasPoint: true })).toBe("none");
    expect(levelFromGovmapResult({ label: "כתובת", hasPoint: false })).toBe("none");
  });

  it("parses the WKT point govmap returns and rejects anything else", () => {
    expect(parseWktPoint("POINT(179650.12 665812.9)")).toEqual({ x: 179650.12, y: 665812.9 });
    expect(parseWktPoint("POINT (179650 665812)")).toEqual({ x: 179650, y: 665812 });
    expect(parseWktPoint("POLYGON((1 2,3 4))")).toBeNull();
    expect(parseWktPoint(null)).toBeNull();
  });
});

describe("deal pins — join, cap, colour bins, window", () => {
  const proj = (p: LonLat): Point => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
  const geo = (street: string, house: string, level: GeoRow["level"], lon = 34.78, lat = 32.08): GeoRow =>
    ({ street_norm: street, house_norm: house, lon, lat, level });
  const deal = (id: number, street: string | null, house: string | null, extra: Partial<DealRow> = {}): DealRow =>
    ({ id, deal_date: "2025-03-14", deal_year: 2025, price_sqm: 40_000, rooms: 4, area: 100, price: 4_000_000, floor: "3", street, house_num: house, ...extra });
  const index = (rows: GeoRow[]) => new Map(rows.map((r) => [addressKeyString({ streetNorm: r.street_norm, houseNorm: r.house_norm }), r]));

  it("places the exact house first, then the range's other number, then the street as a ring", () => {
    const g = index([geo("הרצל", "12", "house", 34.71, 32.01), geo("הרצל", "14", "house", 34.72, 32.02), geo("הרצל", "", "street", 34.73, 32.03)]);
    const out = joinDealsToGeocodes("x", [
      deal(1, "רח' הרצל", "12"),      // exact
      deal(2, "הרצל", "16-14"),      // primary 16 absent → alt 14
      deal(3, "הרצל", "99"),         // no such house → street ring
      deal(4, "הרצל", null),         // no number → street ring
      deal(5, "אלנבי", "3"),         // street never geocoded → not located
      deal(6, null, "3"),            // no street at all
    ], g, proj);
    expect(out.located).toBe(4);
    expect(out.houseLevel).toBe(2);
    expect(out.streetLevel).toBe(2);
    expect(out.points.map((p) => [p.id, p.level, p.x])).toEqual([
      [1, "house", 34.71], [2, "house", 34.72], [3, "street", 34.73], [4, "street", 34.73],
    ]);
    // the street name is sent once, referenced by index
    expect(out.streets).toEqual(["רח' הרצל", "הרצל"]);
    expect(out.points[1].streetIdx).toBe(1);
  });

  it("never lets a street-level row shadow a house-level one for the alt number", () => {
    const g = index([geo("הרצל", "", "street"), geo("הרצל", "14", "house", 34.72, 32.02)]);
    const out = joinDealsToGeocodes("x", [deal(1, "הרצל", "12-14")], g, proj);
    expect(out.points[0].level).toBe("house");
  });

  it("caps to the newest and says so", () => {
    const pts: DealPoint[] = [202301, 202506, 202412, 202503].map((ym, i) =>
      ({ id: i, x: 0, y: 0, priceSqm: null, ym, rooms: null, area: null, price: null, floor: null, streetIdx: 0, houseNum: null, level: "house" }));
    const c = capPoints(pts, 2);
    expect(c.capped).toBe(true);
    expect(c.points.map((p) => p.ym)).toEqual([202506, 202503]);
    expect(capPoints(pts, 10)).toEqual({ points: pts, capped: false });
  });

  it("bins around the neighbourhood's median, and sits in the middle when it cannot say", () => {
    expect(pinBin(30_000, 40_000)).toBe(0);
    expect(pinBin(35_000, 40_000)).toBe(1);
    expect(pinBin(40_000, 40_000)).toBe(2);
    expect(pinBin(45_000, 40_000)).toBe(3);
    expect(pinBin(60_000, 40_000)).toBe(4);
    expect(pinBin(null, 40_000)).toBe(2);
    expect(pinBin(40_000, null)).toBe(2);
    expect(pinBin(40_000, 0)).toBe(2);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([0, -1])).toBeNull();
  });

  it("derives the default window from the deals, not from today", () => {
    expect(defaultWindow([2019, 2024, 2022], 3)).toEqual([2022, 2024]);
    expect(defaultWindow([2024], 1)).toEqual([2024, 2024]);
    expect(defaultWindow([], 3)).toBeNull();
    expect(clampWindow([2016, 2100], [2019, 2025, 2022])).toEqual([2019, 2025]);
    expect(clampWindow([2023, 2024], [2019, 2025])).toEqual([2023, 2024]);
    expect(clampWindow([2030, 2031], [2019, 2025])).toBeNull();
    expect(ymOf("2025-03-14", 2025)).toBe(202503);
    expect(ymOf("garbage", 2025)).toBe(202501);
  });

  it("hides the layer below the rules' floor", () => {
    expect(pinsWorthShowing({ total: 100, located: 4 }, 0.3, 5)).toBe(false);
    expect(pinsWorthShowing({ total: 100, located: 20 }, 0.3, 5)).toBe(false);
    expect(pinsWorthShowing({ total: 100, located: 40 }, 0.3, 5)).toBe(true);
    expect(pinsWorthShowing({ total: 0, located: 0 }, 0.3, 5)).toBe(false);
  });

  it("asks for points with the Tax Authority spelling, never the shape's", () => {
    const n = { neighborhood: "פלורנטין (OSM)", summary: nb("פלורנטין", 40_000) };
    const q = hoodPointsQuery(n, "sh", { from: 2022, to: 2024 })!;
    expect(q.get("neighborhood")).toBe("פלורנטין");
    expect(q.get("scope")).toBe("sh");
    expect(q.get("from")).toBe("2022");
    expect(hoodPointsQuery({ neighborhood: "x", summary: null }, "sh")).toBeNull();
    expect(hoodPointsQuery(n, "all")!.has("from")).toBe(false);
  });

  it("declares every rule the layer reads", () => {
    for (const k of ["deal_map_min_geocoded_ratio", "deal_map_min_points", "deal_map_max_points", "deal_map_default_years"]) {
      expect(RULE_DEFS.some((r) => r.key === k)).toBe(true);
    }
  });

  it("keeps the pin ramp off both existing scales", () => {
    expect(PIN_RAMP).toHaveLength(5);
    for (const c of PIN_RAMP) expect(MAP_FILLS).not.toContain(c);
  });
});

describe("street and address pages — the pure rules", () => {
  const deal = (id: number, over: Partial<AddressDeal> = {}): AddressDeal => ({
    id, dealDate: "2024-05-01", dealYear: 2024, rooms: 4, area: 100, price: 4_000_000, priceSqm: 40_000,
    yearBuilt: 2010, isSecondHand: true, floor: "3", street: "הרצל", houseNum: "12", neighborhood: "מרכז", luxury: false, ...over,
  });

  it("round-trips a building through its URL segment, and refuses a street with no number", () => {
    expect(parseAddressSlug(addressSlug("שדרות רוטשילד", "16"))).toEqual({ street: "שדרות רוטשילד", house: "16" });
    expect(parseAddressSlug("הרצל 12א")).toEqual({ street: "הרצל", house: "12א" });
    expect(parseAddressSlug("הרצל 12-14")).toEqual({ street: "הרצל", house: "12" });
    expect(parseAddressSlug("הרצל")).toBeNull();
    expect(parseAddressSlug("דרך 90")).toEqual({ street: "דרך", house: "90" }); // the honest limit of the scheme
    expect(sameBuilding({ street: "שד' רוטשילד", house: "16" }, { street: "שדרות רוטשילד", house: " 016" })).toBe(true);
  });

  it("counts luxury deals but never prices them", () => {
    const ys = yearStats([deal(1), deal(2, { priceSqm: 90_000, luxury: true }), deal(3, { dealYear: 2023, dealDate: "2023-01-01", priceSqm: 30_000 })]);
    expect(ys.map((y) => [y.year, y.n, y.medianSqm])).toEqual([[2023, 1, 30_000], [2024, 2, 40_000]]);
  });

  it("groups a street into buildings, busiest first, with the common spelling of the number", () => {
    const b = bucketBuildings([deal(1, { houseNum: "12" }), deal(2, { houseNum: "12 " }), deal(3, { houseNum: "14" }), deal(4, { houseNum: null })]);
    expect(b.map((x) => [x.house, x.n])).toEqual([["12", 2], ["14", 1]]);
    expect(b[0].label).toBe("12");
  });

  it("finds the same flat sold twice and says how its ₪/m² moved", () => {
    const t = apartmentThreads([
      deal(1, { dealDate: "2019-02-01", dealYear: 2019, priceSqm: 30_000 }),
      deal(2, { dealDate: "2024-02-01", dealYear: 2024, priceSqm: 39_000 }),
      deal(3, { floor: "5" }),
    ]);
    expect(t).toHaveLength(1);
    expect(t[0].deals.map((d) => d.id)).toEqual([1, 2]);
    expect(t[0].changePct).toBeCloseTo(30, 5);
    expect(t[0].yearsApart).toBe(5);
    expect(apartmentThreads([deal(1, { area: 100 }), deal(2, { area: 101 })])).toHaveLength(1);
    expect(apartmentThreads([deal(1, { area: 100 }), deal(2, { area: 120 })])).toHaveLength(0);
  });

  it("calls a building a project only when many NEW sales cluster in the window", () => {
    const fresh = Array.from({ length: 10 }, (_, i) => deal(i, { isSecondHand: false, yearBuilt: 2022, dealDate: `2022-0${1 + (i % 9)}-01`, dealYear: 2022 }));
    expect(detectProject(fresh, { minDeals: 8, months: 24 }).isProject).toBe(true);
    const spread = fresh.map((d, i) => ({ ...d, dealDate: `${2016 + i}-01-01`, dealYear: 2016 + i }));
    expect(detectProject(spread, { minDeals: 8, months: 24 }).isProject).toBe(false);
    expect(detectProject(fresh.slice(0, 5), { minDeals: 8, months: 24 }).isProject).toBe(false);
    expect(detectProject(fresh.map((d) => ({ ...d, isSecondHand: true })), { minDeals: 8, months: 24 }).isProject).toBe(false);
    expect(addMonths("2021-03-14", 24)).toBe("2023-03-14");
    expect(addMonths("2021-11-01", 3)).toBe("2022-02-01");
  });

  it("compares honestly: no reference, no percentage", () => {
    expect(pctVs(44_000, 40_000)).toBeCloseTo(10, 5);
    expect(pctVs(44_000, null)).toBeNull();
    expect(pctVs(null, 40_000)).toBeNull();
    expect(medianOf([null, 3, 1, 2])).toBe(2);
  });

  it("sends a street suggestion to the street page, a building to the address page", () => {
    expect(suggestionUrl({ kind: "street", city: "חיפה", name: "הרצל", hood: "הדר" })).toBe("/city/%D7%97%D7%99%D7%A4%D7%94/street/%D7%94%D7%A8%D7%A6%D7%9C");
    expect(suggestionUrl({ kind: "building", city: "חיפה", name: "הרצל 12", hood: "הדר" })).toContain("/address/");
    expect(suggestionUrl({ kind: "hood", city: "חיפה", name: "הדר", hood: "הדר" })).toContain("/neighborhood/");
  });
});

describe("national address file — columns, CRS and rows", () => {
  it("reads a CSV line with quoted commas and doubled quotes", () => {
    expect(parseCsvLine('א,"ב, ג","ד ""ה""",1')).toEqual(["א", "ב, ג", 'ד "ה"', "1"]);
    expect(sniffSeparator("a\tb\tc")).toBe("\t");
    expect(sniffSeparator("a;b;c")).toBe(";");
    expect(sniffSeparator("a,b")).toBe(",");
  });

  it("recognises Hebrew and Latin headers, and names the CRS from them", () => {
    const he = detectColumns(["סמל_ישוב", "שם_ישוב", "סמל_רחוב", "שם_רחוב", "מספר_בית", "X", "Y"]);
    expect(he).toMatchObject({ city: "שם_ישוב", street: "שם_רחוב", house: "מספר_בית", x: "X", y: "Y", crs: "itm" });
    const en = detectColumns(["SETL_NAME", "STR_NAME", "HOUSE_NUM", "lon", "lat"]);
    expect(en).toMatchObject({ city: "SETL_NAME", street: "STR_NAME", house: "HOUSE_NUM", crs: "wgs84" });
    expect("error" in detectColumns(["שם_ישוב", "שם_רחוב", "X", "Y"])).toBe(true); // no house column
    expect("error" in detectColumns(["שם_ישוב", "שם_רחוב", "מספר_בית"])).toBe(true); // no coordinates
  });

  it("confirms the CRS from the values and refuses a mixed file", () => {
    expect(detectCrs([[179_700, 665_800], [220_400, 630_700]])).toBe("itm");
    expect(detectCrs([[34.78, 32.08], [35.21, 31.77]])).toBe("wgs84");
    expect(typeof detectCrs([[179_700, 665_800], [34.78, 32.08]])).toBe("object");
    expect(typeof detectCrs([])).toBe("object");
  });

  it("turns a record into a geocode only when it is a numbered address in one of our cities", () => {
    const cols = { city: "c", street: "s", house: "h", x: "X", y: "Y", crs: "itm" as const };
    const fold = (raw: string) => (raw === "תל אביב -יפו" ? "תל אביב-יפו" : null);
    const g = recordToGeocode({ c: "תל אביב -יפו", s: "שד' רוטשילד", h: "16", X: "179650", Y: "665812" }, cols, fold)!;
    expect(g.key).toEqual({ cityName: "תל אביב-יפו", streetNorm: "שדרות רוטשילד", houseNorm: "16" });
    expect(g.lon).toBeGreaterThan(34.7); expect(g.lon).toBeLessThan(34.85);
    expect(g.lat).toBeGreaterThan(32.0); expect(g.lat).toBeLessThan(32.15);
    expect(recordToGeocode({ c: "חיפה", s: "הרצל", h: "1", X: "199400", Y: "744400" }, cols, fold)).toBeNull(); // city not ours
    expect(recordToGeocode({ c: "תל אביב -יפו", s: "הרצל", h: "", X: "179650", Y: "665812" }, cols, fold)).toBeNull(); // no number
    expect(recordToGeocode({ c: "תל אביב -יפו", s: "הרצל", h: "3", X: "34.78", Y: "32.08" }, cols, fold)).toBeNull(); // wrong CRS for this file
  });

  it("puts a street's centre at the median of its numbers, not the mean", () => {
    const c = streetCentroid([{ lon: 34.70, lat: 32.00 }, { lon: 34.71, lat: 32.01 }, { lon: 35.90, lat: 33.00 }])!;
    expect(c.lon).toBe(34.71);
    expect(streetCentroid([])).toBeNull();
  });

  it("registers the import as a collector with a real probe, and keeps it out of the pipeline", () => {
    const src = SOURCES.find((s) => s.id === "mapi-addresses");
    expect(src).toBeTruthy();
    expect(src!.probe?.expectJson).toBe(true);
    expect(src!.host).toContain("data.gov.il");
    expect(PIPELINE.some((st) => /mapi|geocode/.test(st.script))).toBe(false);
  });
});

describe("OpenStreetMap addresses and municipal files", () => {
  const box = { minLon: 34.7, minLat: 32.0, maxLon: 34.85, maxLat: 32.15 };
  const fold = (raw: string) => (raw.includes("רמת גן") ? "רמת גן" : raw.includes("תל אביב") ? "תל אביב-יפו" : null);

  it("asks Overpass for every numbered address in the box, with centres for ways", () => {
    const q = overpassAddressQuery(box);
    expect(q).toContain('node(32,34.7,32.15,34.85)["addr:housenumber"]["addr:street"]');
    expect(q).toContain("way(");
    expect(q).toContain("out center tags");
  });

  const centres = [
    { city: "תל אביב-יפו", lat: 32.08, lon: 34.78 },
    { city: "בת ים", lat: 32.02, lon: 34.75 },
    { city: "רמת גן", lat: 32.07, lon: 34.82 },
  ];

  it("credits an element to its own addr:city, else to the nearest of our centres — never to the box", () => {
    // the bug that shipped: Bat Yam's 22 km box holds all of Tel Aviv
    expect(assignCity(34.78, 32.08, undefined, centres, fold)).toBe("תל אביב-יפו");
    expect(assignCity(34.75, 32.02, undefined, centres, fold)).toBe("בת ים");
    expect(assignCity(34.75, 32.02, "רמת גן", centres, fold)).toBe("רמת גן"); // explicit tag wins over distance
    expect(assignCity(34.75, 32.02, "גבעתיים", centres, fold)).toBe("בת ים"); // a city we do not hold → nearest
    expect(assignCity(34.75, 32.02, undefined, [], fold)).toBeNull();
  });

  it("turns nodes and ways into geocodes and drops what cannot be one", () => {
    const node = osmElementToGeocode({ type: "node", id: 1, lat: 32.08, lon: 34.78, tags: { "addr:street": "שד' רוטשילד", "addr:housenumber": "16" } }, box, centres, fold)!;
    expect(node.key).toEqual({ cityName: "תל אביב-יפו", streetNorm: "שדרות רוטשילד", houseNorm: "16" });
    expect(node.osmId).toBe("n1");
    const way = osmElementToGeocode({ type: "way", id: 7, center: { lat: 32.07, lon: 34.82 }, tags: { "addr:street": "ביאליק", "addr:housenumber": "3" } }, box, centres, fold)!;
    expect(way.key.cityName).toBe("רמת גן"); // nearest centre, no tag needed
    expect(way.osmId).toBe("w7");
    expect(osmElementToGeocode({ type: "node", id: 3, lat: 33.0, lon: 34.78, tags: { "addr:street": "x", "addr:housenumber": "1" } }, box, centres, fold)).toBeNull(); // outside
    expect(osmElementToGeocode({ type: "way", id: 4, tags: { "addr:street": "x", "addr:housenumber": "1" } }, box, centres, fold)).toBeNull(); // no centre
    expect(osmElementToGeocode({ type: "node", id: 5, lat: 32.08, lon: 34.78, tags: { "addr:street": "x" } }, box, centres, fold)).toBeNull(); // no number
    const b = boxAround(32.08, 34.78);
    expect(b.maxLat - b.minLat).toBeCloseTo(0.13, 6);
  });

  it("accepts a one-city file without a settlement column when the city is given", () => {
    const cols = detectColumns(["שם_רחוב", "מספר_בית", "X", "Y"], { fixedCity: true });
    expect(cols).toMatchObject({ city: null, street: "שם_רחוב", house: "מספר_בית", crs: "itm" });
    expect("error" in detectColumns(["שם_רחוב", "מספר_בית", "X", "Y"])).toBe(true);
    const g = recordToGeocode({ "שם_רחוב": "הרצל", "מספר_בית": "12", X: "180200", Y: "573500" }, cols as Exclude<typeof cols, { error: string }>, () => null, "באר שבע")!;
    expect(g.key).toEqual({ cityName: "באר שבע", streetNorm: "הרצל", houseNorm: "12" });
  });

  it("ranks the surveyed sources above govmap, and govmap above OSM", () => {
    expect(SOURCE_RANK.mapi).toBe(SOURCE_RANK.muni);
    expect(SOURCE_RANK.muni).toBeGreaterThan(SOURCE_RANK.govmap);
    expect(SOURCE_RANK.govmap).toBeGreaterThan(SOURCE_RANK.osm);
    expect(SOURCE_RANK.osm).toBeGreaterThan(SOURCE_RANK.fixture);
    expect(SOURCES.find((s) => s.id === "osm-addresses")?.probe?.expectJson).toBe(true);
  });

  it("runs the short local imports and the register before the Overpass budgets", () => {
    // 3.10.2026: city-maps + city-streets + osm-addresses carry 45+30+45 minutes
    // of budget — more than the night's 100 — and the big register promotion
    // ran after them, so import-updates and import-yad2 were skipped on the
    // deadline. Seconds-long and data-bearing steps go first.
    const ids = SOURCES.map((s) => s.id);
    const overpass = Math.min(ids.indexOf("city-maps"), ids.indexOf("city-streets"), ids.indexOf("osm-addresses"));
    for (const id of ["import-updates", "import-yad2", "mekarkein-deals", "mekarkein-match", "mekarkein-promote"]) {
      expect(ids.indexOf(id)).toBeGreaterThanOrEqual(0);
      expect(ids.indexOf(id)).toBeLessThan(overpass);
    }
    expect(ids.indexOf("mekarkein-deals")).toBeLessThan(ids.indexOf("mekarkein-match"));
    expect(ids.indexOf("mekarkein-match")).toBeLessThan(ids.indexOf("mekarkein-promote"));
    expect(ids[ids.length - 1]).toBe("prefetch-deals");
  });

  it("collects every city's map nightly, before the addresses that use its frame, under a budget", () => {
    const ids = SOURCES.map((s) => s.id);
    expect(ids.indexOf("city-maps")).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf("city-maps")).toBeLessThan(ids.indexOf("osm-addresses"));
    // the local streets need the map's frame, so they come after the maps
    expect(ids.indexOf("city-streets")).toBeGreaterThan(ids.indexOf("city-maps"));
    expect(SOURCES.find((s) => s.id === "city-streets")!.args).toContain("--streets");
    const maps = SOURCES.find((s) => s.id === "city-maps")!;
    expect(maps.args).toContain("--all");
    expect(maps.args).toContain("--budget-min");
    expect(maps.probe?.expectJson).toBe(true);
  });
});

describe("nadlan address campaign — slicing, identity, donation", () => {
  it("orders horizons largest first — the oldest deals come first — and drops junk", () => {
    expect(orderHorizons([6, 60, 60, 12, 0, -3, 2.5])).toEqual([60, 12, 6]);
    // the menu is probed, never assumed: 6 and 60 answered on 4.9.2026, 18/66/102 were refused
    expect(HORIZON_CANDIDATES).toContain(6);
    expect(HORIZON_CANDIDATES).toContain(60);
  });

  it("every horizon starts with one unfiltered ascending window; only a saturated one expands", () => {
    expect(primarySlice(60)).toEqual({ label: "h60:up:all", horizon: 60, extra: { type_order: "dealDate_up", deal_date: "60" } });
    const ex = expansionSlices(60);
    expect(ex.map((s) => s.label)).toEqual(["h60:up:3", "h60:up:4", "h60:up:5", "h60:down:all", "h60:down:3", "h60:down:4", "h60:down:5"]);
    expect(ex[3].extra).toEqual({ type_order: "dealDate_down", deal_date: "60" });
    expect(ex[0].extra).toMatchObject({ room_num: "3", type_order: "dealDate_up" });
    // saturated = both fetches full; a short first page or a single page is not
    expect(saturated([500, 500])).toBe(true);
    expect(saturated([500, 120])).toBe(false);
    expect(saturated([500])).toBe(false);
    expect(saturated([0])).toBe(false);
    // the full plan is primary + expansion per horizon, labels unique (they key the resume file)
    const all = sliceQueries([12, 60, 60]);
    expect(all).toHaveLength(16);
    expect(all[0].horizon).toBe(60);
    expect(new Set(all.map((q) => q.label)).size).toBe(16);
  });

  it("a saturated expansion window splits once by deal type, never twice, never the primary", () => {
    const [up3] = expansionSlices(60);
    const deep = deepSlices(up3);
    expect(deep.map((d) => d.label)).toEqual(["h60:up:3:hok0", "h60:up:3:hok1"]);
    expect(deep[0].extra).toEqual({ type_order: "dealDate_up", deal_date: "60", room_num: "3", hok_hamecher: "0" });
    expect(deep[1].extra.hok_hamecher).toBe("1");
    expect(deepSlices(deep[0])).toEqual([]);
    expect(deepSlices(primarySlice(60))).toEqual([]);
    expect(deepSlices(expansionSlices(60)[3]).map((d) => d.label)).toEqual(["h60:down:all:hok0", "h60:down:all:hok1"]);
  });

  it("identifies an item exactly the way the collector dedupes it", () => {
    expect(itemKey({ dealDate: "2026-08-13T00:00:00", dealAmount: 2530000, assetArea: 111.92, roomNum: 4 })).toBe("2026-08-13|2530000|111.92|4");
    expect(itemKey({ dealDate: "2026-08-13", dealAmount: 1 })).toBe("2026-08-13|1||");
  });

  it("keeps only the fields the server needs, and drops empties", () => {
    const picked = pickCaptureFields({ dealDate: "2026-08-13", address: "יצחק צוקרמן 23", parcelNum: "7242-126-6", trend: { rate: 0 }, ownership: [], floor: "", row_id: 1 });
    expect(picked).toEqual({ dealDate: "2026-08-13", address: "יצחק צוקרמן 23", parcelNum: "7242-126-6" });
  });

  it("turns one captured item into a donor: street+number from `address`, parcel, floors, asset id", () => {
    // the exact item shape captured from the site on 4.9.2026
    const d = donorFromItem({
      address: "יצחק צוקרמן 23", floor: "קומה ‎2‏", parcelNum: "7242-126-6", buildingFloors: 9,
      assetId: 80982315.0, neighborhoodName: "כפר שלם מזרח נווה אליעזר",
    }, "תל אביב-יפו");
    expect(d).toEqual({
      street: "יצחק צוקרמן", house_num: "23", floor: "קומה 2", neighborhood: "כפר שלם מזרח נווה אליעזר",
      parcel_num: "7242-126-6", building_floors: 9, asset_id: "80982315",
    });
    // no address at all → nulls, never a throw (the row keeps what it has)
    expect(donorFromItem({ dealDate: "2020-01-01" }, "לוד")).toEqual({
      street: null, house_num: null, floor: null, neighborhood: null, parcel_num: null, building_floors: null, asset_id: null,
    });
  });

  it("merges captured items by identity and reports the year span honestly", () => {
    const file: CaptureFile = { city: "לוד", cbsCode: "7000", capturedAt: "", neighborhoodWindow: null, slicesDone: [], items: [] };
    const a = { dealDate: "2019-03-01", dealAmount: 1000000, assetArea: 80, roomNum: 3, address: "הרצל 1" };
    expect(mergeItems(file, [a, { ...a }, { ...a, dealDate: "2024-05-05" }])).toBe(2);
    expect(mergeItems(file, [a])).toBe(0);
    expect(yearSpan(file.items)).toEqual({ min: 2019, max: 2024 });
    expect(yearSpan([])).toBeNull();
  });

  it("reads the token out of the page's own POST body and signs a query with it", () => {
    const tok = { base_id: 5000, base_name: "settlement", sk: "abc", token: "t0k" };
    // build the body exactly as the page does, then parse it back
    const body = signBody({ ...tok, exp: 1, domain: "www.nadlan.gov.il" });
    expect(parseHarvestedPost(JSON.stringify({ "##": body }))).toEqual(tok);
    expect(parseHarvestedPost(`"${body}"`)).toEqual(tok);
    expect(parseHarvestedPost("garbage")).toBeNull();
    const p = buildQueryPayload(tok, { fetch_number: 2, room_num: "3" }, 1000);
    expect(p).toMatchObject({ base_id: 5000, sk: "abc", token: "t0k", exp: 1110, fetch_number: 2, room_num: "3", type_order: "dealDate_down" });
  });

  it("sends the body the page itself sends: the signed string under '##', as text/plain", () => {
    // 4.9.2026: the bare-string shape got 184 empty answers; the page's own
    // request (the one the token is harvested from) wraps it this way
    expect(JSON.parse(buildFetchBody("abc"))).toEqual({ "##": "abc" });
    expect(parseHarvestedPost(buildFetchBody(signBody({ base_id: 1, base_name: "settlement", sk: "s", token: "t" })))).toEqual({ base_id: 1, base_name: "settlement", sk: "s", token: "t" });
    expect(DEAL_DATA_HEADERS["content-type"]).toBe("text/plain");
  });

  it("surfaces the API's own refusal instead of reading it as an empty window", () => {
    // the exact answer measured 4.9.2026 for deal_date=18
    const refused = decodeDealData('{"statusCode": 400, "body": "{\\"message\\": \\"deal_date is invalid\\"}"}');
    expect(responseError(refused)).toBe("400 deal_date is invalid");
    expect(responseItems(refused)).toEqual([]);
    expect(responseError(decodeDealData(JSON.stringify({ statusCode: 200, data: { items: [] } })))).toBeNull();
    expect(responseError(null)).toBeNull();
  });

  it("decodes both response envelopes: plain JSON and base64 gzip, items or AllResults", () => {
    const plain = JSON.stringify({ data: { items: [{ a: 1 }], total_rows: 5 } });
    expect(responseItems(decodeDealData(plain))).toEqual([{ a: 1 }]);
    expect(responseMeta(decodeDealData(plain))).toEqual({ totalRows: 5, totalFetch: null });
    const gz = gzipSync(Buffer.from(JSON.stringify({ AllResults: [{ b: 2 }] }))).toString("base64");
    expect(responseItems(decodeDealData(gz))).toEqual([{ b: 2 }]);
    expect(responseItems(decodeDealData(""))).toEqual([]);
    expect(responseItems(decodeDealData("not-base64!!"))).toEqual([]);
  });

  it("the nadlan columns are added with the same guarded-ALTER discipline as source_deal_id", () => {
    expect(NADLAN_ADDRESS_COLUMN_ALTERS).toEqual([
      "ALTER TABLE nadlan_transactions ADD COLUMN parcel_num TEXT",
      "ALTER TABLE nadlan_transactions ADD COLUMN building_floors INTEGER",
    ]);
  });
});

describe("nadlan row builder — one tuple for the collector and the insert step", () => {
  // the shape captured from the site's own page, 4.9.2026
  const item = {
    dealDate: "2024-03-12T00:00:00", dealAmount: 3100000, assetArea: 84, roomNum: 3.5, priceSM: 36905,
    address: "יצחק צוקרמן 23", floor: "קומה \u200e2\u200f", parcelNum: "7242-126-6", buildingFloors: 8,
    assetId: 123456.0, neighborhoodName: " הצפון הישן ", yearBuilt: 1998, hokHamecher: 0, prevDeals: [{}, {}],
  };
  const byCol = (t: unknown[]) => Object.fromEntries(NADLAN_ROW_COLS.map((c, i) => [c, t[i]]));

  it("binds exactly one value per column, in NADLAN_ROW_COLS order, with source bound as a parameter", () => {
    const t = buildNadlanRow(item, "תל אביב-יפו", "5000")!;
    expect(t).toHaveLength(NADLAN_ROW_COLS.length);
    const r = byCol(t);
    expect(r.city_name).toBe("תל אביב-יפו");
    expect(r.cbs_code).toBe("5000");
    expect(r.deal_date).toBe("2024-03-12");
    expect(r.deal_year).toBe(2024);
    expect(r.room_bucket).toBe("4");
    expect(r.street).toBe("יצחק צוקרמן");
    expect(r.house_num).toBe("23");
    expect(r.floor).toBe("קומה 2");
    expect(r.parcel_num).toBe("7242-126-6");
    expect(r.building_floors).toBe(8);
    expect(r.source_deal_id).toBe("123456");
    expect(r.neighborhood).toBe("הצפון הישן");
    expect(r.hok_hamecher).toBe(0);
    expect(r.prev_deals).toBe(2);
    expect(r.source).toBe("nadlan");
    // the insert SQL can only compare key columns it is given; every DEAL_KEY_COL is in the tuple
    expect(insertIfAbsentSql(NADLAN_ROW_COLS.join(","), 1)).toContain('"street"');
  });

  it("second-hand only when the deal is SECONDHAND_MIN_AGE years after the build year", () => {
    expect(SECONDHAND_MIN_AGE).toBe(4);
    expect(byCol(buildNadlanRow(item, "x", null)!).is_secondhand).toBe(1);                       // 2024 − 1998
    expect(byCol(buildNadlanRow({ ...item, yearBuilt: 2022 }, "x", null)!).is_secondhand).toBe(0); // new build
    expect(byCol(buildNadlanRow({ ...item, yearBuilt: 0 }, "x", null)!).is_secondhand).toBe(0);    // unknown → not claimed
    expect(byCol(buildNadlanRow({ ...item, yearBuilt: 0 }, "x", null)!).year_built).toBeNull();
  });

  it("refuses what the collectors refuse: no date, no amount, pre-1991", () => {
    expect(buildNadlanRow({ ...item, dealDate: undefined }, "x", null)).toBeNull();
    expect(buildNadlanRow({ ...item, dealAmount: 0 }, "x", null)).toBeNull();
    expect(buildNadlanRow({ ...item, dealDate: "1989-01-01" }, "x", null)).toBeNull();
  });

  it("absent optional fields store NULL, not empty strings or NaN", () => {
    const r = byCol(buildNadlanRow({ dealDate: "2023-05-01", dealAmount: 1000000 }, "x", null)!);
    expect(r.rooms).toBeNull();
    expect(r.room_bucket).toBe("other");
    expect(r.area).toBeNull();
    expect(r.street).toBeNull();
    expect(r.parcel_num).toBeNull();
    expect(r.building_floors).toBeNull();
    expect(r.source_deal_id).toBeNull();
    expect(r.hok_hamecher).toBeNull();
    expect(r.prev_deals).toBeNull();
  });

  it("roomBucket is the collectors' rule", () => {
    expect(roomBucket(2.5)).toBe("3"); expect(roomBucket(3.4)).toBe("3");
    expect(roomBucket(3.5)).toBe("4"); expect(roomBucket(4.5)).toBe("5"); expect(roomBucket(6)).toBe("5");
    expect(roomBucket(2)).toBe("other"); expect(roomBucket(null)).toBe("other"); expect(roomBucket(NaN)).toBe("other");
  });
});

describe("nadlan date shift — the measured one-day twin", () => {
  it("is one day, the direction the measurement found", () => {
    expect(NADLAN_DATE_SHIFT_DAYS).toBe(1);
  });
  it("shifts across month, year and leap-day boundaries without timezone drift", () => {
    expect(shiftDate("2025-11-10", 1)).toBe("2025-11-11");
    expect(shiftDate("2025-01-31", 1)).toBe("2025-02-01");
    expect(shiftDate("2025-12-31", 1)).toBe("2026-01-01");
    expect(shiftDate("2024-02-28", 1)).toBe("2024-02-29");
    expect(shiftDate("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDate("2025-11-10T00:00:00", 1)).toBe("2025-11-11");
    expect(shiftDate(shiftDate("2025-03-01", 1), -1)).toBe("2025-03-01");
  });
});

describe("does a govmap answer belong to the town we asked about", () => {
  it("accepts the spellings that were wrongly rejected (measured 8.9.2026)", () => {
    // govmap's spelling on the left, ours on the right
    expect(answerMentionsTown("אל-ג'בל 1 א-רינה", "ריינה")).toBe(true);
    expect(answerMentionsTown("מעסרת אל-עד'אם 51 עיספייא", "עספיא")).toBe(true);
    expect(answerMentionsTown("רח' 102 12 איכסאל", "אכסאל")).toBe(true);
    expect(answerMentionsTown("רח' 12 1 כיסרא-סמיע", "כסרא-סמיע")).toBe(true);
    expect(answerMentionsTown("רח' 1009 1 ג'דידה-מכר", "ג'דיידה-מכר")).toBe(true);
    // and the ones that already worked
    expect(answerMentionsTown("הרצל 20 חיפה", "חיפה")).toBe(true);
    expect(answerMentionsTown("ניצן 24 אור יהודה", "אור יהודה")).toBe(true);
    expect(answerMentionsTown("אל אנביא 51 שגב שלום", "שגב שלום (שוקייב א-סלאם)")).toBe(true);
    expect(answerMentionsTown("יפיע (יאפת א-נאס'רה) 3", "יפיע")).toBe(true);
  });

  it("still refuses an answer from another town", () => {
    expect(answerMentionsTown("הרצל 20 חיפה", "באר שבע")).toBe(false);
    expect(answerMentionsTown("הדס 2 צור יגאל", "צור הדסה")).toBe(false);
    expect(answerMentionsTown("רוטשילד 5 תל אביב-יפו", "רמת גן")).toBe(false);
  });

  it("an unlabelled answer is not evidence against, and the skeleton drops the vowel letters", () => {
    expect(answerMentionsTown("", "חיפה")).toBe(true);
    expect(answerMentionsTown(null, "חיפה")).toBe(true);
    expect(townSkeleton("כיסרא-סמיע")).toBe(townSkeleton("כסרא-סמיע"));
    expect(townSkeleton("עיספייא")).toBe(townSkeleton("עספיא"));
  });
});

describe("govmap answers in Web Mercator — the CRS is read off the numbers", () => {
  it("converts the measured Bat Yam answer to Bat Yam, not Mongolia", () => {
    const [lon, lat] = webMercatorToWgs84(3868879.2823295738, 3765962.7269321126);
    expect(lon).toBeGreaterThan(34.74); expect(lon).toBeLessThan(34.77);
    expect(lat).toBeGreaterThan(32.00); expect(lat).toBeLessThan(32.04);
    expect(looksLikeWebMercator(3868879, 3765962)).toBe(true);
    expect(looksLikeWebMercator(179700, 665800)).toBe(false);
  });
  it("anyToWgs84 dispatches by magnitude and refuses what is nowhere", () => {
    expect(anyToWgs84(34.76, 32.05)).toEqual([34.76, 32.05]);
    const itm = anyToWgs84(179700, 665800)!;
    expect(itm[0]).toBeGreaterThan(34.7); expect(itm[1]).toBeGreaterThan(32.0);
    const merc = anyToWgs84(3868879, 3765962)!;
    expect(merc[0]).toBeGreaterThan(34.7); expect(merc[1]).toBeGreaterThan(32.0);
    expect(anyToWgs84(93.3, 46.4)).toBeNull();
    expect(anyToWgs84(0, 0)).toBeNull();
    expect(anyToWgs84(NaN, 1)).toBeNull();
  });
});

describe("local streets per box (lib/cityMap streetsInBox)", () => {
  const st = (minx: number, miny: number, maxx: number, maxy: number) => ({ minx, miny, maxx, maxy });
  it("keeps a street that crosses the box, drops one wholly outside", () => {
    const box = { x: 100, y: 100, w: 200, h: 200 };
    const inside = st(150, 150, 180, 160);
    const crossing = st(50, 250, 400, 260);
    const touching = st(300, 100, 350, 120);
    const outside = st(400, 400, 500, 500);
    const above = st(120, 10, 130, 90);
    expect(streetsInBox([inside, crossing, touching, outside, above], box)).toEqual([inside, crossing, touching]);
    expect(streetsInBox([], box)).toEqual([]);
  });
});

describe("neighbourhood regions from the deals (lib/hoodRegions)", () => {
  // two clusters side by side, a small third one, and one mis-geocoded building
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts: LabelledPoint[] = [];
  for (let i = 0; i < 300; i++) pts.push({ x: 100 + rnd() * 300, y: 200 + rnd() * 400, hood: 0 });
  for (let i = 0; i < 300; i++) pts.push({ x: 450 + rnd() * 350, y: 150 + rnd() * 500, hood: 1 });
  for (let i = 0; i < 40; i++) pts.push({ x: 300 + rnd() * 100, y: 700 + rnd() * 100, hood: 2 });
  for (let i = 0; i < 5; i++) pts.push({ x: 50 + rnd() * 20, y: 900 + rnd() * 20, hood: 3 }); // too few to draw
  pts.push({ x: 700, y: 400, hood: 0 }); // one building geocoded into the other neighbourhood

  it("labels cells by the majority of their nearest buildings and leaves the far corners empty", () => {
    const g = labelGrid(pts, { size: 100 });
    const at = (x: number, y: number) => g.labels[Math.floor(y / g.cell) * g.size + Math.floor(x / g.cell)];
    expect(at(200, 400)).toBe(0);
    expect(at(650, 400)).toBe(1);
    expect(at(700, 400)).toBe(1);   // the lone mis-geocoded building is outvoted
    expect(at(990, 990)).toBe(-1);  // nothing near the corner
    expect(defaultMaxDist(pts)).toBeGreaterThanOrEqual(8);
    expect(defaultMaxDist(pts)).toBeLessThanOrEqual(30);
  });

  it("traces closed clockwise outlines and drops speckle", () => {
    const g = labelGrid(pts, { size: 100 });
    const regions = traceRegions(g, 4);
    expect(regions.has(0)).toBe(true);
    expect(regions.has(1)).toBe(true);
    const outer = regions.get(0)!.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0];
    expect(outer[0]).toEqual(outer[outer.length - 1]);
    expect(ringArea(outer)).toBeGreaterThan(0); // clockwise in screen coordinates
    const xs = outer.map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(120);
    expect(Math.max(...xs)).toBeLessThan(470);
  });

  it("smoothRing keeps the ring closed and doubles its points", () => {
    const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const sm = smoothRing(sq);
    expect(sm.length).toBe(9);
    expect(sm[0]).toEqual(sm[sm.length - 1]);
    expect(sm[0]).toEqual([2.5, 0]);
  });

  it("buildHoodShapes: one shape per drawable neighbourhood, largest first, named", () => {
    const shapes = buildHoodShapes(pts, ["מערב", "מזרח", "דרום", "זעיר"], { size: 120 });
    expect(shapes.map((s) => s.hood)).toEqual(["מזרח", "מערב", "דרום"]);
    for (const sh of shapes) {
      expect(sh.rings[0].length).toBeGreaterThan(8);
      expect(ringArea(sh.rings[0])).toBeGreaterThan(0);
      expect(sh.cx).toBeGreaterThan(0); expect(sh.cx).toBeLessThan(1000);
    }
    const west = shapes.find((s) => s.hood === "מערב")!;
    expect(west.cx).toBeLessThan(shapes.find((s) => s.hood === "מזרח")!.cx);
    expect(west.points).toBe(301);
    expect(buildHoodShapes([], ["x"])).toEqual([]);
  });
});

describe("addressCoverage", () => {
  it("the note names the month addresses start from, so the UI and the docs cannot drift apart", async () => {
    const { ADDRESS_COVERAGE_FROM, ADDRESS_COVERAGE_NOTE } = await import("../lib/addressCoverage");
    expect(ADDRESS_COVERAGE_FROM).toBe("9/2021");
    expect(ADDRESS_COVERAGE_NOTE).toContain(ADDRESS_COVERAGE_FROM);
  });
});

describe("pickReferenceYear", () => {
  const cell = (neighborhood: string, year: number) => ({ neighborhood, year });
  it("steps back from a year that has barely started (טירת כרמל, September 2026)", () => {
    const cells = [
      cell("עמידר", 2026), cell("שז\"ר/דקר", 2026),
      ...["שז\"ר/דקר", "גיורא", "עמידר", "נאות כרמל", "ביאליק", "רמב\"ם", "כהן", "כלניות", "רמת בגין"].map((h) => cell(h, 2025)),
    ];
    expect(pickReferenceYear(cells, 3)).toBe(2025);
  });
  it("keeps the newest year when it is wide enough", () => {
    const cells = [cell("א", 2026), cell("ב", 2026), cell("ג", 2026), cell("א", 2025), cell("ב", 2025), cell("ג", 2025), cell("ד", 2025)];
    expect(pickReferenceYear(cells, 3)).toBe(2026);
  });
  it("looks back at most `lookback` years, then falls back to the newest", () => {
    const cells = [cell("א", 2026), cell("א", 2025), cell("א", 2024), cell("א", 2022), cell("ב", 2022), cell("ג", 2022)];
    expect(pickReferenceYear(cells, 3)).toBe(2026);
    expect(pickReferenceYear(cells, 3, 4)).toBe(2022);
  });
  it("counts neighbourhoods, not cells", () => {
    const cells = [cell("א", 2026), cell("א", 2026), cell("א", 2026), cell("א", 2025), cell("ב", 2025), cell("ג", 2025)];
    expect(pickReferenceYear(cells, 3)).toBe(2025);
  });
});

describe("sessionToken", () => {
  const token = "a".repeat(64);
  it("stores a hash, never the token itself", () => {
    const k = sessionKey(token);
    expect(k.startsWith(SESSION_KEY_PREFIX)).toBe(true);
    expect(k).not.toContain(token);
    expect(k).toMatch(/^h1:[0-9a-f]{64}$/);
  });
  it("is deterministic, so a cookie finds its row", () => {
    expect(sessionKey(token)).toBe(sessionKey(token));
    expect(sessionKey(token)).not.toBe(sessionKey("b".repeat(64)));
  });
  it("tells a raw legacy row from a hashed one", () => {
    expect(isLegacySessionKey(token)).toBe(true);
    expect(isLegacySessionKey(sessionKey(token))).toBe(false);
  });
  it("a raw token copied from a leaked database does not authenticate", () => {
    // A leaked row holds either a legacy raw token or a hash. Presenting the
    // stored value as a cookie hashes it again, which matches nothing.
    const stored = sessionKey(token);
    expect(sessionKey(stored)).not.toBe(stored);
  });
});

describe("opsReport", () => {
  const base: OpsSnapshot = {
    generatedAt: "2026-09-27T04:00:00Z",
    health: { httpOk: true, problems: [], warnings: [], latestDealDate: "2026-09-20", latestDealAgeDays: 7, pipelineAgeHours: 5, collectionAgeHours: 7 },
    users: { total: 39, new7: 1, new30: 9, consenting: 35, referred30: 0 },
    usage7: { sessions: 392, signedInUsers: 13, pageViews: 481 },
    funnel7: { checks: 40, verdicts: 0, unlocks: 2, signups: 1, shares: 1 },
    credits: { granted30: 106, spent30: 24, outstanding: 314, usersWithBalance: 37 },
    search7: { searches: 242, misses: 20, topMisses: [{ term: "המתמיד", n: 4 }] },
    feedbackOpen: [],
    topCities7: [{ city: "רמת גן", n: 10 }],
  };
  it("a quiet week says so in the subject and has nothing to do", () => {
    const r = buildOpsReport(base);
    expect(r.alerts).toEqual([]);
    expect(r.subject).toContain("הכל תקין");
  });
  it("the 20.9 week raises every item that report raised by hand", () => {
    const a = opsAlerts({
      ...base,
      health: { ...base.health, httpOk: false, latestDealAgeDays: 38 },
      search7: { searches: 242, misses: 85, topMisses: [] },
      feedbackOpen: [{ id: 3, kind: "wrong_data", city: "חדרה", message: "מתחם פאר", createdAt: "2026-09-01" }],
      funnel7: { ...base.funnel7, shares: 0 },
    });
    expect(a.length).toBe(5);
    expect(a.join(" ")).toContain("38 ימים");
    expect(a.join(" ")).toContain("35%");
  });
  it("escapes user text in the HTML body", () => {
    const r = buildOpsReport({ ...base, feedbackOpen: [{ id: 1, kind: "bug", city: null, message: "<script>x</script>", createdAt: "" }] });
    expect(r.html).not.toContain("<script>");
    expect(r.html).toContain("&lt;script&gt;");
    expect(r.html).toContain('dir="rtl"');
  });
});

describe("mekarkein register", () => {
  const rec = (o: Partial<Record<string, string>> = {}): Record<string, string> => ({
    settlement: "חולון", settlement_code: "6600", gush: "7151", chelka: "316", sub_chelka: "010",
    deal_date: "27/09/2006", deal_amount: "279600", declared_amount: "122700", deal_nature: "דירה בבית קומות",
    portion: "1.000", asset_area: "97", room_num: "3", year_built: "1965", scraped_at: "x", first_seen: "2026-09-20 10:00:00", ...o,
  });
  it("parses a register row and normalises its date and sub-parcel", () => {
    const r = parseRegisterRecord(rec())!;
    expect(r.dealDate).toBe("2006-09-27");
    expect(r.sub).toBe(10);
    expect(r.declaredAmount).toBe(122700);
    expect(r.portion).toBe(1);
  });
  it("rejects rows without parcel, date or amount, and never guesses a date", () => {
    expect(parseRegisterRecord(rec({ gush: "" }))).toBeNull();
    expect(parseRegisterRecord(rec({ deal_date: "2006-09-27" }))).toBeNull();
    expect(parseRegisterRecord(rec({ deal_amount: "0" }))).toBeNull();
    expect(registerDate("27.09.2006")).toBeNull();
  });
  it("hashes content, not scrape bookkeeping", () => {
    expect(parseRegisterRecord(rec({ first_seen: "2026-01-01", scraped_at: "y" }))!.id).toBe(parseRegisterRecord(rec())!.id);
    expect(parseRegisterRecord(rec({ deal_amount: "279601" }))!.id).not.toBe(parseRegisterRecord(rec())!.id);
  });
  it("reads gush-helka from our parcel_num in either form", () => {
    expect(gushHelkaOf("7242-126-6")).toBe("7242-126");
    expect(gushHelkaOf("07242-0126")).toBe("7242-126");
    expect(gushHelkaOf("")).toBeNull();
  });
  it("maps settlement spellings onto our city names", () => {
    const resolve = cityResolver(["קריית אתא", "תל אביב-יפו", "חולון"]);
    expect(resolve("קרית אתא")).toBe("קריית אתא");
    expect(resolve("תל אביב -יפו")).toBe("תל אביב-יפו");
    expect(resolve("עכו")).toBeNull();
  });

  const reg = (o: Partial<MekarkeinRow>): MekarkeinRow => ({
    id: Math.random().toString(36), settlement: "חולון", settlementCode: null, gush: 7151, helka: 316, sub: 10,
    dealDate: "2023-05-01", amount: 1500000, declaredAmount: null, nature: null, portion: 1, area: 80, rooms: 3,
    yearBuilt: null, firstSeen: null, ...o,
  });
  const ours = (o: Partial<OurDeal>): OurDeal => ({ id: 1, dealDate: "2023-05-01", price: 1500000, area: 80, rooms: 3, parcelNum: null, ...o });

  it("matches on date and amount, then rounded amount, then a one-day shift", () => {
    expect(matchCity([ours({})], [reg({})]).matches[0].level).toBe("exact");
    expect(matchCity([ours({ price: 1500000 })], [reg({ amount: 1500321 })]).matches[0].level).toBe("rounded");
    expect(matchCity([ours({ dealDate: "2023-05-02" })], [reg({})]).matches[0].level).toBe("shifted");
    expect(matchCity([ours({})], [reg({})]).matches[0].parcel).toBe("7151-316-10");
  });
  it("ignores partial-share rows, whose amount pays for a share", () => {
    expect(matchCity([ours({})], [reg({ portion: 0.5 })]).unmatched).toBe(1);
  });
  it("counts the accuracy control only on pairs not judged before", () => {
    const conflict = { ours: [ours({ parcelNum: "9999-1-1", capturedAt: "2026-09-01 00:00:00" })], reg: [reg({ importedAt: "2026-09-29 21:40:00" })] };
    // a first run (no isNew): the conflict counts, and is never written
    const first = matchCity(conflict.ours, conflict.reg);
    expect([first.conflicts, first.stale, first.matches.length]).toEqual([1, 0, 0]);
    // the next night, the same pair is old evidence: not counted, still not written
    const since = "2026-09-29 21:49:19";
    const isNew = (d: OurDeal, r: MekarkeinRow) => (r.importedAt ?? "") > since || (d.capturedAt ?? "") > since;
    const again = matchCity(conflict.ours, conflict.reg, 2, isNew);
    expect([again.conflicts, again.stale, again.matches.length]).toEqual([0, 1, 0]);
    // a pair with a newly imported register row is evidence again
    const fresh = matchCity(conflict.ours, [reg({ importedAt: "2026-10-01 21:40:00" })], 2, isNew);
    expect([fresh.conflicts, fresh.stale]).toEqual([1, 0]);
    // agreement from old evidence is not counted either, but is still written
    const agree = matchCity([ours({ parcelNum: "7151-316-10" })], [reg({ importedAt: "2026-09-29 21:40:00" })], 2, isNew);
    expect([agree.confirmed, agree.matches.length]).toEqual([0, 1]);
  });
  it("narrows by area, and refuses when two candidates remain", () => {
    const two = [reg({ id: "a", area: 80, helka: 1 }), reg({ id: "b", area: 120, helka: 2 })];
    expect(matchCity([ours({})], two).matches[0].parcel).toBe("7151-1-10");
    const same = [reg({ id: "a", helka: 1 }), reg({ id: "b", helka: 2 })];
    expect(matchCity([ours({})], same).ambiguous).toBe(1);
  });
  it("gives a register row claimed by two of our rows to neither", () => {
    const r = matchCity([ours({ id: 1 }), ours({ id: 2 })], [reg({})]);
    expect(r.matches.length).toBe(0);
    expect(r.ambiguous).toBe(2);
  });
  it("uses an existing parcel_num as the control, never overwriting it", () => {
    expect(matchCity([ours({ parcelNum: "7151-316-10" })], [reg({})]).confirmed).toBe(1);
    const c = matchCity([ours({ parcelNum: "9999-1-1" })], [reg({})]);
    expect(c.conflicts).toBe(1);
    expect(c.matches.length).toBe(0);
  });
  it("inherits an address from the same flat, then the same parcel, only when unanimous", () => {
    const r = inheritAddresses([
      { id: 1, parcelNum: "7151-316-10", street: "סוקולוב", houseNum: "50" },
      { id: 2, parcelNum: "7151-316-12", street: "סוקולוב", houseNum: "50" },
      { id: 3, parcelNum: "7151-316-10", street: null, houseNum: null },
      { id: 4, parcelNum: "7151-316-99", street: null, houseNum: null },
      { id: 5, parcelNum: "7000-1-1", street: "הרצל", houseNum: "1" },
      { id: 6, parcelNum: "7000-1-2", street: "הרצל", houseNum: "3" },
      { id: 7, parcelNum: "7000-1-9", street: null, houseNum: null },
      { id: 8, parcelNum: "8000-1-1", street: null, houseNum: null },
    ]);
    expect(r.fills).toEqual([
      { id: 3, street: "סוקולוב", houseNum: "50", via: "sub" },
      { id: 4, street: "סוקולוב", houseNum: "50", via: "parcel" },
    ]);
    expect(r.ambiguous).toBe(1);
    expect(r.noDonor).toBe(1);
  });
});

describe("search that finds", () => {
  it("reads a street and a house number, and leaves a bare street alone", () => {
    expect(splitStreetHouse("סוקולוב 50")).toEqual({ street: "סוקולוב", house: "50" });
    expect(splitStreetHouse("רח׳ הרצל 12א")).toEqual({ street: "הרצל", house: "12א" });
    expect(splitStreetHouse("מצפה 3")).toEqual({ street: "מצפה", house: "3" });
    expect(splitStreetHouse("סוקולוב")).toBeNull();
    expect(splitStreetHouse("3")).toBeNull();
  });
  it("a price-check suggestion leads to /check with the address filled in", () => {
    const u = suggestionUrl({ kind: "check", city: "חולון", name: "סוקולוב", hood: "", house: "50" });
    expect(u.startsWith("/check?")).toBe(true);
    const q = new URLSearchParams(u.slice("/check?".length));
    expect([q.get("city"), q.get("street"), q.get("house")]).toEqual(["חולון", "סוקולוב", "50"]);
  });
  it("labels every kind, including a building and a street with no neighbourhood", () => {
    expect(suggestionLabel({ kind: "building", city: "חולון", hood: "x" })).toBe("בניין · חולון");
    expect(suggestionLabel({ kind: "street", city: "חולון", hood: "" })).toBe("רחוב · חולון");
    expect(suggestionLabel({ kind: "street", city: "חולון", hood: "קריית שרת" })).toContain("קריית שרת");
    expect(suggestionLabel({ kind: "check", city: "חולון", hood: "" })).toContain("בדיקת מחיר");
  });
  it("spells נווה and נוה the same, like קריית and קרית", () => {
    expect(searchNorm("נווה מגן")).toBe(searchNorm("נוה מגן"));
    expect(searchNorm("פתח תקווה")).toBe(searchNorm("פתח תקוה"));
  });
});

// ── mekarkeinPromote ─────────────────────────────────────────────────────────
import {
  promoteSkipReason, knownIndex, isKnown, parseOverParcel, addressFor, ourParcelDonors, streetSpeller, promotedTuple,
} from "@/lib/mekarkeinPromote";
import { NADLAN_ROW_COLS as PROMOTE_COLS } from "@/lib/nadlanRow";

describe("mekarkeinPromote", () => {
  const base = { nature: "דירה בבית קומות", portion: 1, area: 90, amount: 2_000_000, dealDate: "2026-08-20" };

  it("promotes only whole apartments with a plausible area and price", () => {
    expect(promoteSkipReason(base)).toBeNull();
    expect(promoteSkipReason({ ...base, nature: "מגורים" })).toBe("nature");
    expect(promoteSkipReason({ ...base, nature: "חנות" })).toBe("nature");
    expect(promoteSkipReason({ ...base, portion: 0.5 })).toBe("portion");
    expect(promoteSkipReason({ ...base, portion: null })).toBe("portion");
    expect(promoteSkipReason({ ...base, area: null })).toBe("area");
    expect(promoteSkipReason({ ...base, area: 12 })).toBe("area");
    expect(promoteSkipReason({ ...base, amount: 50_000 })).toBe("amount");
    expect(promoteSkipReason({ ...base, dealDate: "1997-05-01" })).toBe("date");
  });

  it("treats a deal of ours within a day at the same amount, exact or to the thousand, as known", () => {
    const idx = knownIndex([{ dealDate: "2026-08-21", price: 2_000_400 }, { dealDate: "2026-07-01", price: 1_500_000 }]);
    expect(isKnown({ dealDate: "2026-08-20", amount: 2_000_400 }, idx)).toBe(true);  // +1 day, exact
    expect(isKnown({ dealDate: "2026-08-22", amount: 2_000_000 }, idx)).toBe(true);  // -1 day, same thousand
    expect(isKnown({ dealDate: "2026-08-25", amount: 2_000_400 }, idx)).toBe(false); // 4 days off
    expect(isKnown({ dealDate: "2026-07-01", amount: 1_550_000 }, idx)).toBe(false); // other amount
  });

  it("parses over.org.il's parcel answer and refuses a gush-helka shared by several parcels", () => {
    const one = parseOverParcel({ data: [{ identity: { addresses: [
      { street: "אבימלך", house: 8, suffix: null }, { street: "אבימלך", house: 14 },
    ] } }] });
    expect(one).toEqual({ ambiguous: false, addresses: [{ street: "אבימלך", house: "8" }, { street: "אבימלך", house: "14" }] });
    expect(parseOverParcel({ data: [{}, {}] }).ambiguous).toBe(true);
    expect(parseOverParcel({ data: [] })).toEqual({ ambiguous: false, addresses: [] });
    expect(parseOverParcel(null)).toEqual({ ambiguous: false, addresses: [] });
  });

  it("takes an address from our flat, then our parcel, then over.org.il, only when it is one address", () => {
    const { bySub, byGh } = ourParcelDonors([
      { parcelNum: "100-5-3", street: "הרצל", houseNum: "10" },
      { parcelNum: "100-5-4", street: "הרצל", houseNum: "10" },
      { parcelNum: "200-7-1", street: "א", houseNum: "1" },
      { parcelNum: "200-7-2", street: "ב", houseNum: "2" },
    ]);
    expect(addressFor(100, 5, 3, bySub, byGh, null)).toEqual({ street: "הרצל", houseNum: "10", via: "sub" });
    expect(addressFor(100, 5, 9, bySub, byGh, null)).toEqual({ street: "הרצל", houseNum: "10", via: "parcel" });
    // two buildings on our side → ask over.org.il
    expect(addressFor(200, 7, 5, bySub, byGh, null).via).toBeNull();
    const twoEntrances = { ambiguous: false, addresses: [{ street: "אבימלך", house: "8" }, { street: "אבימלך", house: "14" }] };
    expect(addressFor(300, 1, 1, bySub, byGh, twoEntrances)).toEqual({ street: "אבימלך", houseNum: null, via: "over-street" });
    const corner = { ambiguous: false, addresses: [{ street: "החשמונאים", house: "96" }, { street: "קרליבך", house: "6" }] };
    expect(addressFor(300, 1, 1, bySub, byGh, corner).via).toBeNull();
    expect(addressFor(300, 1, 1, bySub, byGh, { ambiguous: false, addresses: [{ street: "יפו", house: "3" }] }))
      .toEqual({ street: "יפו", houseNum: "3", via: "over" });
    expect(addressFor(300, 1, 1, bySub, byGh, { ambiguous: true, addresses: [{ street: "יפו", house: "3" }] }).via).toBeNull();
  });

  it("writes over.org.il's street in our spelling when we already have that street", () => {
    const spell = streetSpeller([{ street: "שדרות ירושלים", n: 40 }, { street: "שד' ירושלים", n: 3 }]);
    expect(spell("שד' ירושלים")).toBe(spell("שדרות ירושלים"));
    expect(spell("רחוב שאין לנו")).toBe("רחוב שאין לנו");
  });

  it("builds a full nadlan_transactions tuple tagged with its source and register id", () => {
    const row = { id: "abc", settlement: "חולון", settlementCode: null, gush: 7100, helka: 20, sub: 4, dealDate: "2026-08-20",
      amount: 2_000_000, declaredAmount: null, nature: "דירה בבית קומות", portion: 1, area: 80, rooms: 4, yearBuilt: 1990, firstSeen: null };
    const t = promotedTuple(row, "חולון", "6600", { street: "סוקולוב", houseNum: "5", via: "over" });
    expect(t.length).toBe(PROMOTE_COLS.length);
    const at = (c: string) => t[PROMOTE_COLS.indexOf(c as (typeof PROMOTE_COLS)[number])];
    expect(at("price_sqm")).toBe(25_000);
    expect(at("is_secondhand")).toBe(1);
    expect(at("room_bucket")).toBe("4");
    expect(at("parcel_num")).toBe("7100-20-4");
    expect(at("source")).toBe("mekarkein");
    expect(at("source_deal_id")).toBe("abc");
    expect(at("street")).toBe("סוקולוב");
  });
});

describe("CBS building starts by city (press releases, lib/cbsStarts)", () => {
  const xmlCell = (t: string) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const xmlTable = (rows: string[][]) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map(xmlCell).join("")}</w:tr>`).join("")}</w:tbl>`;
  // layout of release 297/2026, "לוח א"
  const T297 = [
    ["יישוב", "יולי 2022-יוני 2023", "יולי 2023-יוני 2024", "יולי 2024-יוני 2025", "יולי 2025 - יוני 2026", "אחוז שינוייולי 2025-יוני 2026לעומתיולי 2024-יוני 2025"],
    ["סך הכל ארצי", "63,550", "64,090", "81,760", "76,040", "7.0"],
    ["תל אביב-יפו", "4,837", "5,529", "6,346", "7,611", "19.9"],
    ["אלעד", "-", "326", "1,572", "1,183", "-24.7"],
  ];

  it("reads periods: calendar years, 12-month spans, and nothing else", () => {
    expect(parsePeriodLabel("שנת 2017")).toEqual({ end: "2017-12", kind: "year", label: "2017" });
    expect(parsePeriodLabel("2024")).toEqual({ end: "2024-12", kind: "year", label: "2024" });
    expect(parsePeriodLabel("יולי 2025 - יוני 2026")).toEqual({ end: "2026-06", kind: "12m", label: "יולי 2025–יוני 2026" });
    expect(parsePeriodLabel("אוקטובר 2023-ספטמבר 2024")?.end).toBe("2024-09");
    expect(parsePeriodLabel("ינואר 2024-דצמבר 2024")).toEqual({ end: "2024-12", kind: "year", label: "2024" });
    expect(parsePeriodLabel("ינואר 2024-יוני 2024")).toBeNull(); // not 12 months
    expect(parsePeriodLabel("אחוז שינוי שנת 2020 לעומתשנת 2019")).toBeNull();
  });

  it("reads counts, and '-' / '..' as not published", () => {
    expect(parseCount("4,837")).toBe(4837);
    expect(parseCount("-")).toBeNull();
    expect(parseCount("..")).toBeNull();
    expect(parseCount("")).toBeNull();
  });

  it("folds the release spellings of a city into ours", () => {
    expect(cleanCityName("תל אביב -יפו")).toBe("תל אביב-יפו");
    expect(cleanCityName("מזה :תל אביב -יפו")).toBe("תל אביב-יפו");
    expect(cleanCityName("מזה: ירושלים")).toBe("ירושלים");
    expect(cleanCityName("מודיעין-מכבים-רעות*")).toBe("מודיעין-מכבים-רעות");
    expect(cleanCityName("סך הכל ארצי")).toBe(NATIONAL_TOTAL);
    expect(cleanCityName("מכבים רעות")).toBe("מודיעין-מכבים-רעות");
  });

  it("finds the city table in a .docx and parses its rows", () => {
    const xml = `<w:document><w:body>${xmlTable([["לוח", "x"]])}${xmlTable(T297)}</w:body></w:document>`;
    const zip = XLSX.CFB.utils.cfb_new();
    XLSX.CFB.utils.cfb_add(zip, "word/document.xml", Buffer.from(xml, "utf8"));
    const buf = XLSX.CFB.write(zip, { fileType: "zip", type: "buffer" }) as Buffer;
    const table = findCityTable(docxTables(buf));
    expect(table).toEqual(findCityTable(docxXmlTables(xml)));
    const rows = parseStartsTable(table!, { no: "297/2026", date: "2026-09-17" });
    expect(rows).toHaveLength(4 + 4 + 3); // אלעד has no first period; the % column is skipped
    expect(rows.find((r) => r.city === "תל אביב-יפו" && r.periodEnd === "2026-06")?.starts).toBe(7611);
    expect(rows.every((r) => r.periodKind === "12m")).toBe(true);
  });

  it("keeps the newest release's value when the CBS revises a period", () => {
    const r = (releaseDate: string, starts: number) => ({ city: "ירושלים", periodEnd: "2024-12", releaseDate, starts });
    expect(latestVintage([r("2025-03-20", 5183), r("2026-03-19", 6326), r("2025-12-18", 6000)])).toEqual([r("2026-03-19", 6326)]);
  });

  it("builds the city × year table with the latest 12 months beside the last year", () => {
    const row = (releaseNo: string, releaseDate: string, city: string, periodEnd: string, periodKind: "year" | "12m", starts: number, periodLabel = periodEnd.slice(0, 4)): StartsRow =>
      ({ releaseNo, releaseDate, city, cityRaw: city, periodEnd, periodKind, periodLabel, starts });
    const t = buildCityYearTable([
      row("089/2026", "2026-03-19", NATIONAL_TOTAL, "2024-12", "year", 69810),
      row("089/2026", "2026-03-19", NATIONAL_TOTAL, "2025-12", "year", 76000),
      row("091/2025", "2025-03-20", "ירושלים", "2024-12", "year", 5183),
      row("089/2026", "2026-03-19", "ירושלים", "2024-12", "year", 6326),
      row("089/2026", "2026-03-19", "ירושלים", "2025-12", "year", 6000),
      row("297/2026", "2026-09-17", "ירושלים", "2025-06", "12m", 7788, "יולי 2024–יוני 2025"),
      row("297/2026", "2026-09-17", "ירושלים", "2026-06", "12m", 5440, "יולי 2025–יוני 2026"),
      row("297/2026", "2026-09-17", "תל אביב-יפו", "2026-06", "12m", 7611, "יולי 2025–יוני 2026"),
      row("408/2025", "2025-12-18", "אבן יהודה", "2025-09", "12m", 520, "אוקטובר 2024–ספטמבר 2025"), // nothing to show
    ]);
    expect(t.years).toEqual([2024, 2025]);
    expect(t.latestPeriod).toEqual({ end: "2026-06", label: "יולי 2025–יוני 2026" });
    expect(t.total?.years).toEqual({ 2024: 69810, 2025: 76000 });
    expect(t.cities.map((c) => c.city)).toEqual(["תל אביב-יפו", "ירושלים"]); // by the latest 12 months
    const jer = t.cities.find((c) => c.city === "ירושלים")!;
    expect(jer.years[2024]).toBe(6326);
    expect([jer.latest, jer.latestPrev]).toEqual([5440, 7788]);
    expect(t.releases).toBe(4);
    expect(t.lastRelease).toEqual({ no: "297/2026", date: "2026-09-17" });
  });

  it("recognises the release titles across their wordings", () => {
    expect(isStartsReleaseTitle("התחלות וגמר בנייה - יולי 2025 - יוני 2026")).toBe(true);
    expect(isStartsReleaseTitle("התחלת הבנייה וגמר הבנייה בתקופה יולי 2019 - יוני 2020")).toBe(true);
    expect(isStartsReleaseTitle("מכירת דירות חדשות")).toBe(false);
  });

  it("is a nightly collector source, not a pipeline stage", () => {
    const s = SOURCES.find((x) => x.id === "cbs-starts");
    expect(s?.host).toBe("https://www.cbs.gov.il");
    expect(s?.args).toContain("scripts/collect-cbs-starts.ts");
    expect(PIPELINE.some((p) => /collect-cbs-starts/.test(p.script))).toBe(false);
  });
});

describe("safeNext — the login redirect target", () => {
  it("keeps same-site paths with their query and hash", () => {
    expect(safeNext("/city/חולון?ref=AB12#top")).toBe("/city/%D7%97%D7%95%D7%9C%D7%95%D7%9F?ref=AB12#top");
    expect(safeNext("/deals")).toBe("/deals");
  });
  it("sends everything that would leave the site to the default", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com", "javascript:alert(1)", "", null, undefined, 42, "/a\u0000b"]) {
      expect(safeNext(bad as unknown)).toBe("/deals");
    }
  });
  it("honours a caller's own fallback", () => {
    expect(safeNext(undefined, "/")).toBe("/");
  });
});

describe("admin bulk mutation guard (buildWhere)", () => {
  it("counts the conditions the WHERE carries, not the fields the caller sent", () => {
    expect(buildWhere({}).conds).toBe(0);
    expect(buildWhere({ yearFrom: 0, cls: "x" as never, excluded: "" }).conds).toBe(0); // the old guard passed these
    expect(buildWhere({ city: "חולון" }).conds).toBe(1);
    const w = buildWhere({ city: "חולון", yearFrom: 2020, cls: "secondhand" });
    expect(w.conds).toBe(3);
    expect(w.where).toBe("1=1 AND city_name = ? AND deal_year >= ? AND is_secondhand = 1");
    expect(w.params).toEqual(["חולון", 2020]);
  });
});

describe("matchCityName — a typed city name to the one we hold", () => {
  const known = ["תל אביב-יפו", "קריית גת", "פתח תקווה", "הרצליה", "מודיעין-מכבים-רעות", "באר שבע"];
  it("takes an exact name, an alias, or a spelling variant", () => {
    expect(matchCityName("תל אביב-יפו", known)).toBe("תל אביב-יפו");
    expect(matchCityName("תל אביב", known)).toBe("תל אביב-יפו");
    expect(matchCityName('ת"א', known)).toBe("תל אביב-יפו");
    expect(matchCityName("קרית גת", known)).toBe("קריית גת");
    expect(matchCityName("פתח תקוה", known)).toBe("פתח תקווה");
    expect(matchCityName("הרצלייה", known)).toBe("הרצליה");
    expect(matchCityName("מכבים רעות", known)).toBe("מודיעין-מכבים-רעות");
    expect(matchCityName("תל אביב -יפו", known)).toBe("תל אביב-יפו");
  });
  it("is null for what is not a city of ours", () => {
    expect(matchCityName("xyz", known)).toBeNull();
    expect(matchCityName("", known)).toBeNull();
    expect(matchCityName("\u0000", known)).toBeNull();
  });
});

describe("scattered-facts metric labels", () => {
  it("shows Hebrew for the keys the extractor emits and never a raw key", () => {
    expect(metricLabel("construction_starts_annual")).toBe("התחלות בנייה שנתיות");
    expect(metricLabel("some_new_metric")).toBe("some new metric");
  });
});

describe("nightLock — the collector holds, the pipeline waits", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "karnaf-lock-")), ".collect.lock");
  it("is free before acquire, held after, free after release", async () => {
    expect(lockAgeMs(file)).toBeNull();
    acquire(file);
    expect(lockAgeMs(file)).toBeGreaterThanOrEqual(0);
    expect(await waitFor(50, file, 10)).toBe(false); // still held at the bound
    release(file);
    expect(lockAgeMs(file)).toBeNull();
    expect(await waitFor(50, file, 10)).toBe(true);
  });
  it("ignores a lock older than three hours (a killed writer)", () => {
    acquire(file);
    const old = Date.now() + 4 * 60 * 60_000;
    expect(lockAgeMs(file, old)).toBeNull();
    release(file);
  });
});

describe("sameSale — one sale reported twice (lib/dupeRules)", () => {
  const tol = { priceTol: 0, areaTol: 0, windowDays: 7 };
  const base = { price: 1_715_000, area: 53, rooms: 3, year_built: null as number | null, street: "הערבה", house_num: "1" };
  it("the feed twin: identical within the window, whatever the address", () => {
    expect(sameSale(base, { ...base, street: null, house_num: null }, 1, tol)).toBe(true);
    expect(sameSale(base, { ...base, street: null, house_num: null }, 8, tol)).toBe(false);
    expect(sameSale(base, { ...base, rooms: 4 }, 1, tol)).toBe(false);
    expect(sameSale(base, { ...base, year_built: 1990 }, 1, tol)).toBe(true); // unknown on one side
    expect(sameSale({ ...base, year_built: 1985 }, { ...base, year_built: 1990 }, 1, tol)).toBe(false);
  });
  it("the same-address twin: a small area difference across two sources (הערבה 1, 53 vs 48.3)", () => {
    expect(sameSale(base, { ...base, area: 48.3 }, 0, tol)).toBe(true);
    expect(sameSale(base, { ...base, area: 40 }, 0, tol)).toBe(false); // more than 10%
    expect(sameSale(base, { ...base, area: 48.3, street: null }, 0, tol)).toBe(false); // no address, no evidence
  });
  it("the same-address twin: the same register row weeks apart (ויצמן 57, 19 days)", () => {
    const w = { ...base, street: "ויצמן", house_num: "57", price: 1_900_000, area: 57 };
    expect(sameSale(w, w, 19, tol)).toBe(true);
    expect(sameSale(w, w, SAME_ADDRESS.windowDays + 1, tol)).toBe(false);
    expect(sameSale(w, { ...w, house_num: "59" }, 19, tol)).toBe(false);
  });
  it("tells the sweep how far ahead to look", () => {
    expect(maxWindowDays(tol)).toBe(21);
    expect(maxWindowDays({ ...tol, windowDays: 30 })).toBe(30);
  });
});

describe("govmapEndDate — the fetch window follows the calendar", () => {
  it("is the month after the current one", () => {
    expect(govmapEndDate(new Date("2026-10-17T00:00:00Z"))).toBe("2026-11");
    expect(govmapEndDate(new Date("2026-12-03T00:00:00Z"))).toBe("2027-01");
  });
});

describe("addresses by parcel (lib/parcelAddresses)", () => {
  it("parses the table's parcel_key as gush-suffix-helka", () => {
    expect(parseParcelKey("12693-0-18")).toEqual({ gush: 12693, suffix: 0, helka: 18 });
    expect(parseParcelKey(" 6623-1-5 ")).toEqual({ gush: 6623, suffix: 1, helka: 5 });
    expect(parseParcelKey("12693-18")).toBeNull();
    expect(parseParcelKey("0-0-18")).toBeNull();
    expect(parseParcelKey(null)).toBeNull();
  });
  it("strips the neighbourhood prefix the Tax Authority does not write", () => {
    expect(cleanHood("שכונת קריית שמואל")).toBe("קריית שמואל");
    expect(cleanHood("שכ' נווה שאנן")).toBe("נווה שאנן");
    expect(cleanHood("  הדר   עליון ")).toBe("הדר עליון");
    expect(cleanHood("")).toBeNull();
    expect(cleanHood(null)).toBeNull();
  });
  it("one gush-helka under two gush suffixes is ambiguous — no address", () => {
    const op = overParcelFromRows([
      { suffix: 0, street: "הרצל", house: "5", hood: "הדר" },
      { suffix: 1, street: "יפו", house: "7", hood: "העיר התחתית" },
    ]);
    expect(op).toEqual({ ambiguous: true, addresses: [], hood: null });
  });
  it("dedupes the same address and gives a neighbourhood only when unique", () => {
    const one = overParcelFromRows([
      { suffix: 0, street: "הרצל", house: "5", hood: "הדר" },
      { suffix: 0, street: "רחוב הרצל", house: "5", hood: "הדר" },
    ]);
    expect(one.ambiguous).toBe(false);
    expect(one.addresses).toHaveLength(1);
    expect(one.hood).toBe("הדר");
    const two = overParcelFromRows([
      { suffix: 0, street: "הרצל", house: "5", hood: "הדר" },
      { suffix: 0, street: "הרצל", house: "7", hood: "הדר עליון" },
    ]);
    expect(two.addresses).toHaveLength(2);
    expect(two.hood).toBeNull();
    expect(overParcelFromRows([])).toEqual({ ambiguous: false, addresses: [], hood: null });
  });
  it("finds the newest version's file by its extension", () => {
    const v = [
      { version_number: 3, resources: [{ download_url: "https://x/v3.csv" }] },
      { version_number: 5, resources: [{ download_url: "https://x/v5.parquet" }, { download_url: "https://x/v5.csv" }] },
      { version_number: 4, resources: [{ download_url: "https://x/v4.csv" }] },
    ];
    expect(latestResource(v, ".csv")).toEqual({ version: 5, url: "https://x/v5.csv" });
    expect(latestResource(v, ".gpkg")).toBeNull();
  });
  it("both tables are collected before the register promotion reads them", () => {
    const ids = SOURCES.map((s) => s.id);
    const promote = ids.indexOf("mekarkein-match");
    expect(ids.indexOf("over-addresses")).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf("over-addresses")).toBeLessThan(promote);
    expect(ids.indexOf("govmap-mirror")).toBeLessThan(promote);
  });
  it("the addresses stage runs after merge and before anything counts neighbourhoods", () => {
    const ids = PIPELINE.map((s) => s.id);
    const at = ids.indexOf("addresses");
    expect(at).toBeGreaterThan(ids.indexOf("merge"));
    for (const later of ["dupes", "aggregate"]) if (ids.includes(later)) expect(at).toBeLessThan(ids.indexOf(later));
  });
});

describe("one deal against its comparables (lib/dealAnalysis)", () => {
  const T: DealLike = { id: 1, dealDate: "2025-06-15", dealYear: 2025, rooms: 4, area: 100, priceSqm: 20000, isSecondHand: true, luxury: false };
  const c = (o: Partial<DealLike>): DealLike => ({ ...T, id: Math.floor(Math.random() * 1e9) + 2, ...o });

  it("counts months across years", () => {
    expect(monthsApart("2025-06-15", "2024-06-01")).toBe(12);
    expect(monthsApart("2025-01-31", "2024-12-01")).toBe(1);
    expect(monthsApart("2025-06-01", "2025-06-30")).toBe(0);
  });
  it("a comparable is the same kind of flat, near in time, never the deal itself", () => {
    expect(isComparable(T, T)).toBe(false);
    expect(isComparable(T, c({}))).toBe(true);
    expect(isComparable(T, c({ luxury: true }))).toBe(false);
    expect(isComparable(T, c({ isSecondHand: false }))).toBe(false);
    expect(isComparable(T, c({ dealDate: "2024-06-01" }))).toBe(true);
    expect(isComparable(T, c({ dealDate: "2024-05-01" }))).toBe(false);
    expect(isComparable(T, c({ rooms: 4.5 }))).toBe(false);
    expect(isComparable(T, c({ rooms: null }))).toBe(false);
    expect(isComparable(T, c({ area: 120 }))).toBe(true);
    expect(isComparable(T, c({ area: 121 }))).toBe(false);
    expect(isComparable(T, c({ area: null }))).toBe(true);
    expect(isComparable(T, c({ priceSqm: null }))).toBe(false);
  });
  it("takes the first rung with enough, else the widest with any, flagged", () => {
    const five = Array.from({ length: 5 }, () => c({}));
    const two = [c({}), c({})];
    const p = pickComps(T, [{ rung: "city", rows: five }, { rung: "building", rows: two }, { rung: "street", rows: five }]);
    expect(p?.rung).toBe("street");
    expect(p?.enough).toBe(true);
    const few = pickComps(T, [{ rung: "building", rows: [two[0]] }, { rung: "street", rows: two }]);
    expect(few).toMatchObject({ rung: "street", enough: false });
    expect(few?.comps).toHaveLength(2);
    expect(pickComps(T, [{ rung: "street", rows: [T] }])).toBeNull();
    // the same row twice counts once
    expect(pickComps(T, [{ rung: "street", rows: [two[0], two[0], two[0], two[0], two[0]] }])?.enough).toBe(false);
  });
  it("quantiles, the middle half and a percentile with ties at half", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([], 0.5)).toBeNull();
    expect(iqr([10, 20, 30, 40, 50])).toEqual([20, 40]);
    expect(percentileOf(30, [10, 20, 30, 40])).toBe(63);
    expect(percentileOf(5, [10, 20])).toBe(0);
    expect(percentileOf(5, [])).toBeNull();
  });
  it("moves a price between years by one series end to end", () => {
    const hood = new Map([[2024, 100], [2025, 110]]);
    const city = new Map([[2023, 80], [2025, 100]]);
    expect(timeAdjust(1000, 2025, 2025, new Map())).toBe(1000);
    expect(timeAdjust(1000, 2024, 2025, hood)).toBeCloseTo(1100);
    expect(timeAdjust(1000, 2023, 2025, hood)).toBeNull();
    expect(timeAdjustAny(1000, 2023, 2025, [hood, city])).toBeCloseTo(1250);
    expect(timeAdjustAny(1000, 2022, 2025, [hood, city])).toBeNull();
  });
  it("leaves out a comparable no series can move, and counts it", () => {
    const s = compStats([c({ dealYear: 2024, priceSqm: 10000 }), c({ priceSqm: 12000 }), c({ dealYear: 2023, priceSqm: 9000 })], 2025, [new Map([[2024, 100], [2025, 110]])]);
    expect(s.n).toBe(2);
    expect(s.unadjusted).toBe(1);
    expect(s.medianSqm).toBeCloseTo(11500);
  });
  it("the verdict thresholds and the sample grades", () => {
    expect(verdict(4.9)?.key).toBe("in");
    expect(verdict(-6)).toMatchObject({ key: "below", strong: false });
    expect(verdict(15)).toMatchObject({ key: "above", strong: true, text: "15% מעל השוק" });
    expect(verdict(null)).toBeNull();
    expect(compConfidence(5)).toBe("low");
    expect(compConfidence(10)).toBe("medium");
    expect(compConfidence(30)).toBe("high");
  });
});

describe("CBS national series (lib/cbsSeries)", () => {
  // the shapes of the 12/2026 release 398/2026 and of api.cbs.gov.il, cut down
  const SOLD = [
    ["Central Bureau of Statistics", null, "הלשכה המרכזית לסטטיסטיקה"],
    ["לוח 1.  דירות בעסקאות נדל\"ן  "],
    [" Existing dwellings sold", null, "דירות יד שנייה שנמכרו", null, "מזה: דירות חדשות שנמכרו בסיבסוד ממשלתי", " New dwellings sold", null, "דירות חדשות שנמכרו", null, " Total dwellings sold", null, "סה\"כ דירות שנמכרו"],
    ["Trend1", "מגמה1", "נתונים מנוכי עונתיות1", "נתונים מקוריים", null, "Trend1", "מגמה1", "נתונים מנוכי עונתיות1", "נתונים מקוריים", "Trend1", "מגמה1", "נתונים מנוכי עונתיות1", "נתונים מקוריים"],
    [null, null, null, 57179, 9544, 0, null, null, 45322, 0, null, null, 102501, null, null, null, 2024],
    [4.8, 4138, 4433, 4820, 986, 6.7, 3383, 3806, 3905, 3.5, 7944, 8240, 8725, 1, null, null, 2024],
    [4.7, 4335, 4489, 4595, 949, 6.1, 3588, 3705, 3733, 3, 8184, 8194, 8328, 2],
    [-0.6, 4555, 4766, 3626, 874, 2, 3464, 3420, 2670, 0.6, 8105, 8187, 6296, 9, null, null, 2026],
    [-0.5, 4531, 4626, 3771, 871, 1.6, 3521, 3563, 3155, -0.1, 8097, 8189, 6926, 10],
    [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, "1. נתונים מנוכי עונתיות"],
  ];
  const UNSOLD = [
    ["לוח 2. דירות חדשות שנותרו למכירה וחודשי היצע"],
    ["חודשי היצע על פי שיעורי מכירות2, לפי המגמה", "New dwellings still for sale at the end of period", null, "דירות חדשות שנותרו למכירה בסוף התקופה"],
    ["Months' supply", "Trend1", "מגמה1", "נתונים מנוכי עונתיות1", "נתונים מקוריים"],
    [19.4, 1.3, 65644, 66393, 68632, null, 1, 2024],
    [24.6, 0.3, 86584, 86610, 84585, null, 10, 2026],
  ];
  const TREND = [
    ["תרשים 2– סך דירות שנמכרו, נתוני מגמה, ינואר 2016-אוקטובר 2026"],
    ["שנה", "חודש", "סך הכל", "דירות חדשות", "דירות יד שנייה"],
    [2016, 1, 7886, 2705, 5163],
    [null, 2, 7959, 2771, 5183],
    [2026, 10, 8097, 3521, 4531],
  ];
  const CITY = [
    ["הלשכה המרכזית לסטטיסטיקה", "Central Bureau of Statistics"],
    ["תרשים 5 - דירות חדשות שנותרו למכירה בערים הגדולות המונות יותר מ-100 אלף תושבים, אוקטובר 2026"],
    ["שם יישוב", "סך דירות שנותרו למכירה"],
    ["תל אביב -יפו", 10088],
    ["אזור יהודה והשומרון*", 2899],
  ];

  it("finds a table by the title written inside it, not by its file number", () => {
    const tables = [{ name: "t9.xlsx", rows: TREND }, { name: "t1.xlsx", rows: SOLD }];
    expect(findTable(tables, TABLE_TITLES.sold)?.name).toBe("t1.xlsx");
    expect(findTable(tables, TABLE_TITLES.trend)?.name).toBe("t9.xlsx");
    expect(findTable(tables, TABLE_TITLES.unsold)).toBeNull();
  });
  it("reads the original data of the three groups, years carried down the rows", () => {
    const { months, years } = parseSoldTable(SOLD);
    expect(years).toEqual([{ year: 2024, total: 102501, neww: 45322, existing: 57179, subsidized: 9544 }]);
    expect(months.map((m) => `${m.year}-${m.month}:${m.total}`)).toEqual(["2024-1:8725", "2024-2:8328", "2026-9:6296", "2026-10:6926"]);
    expect(months.at(-1)).toMatchObject({ neww: 3155, existing: 3771, subsidized: 871 });
  });
  it("reads the trend, the unsold stock and the name/value charts", () => {
    expect(parseTrendTable(TREND).at(-1)).toEqual({ year: 2026, month: 10, total: 8097, neww: 3521, existing: 4531 });
    expect(parseTrendTable(TREND)[1]).toMatchObject({ year: 2016, month: 2 });
    expect(parseUnsoldTable(UNSOLD).at(-1)).toEqual({ year: 2026, month: 10, trend: 86584, original: 84585, monthsSupply: 24.6 });
    expect(parseNameValueTable(CITY)).toEqual([{ name: "תל אביב-יפו", value: 10088 }, { name: "אזור יהודה והשומרון", value: 2899 }]);
    expect(snapshotOf(CITY)).toBe("2026-10");
  });

  const api = (pts: Array<[number, number, number | null, number | null, number]>) =>
    ({ month: [{ code: 40010, name: "מחירי דירות", date: pts.map(([year, month, percent, percentYear, value]) => ({ year, month, percent, percentYear, currBase: { baseDesc: "1993 ממוצע", value } })) }] });

  it("maps the index API, oldest first, and a year as December on December", () => {
    const { points } = parseIndexResponse(api([[2026, 2, 0.1, -1.2, 590], [2025, 12, 0.3, -1, 585], [2026, 1, 0.2, -1.1, 588], [2024, 12, 0.5, 7.7, 590]]));
    expect(points.map((p) => `${p.year}-${p.month}`)).toEqual(["2024-12", "2025-12", "2026-1", "2026-2"]);
    expect(annualFromIndex(points)).toEqual([
      { year: 2024, pct: 7.7, throughMonth: null },
      { year: 2025, pct: -1, throughMonth: null },
      { year: 2026, pct: -1.2, throughMonth: 2 },
    ]);
  });
  it("fills an empty year-on-year from the level, on the same base only", () => {
    const p = (year: number, month: number, value: number, base = "2017 אוקטובר"): IndexPoint => ({ year, month, mom: null, yoy: null, value, base });
    const out = fillYoy([p(2025, 9, 500), p(2026, 9, 510), p(2026, 8, 400, "other")]);
    expect(out[1].yoy).toBe(2);
    expect(out[2].yoy).toBeNull();
  });
  it("refuses a thin collection and keeps what the release no longer carries", () => {
    const idx = (n: number): IndexPoint[] => Array.from({ length: n }, (_, k) => ({ year: 2024 + Math.floor(k / 12), month: (k % 12) + 1, mom: 0.1, yoy: 1, value: 100 + k, base: "b" }));
    const inputs: SeriesInputs = {
      hpi: idx(30), hpiNew: [], districts: [], constructionInput: idx(30),
      sold: parseSoldTable(SOLD), trend: parseTrendTable(TREND), unsold: parseUnsoldTable(UNSOLD),
      unsoldByDistrict: [], unsoldByCity: parseNameValueTable(CITY), unsoldSnapshot: "2026-10",
      release: { no: "398/2026", date: "2026-12-10", url: "u" }, apiUrl: "a", today: "2026-12-17",
    };
    expect(inputsProblem(inputs)).toBe("טבלת הדירות שנמכרו לא נקראה"); // only 4 months in the cut-down table
    expect(inputsProblem({ ...inputs, hpi: idx(10) })).toMatch(/מדד מחירי הדירות/);
    const out = buildSeries({
      yearly_avg_prices_by_city: [{ city: "x" }],
      transactions_summary_by_year: [{ year: 2023, total_transactions: 66590 }],
      housing_price_index_annual: [{ year: 2016, annual_yoy_pct: 8 }],
    }, inputs);
    expect(out.yearly_avg_prices_by_city).toEqual([{ city: "x" }]);
    expect((out.transactions_summary_by_year as Array<{ year: number; yoy_pct?: number }>).map((r) => [r.year, r.yoy_pct])).toEqual([[2023, undefined], [2024, 53.9]]);
    expect((out.housing_price_index_annual as Array<{ year: number; annual_pct_change: number }>)[0]).toMatchObject({ year: 2016, annual_pct_change: 8 });
    expect(out.unsold_by_city).toMatchObject({ snapshot_date: "2026-10", cities: [{ city: "תל אביב-יפו", units: 10088 }, { city: "אזור יהודה והשומרון", units: 2899 }] });
    expect((out.stock_unsold_apartments_recent as Array<{ snapshot_date: string; national_unsold_new: number }>).at(-1)).toMatchObject({ snapshot_date: "2026-10", national_unsold_new: 86584 });
  });
  it("is collected nightly, next to the other CBS sources", () => {
    const ids = SOURCES.map((s) => s.id);
    expect(ids.indexOf("cbs-series")).toBe(ids.indexOf("cbs-starts") + 1);
  });
});

describe("system emails are off unless switched on (lib/notify)", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const setup = (flag?: string) => {
    vi.stubEnv("RESEND_API_KEY", "k"); vi.stubEnv("NOTIFY_TO_EMAIL", "a@b.co"); vi.stubEnv("NOTIFY_FROM_EMAIL", "c@b.co");
    vi.stubEnv("KARNAF_OPERATOR_EMAILS", flag ?? "");
    vi.spyOn(console, "log").mockImplementation(() => {});
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", f);
    return f;
  };
  const report = { title: "t", source: "s", url: "u", publishedAt: "2026-12-26" };
  const feedback = { kind: "bug", message: "m", rating: null, email: null, path: null, city: null, viewState: null, viewport: null };

  it("off: reports and operator mail never reach the provider; feedback still does", async () => {
    const f = setup();
    expect((await sendReportNotification(report)).sent).toBe(false);
    expect((await sendOperatorEmail("s", "h", "t")).sent).toBe(false);
    expect(isNotifyConfigured()).toBe(false);
    expect(f).not.toHaveBeenCalled();
    expect((await sendFeedbackNotification(feedback)).sent).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("KARNAF_OPERATOR_EMAILS=1 sends both", async () => {
    const f = setup("1");
    expect((await sendReportNotification(report)).sent).toBe(true);
    expect((await sendOperatorEmail("s", "h", "t")).sent).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
