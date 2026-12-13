// Fristen-Wächter der Objekt-Akte — Testfälle.
// Aufruf: node --experimental-strip-types scripts/test-objectdeadline.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, nextDeadline, noticeDeadline } from "../src/lib/objectdeadline.ts";

test("unbefristet erinnert nie", () => {
  assert.equal(nextDeadline({ term: "unbefristet", noticeAmount: 3, noticeUnit: "monate" }, "2026-12-13"), null);
});

test("ohne Vertrag oder ohne Ende: keine Frist", () => {
  assert.equal(nextDeadline(null, "2026-12-13"), null);
  assert.equal(nextDeadline({ term: "befristet" }, "2026-12-13"), null);
});

test("Kündigungsfrist vor Laufzeitende (Tage)", () => {
  const d = nextDeadline({ term: "befristet", endDate: "2027-03-31", noticeAmount: 30, noticeUnit: "tage" }, "2027-01-15");
  assert.equal(d.deadline, "2027-03-01");
  assert.equal(d.daysLeft, 45);
  assert.equal(d.remind, true);
  assert.equal(d.kind, "ende");
});

test("monatliche Frist kalendertreu (31.05. − 3 Monate = 28.02.)", () => {
  assert.equal(addMonths("2027-05-31", -3), "2027-02-28");
  assert.equal(noticeDeadline("2027-05-31", 1, "monate"), "2027-04-30");
});

test("quartalsweise Frist (3 Monate zum Quartalsende)", () => {
  const d = nextDeadline({ term: "befristet", endDate: "2027-06-30", noticeAmount: 3, noticeUnit: "monate" }, "2027-02-01");
  assert.equal(d.deadline, "2027-03-30");
  assert.equal(d.remind, true);
});

test("weit vor der Frist: noch keine Erinnerung", () => {
  const d = nextDeadline({ term: "befristet", endDate: "2027-12-31", noticeAmount: 3, noticeUnit: "monate" }, "2026-12-13");
  assert.equal(d.deadline, "2027-09-30");
  assert.equal(d.remind, false);
});

test("automatische Verlängerung rollt nach verstrichener Frist weiter", () => {
  const d = nextDeadline(
    { term: "befristet", endDate: "2026-12-31", noticeAmount: 3, noticeUnit: "monate", renewal: "auto", renewalMonths: 12 },
    "2026-12-13",
  );
  assert.equal(d.endDate, "2027-12-31");
  assert.equal(d.deadline, "2027-09-30");
  assert.equal(d.kind, "auto");
});

test("Wochen-Frist", () => {
  assert.equal(noticeDeadline("2027-01-31", 6, "wochen"), "2026-12-20");
});

test("abgelaufener Vertrag ohne Verlängerung: keine Frist mehr", () => {
  assert.equal(nextDeadline({ term: "befristet", endDate: "2026-01-31", noticeAmount: 1, noticeUnit: "monate" }, "2026-12-13"), null);
});

test("Frist heute: erinnert mit 0 Tagen", () => {
  const d = nextDeadline({ term: "befristet", endDate: "2027-01-13", noticeAmount: 1, noticeUnit: "monate" }, "2026-12-13");
  assert.equal(d.daysLeft, 0);
  assert.equal(d.remind, true);
});
