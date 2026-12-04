export const REGULAR_DAILY_HOURS = 8;
const SHIFT_TIMES = {
  am: { start: 7 * 60 + 30, end: 11 * 60 + 30 },
  pm: { start: 13 * 60, end: 17 * 60 },
};

export const DAY_CATEGORY_TAGS = {
  "Regular Holiday": "RH",
  "Special Non-Working Day": "SNW",
  "Special Working Day": "SW",
};

export const dayMarks = (classifications = []) =>
  Object.fromEntries(
    classifications
      .filter((item) => DAY_CATEGORY_TAGS[item.category])
      .map((item) => [item.date, { tag: DAY_CATEGORY_TAGS[item.category], title: item.category }]),
  );

const parseMinutes = (time) => {
  const match = /^(\d+):(\d+)\s*(AM|PM)$/i.exec(time ?? "");
  if (!match) return null;
  return ((Number(match[1]) % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(match[2]);
};

export const sessionHours = (timeIn, timeOut) => {
  const start = parseMinutes(timeIn);
  const end = parseMinutes(timeOut);
  if (start === null || end === null || end <= start) return 0;
  return (end - start) / 60;
};

const round2 = (n) => Math.round(n * 100) / 100;

export const sessionOvertimeHours = (session, timeIn, timeOut) => {
  const shift = SHIFT_TIMES[session];
  if (!shift) throw new TypeError("Attendance session must be AM or PM.");

  const start = parseMinutes(timeIn);
  const end = parseMinutes(timeOut);
  if (start === null || end === null || end <= start) return 0;
  return round2(Math.max(0, end - shift.end) / 60);
};

export const dayHours = (record) => {
  const sessionTotals = (session, times) => {
    const shift = SHIFT_TIMES[session];
    const start = parseMinutes(times?.timeIn);
    const recordedEnd = parseMinutes(times?.timeOut);
    if (start === null) return 0;

    const end = recordedEnd ?? shift.end;
    return Math.max(0, Math.min(end, shift.end) - Math.max(start, shift.start)) / 60;
  };
  const am = sessionTotals("am", record?.am);
  const pm = sessionTotals("pm", record?.pm);
  const regular = am + pm;
  return {
    regular: round2(Math.min(regular, REGULAR_DAILY_HOURS)),
    overtime: 0,
    total: round2(regular),
  };
};
