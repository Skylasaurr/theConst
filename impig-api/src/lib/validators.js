import { HttpError } from "../errors.js";
import { MAX_CENTS, fromCents, toCents } from "./money.js";

export const positiveInt = (value, label = "ID") => {
  const n = Number(String(value).replace(/^[p u]/i, ""));
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `${label} is invalid.`);
  return n;
};

export const getProductId = (id) => positiveInt(id, "Product ID");

export const text = (value, label, max = 100) => {
  const result = String(value ?? "").trim();
  if (!result || result.length > max)
    throw new HttpError(400, `${label} is required (maximum ${max} characters).`);
  return result;
};


export const amount = (value, label = "Amount") => {
  const cents = toCents(value);
  if (cents === null || cents <= 0 || cents > MAX_CENTS)
    throw new HttpError(400, `${label} must be a positive amount with at most two decimals.`);
  return fromCents(cents);
};

export const dateOnly = (value) => {
  const s = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, "Date must use YYYY-MM-DD.");
  const parsed = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s)
    throw new HttpError(400, "Date must use YYYY-MM-DD.");
  return s;
};

// GCash reference numbers are exactly 13 digits; stored/displayed as "6028 871 884223".
export const gcashReference = (value, label = "GCash reference number") => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length !== 13 || !/^[\d\s]+$/.test(String(value).trim()))
    throw new HttpError(400, `${label} must be exactly 13 digits.`);
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
};
