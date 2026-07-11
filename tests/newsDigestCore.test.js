const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadCore() {
  const corePath = path.join(__dirname, "..", "apps-script", "NewsDigestCore.gs");
  const code = fs.readFileSync(corePath, "utf8");
  const sandbox = {
    module: { exports: {} },
    exports: {},
    console,
  };
  vm.runInNewContext(code, sandbox, { filename: "NewsDigestCore.gs" });
  return sandbox.module.exports;
}

const NewsDigestCore = loadCore();

function sampleItems() {
  return [
    {
      outletId: "chosun",
      outletName: "Chosun Ilbo",
      outletGroup: "General conservative",
      title: "AI 관련 반도체 투자, 정부 지원 발표",
      link: "https://example.com/chip",
      publishedAt: "2026-07-10T22:00:00+09:00",
      description: "<p>정부가 AI 반도체 투자 지원을 내놨다.</p>",
    },
    {
      outletId: "joongang",
      outletName: "JoongAng Ilbo",
      outletGroup: "General conservative",
      title: "AI 관련 반도체 투자, 정부 지원 발표",
      link: "https://example.com/chip?utm_source=rss",
      publishedAt: "2026-07-10T22:10:00+09:00",
      description: "비슷한 기사",
    },
    {
      outletId: "hani",
      outletName: "Hankyoreh",
      outletGroup: "General progressive",
      title: "노동시간 개편 논의의 쟁점",
      link: "https://example.com/labor",
      publishedAt: "2026-07-10T21:00:00+09:00",
      description: "노동시간 제도 개편 논의가 다시 시작됐다.",
    },
  ];
}

test("skips weekends and configured holidays", () => {
  const saturday = new Date("2026-07-11T07:30:00+09:00");
  const weekdayHoliday = new Date("2026-08-17T07:30:00+09:00");
  const normalWeekday = new Date("2026-07-13T07:30:00+09:00");

  assert.equal(NewsDigestCore.shouldSkipDate(saturday).skip, true);
  assert.equal(NewsDigestCore.shouldSkipDate(saturday).reason, "weekend");
  assert.equal(
    NewsDigestCore.shouldSkipDate(weekdayHoliday, {
      manualHolidayDates: ["2026-08-17"],
    }).skip,
    true,
  );
  assert.equal(
    NewsDigestCore.shouldSkipDate(weekdayHoliday, {
      manualHolidayDates: ["2026-08-17"],
    }).reason,
    "manual-holiday",
  );
  assert.equal(NewsDigestCore.shouldSkipDate(normalWeekday).skip, false);
  assert.equal(NewsDigestCore.shouldSkipDate(normalWeekday).reason, "");
});

test("deduplicates repeated titles only within the same outlet", () => {
  const deduped = NewsDigestCore.dedupeItems(sampleItems());
  assert.equal(deduped.length, 3);
  assert.equal(deduped[0].title, "AI 관련 반도체 투자, 정부 지원 발표");
  assert.equal(deduped[1].title, "AI 관련 반도체 투자, 정부 지원 발표");
  assert.equal(deduped[2].title, "노동시간 개편 논의의 쟁점");
});

test("deduplicates repeated titles and tracking URLs from one outlet", () => {
  const duplicated = [
    sampleItems()[0],
    {
      ...sampleItems()[0],
      link: "https://example.com/chip?utm_source=rss",
      description: "same outlet duplicate",
    },
  ];

  const deduped = NewsDigestCore.dedupeItems(duplicated);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].outletName, "Chosun Ilbo");
});

test("extracts common agenda terms from titles", () => {
  const agenda = NewsDigestCore.extractCommonAgenda(sampleItems(), 5);
  assert.ok(agenda.length > 0);
  assert.ok(agenda.every((term) => term.count >= 1));
});

test("builds digest model and renders html and text", () => {
  const model = NewsDigestCore.buildDigestModel({
    now: new Date("2026-07-13T07:30:00+09:00"),
    items: sampleItems(),
    failures: [{ outletName: "KBS News", reason: "HTTP 503" }],
  });

  assert.equal(model.dateLabel, "2026-07-13");
  assert.equal(model.items.length, 3);
  assert.equal(model.failures.length, 1);
  assert.ok(model.agenda.some((term) => term.term === "AI" && term.count === 2));

  const html = NewsDigestCore.renderHtmlDigest(model);
  const text = NewsDigestCore.renderTextDigest(model);

  assert.match(html, /뉴스 헤드라인/);
  assert.match(html, /오늘의 공통 의제/);
  assert.match(html, /매체별 톱 헤드라인/);
  assert.match(html, /KBS News/);
  assert.match(html, /https:\/\/example\.com\/chip/);
  assert.doesNotMatch(html, /<script/);

  assert.match(text, /뉴스 헤드라인/);
  assert.match(text, /매체별 톱 헤드라인/);
  assert.match(text, /AI 관련 반도체 투자/);
  assert.match(text, /수집 실패/);
});

test("renders a visible failure notice when all outlets fail", () => {
  const notice = NewsDigestCore.renderFailureNotice({
    now: new Date("2026-07-13T07:30:00+09:00"),
    failures: [
      { outletName: "Chosun Ilbo", reason: "timeout" },
      { outletName: "Hankyoreh", reason: "invalid XML" },
    ],
  });

  assert.match(notice.subject, /수집 실패/);
  assert.match(notice.htmlBody, /Chosun Ilbo/);
  assert.match(notice.textBody, /invalid XML/);
});

test("does not render unsafe feed links as clickable hrefs", () => {
  const model = NewsDigestCore.buildDigestModel({
    now: new Date("2026-07-13T07:30:00+09:00"),
    items: [
      {
        outletId: "bad",
        outletName: "Bad Feed",
        outletGroup: "Untrusted",
        title: "Unsafe link headline",
        link: "javascript:alert(1)",
        publishedAt: "",
        description: "",
      },
      {
        outletId: "also-bad",
        outletName: "Data Feed",
        outletGroup: "Untrusted",
        title: "Data link headline",
        link: "data:text/html,<script>alert(1)</script>",
        publishedAt: "",
        description: "",
      },
    ],
    failures: [],
  });

  const html = NewsDigestCore.renderHtmlDigest(model);

  assert.doesNotMatch(html, /href="javascript:/i);
  assert.doesNotMatch(html, /href="data:/i);
  assert.doesNotMatch(html, /javascript:alert/);
  assert.doesNotMatch(html, /data:text\/html/);
});
