import { useState } from "react";
import Panel from "../components/Panel";
import Button from "../components/Button";
import Calendar from "../components/Calendar";
import useLoading from "../hooks/useLoading";
import { dayHours, dayMarks, sessionOvertimeHours } from "../constants/attendance";

const fromISO = (s) => new Date(s + "T00:00:00");
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const LONG = { month: "long", day: "numeric", year: "numeric" };
const fmt = (d, opts = LONG) => d.toLocaleDateString("en-PH", opts);

const WORK_DAYS = 5;

const PAGE_CSS = `
@media print {
  html, body { background: #fff !important; }
  body * { visibility: hidden; }
  #dtr-paper, #dtr-paper * { visibility: visible; }
  #dtr-paper {
    position: absolute; left: 0; top: 0; width: 100%;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .no-print { display: none !important; }
}
`;

const field = "mt-1 w-full rounded border border-line px-3 py-2 text-ink";
const label = "block text-sm font-semibold";
const hint = "m-0 mt-1 text-[13px] text-muted";
const off = "disabled:cursor-not-allowed disabled:opacity-50";

export default function WeeklyDtr({ employee, employees = [], data, onBack }) {
  const [employeeId, setEmployeeId] = useState(employee?.id ?? "");
  const [weekStart, setWeekStart] = useState("");
  const [calOpen, setCalOpen] = useState(false);
  const { run, modal } = useLoading();
  const [report, setReport] = useState(null);

  const person = employees.find((u) => u.id === employeeId);
  const start = weekStart ? fromISO(weekStart) : null;
  const end = start ? addDays(start, 6) : null;
  const canGenerate = Boolean(person && start);

  const generate = () =>
    run("Generating weekly DTR...", async () => {
      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const records = await data.getAttendanceHistory(employeeId, weekStart, iso(addDays(start, WORK_DAYS - 1)));
      if (!records) return;
      const byDate = Object.fromEntries(records.map((record) => [record.date, record]));
      const regularDay = data.dayCategories.find((category) => category.name === "Regular Day");
      const rows = Array.from({ length: WORK_DAYS }, (_, i) => {
        const d = addDays(start, i);
        const key = iso(d);
        const record = byDate[key];
        const classification = data.dayClassifications.find((item) => item.date === key);
        const hours = dayHours(record);
        const amIn = record?.am?.timeIn ?? "";
        const amOut = record?.am?.timeOut ?? "";
        const pmIn = record?.pm?.timeIn ?? "";
        const pmOut = record?.pm?.timeOut ?? "";
        return {
          iso: key,
          day: fmt(d, { weekday: "long" }),
          date: fmt(d, { month: "short", day: "numeric", year: "numeric" }),
          amIn,
          amOut,
          pmIn,
          pmOut,
          amOvertime: sessionOvertimeHours("am", amIn, amOut),
          pmOvertime: sessionOvertimeHours("pm", pmIn, pmOut),
          acceptAmOt: false,
          acceptPmOt: false,
          categoryId: classification?.categoryId ?? regularDay?.id,
          category: classification?.category ?? "Regular Day",
          hours: hours.regular,
          overtime: hours.overtime,
        };
      });
      setReport({
        person,
        start,
        end,
        rows,
        total: Math.round(rows.reduce((sum, r) => sum + r.hours, 0) * 100) / 100,
        overtime: Math.round(rows.reduce((sum, r) => sum + r.overtime, 0) * 100) / 100,
      });
    });

  const classifyDay = async (key, categoryId) => {
    const saved = await data.setDayClassification(key, categoryId);
    if (!saved) return;
    setReport((current) =>
      current ? { ...current, rows: current.rows.map((row) => (row.iso === key ? { ...row, categoryId: saved.categoryId, category: saved.category } : row)) } : current,
    );
  };

  const setOvertimeApproval = (key, session, accepted) => {
    setReport((current) => {
      if (!current) return current;
      const rows = current.rows.map((row) => {
        if (row.iso !== key) return row;
        const updated = session === "am"
          ? { ...row, acceptAmOt: accepted }
          : { ...row, acceptPmOt: accepted };
        return {
          ...updated,
          overtime: (updated.acceptAmOt ? updated.amOvertime : 0) +
            (updated.acceptPmOt ? updated.pmOvertime : 0),
        };
      });
      return {
        ...current,
        rows,
        overtime: Math.round(rows.reduce((sum, row) => sum + row.overtime, 0) * 100) / 100,
      };
    });
  };

  const print = () => run("Preparing to print...", () => window.print());

  const reset = () => {
    setEmployeeId("");
    setWeekStart("");
    setReport(null);
  };

  return (
    <>
      <div className="grid items-start gap-4 md:grid-cols-[280px_1fr]">
        <Panel title="Generate weekly DTR">
          <label htmlFor="dtr-employee" className={label}>
            Employee
          </label>
          <select
            id="dtr-employee"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className={`${field} bg-surface`}
          >
            <option value="">Select an employee</option>
            {employees.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <div className={`${label} mt-4`}>Week start</div>
          <div className="relative">
            <div
              className={`${field} flex items-center justify-between bg-surface`}
            >
              <span className={start ? "" : "text-muted"}>
                {start ? fmt(start) : "Select a date"}
              </span>
              <button
                type="button"
                onClick={() => setCalOpen(true)}
                aria-label="Open calendar"
                className="cursor-pointer text-muted hover:text-ink"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </svg>
              </button>
            </div>
            {calOpen && (
              <Calendar
                value={weekStart}
                marks={dayMarks(data.dayClassifications)}
                ariaLabel="Choose week start"
                onPick={setWeekStart}
                onClose={() => setCalOpen(false)}
              />
            )}
          </div>
          <p className={hint}>Select the start of the week</p>

          <div className={`${label} mt-4`}>Week end</div>
          <div className={`${field} bg-soft`}>{end ? fmt(end) : "-"}</div>
          <p className={hint}>Automatically selected</p>

          <div className="mt-8 flex justify-end gap-2">
            <Button type="button" onClick={reset}>
              Reset
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={generate}
              disabled={!canGenerate}
              className={off}
            >
              Generate DTR
            </Button>
          </div>
        </Panel>
        <Panel className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 font-display text-[22px] font-bold">
              Weekly DTR preview
            </h2>
            <div className="flex gap-2">
              <Button type="button" onClick={onBack}>
                Go back
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={print}
                disabled={!report}
                className={off}
              >
                Print
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <DtrPaper
              report={report}
              dayCategories={data.dayCategories}
              onClassify={classifyDay}
              onOvertimeApproval={setOvertimeApproval}
            />
          </div>
        </Panel>
      </div>

      {modal}
      <style>{PAGE_CSS}</style>
    </>
  );
}

function DtrPaper({ report, dayCategories = [], onClassify, onOvertimeApproval }) {
  const { person, start, end, rows, total, overtime } = report ?? {};
  const tableRows = rows ?? Array.from({ length: WORK_DAYS }, () => null);
  const border = "border border-[#1B2328]";
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const isMissedClockOut = (iso, timeIn, timeOut, shiftEnd) =>
    Boolean(timeIn && !timeOut && iso && (iso < today || (iso === today && currentMinutes >= shiftEnd)));
  return (
    <div
      id="dtr-paper"
      className="min-w-[640px] rounded-xl bg-[#FDEFEC] p-5 text-[#1B2328]"
    >
      <h3 className="m-0 text-center font-display text-3xl font-bold uppercase">
        Daily time record
      </h3>
      <p className="m-0 border-b border-[#1B2328] pb-2 text-center text-[10px] font-semibold uppercase">
        Weekly attendance summary
      </p>

      <div className="mt-3 grid grid-cols-[1fr_auto] gap-x-8 gap-y-1 text-[11px] font-semibold uppercase">
        <div>Employee name: {person?.name}</div>
        <div>Employee ID: {person?.no}</div>
        <div>Employee position: {person?.pos}</div>
        <div>
          Week covered:{" "}
          {report &&
            `${fmt(start, { month: "short", day: "numeric" })} - ${fmt(end)}`}
        </div>
      </div>

      <p className="no-print mb-0 mt-3 text-xs">
        Approve AM and PM overtime independently. Only recorded time beyond the shift end is eligible.
      </p>

      <table className="mt-3 w-full border-collapse text-center text-xs">
        <thead>
          <tr className="bg-[#D9D9D9] text-[10px] uppercase">
            {["Day", "Date", "Day category", "AM In", "AM Out", "PM In", "PM Out", "Regular hours", "OT approved", "Overtime", "Edit"].map((h) => (
              <th key={h} className={`${border} py-1 ${h === "Edit" ? "no-print" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((r, i) => (
            <tr key={i} className="h-9 bg-[#EFE6E4]">
              <td className={border}>{r?.day}</td>
              <td className={border}>{r?.date}</td>
              <td className={border}>{r?.category ?? "Regular Day"}</td>
              <td className={border}>{r?.amIn}</td>
              <td className={border}>
                {isMissedClockOut(r?.iso, r?.amIn, r?.amOut, 11 * 60 + 30) ? "Missed punch" : r?.amOut}
              </td>
              <td className={border}>{r?.pmIn}</td>
              <td className={border}>
                {isMissedClockOut(r?.iso, r?.pmIn, r?.pmOut, 17 * 60) ? "Missed punch" : r?.pmOut}
              </td>
              <td className={border}>{r?.hours}</td>
              <td className={border}>
                <div className="no-print">
                  {r?.iso && (
                    <div className="flex justify-center gap-2">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          aria-label={`Accept AM overtime for ${r.date}`}
                          checked={r.acceptAmOt}
                          disabled={!r.amOvertime}
                          onChange={(e) => onOvertimeApproval(r.iso, "am", e.target.checked)}
                        />
                        AM
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          aria-label={`Accept PM overtime for ${r.date}`}
                          checked={r.acceptPmOt}
                          disabled={!r.pmOvertime}
                          onChange={(e) => onOvertimeApproval(r.iso, "pm", e.target.checked)}
                        />
                        PM
                      </label>
                    </div>
                  )}
                </div>
                <span className="hidden print:inline">
                  {r?.iso &&
                    (r.acceptAmOt || r.acceptPmOt
                      ? [r.acceptAmOt && "AM", r.acceptPmOt && "PM"].filter(Boolean).join(" / ")
                      : "None")}
                </span>
              </td>
              <td className={border}>{r?.overtime}</td>
              <td className={`${border} no-print`}>
                {r?.iso && <select
                  aria-label={`Day classification for ${r.date}`}
                  value={r.categoryId ?? ""}
                  className="max-w-36"
                  onChange={(e)=>onClassify(r.iso,e.target.value)}
                >
                  {dayCategories.map((category)=><option key={category.id} value={category.id}>{category.name}</option>)}
                </select>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex justify-between text-[11px] font-bold uppercase">
        <span>
          Regular hours: {report && `${total}`}{report && ` · Overtime: ${overtime}`}
        </span>
        <span>
          Days of attendance:{" "}
          {report && `${rows.filter((r) => r.hours + r.overtime > 0).length}/${WORK_DAYS}`}
        </span>
      </div>

      <div className="mt-8 flex justify-between text-center text-[9px] uppercase">
        <div className="w-40 border-t border-[#1B2328] pt-1">
          Employee signature
        </div>
        <div className="w-40 border-t border-[#1B2328] pt-1">
          Authorized signature
        </div>
      </div>
    </div>
  );
}
