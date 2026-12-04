import test from "node:test";
import assert from "node:assert/strict";
import { dayHours, sessionOvertimeHours } from "../src/constants/attendance.js";

test("starts DTR hours at shift start when actual clock-in is early", () => {
  assert.deepEqual(
    dayHours({ am: { timeIn: "7:10 AM", timeOut: "11:20 AM" } }),
    { regular: 3.83, overtime: 0, total: 3.83 },
  );
});

test("caps late clock-outs at shift end and never adds automatic overtime", () => {
  assert.deepEqual(
    dayHours({
      am: { timeIn: "7:30 AM", timeOut: "12:15 PM" },
      pm: { timeIn: "12:40 PM", timeOut: "5:30 PM" },
    }),
    { regular: 8, overtime: 0, total: 8 },
  );
});

test("marks missing clock-outs by calculating only through shift end", () => {
  assert.deepEqual(
    dayHours({
      am: { timeIn: "7:30 AM" },
      pm: { timeIn: "1:00 PM", timeOut: "5:00 PM" },
    }),
    { regular: 8, overtime: 0, total: 8 },
  );
});

test("calculates overtime candidates only from actual time beyond each shift end", () => {
  assert.equal(sessionOvertimeHours("am", "6:47 AM", "11:45 AM"), 0.25);
  assert.equal(sessionOvertimeHours("pm", "1:48 PM", "5:38 PM"), 0.63);
  assert.equal(sessionOvertimeHours("am", "7:30 AM", ""), 0);
  assert.equal(sessionOvertimeHours("pm", "1:00 PM", "4:55 PM"), 0);
});
