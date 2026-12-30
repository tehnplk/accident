"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, X } from "lucide-react";
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type Plugin,
} from "chart.js";
import { Chart } from "react-chartjs-2";
import type {
  DashboardLinePoint,
  DashboardLastSyncRow,
  DashboardSegment,
  DashboardSummary,
} from "@/lib/dashboard-summary";
import { thaiFont } from "@/lib/thai-font";

ChartJS.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

// One meaning per color across the whole page.
const TOTAL_COLOR = "#1b64be";
const TOTAL_COLOR_DIMMED = "#b3cbe9";
const TREND_COLOR = "#0f172a";
const INJURED_COLOR = "#f2a600";
const DEATH_COLOR = "#c92a2a";

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2";

const columnValuePlugin: Plugin<"bar" | "line"> = {
  id: "columnValue",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = `600 12px ${thaiFont.style.fontFamily}`;
    ctx.fillStyle = "#1e293b";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    // White halo keeps the number readable where the trend line crosses it.
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    chart.getDatasetMeta(0).data.forEach((column, index) => {
      const value = Number(chart.data.datasets[0].data[index] ?? 0);
      if (value <= 0) return;
      const text = value.toLocaleString("th-TH");
      ctx.strokeText(text, column.x, column.y - 7);
      ctx.fillText(text, column.x, column.y - 7);
    });
    ctx.restore();
  },
};

type DashboardHomeProps = {
  initialData: DashboardSummary;
  selectedDate: string | null;
};

type CaseRow = {
  key: string;
  name: string;
  injured: number;
  deaths: number;
};

function LastSyncDialog({
  rows,
  onClose,
}: {
  rows: DashboardLastSyncRow[];
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 py-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[calc(100vh-3rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white"
        role="dialog"
        aria-modal="true"
        aria-labelledby="last-sync-dialog-title"
      >
        <div className="flex items-center justify-between gap-4 bg-[#1b64be] px-5 py-4 text-white">
          <h2 id="last-sync-dialog-title" className="text-lg font-bold">
            การส่งข้อมูลล่าสุดของแต่ละโรงพยาบาล
          </h2>
          <button
            type="button"
            autoFocus
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline-white ${FOCUS_RING}`}
            onClick={onClose}
            aria-label="ปิด"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-auto px-5 py-4">
          {rows.length === 0 ? (
            <EmptyState>ยังไม่มีโรงพยาบาลส่งข้อมูลเข้ามา</EmptyState>
          ) : (
            <table className="w-full text-left text-sm text-slate-800">
              <thead className="text-slate-600">
                <tr>
                  <th className="py-2 pr-4 font-semibold">โรงพยาบาล</th>
                  <th className="py-2 pr-4 font-semibold">ส่งล่าสุด</th>
                  <th className="py-2 text-right font-semibold">จำนวนแถว</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => (
                  <tr key={row.hoscode}>
                    <td className="py-3 pr-4 font-medium">
                      {row.hosname} <span className="whitespace-nowrap font-normal text-slate-600">({row.hoscode})</span>
                    </td>
                    <td className="py-3 pr-4 tabular-nums">{row.dateTimeSync}</td>
                    <td className="py-3 text-right tabular-nums">{row.rows.toLocaleString("th-TH")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function formatPercent(value: number, total: number) {
  if (!Number.isFinite(total) || total <= 0) return "0%";
  return `${Math.round((value / total) * 100)}%`;
}

const WEEKDAY_LABELS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

const MONTH_LABELS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

function toThaiDate(isoDate: string | null, withYear = true) {
  if (!isoDate) return "-";

  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const monthLabel = match ? MONTH_LABELS[Number(match[2]) - 1] : undefined;
  if (!match || !monthLabel) return isoDate;

  const dayAndMonth = `${Number(match[3])} ${monthLabel}`;
  return withYear ? `${dayAndMonth} ${Number(match[1]) + 543}` : dayAndMonth;
}

function formatDateRange(minDate: string | null, maxDate: string | null) {
  if (!minDate && !maxDate) return "ยังไม่มีข้อมูล";
  if (!minDate) return toThaiDate(maxDate);
  if (!maxDate) return toThaiDate(minDate);
  return `${toThaiDate(minDate)} ถึง ${toThaiDate(maxDate)}`;
}

function EmptyState({ children = "ยังไม่มีข้อมูลในช่วงวันที่นี้" }: { children?: ReactNode }) {
  return <p className="rounded-lg bg-slate-100 px-4 py-8 text-center text-slate-700">{children}</p>;
}

function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-white p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SummaryBlock({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className={`rounded-xl p-5 sm:p-6 ${className}`}>
      <dt className="text-lg font-semibold">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="text-5xl font-bold">{value.toLocaleString("th-TH")}</span>
        <span className="text-lg font-medium">ราย</span>
      </dd>
    </div>
  );
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: color }} />;
}

/** Labeled bars: every value is printed, so nobody has to match colors to a legend. */
function SegmentPanel({ title, segments }: { title: string; segments: DashboardSegment[] }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(...segments.map((item) => item.value), 1);

  return (
    <Panel title={title}>
      {total === 0 ? (
        <EmptyState />
      ) : (
        <ul className="space-y-4">
          {segments.map((segment) => (
            <li key={segment.label}>
              <div className="flex items-baseline justify-between gap-3 text-slate-800">
                <span className="font-medium">{segment.label}</span>
                <span className="whitespace-nowrap">
                  <strong className="font-bold text-slate-900">{segment.value.toLocaleString("th-TH")}</strong> ราย (
                  {formatPercent(segment.value, total)})
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-4 rounded-r bg-slate-100">
                <div
                  className="h-full rounded-r"
                  style={{ width: `${(segment.value / max) * 100}%`, backgroundColor: segment.color }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function CaseTablePanel({ title, nameLabel, rows }: { title: string; nameLabel: string; rows: CaseRow[] }) {
  const max = Math.max(...rows.map((row) => row.injured + row.deaths), 1);

  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <EmptyState />
      ) : (
        <table className="w-full text-left text-slate-800">
          <thead className="text-sm text-slate-700">
            <tr>
              <th className="pb-2 font-semibold">{nameLabel}</th>
              <th className="w-20 pb-2 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Swatch color={INJURED_COLOR} />
                  บาดเจ็บ
                </span>
              </th>
              <th className="w-24 pb-2 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Swatch color={DEATH_COLOR} />
                  เสียชีวิต
                </span>
              </th>
              <th className="w-14 pb-2 text-right font-semibold">รวม</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((row) => (
              <tr key={row.key}>
                <td className="py-3 pr-2">
                  <span className="font-medium">{row.name}</span>
                  <div aria-hidden className="mt-1.5 flex h-3 gap-0.5">
                    <div
                      className="rounded-r-sm"
                      style={{ width: `${(row.injured / max) * 100}%`, backgroundColor: INJURED_COLOR }}
                    />
                    {row.deaths > 0 ? (
                      <div
                        className="min-w-1 rounded-r-sm"
                        style={{ width: `${(row.deaths / max) * 100}%`, backgroundColor: DEATH_COLOR }}
                      />
                    ) : null}
                  </div>
                </td>
                <td className="py-3 text-right align-top tabular-nums">{row.injured.toLocaleString("th-TH")}</td>
                <td className="py-3 text-right align-top tabular-nums">{row.deaths.toLocaleString("th-TH")}</td>
                <td className="py-3 text-right align-top font-bold tabular-nums text-slate-900">
                  {(row.injured + row.deaths).toLocaleString("th-TH")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

type DayFilterProps = {
  points: DashboardLinePoint[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
};

/** Sticks to the top so the chosen day stays visible while reading the cards below. */
function DatePickerBar({ points, selectedDate, onSelectDate }: DayFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [monthIndex, setMonthIndex] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const days = new Set(points.map((point) => point.label));
  const months = [...new Set(points.map((point) => point.label.slice(0, 7)))];
  const month = months[monthIndex] ?? "";
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = month ? new Date(Date.UTC(year, monthNumber, 0)).getUTCDate() : 0;

  useEffect(() => {
    if (!isOpen) return;

    function onPointerDown(event: PointerEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  function toggle() {
    const shownDay = selectedDate ?? points.findLast((point) => point.value > 0)?.label ?? points[0]?.label ?? "";
    setMonthIndex(Math.max(months.indexOf(shownDay.slice(0, 7)), 0));
    setIsOpen(!isOpen);
  }

  function pick(date: string | null) {
    onSelectDate(date);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  const arrowClass = `inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent focus-visible:outline-[#1b64be] ${FOCUS_RING}`;

  return (
    <div className="sticky top-0 z-10 flex items-center gap-3 rounded-xl bg-white px-5 py-3 font-semibold text-slate-900 shadow-md sm:px-6">
      <span id="day-picker-label">วันที่</span>
      {/* Not a native date input: browsers show those in their own locale, never the Thai format. */}
      <div ref={pickerRef} className="relative">
        <button
          ref={triggerRef}
          id="day-picker-value"
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-labelledby="day-picker-label day-picker-value"
          className={`inline-flex min-w-52 items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2 hover:border-[#1b64be] focus-visible:outline-[#1b64be] ${FOCUS_RING}`}
          onClick={toggle}
        >
          {selectedDate
            ? `${WEEKDAY_LABELS[new Date(selectedDate).getUTCDay()]} ${toThaiDate(selectedDate)}`
            : "ทุกวัน"}
          <CalendarDays aria-hidden className="h-5 w-5 text-[#1b64be]" />
        </button>

        {isOpen ? (
          <div
            role="dialog"
            aria-label="เลือกวันที่"
            className="absolute left-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label="เดือนก่อนหน้า"
                className={arrowClass}
                disabled={monthIndex === 0}
                onClick={() => setMonthIndex(monthIndex - 1)}
              >
                <ChevronLeft aria-hidden className="h-5 w-5" />
              </button>
              <span aria-live="polite">
                {MONTH_LABELS[monthNumber - 1]} {year + 543}
              </span>
              <button
                type="button"
                aria-label="เดือนถัดไป"
                className={arrowClass}
                disabled={monthIndex >= months.length - 1}
                onClick={() => setMonthIndex(monthIndex + 1)}
              >
                <ChevronRight aria-hidden className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-2 grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS.map((label) => (
                <span key={label} aria-hidden className="py-1 text-sm text-slate-600">
                  {label}
                </span>
              ))}
              {Array.from({ length: daysInMonth }, (_, index) => {
                const date = `${month}-${String(index + 1).padStart(2, "0")}`;
                const isSelected = date === selectedDate;
                return (
                  <button
                    key={date}
                    type="button"
                    aria-label={toThaiDate(date)}
                    aria-pressed={isSelected}
                    disabled={!days.has(date)}
                    style={index === 0 ? { gridColumnStart: new Date(date).getUTCDay() + 1 } : undefined}
                    className={`h-9 rounded-lg tabular-nums disabled:font-normal disabled:text-slate-300 focus-visible:outline-[#1b64be] ${FOCUS_RING} ${
                      isSelected ? "bg-[#1b64be] text-white" : "enabled:hover:bg-[#e8f0fa]"
                    }`}
                    onClick={() => pick(date)}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={`mt-3 w-full rounded-lg bg-slate-100 py-2 hover:bg-slate-200 focus-visible:outline-[#1b64be] ${FOCUS_RING}`}
              onClick={() => pick(null)}
            >
              ทุกวัน
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DailyPanel({ points, selectedDate, onSelectDate }: DayFilterProps) {
  const lastDayWithCases = points.findLastIndex((point) => point.value > 0);
  const hasCases = lastDayWithCases >= 0;

  return (
    <Panel title="จำนวนผู้ประสบเหตุรายวัน">
      {!hasCases ? (
        <EmptyState />
      ) : (
        <div className="h-64 cursor-pointer">
          <Chart
            type="bar"
            role="img"
            aria-label={`จำนวนผู้ประสบเหตุรายวัน: ${points
              .map((point) => `${toThaiDate(point.label, false)} ${point.value} ราย`)
              .join(", ")}`}
            data={{
              labels: points.map((point) => toThaiDate(point.label, false)),
              datasets: [
                {
                  type: "bar",
                  order: 1,
                  data: points.map((point) => point.value),
                  backgroundColor: points.map((point) =>
                    !selectedDate || point.label === selectedDate ? TOTAL_COLOR : TOTAL_COLOR_DIMMED,
                  ),
                  borderRadius: 4,
                  maxBarThickness: 32,
                },
                {
                  type: "line",
                  order: 0,
                  // Stops at the last day with cases, so days still to come don't read as a drop to zero.
                  data: points.map((point, index) => (index <= lastDayWithCases ? point.value : null)),
                  borderColor: TREND_COLOR,
                  borderWidth: 2,
                  pointRadius: 3,
                  pointBackgroundColor: TREND_COLOR,
                },
              ],
            }}
            plugins={[columnValuePlugin]}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              layout: { padding: { top: 22 } },
              interaction: { mode: "index", intersect: false },
              onClick: (_event, elements) => {
                const date = points[elements[0]?.index]?.label;
                if (date) onSelectDate(date === selectedDate ? null : date);
              },
              plugins: {
                tooltip: {
                  // The line repeats the column's value.
                  filter: (item) => item.datasetIndex === 0,
                  backgroundColor: "#0f172a",
                  padding: 10,
                  displayColors: false,
                  titleFont: { family: thaiFont.style.fontFamily },
                  bodyFont: { family: thaiFont.style.fontFamily, size: 14 },
                  callbacks: { label: (context) => `${Number(context.parsed.y).toLocaleString("th-TH")} ราย` },
                },
              },
              scales: {
                x: {
                  grid: { display: false },
                  border: { color: "#94a3b8" },
                  ticks: { color: "#334155", maxRotation: 0, font: { family: thaiFont.style.fontFamily, size: 12 } },
                },
                // Every column prints its value, so the axis would only repeat it.
                y: { display: false, beginAtZero: true },
              },
            }}
          />
        </div>
      )}
    </Panel>
  );
}

export default function DashboardHome({ initialData, selectedDate }: DashboardHomeProps) {
  const router = useRouter();
  const [isFiltering, startFiltering] = useTransition();
  const [shownDate, setShownDate] = useOptimistic(selectedDate);
  const [isLastSyncOpen, setIsLastSyncOpen] = useState(false);
  const [viewCount, setViewCount] = useState(initialData.viewCount);
  const deathCount = initialData.deathCases;
  const injuredCount = Math.max(initialData.totalCases - deathCount, 0);

  useEffect(() => {
    let active = true;

    async function syncViewCount() {
      try {
        const response = await fetch("/api/view-count", {
          method: "POST",
          cache: "no-store",
        });

        if (!response.ok) return;

        const payload = (await response.json()) as { viewCount?: number };
        if (active && typeof payload.viewCount === "number") {
          setViewCount(payload.viewCount);
        }
      } catch {
        // Keep the server-rendered value when view-count sync fails.
      }
    }

    void syncViewCount();

    return () => {
      active = false;
    };
  }, []);

  function selectDate(date: string | null) {
    startFiltering(() => {
      setShownDate(date);
      router.push(date ? `/?date=${date}` : "/", { scroll: false });
    });
  }

  return (
    <main className={`${thaiFont.className} min-h-screen bg-[#e8f0fa] text-base text-slate-800`}>
      <header className="bg-[#0f4a96] text-white">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="flex items-center gap-3">
              <Image src="/logo.png" alt="" width={48} height={48} className="h-12 w-12 rounded-full bg-white" />
              <p className="font-semibold">สำนักงานสาธารณสุขจังหวัดพิษณุโลก</p>
            </div>

            <nav className="-mx-1 flex flex-wrap items-center gap-1 font-semibold">
              <span aria-current="page" className="rounded-lg bg-white px-4 py-2 text-[#0f4a96]">
                Dashboard
              </span>
              <Link
                href="/patient"
                className={`rounded-lg px-4 py-2 transition-colors hover:bg-white/15 focus-visible:outline-white ${FOCUS_RING}`}
              >
                Patient
              </Link>
              <button
                type="button"
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 transition-colors hover:bg-white/15 focus-visible:outline-white ${FOCUS_RING}`}
                onClick={() => setIsLastSyncOpen(true)}
              >
                <Clock3 aria-hidden className="h-4 w-4" />
                Sync
              </button>
              <Link
                href="/users"
                prefetch={false}
                className={`rounded-lg px-4 py-2 transition-colors hover:bg-white/15 focus-visible:outline-white ${FOCUS_RING}`}
              >
                Users
              </Link>
              <Link
                href="/manual"
                className={`rounded-lg px-4 py-2 transition-colors hover:bg-white/15 focus-visible:outline-white ${FOCUS_RING}`}
              >
                คู่มือ
              </Link>
            </nav>
          </div>

          <div>
            <h1 className="max-w-4xl text-balance text-xl font-bold leading-snug sm:text-2xl">
              ข้อมูลผู้ได้รับบาดเจ็บและเสียชีวิตจากอุบัติเหตุทางถนนในช่วงเทศกาลปีใหม่ 2570 จังหวัดพิษณุโลก
            </h1>
            <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-blue-100">
              <span>{formatDateRange(initialData.minVisitDate, initialData.maxVisitDate)}</span>
              <span>เข้าใช้งาน {viewCount.toLocaleString("th-TH")} ครั้ง</span>
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8">
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-[2fr_1fr_1fr]">
          <SummaryBlock
            label="ทั้งหมด"
            value={initialData.totalCases}
            className="col-span-2 bg-[#1b64be] text-white lg:col-span-1"
          />
          <SummaryBlock label="บาดเจ็บ" value={injuredCount} className="bg-[#f2a600] text-slate-950" />
          <SummaryBlock label="เสียชีวิต" value={deathCount} className="bg-[#c92a2a] text-white" />
        </dl>

        <DatePickerBar points={initialData.dailyCases} selectedDate={shownDate} onSelectDate={selectDate} />

        <DailyPanel points={initialData.dailyCases} selectedDate={shownDate} onSelectDate={selectDate} />

        <div
          aria-busy={isFiltering}
          className={`grid items-start gap-4 transition-opacity lg:grid-cols-[3fr_2fr] ${isFiltering ? "opacity-50" : ""}`}
        >
          <div className="grid gap-4">
            <CaseTablePanel
              title="แยกตามโรงพยาบาลที่รักษา"
              nameLabel="โรงพยาบาล"
              rows={initialData.hospitalTotals.map((row) => ({
                key: row.hoscode,
                name: row.hosname,
                injured: row.injuredPatients,
                deaths: row.deathPatients,
              }))}
            />
            <CaseTablePanel
              title="แยกตามอำเภอที่เกิดเหตุ"
              nameLabel="อำเภอ"
              rows={initialData.districtRows.map((row) => ({
                key: row.district,
                name: row.district,
                injured: Math.max(row.cases - row.deaths, 0),
                deaths: row.deaths,
              }))}
            />
          </div>
          <div className="grid gap-4">
            <SegmentPanel title="สถานะผู้ป่วย" segments={initialData.statusSegments} />
            <SegmentPanel title="การดื่มสุรา" segments={initialData.alcoholSegments} />
            <SegmentPanel title="ประเภทรถ" segments={initialData.vehicleSegments} />
          </div>
        </div>
      </div>

      {isLastSyncOpen ? (
        <LastSyncDialog rows={initialData.lastSyncRows} onClose={() => setIsLastSyncOpen(false)} />
      ) : null}
    </main>
  );
}
