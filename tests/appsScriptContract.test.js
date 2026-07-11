const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const codePath = path.join(__dirname, "..", "apps-script", "Code.gs");

test("Apps Script runtime exposes expected entrypoints and config", () => {
  const code = fs.readFileSync(codePath, "utf8");

  [
    "const NEWS_DIGEST_CONFIG",
    "function sendDailyDigest(",
    "function sendTestDigest(",
    "function previewDigest(",
    "function installWeekdayMorningTriggers(",
    "function deleteProjectTriggers(",
    "function collectDigest(",
    "function parseFeedXml(",
    "주요 매체 톱뉴스",
  ].forEach((needle) => assert.ok(code.includes(needle), needle));

  assert.ok(!code.includes("주요 매체 속보"), "subject should use 톱뉴스, not 속보");

  [
    "Chosun Ilbo",
    "JoongAng Ilbo",
    "Hankyoreh",
    "Kyunghyang Shinmun",
    "Hankook Ilbo",
    "Yonhap News",
    "KBS News",
    "Maeil Business Newspaper",
    "Korea Economic Daily",
    "Electronic Times",
    "BBC Korea",
    "Reuters",
  ].forEach((outlet) => assert.ok(code.includes(outlet), outlet));
});

test("README documents setup and verification commands", () => {
  const readmePath = path.join(__dirname, "..", "README.md");
  const readme = fs.readFileSync(readmePath, "utf8");

  [
    "Google Apps Script",
    "NewsDigestCore.gs",
    "Code.gs",
    "NEWS_DIGEST_CONFIG",
    "sendTestDigest",
    "previewDigest",
    "installWeekdayMorningTriggers",
    "manualHolidayDates",
    "holidayCalendarId",
    "npm test",
  ].forEach((needle) => assert.ok(readme.includes(needle), needle));
});

test("calendar holiday check only treats all-day events as holidays", () => {
  const code = fs.readFileSync(codePath, "utf8");

  assert.ok(code.includes(".some(function (event)"), "holiday check should inspect events");
  assert.ok(code.includes("event.isAllDayEvent()"), "holiday check should require all-day events");
});
