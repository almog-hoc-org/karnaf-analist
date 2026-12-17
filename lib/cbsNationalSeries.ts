/**
 * Loader for the CBS national series — housing price index, construction
 * input index, transactions, unsold stock.
 * Source file: data/cbs_national_series.json, written nightly by
 * scripts/collect-cbs-series.ts (lib/cbsSeries.ts) from the CBS.
 */
import fs from "fs";
import path from "path";
import { sameCity } from "./cityAliases";

export interface ConstructionInputRow {
  year: number;
  annual_yoy_pct?: number;
  annual_yoy_pct_ytd?: number;
  approx_index: number | null;
  source_url: string;
  confidence: "high" | "medium" | "low";
  note?: string;
}

export interface HpiAnnualRow {
  year: number;
  annual_pct_change: number;
  source_url: string;
  source_name?: string;
  confidence: "high" | "medium" | "low";
  note?: string;
}

export interface HpiMonthlyRow {
  period: string;          // e.g., "2025-10/11" or "2026-02/03"
  national_yoy_pct?: number;
  national_mom_pct?: number;
  source_url: string;
  source_name?: string;
  confidence: "high" | "medium" | "low";
  district_breakdown?: Array<{ district: string; yoy_pct: number }>;
  note?: string;
}

export interface CityAvgPriceRow {
  city: string;
  period: string;          // e.g., "Q1 2025"
  avg_price_apartment: number;
  source_url: string;
  source_name?: string;
  confidence: "high" | "medium" | "low";
  note?: string;
}

export interface TxYearRow {
  year: number;
  total_transactions: number;
  source_url: string;
  confidence: "high" | "medium" | "low";
  note?: string;
}

/** New dwellings still for sale in the large cities (CBS, "דירות בעסקאות נדל״ן") */
export interface UnsoldByCity {
  snapshot_date: string;
  report_id: string;
  source_url: string;
  cities: Array<{ city: string; units: number }>;
}

export interface CbsNationalSeries {
  lastUpdated: string;
  construction_input_index: ConstructionInputRow[];
  housing_price_index_annual: HpiAnnualRow[];
  monthly_price_index_recent: HpiMonthlyRow[];
  yearly_avg_prices_by_city: CityAvgPriceRow[];
  transactions_summary_by_year: TxYearRow[];
  transactions_quarterly_recent: Array<Record<string, unknown>>;
  stock_unsold_apartments_recent: Array<Record<string, unknown>>;
  transactions_monthly_trend?: Array<{ period: string; total: number; new_units: number; existing_units: number }>;
  unsold_by_city?: UnsoldByCity | null;
}

let cached: CbsNationalSeries | null = null;
let cachedMtime = -1;

const FILE_PATH = path.resolve(process.cwd(), "data", "cbs_national_series.json");

/**
 * The file, re-read when its mtime moves: scripts/collect-cbs-series.ts
 * rewrites it nightly, and a process-lifetime memo kept the first version
 * until the next deploy.
 */
export function getCbsNationalSeries(): CbsNationalSeries {
  let mtime = 0;
  try { mtime = fs.statSync(FILE_PATH).mtimeMs; } catch { /* missing */ }
  if (cached && mtime === cachedMtime) return cached;
  cachedMtime = mtime;
  if (!fs.existsSync(FILE_PATH)) {
    cached = {
      lastUpdated: "",
      construction_input_index: [],
      housing_price_index_annual: [],
      monthly_price_index_recent: [],
      yearly_avg_prices_by_city: [],
      transactions_summary_by_year: [],
      transactions_quarterly_recent: [],
      stock_unsold_apartments_recent: [],
    };
    return cached;
  }
  try {
    cached = JSON.parse(fs.readFileSync(FILE_PATH, "utf-8")) as CbsNationalSeries;
  } catch {
    cached = {
      lastUpdated: "",
      construction_input_index: [],
      housing_price_index_annual: [],
      monthly_price_index_recent: [],
      yearly_avg_prices_by_city: [],
      transactions_summary_by_year: [],
      transactions_quarterly_recent: [],
      stock_unsold_apartments_recent: [],
    };
  }
  return cached!;
}

/**
 * New dwellings still for sale in this city, as the latest CBS release states
 * it — or null for a city the release does not list (it lists the cities of
 * 100,000+ residents).
 */
export function unsoldForCity(cityName: string): { units: number; snapshot: string; reportId: string; sourceUrl: string } | null {
  const u = getCbsNationalSeries().unsold_by_city;
  const hit = u?.cities.find((c) => sameCity(c.city, cityName));
  return u && hit ? { units: hit.units, snapshot: u.snapshot_date, reportId: u.report_id, sourceUrl: u.source_url } : null;
}
