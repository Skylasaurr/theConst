import { useState } from "react";
import Panel from "./Panel";
import Button from "./Button";
import StatusBadge from "./StatusBadge";
import { inputClass } from "./Field";
import Modal from "./Modal";
import Calendar from "./Calendar";
import { fullName, isoDate } from "../utils/format";
import { dayMarks } from "../constants/attendance";

const STATUS_LABEL = { present: "Present", late: "Late", absent: "Absent" };
const GRACE_MINUTES = 10;
const SHIFT_START = {
  AM: 7 * 60 + 30 + GRACE_MINUTES,
  PM: 13 * 60 + GRACE_MINUTES,
};

const minutes = (label) => {
  const [, h, m, ap] = /^(\d+):(\d+)\s*(AM|PM)$/i.exec(label) ?? [];
  return (
    ((Number(h) % 12) + (ap?.toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(m)
  );
};
const statusOf = (rec, session) =>
  !rec?.timeIn
    ? "absent"
    : minutes(rec.timeIn) > SHIFT_START[session]
      ? "late"
      : "present";

export default function TimeClockTable({ data, notify }) {
  const { employees, attendance, clockIn, clockOut, correctAttendance } = data;
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    date: isoDate(),
    timeIn: "",
    timeOut: "",
    reason: "",
  });
  const rows = employees.filter((e) =>
    `${fullName(e)} ${e.pos}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const toInputTime = (time) => {
    const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(time ?? "");
    if (!match) return "";
    let hour = Number(match[1]) % 12;
    if (match[3].toUpperCase() === "PM") hour += 12;
    return `${String(hour).padStart(2, "0")}:${match[2]}`;
  };
  const openCorrection = (employee, session, record) => {
    setEditing({ employee, session });
    setForm({
      date: isoDate(),
      timeIn: toInputTime(record.timeIn),
      timeOut: toInputTime(record.timeOut),
      reason: "",
    });
    setError("");
  };
  const saveCorrection = async (event) => {
    event.preventDefault();
    if (!form.reason.trim())
      return setError("Enter a reason for the correction.");
    if (form.timeOut && !form.timeIn)
      return setError("Enter a time in when time out is set.");
    const result = await correctAttendance(
      editing.employee.id,
      editing.session,
      { ...form, reason: form.reason.trim() },
    );
    if (!result)
      return setError(data.actionError || "Could not correct attendance.");
    notify("Attendance correction saved with audit history");
    setEditing(null);
  };
  const loadCorrectionDate = async (date) => {
    const records = await data.getAttendanceHistory(
      editing.employee.id,
      date,
      date,
    );
    if (!records) return;
    const existing = records[0]?.[editing.session.toLowerCase()] ?? {};
    setForm((current) => ({
      ...current,
      date,
      timeIn: toInputTime(existing.timeIn),
      timeOut: toInputTime(existing.timeOut),
    }));
    setDateOpen(false);
  };

  return (
    <Panel title="Today's Time Clock">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search employee"
        aria-label="Search time clock"
        className={`${inputClass} mb-3`}
      />
      <div className="max-h-[260px] overflow-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-[14px] [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
          <thead className="sticky top-0 bg-surface text-muted">
            <tr className="border-b border-line">
              <th>Employee</th>
              <th>Session</th>
              <th>Time In</th>
              <th>Time out</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              return ["am", "pm"].map((session) => {
                const rec = attendance[e.id]?.[session] ?? {};
                const sessionLabel = session.toUpperCase();
                const status = statusOf(rec, sessionLabel);
                return (
                  <tr
                    key={`${e.id}-${session}`}
                    className="border-b border-line"
                  >
                    <td>
                      {fullName(e)} · {e.pos}
                    </td>
                    <td>{sessionLabel}</td>
                    <td>{rec.timeIn || "--"}</td>
                    <td>{rec.timeOut || "--"}</td>
                    <td>
                      <StatusBadge variant={status}>
                        {STATUS_LABEL[status]}
                      </StatusBadge>
                    </td>
                    <td className="space-x-1">
                      {!rec.timeIn ? (
                        <Button
                          small
                          variant="primary"
                          onClick={async () => {
                            if (await clockIn(e.id, sessionLabel))
                              notify(
                                `${fullName(e)} ${sessionLabel} clocked in`,
                              );
                          }}
                        >
                          Clock in
                        </Button>
                      ) : !rec.timeOut ? (
                        <Button
                          small
                          onClick={async () => {
                            if (await clockOut(e.id, sessionLabel))
                              notify(
                                `${fullName(e)} ${sessionLabel} clocked out`,
                              );
                          }}
                        >
                          Clock out
                        </Button>
                      ) : (
                        <span className="text-muted">Done</span>
                      )}
                      <Button
                        small
                        onClick={() => openCorrection(e, sessionLabel, rec)}
                      >
                        Edit
                      </Button>
                    </td>
                  </tr>
                );
              });
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted">
                  {employees.length === 0
                    ? "No time records today."
                    : "No employees match your search."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Modal
        open={!!editing}
        title="Correct attendance"
        onClose={() => setEditing(null)}
      >
        {editing && (
          <form onSubmit={saveCorrection} className="space-y-3">
            <p className="m-0 text-sm text-muted">
              {fullName(editing.employee)} · {editing.session} session
            </p>
            <label className="block text-sm font-semibold">
              Attendance date
              <div className="relative">
                <button
                  type="button"
                  className={`${inputClass} mt-1 text-left`}
                  onClick={() => setDateOpen(!dateOpen)}
                >
                  {form.date}
                </button>
                {dateOpen && (
                  <Calendar
                    value={form.date}
                    marks={dayMarks(data.dayClassifications)}
                    maxDate={isoDate()}
                    ariaLabel="Choose attendance date"
                    onPick={loadCorrectionDate}
                    onClose={() => setDateOpen(false)}
                  />
                )}
              </div>
            </label>
            <label className="block text-sm font-semibold">
              Time in
              <input
                type="time"
                className={`${inputClass} mt-1`}
                value={form.timeIn}
                onChange={(e) => setForm({ ...form, timeIn: e.target.value })}
              />
            </label>
            <label className="block text-sm font-semibold">
              Time out
              <input
                type="time"
                className={`${inputClass} mt-1`}
                value={form.timeOut}
                onChange={(e) => setForm({ ...form, timeOut: e.target.value })}
              />
            </label>
            <label className="block text-sm font-semibold">
              Reason
              <textarea
                className={`${inputClass} mt-1`}
                rows={3}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                required
              />
            </label>
            {error && (
              <p role="alert" className="m-0 text-sm text-bad">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save correction
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Panel>
  );
}
