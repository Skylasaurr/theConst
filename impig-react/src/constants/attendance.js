export const REGULAR_DAILY_HOURS = 8;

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

export const dayHours = (record) => {
  const am = sessionHours(record?.am?.timeIn, record?.am?.timeOut);
  const pm = sessionHours(record?.pm?.timeIn, record?.pm?.timeOut);
  const total = am + pm;
  return {
    regular: round2(Math.min(total, REGULAR_DAILY_HOURS)),
    overtime: round2(Math.max(0, total - REGULAR_DAILY_HOURS)),
    total: round2(total),
  };
};
