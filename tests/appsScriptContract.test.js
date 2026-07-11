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
  ].forEach((needle) => assert.ok(code.includes(needle), needle));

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
