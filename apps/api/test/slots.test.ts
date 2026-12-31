import assert from "node:assert/strict";
import { test } from "node:test";
import { freeSlots, isTimeZone } from "../../../packages/accounts/slots";

const hours = { timeZone: "Asia/Kolkata", days: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 660 };
// Friday 1 January 2027, 00:00 in Kolkata
const from = Date.parse("2026-12-31T18:30:00Z");

test("offers working hours in the owner's time zone and skips the weekend", () => {
  const slots = freeSlots({ hours, durationMinutes: 60, from, days: 4, busy: [] });
  assert.deepEqual(slots, [
    "2027-01-01T03:30:00.000Z",
    "2027-01-01T04:00:00.000Z",
    "2027-01-01T04:30:00.000Z",
    "2027-01-04T03:30:00.000Z",
    "2027-01-04T04:00:00.000Z",
    "2027-01-04T04:30:00.000Z",
  ]);
});

test("a slot may touch a meeting but not overlap it", () => {
  const busy = [{ start: Date.parse("2027-01-01T04:00:00Z"), end: Date.parse("2027-01-01T04:30:00Z") }];
  const slots = freeSlots({ hours, durationMinutes: 30, from, days: 1, busy });
  assert.deepEqual(slots, [
    "2027-01-01T03:30:00.000Z",
    "2027-01-01T04:30:00.000Z",
    "2027-01-01T05:00:00.000Z",
  ]);
});

test("never offers a time before `from`", () => {
  const late = Date.parse("2027-01-01T04:10:00Z");
  const [first] = freeSlots({ hours, durationMinutes: 30, from: late, days: 1, busy: [] });
  assert.equal(first, "2027-01-01T04:30:00.000Z");
});

test("nine o'clock stays nine o'clock when the clocks change", () => {
  const ny = { timeZone: "America/New_York", days: [0, 6], startMinute: 540, endMinute: 570 };
  // Clocks go forward on Sunday 14 March 2027
  const slots = freeSlots({
    hours: ny, durationMinutes: 30, from: Date.parse("2027-03-13T05:00:00Z"), days: 2, busy: [],
  });
  assert.deepEqual(slots, ["2027-03-13T14:00:00.000Z", "2027-03-14T13:00:00.000Z"]);
});

test("a time the clocks skip is not offered", () => {
  const ny = { timeZone: "America/New_York", days: [0], startMinute: 120, endMinute: 180 };
  const slots = freeSlots({
    hours: ny, durationMinutes: 30, from: Date.parse("2027-03-14T05:00:00Z"), days: 1, busy: [],
  });
  assert.deepEqual(slots, []);
});

test("recognises time zones", () => {
  assert.equal(isTimeZone("Europe/Paris"), true);
  assert.equal(isTimeZone("Mars/Olympus"), false);
});
