import "server-only";

import { dbQuery } from "@/lib/db";

export type DashboardSegment = {
  label: string;
  value: number;
  color: string;
};

export type DashboardBarRow = {
  district: string;
  cases: number;
  deaths: number;
};

export type DashboardLinePoint = {
  label: string;
  value: number;
};

export type DashboardLastSyncRow = {
  hoscode: string;
  hosname: string;
  dateTimeSync: string;
  rows: number;
};

export type DashboardHospitalTotalRow = {
  hoscode: string;
  hosname: string;
  injuredPatients: number;
  deathPatients: number;
  totalPatients: number;
};

export type DashboardSummary = {
  totalCases: number;
  deathCases: number;
  viewCount: number;
  minVisitDate: string | null;
  maxVisitDate: string | null;
  statusSegments: DashboardSegment[];
  alcoholSegments: DashboardSegment[];
  vehicleSegments: DashboardSegment[];
  districtRows: DashboardBarRow[];
  dailyCases: DashboardLinePoint[];
  hospitalTotals: DashboardHospitalTotalRow[];
  lastSyncRows: DashboardLastSyncRow[];
};

type LabelCountRow = {
  label: string | null;
  value: number;
};

type DistrictCountRow = {
  district: string | null;
  cases: number;
  deaths: number;
};

type DailyCountRow = {
  day: string;
  value: number;
};

type LastSyncRow = {
  hoscode: string | null;
  hosname: string | null;
  date_time_sync: string | null;
  num_pt_case: number | null;
};

type HospitalTotalRow = {
  hoscode: string | null;
  hosname: string | null;
  injured_patients: number;
  death_patients: number;
  total_patients: number;
};

const STATUS_COLORS: Record<string, string> = {
  กลับบ้าน: "#00b894",
  รับไว้รักษา: "#6a4ce2",
  ส่งต่อ: "#f47230",
  เสียชีวิต: "#c92a2a",
};

const ALCOHOL_COLORS: Record<string, string> = {
  ไม่ดื่ม: "#00b894",
  ดื่ม: "#f47230",
};

const VEHICLE_COLOR = "#6a4ce2";
const OTHER_COLOR = "#94a3b8";
const DASHBOARD_MIN_VISIT_DATE = "2026-12-22";
const DASHBOARD_MAX_VISIT_DATE = "2027-01-10";
const DEATH_STATUS_LABEL = "เสียชีวิต";
const UNKNOWN_STATUS_LABEL = "ไม่ระบุ";
const STATUS_DEATH_CONDITION = `COALESCE(confirm_dead.has_confirm_dead, false)`;

function normalizeLabel(value: string | null | undefined) {
  const text = value?.trim() ?? "";
  return text || UNKNOWN_STATUS_LABEL;
}

function makeSegment(row: LabelCountRow, colors: Record<string, string>, fallback = OTHER_COLOR) {
  const label = normalizeLabel(row.label);
  return {
    label,
    value: Number(row.value) || 0,
    color: label === UNKNOWN_STATUS_LABEL ? OTHER_COLOR : (colors[label] ?? fallback),
  };
}

function withOtherBucket<T>(
  rows: T[],
  limit: number,
  getValue: (row: T) => number,
  createOther: (value: number) => T,
) {
  if (rows.length <= limit) return rows;

  const visible = rows.slice(0, limit);
  const otherValue = rows.slice(limit).reduce((sum, row) => sum + (Number(getValue(row)) || 0), 0);
  return [...visible, createOther(otherValue)];
}

/** Returns the day only when it is a real date inside the dashboard window. */
export function parseDashboardDate(value: string | string[] | undefined): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return null;
  return value >= DASHBOARD_MIN_VISIT_DATE && value <= DASHBOARD_MAX_VISIT_DATE ? value : null;
}

/** selectedDate narrows the breakdown cards only; the totals and the daily chart always cover the whole window. */
export async function loadDashboardSummary(selectedDate: string | null): Promise<DashboardSummary> {
  const breakdownRange = [selectedDate ?? DASHBOARD_MIN_VISIT_DATE, selectedDate ?? DASHBOARD_MAX_VISIT_DATE];

  const totalResult = await dbQuery<{ total: number; death_cases: number }>(
    `SELECT
       count(*)::int AS total,
       count(*) FILTER (
         WHERE ${STATUS_DEATH_CONDITION}
       )::int AS death_cases
     FROM public.patient p
     LEFT JOIN (
       SELECT DISTINCT patient_id, true AS has_confirm_dead
       FROM public.patient_road_accident_confirm_dead
     ) confirm_dead ON confirm_dead.patient_id = p.id
     WHERE COALESCE(p.is_rejected, false) = false
       AND p.visit_date BETWEEN DATE '${DASHBOARD_MIN_VISIT_DATE}' AND DATE '${DASHBOARD_MAX_VISIT_DATE}'`,
  );

  const rangeResult = await dbQuery<{ min_visit_date: string | null; max_visit_date: string | null }>(
    `SELECT
       '${DASHBOARD_MIN_VISIT_DATE}'::text AS min_visit_date,
       '${DASHBOARD_MAX_VISIT_DATE}'::text AS max_visit_date`,
  );

  const viewCountResult = await dbQuery<{ total: number }>(
    `SELECT count(*)::int AS total
     FROM public.view_count`,
  );

  const [statusResult, alcoholResult, vehicleResult, districtResult, hospitalTotalResult, lastSyncResult] = await Promise.all([
    dbQuery<LabelCountRow>(
      `SELECT
         CASE
           WHEN ${STATUS_DEATH_CONDITION} THEN '${DEATH_STATUS_LABEL}'
           WHEN COALESCE(NULLIF(trim(p.status), ''), '${UNKNOWN_STATUS_LABEL}') = '${DEATH_STATUS_LABEL}'
             THEN '${UNKNOWN_STATUS_LABEL}'
           ELSE COALESCE(NULLIF(trim(p.status), ''), '${UNKNOWN_STATUS_LABEL}')
         END AS label,
         count(*)::int AS value
       FROM public.patient p
       LEFT JOIN (
         SELECT DISTINCT patient_id, true AS has_confirm_dead
         FROM public.patient_road_accident_confirm_dead
       ) confirm_dead ON confirm_dead.patient_id = p.id
       WHERE COALESCE(p.is_rejected, false) = false
         AND p.visit_date BETWEEN $1::date AND $2::date
       GROUP BY 1
       ORDER BY value DESC, label ASC`,
      breakdownRange,
    ),
    dbQuery<LabelCountRow>(
      `SELECT
         CASE
           WHEN alcohol = 1 THEN 'ดื่ม'
           WHEN alcohol = 0 THEN 'ไม่ดื่ม'
           ELSE 'ไม่ระบุ'
         END AS label,
         count(*)::int AS value
       FROM (
         SELECT
           p.visit_date,
           p.is_rejected,
           CASE
             WHEN p.alcohol = 1 OR EXISTS (
               SELECT 1
               FROM public.patient_drunk pd
               WHERE pd.patient_id = p.id
                 AND pd.hoscode = p.hoscode
                 AND pd.visit_date = p.visit_date
             ) THEN 1
             ELSE p.alcohol
           END AS alcohol
         FROM public.patient p
       ) p
       WHERE COALESCE(p.is_rejected, false) = false
         AND p.visit_date BETWEEN $1::date AND $2::date
       GROUP BY 1
       ORDER BY value DESC, label ASC`,
      breakdownRange,
    ),
    dbQuery<LabelCountRow>(
      `SELECT
         COALESCE(NULLIF(av.name, ''), NULLIF(detail.acd_vihicle_addon, ''), detail.acd_vihicle::text, 'ไม่ระบุ') AS label,
         count(*)::int AS value
       FROM public.patient_detail detail
       JOIN public.patient p ON p.id = detail.patient_id
       LEFT JOIN public.acd_vihicle av ON av.code = detail.acd_vihicle
       WHERE COALESCE(p.is_rejected, false) = false
         AND p.visit_date BETWEEN $1::date AND $2::date
       GROUP BY 1
       ORDER BY value DESC, label ASC`,
      breakdownRange,
    ),
    dbQuery<DistrictCountRow>(
      `SELECT
         COALESCE(NULLIF(loc.district_name, ''), 'ไม่ระบุ') AS district,
         count(*)::int AS cases,
         count(*) FILTER (
           WHERE ${STATUS_DEATH_CONDITION}
         )::int AS deaths
       FROM public.patient p
        LEFT JOIN LATERAL (
          SELECT d.name_in_thai AS district_name
          FROM public.patient_acd_location l
          LEFT JOIN public.districts d ON d.code::text = l.amp_code
          WHERE l.patient_id = p.id
          ORDER BY l.id DESC
          LIMIT 1
        ) loc ON TRUE
        LEFT JOIN (
          SELECT DISTINCT patient_id, true AS has_confirm_dead
          FROM public.patient_road_accident_confirm_dead
        ) confirm_dead ON confirm_dead.patient_id = p.id
       WHERE COALESCE(p.is_rejected, false) = false
         AND p.visit_date BETWEEN $1::date AND $2::date
       GROUP BY 1
       ORDER BY cases DESC, district ASC`,
      breakdownRange,
    ),
    dbQuery<HospitalTotalRow>(
      `SELECT
         p.hoscode,
         COALESCE(MAX(NULLIF(trim(p.hosname), '')), p.hoscode, '-') AS hosname,
         count(*) FILTER (
           WHERE NOT ${STATUS_DEATH_CONDITION}
         )::int AS injured_patients,
         count(*) FILTER (
           WHERE ${STATUS_DEATH_CONDITION}
         )::int AS death_patients,
         count(*)::int AS total_patients
       FROM public.patient p
       LEFT JOIN (
         SELECT DISTINCT patient_id, true AS has_confirm_dead
         FROM public.patient_road_accident_confirm_dead
       ) confirm_dead ON confirm_dead.patient_id = p.id
       WHERE COALESCE(p.is_rejected, false) = false
         AND p.visit_date BETWEEN $1::date AND $2::date
         AND p.hoscode IS NOT NULL
         AND trim(p.hoscode) <> ''
       GROUP BY p.hoscode
       ORDER BY total_patients DESC, p.hoscode ASC`,
      breakdownRange,
    ),
    dbQuery<LastSyncRow>(
      `WITH ranked AS (
         SELECT
           hoscode,
           hosname,
           date_time,
           num_pt_case,
           row_number() OVER (
             PARTITION BY hoscode
             ORDER BY date_time DESC, id DESC
           ) AS rn
         FROM public.sync_log
         WHERE hoscode IS NOT NULL
           AND trim(hoscode) <> ''
       )
       SELECT
         hoscode,
         COALESCE(NULLIF(hosname, ''), hoscode, '-') AS hosname,
         to_char(date_time AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') AS date_time_sync,
         num_pt_case
       FROM ranked
       WHERE rn = 1
       ORDER BY date_time DESC, hosname ASC`,
    ),
  ]);

  let dailyCases: DashboardLinePoint[] = [];
  const minVisitDate = rangeResult.rows[0]?.min_visit_date ?? null;
  const maxVisitDate = rangeResult.rows[0]?.max_visit_date ?? null;

  if (minVisitDate && maxVisitDate) {
    const dailyResult = await dbQuery<DailyCountRow>(
      `WITH bounds AS (
         SELECT $1::date AS min_date, $2::date AS max_date
       ),
       series AS (
         SELECT generate_series(bounds.min_date, bounds.max_date, interval '1 day')::date AS day
         FROM bounds
       )
       SELECT
         to_char(series.day, 'YYYY-MM-DD') AS day,
         count(p.id)::int AS value
       FROM series
       LEFT JOIN public.patient p
         ON p.visit_date::date = series.day
        AND COALESCE(p.is_rejected, false) = false
       GROUP BY series.day
       ORDER BY series.day`,
      [minVisitDate, maxVisitDate],
    );

    dailyCases = dailyResult.rows.map((row) => ({
      label: row.day,
      value: Number(row.value) || 0,
    }));
  }

  const statusSegments = statusResult.rows.map((row) => makeSegment(row, STATUS_COLORS));

  const alcoholSegments = alcoholResult.rows.map((row) => makeSegment(row, ALCOHOL_COLORS));

  const vehicleSegments = withOtherBucket(
    vehicleResult.rows.map((row) => makeSegment(row, {}, VEHICLE_COLOR)),
    5,
    (row) => row.value,
    (value) => ({
      label: "อื่น ๆ",
      value,
      color: OTHER_COLOR,
    }),
  );

  const districtRows = districtResult.rows.map((row) => ({
    district: normalizeLabel(row.district),
    cases: Number(row.cases) || 0,
    deaths: Number(row.deaths) || 0,
  }));

  const hospitalTotals = hospitalTotalResult.rows.map((row) => ({
    hoscode: row.hoscode?.trim() || "-",
    hosname: row.hosname?.trim() || "-",
    injuredPatients: Number(row.injured_patients) || 0,
    deathPatients: Number(row.death_patients) || 0,
    totalPatients: Number(row.total_patients) || 0,
  }));

  const lastSyncRows = lastSyncResult.rows.map((row) => ({
    hoscode: row.hoscode?.trim() || "-",
    hosname: row.hosname?.trim() || "-",
    dateTimeSync: row.date_time_sync?.trim() || "-",
    rows: Number(row.num_pt_case) || 0,
  }));

  return {
    totalCases: Number(totalResult.rows[0]?.total) || 0,
    deathCases: Number(totalResult.rows[0]?.death_cases) || 0,
    viewCount: Number(viewCountResult.rows[0]?.total) || 0,
    minVisitDate,
    maxVisitDate,
    statusSegments,
    alcoholSegments,
    vehicleSegments,
    districtRows,
    dailyCases,
    hospitalTotals,
    lastSyncRows,
  };
}
