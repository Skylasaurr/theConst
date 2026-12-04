import test from "node:test";
import assert from "node:assert/strict";
import { attendanceSessionAt, validateClockIn } from "../src/services/attendanceValidation.js";

test("assigns noon and afternoon clock-ins to the PM session", () => {
  assert.equal(attendanceSessionAt("11:59:59"), "AM");
  assert.equal(attendanceSessionAt("12:00:00"), "PM");
  assert.equal(attendanceSessionAt("13:00:00"), "PM");
});

test("preserves actual early clock-in times for attendance records", () => {
  assert.equal(validateClockIn("AM", "07:10:00"), "07:10:00");
  assert.equal(validateClockIn("PM", "12:40:00"), "12:40:00");
  assert.equal(validateClockIn("PM", "13:10:00"), "13:10:00");
});

test("rejects new clock-ins at or after the scheduled shift end", () => {
  assert.equal(validateClockIn("AM", "11:30:00"), null);
  assert.equal(validateClockIn("PM", "17:00:00"), null);
});
