const SHIFTS = {
  AM: { start: 7 * 60 + 30, end: 11 * 60 + 30 },
  PM: { start: 13 * 60, end: 17 * 60 },
};

const parseMinutes = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(value));
  if (!match) throw new TypeError("Time must be a valid 24-hour time.");
  return Number(match[1]) * 60 + Number(match[2]);
};

export const attendanceSessionAt = (time) =>
  parseMinutes(time) < 12 * 60 ? "AM" : "PM";

export const validateClockIn = (session, time) => {
  const shift = SHIFTS[session];
  if (!shift) throw new TypeError("Attendance session must be AM or PM.");

  const minutes = parseMinutes(time);
  if (minutes >= shift.end) return null;
  return String(time);
};
