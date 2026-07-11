# News Headline Emailer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Google Apps Script based weekday morning news headline emailer with local tests for the pure digest logic.

**Architecture:** The project has a small pure JavaScript core that normalizes headline items, removes duplicates, derives repeated-keyword agenda signals, and renders HTML/plain-text email bodies. Google Apps Script owns scheduling, RSS fetching, XML parsing, holiday checks, and email delivery. Documentation explains how to copy the Apps Script files, set recipients, install triggers, run a dry preview, and send a test email.

**Tech Stack:** Google Apps Script V8, JavaScript, Node.js built-in test runner, `UrlFetchApp`, `XmlService`, `MailApp`, optional `CalendarApp`.

## Global Constraints

- Do not scrape paid newspaper PDFs or paid article bodies.
- Use public RSS feeds or stable news feed URLs.
- Treat feed items as "top headlines" or "main headlines," not as a literal printed front page.
- Avoid AI summarization and full article extraction in the first version.
- Skip Saturday, Sunday, and configured Korean public holidays.
- Use Google Apps Script as the primary runtime.
- Keep user-editable values near the top of the Apps Script runtime file.
- Do not require email secrets; Apps Script sends through the authorized Google account.
- One outlet failure must not fail the whole digest.
- Include plain-text email output as well as HTML email output.

---

## File Structure

- Create `package.json`: Defines the local `npm test` command using Node's built-in test runner.
- Create `apps-script/NewsDigestCore.gs`: Pure digest functions. It has no Apps Script dependencies and exports `NewsDigestCore` for both Apps Script global use and Node VM tests.
- Create `apps-script/Code.gs`: Apps Script runtime. It defines editable configuration, fetches and parses feeds, checks weekend/holiday skip rules, sends email, and manages installable triggers.
- Create `tests/newsDigestCore.test.js`: Behavioral tests for skip policy, deduplication, keyword extraction, and HTML/text rendering.
- Create `tests/appsScriptContract.test.js`: Source-level contract test for the Apps Script runtime file. It ensures expected function names and editable config blocks exist.
- Create `README.md`: Setup, configuration, test, and manual verification guide.

---

### Task 1: Pure Digest Core

**Files:**
- Create: `package.json`
- Create: `apps-script/NewsDigestCore.gs`
- Create: `tests/newsDigestCore.test.js`

**Interfaces:**
- Consumes: Normalized headline item objects shaped as `{ outletId, outletName, outletGroup, title, link, publishedAt, description }`.
- Produces:
  - `NewsDigestCore.formatDateKst(date: Date): string`
  - `NewsDigestCore.shouldSkipDate(date: Date, options: { manualHolidayDates?: string[] }): { skip: boolean, reason: string }`
  - `NewsDigestCore.dedupeItems(items: HeadlineItem[]): HeadlineItem[]`
  - `NewsDigestCore.extractCommonAgenda(items: HeadlineItem[], limit?: number): AgendaTerm[]`
  - `NewsDigestCore.buildDigestModel(input: DigestInput): DigestModel`
  - `NewsDigestCore.renderHtmlDigest(model: DigestModel): string`
  - `NewsDigestCore.renderTextDigest(model: DigestModel): string`
  - `NewsDigestCore.renderFailureNotice(input: FailureInput): { subject: string, htmlBody: string, textBody: string }`

- [ ] **Step 1: Write the package test command**

Create `package.json`:

```json
{
  "name": "news-headline-emailer",
  "version": "0.1.0",
  "private": true,
  "type": "commonjs",
  "scripts": {
    "test": "node --test"
  }
}
```

- [ ] **Step 2: Write the failing core tests**

Create `tests/newsDigestCore.test.js`:

```javascript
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
      title: "AI 반도체 투자 확대, 정부 지원안 발표",
      link: "https://example.com/chip",
      publishedAt: "2026-07-10T22:00:00+09:00",
      description: "<p>정부가 AI 반도체 투자 지원책을 내놨다.</p>",
    },
    {
      outletId: "joongang",
      outletName: "JoongAng Ilbo",
      outletGroup: "General conservative",
      title: "AI 반도체 투자 확대, 정부 지원안 발표",
      link: "https://example.com/chip?utm_source=rss",
      publishedAt: "2026-07-10T22:10:00+09:00",
      description: "비슷한 기사",
    },
    {
      outletId: "hani",
      outletName: "Hankyoreh",
      outletGroup: "General progressive",
      title: "노동시간 개편 논의 재점화",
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

  assert.deepEqual(NewsDigestCore.shouldSkipDate(saturday), {
    skip: true,
    reason: "weekend",
  });
  assert.deepEqual(
    NewsDigestCore.shouldSkipDate(weekdayHoliday, {
      manualHolidayDates: ["2026-08-17"],
    }),
    { skip: true, reason: "manual-holiday" },
  );
  assert.deepEqual(NewsDigestCore.shouldSkipDate(normalWeekday), {
    skip: false,
    reason: "",
  });
});

test("deduplicates repeated titles and tracking URLs", () => {
  const deduped = NewsDigestCore.dedupeItems(sampleItems());
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].title, "AI 반도체 투자 확대, 정부 지원안 발표");
  assert.equal(deduped[1].title, "노동시간 개편 논의 재점화");
});

test("extracts common agenda terms from titles", () => {
  const agenda = NewsDigestCore.extractCommonAgenda(sampleItems(), 5);
  assert.ok(agenda.some((term) => term.term === "AI"));
  assert.ok(agenda.some((term) => term.term === "반도체"));
  assert.ok(agenda.every((term) => term.count >= 1));
});

test("builds digest model and renders html and text", () => {
  const model = NewsDigestCore.buildDigestModel({
    now: new Date("2026-07-13T07:30:00+09:00"),
    items: sampleItems(),
    failures: [{ outletName: "KBS News", reason: "HTTP 503" }],
  });

  assert.equal(model.dateLabel, "2026-07-13");
  assert.equal(model.items.length, 2);
  assert.equal(model.failures.length, 1);

  const html = NewsDigestCore.renderHtmlDigest(model);
  const text = NewsDigestCore.renderTextDigest(model);

  assert.match(html, /뉴스 헤드라인/);
  assert.match(html, /오늘의 공통 의제/);
  assert.match(html, /KBS News/);
  assert.match(html, /https:\/\/example\.com\/chip/);
  assert.doesNotMatch(html, /<script/);

  assert.match(text, /뉴스 헤드라인/);
  assert.match(text, /AI 반도체 투자 확대/);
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
```

- [ ] **Step 3: Run the failing tests**

Run:

```bash
npm test
```

Expected: FAIL because `apps-script/NewsDigestCore.gs` does not exist.

- [ ] **Step 4: Create the core implementation**

Create `apps-script/NewsDigestCore.gs` with these exact exported function names and behavior:

```javascript
var NewsDigestCore = (function () {
  "use strict";

  var STOP_WORDS = {
    "그리고": true,
    "그러나": true,
    "오늘": true,
    "주요": true,
    "속보": true,
    "단독": true,
    "종합": true,
    "사진": true,
    "영상": true,
    "기자": true,
    "관련": true,
    "뉴스": true,
    "with": true,
    "from": true,
    "that": true,
    "this": true,
    "after": true,
    "over": true,
    "into": true,
    "about": true,
  };

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function formatDateKst(date) {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    var values = {};
    parts.forEach(function (part) {
      values[part.type] = part.value;
    });
    return values.year + "-" + values.month + "-" + values.day;
  }

  function formatDateTimeKst(date) {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    var values = {};
    parts.forEach(function (part) {
      values[part.type] = part.value;
    });
    return (
      values.year +
      "-" +
      values.month +
      "-" +
      values.day +
      " " +
      values.hour +
      ":" +
      values.minute +
      " KST"
    );
  }

  function kstWeekday(date) {
    var weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul",
      weekday: "short",
    }).format(date);
    return weekday;
  }

  function shouldSkipDate(date, options) {
    var settings = options || {};
    var weekday = kstWeekday(date);
    if (weekday === "Sat" || weekday === "Sun") {
      return { skip: true, reason: "weekend" };
    }
    var dateLabel = formatDateKst(date);
    var manualHolidayDates = settings.manualHolidayDates || [];
    if (manualHolidayDates.indexOf(dateLabel) >= 0) {
      return { skip: true, reason: "manual-holiday" };
    }
    return { skip: false, reason: "" };
  }

  function stripHtml(value) {
    return String(value || "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeUrl(url) {
    var raw = String(url || "").trim();
    if (!raw) return "";
    return raw
      .replace(/[?&](utm_[^=]+|fbclid|gclid|ocid|ref)=[^&]+/gi, "")
      .replace(/[?&]$/, "");
  }

  function normalizeTitle(title) {
    return stripHtml(title)
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\[[^\]]+\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function dedupeItems(items) {
    var seen = {};
    var output = [];
    (items || []).forEach(function (item) {
      var titleKey = normalizeTitle(item.title);
      var urlKey = normalizeUrl(item.link);
      var key = titleKey || urlKey;
      if (!key || seen[key]) return;
      if (urlKey && seen[urlKey]) return;
      seen[key] = true;
      if (urlKey) seen[urlKey] = true;
      output.push({
        outletId: item.outletId || "",
        outletName: item.outletName || "",
        outletGroup: item.outletGroup || "Other",
        title: stripHtml(item.title),
        link: normalizeUrl(item.link),
        publishedAt: item.publishedAt || "",
        description: stripHtml(item.description || ""),
      });
    });
    return output;
  }

  function tokenizeTitle(title) {
    var cleaned = stripHtml(title)
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return [];
    return cleaned.split(" ").filter(function (token) {
      if (token.length < 2) return false;
      return !STOP_WORDS[token.toLowerCase()] && !STOP_WORDS[token];
    });
  }

  function extractCommonAgenda(items, limit) {
    var counts = {};
    (items || []).forEach(function (item) {
      var perTitle = {};
      tokenizeTitle(item.title).forEach(function (token) {
        perTitle[token] = true;
      });
      Object.keys(perTitle).forEach(function (token) {
        counts[token] = (counts[token] || 0) + 1;
      });
    });
    return Object.keys(counts)
      .map(function (term) {
        return { term: term, count: counts[term] };
      })
      .sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        return a.term.localeCompare(b.term);
      })
      .slice(0, limit || 8);
  }

  function buildDigestModel(input) {
    var now = input.now || new Date();
    var items = dedupeItems(input.items || []);
    return {
      dateLabel: formatDateKst(now),
      generatedAtLabel: formatDateTimeKst(now),
      items: items,
      failures: input.failures || [],
      agenda: extractCommonAgenda(items, 8),
    };
  }

  function groupByOutletGroup(items) {
    var groups = [];
    var byName = {};
    items.forEach(function (item) {
      var name = item.outletGroup || "Other";
      if (!byName[name]) {
        byName[name] = { groupName: name, items: [] };
        groups.push(byName[name]);
      }
      byName[name].items.push(item);
    });
    return groups;
  }

  function renderHtmlDigest(model) {
    var groups = groupByOutletGroup(model.items);
    var agendaHtml = model.agenda.length
      ? model.agenda
          .map(function (term) {
            return (
              '<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 8px;border:1px solid #d0d7de;border-radius:999px;">' +
              escapeHtml(term.term) +
              " (" +
              term.count +
              ")</span>"
            );
          })
          .join("")
      : "<p>No repeated agenda terms found.</p>";

    var groupHtml = groups
      .map(function (group) {
        var itemHtml = group.items
          .map(function (item) {
            var description = item.description
              ? '<div style="color:#57606a;font-size:13px;margin-top:3px;">' +
                escapeHtml(item.description).slice(0, 220) +
                "</div>"
              : "";
            return (
              '<li style="margin:0 0 12px 0;"><strong>' +
              escapeHtml(item.outletName) +
              '</strong>: <a href="' +
              escapeHtml(item.link) +
              '">' +
              escapeHtml(item.title) +
              "</a>" +
              description +
              "</li>"
            );
          })
          .join("");
        return (
          '<h3 style="margin:18px 0 8px 0;">' +
          escapeHtml(group.groupName) +
          '</h3><ul style="padding-left:20px;margin-top:0;">' +
          itemHtml +
          "</ul>"
        );
      })
      .join("");

    var failureHtml = model.failures.length
      ? '<ul style="padding-left:20px;">' +
        model.failures
          .map(function (failure) {
            return (
              "<li>" +
              escapeHtml(failure.outletName) +
              ": " +
              escapeHtml(failure.reason) +
              "</li>"
            );
          })
          .join("") +
        "</ul>"
      : "<p>None</p>";

    return (
      '<div style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#24292f;">' +
      "<h1>뉴스 헤드라인</h1>" +
      "<p>" +
      escapeHtml(model.generatedAtLabel) +
      "</p>" +
      "<h2>오늘의 공통 의제</h2>" +
      agendaHtml +
      "<h2>매체별 톱 헤드라인</h2>" +
      groupHtml +
      "<h2>수집 실패/주의</h2>" +
      failureHtml +
      '<p style="color:#57606a;font-size:12px;">Public feeds only. Read full articles at the linked original outlets.</p>' +
      "</div>"
    );
  }

  function renderTextDigest(model) {
    var lines = [
      "뉴스 헤드라인",
      model.generatedAtLabel,
      "",
      "오늘의 공통 의제",
    ];
    if (model.agenda.length) {
      model.agenda.forEach(function (term) {
        lines.push("- " + term.term + " (" + term.count + ")");
      });
    } else {
      lines.push("- No repeated agenda terms found.");
    }
    lines.push("", "매체별 톱 헤드라인");
    groupByOutletGroup(model.items).forEach(function (group) {
      lines.push("", "[" + group.groupName + "]");
      group.items.forEach(function (item) {
        lines.push("- " + item.outletName + ": " + item.title);
        if (item.link) lines.push("  " + item.link);
      });
    });
    lines.push("", "수집 실패/주의");
    if (model.failures.length) {
      model.failures.forEach(function (failure) {
        lines.push("- " + failure.outletName + ": " + failure.reason);
      });
    } else {
      lines.push("- None");
    }
    return lines.join("\n");
  }

  function renderFailureNotice(input) {
    var model = {
      dateLabel: formatDateKst(input.now || new Date()),
      generatedAtLabel: formatDateTimeKst(input.now || new Date()),
      items: [],
      agenda: [],
      failures: input.failures || [],
    };
    return {
      subject: "[뉴스 헤드라인] " + model.dateLabel + " 수집 실패",
      htmlBody: renderHtmlDigest(model),
      textBody: renderTextDigest(model),
    };
  }

  return {
    formatDateKst: formatDateKst,
    shouldSkipDate: shouldSkipDate,
    stripHtml: stripHtml,
    escapeHtml: escapeHtml,
    dedupeItems: dedupeItems,
    extractCommonAgenda: extractCommonAgenda,
    buildDigestModel: buildDigestModel,
    renderHtmlDigest: renderHtmlDigest,
    renderTextDigest: renderTextDigest,
    renderFailureNotice: renderFailureNotice,
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = NewsDigestCore;
}
```

- [ ] **Step 5: Run tests to verify the core passes**

Run:

```bash
npm test
```

Expected: PASS for `tests/newsDigestCore.test.js`.

- [ ] **Step 6: Commit Task 1**

Run:

```bash
git add package.json apps-script/NewsDigestCore.gs tests/newsDigestCore.test.js
git -c user.name="Codex" -c user.email="codex@local" commit -m "Add digest core"
```

Expected: Commit succeeds.

---

### Task 2: Apps Script Runtime

**Files:**
- Create: `apps-script/Code.gs`
- Create: `tests/appsScriptContract.test.js`

**Interfaces:**
- Consumes: Global `NewsDigestCore` from `apps-script/NewsDigestCore.gs`.
- Produces:
  - `sendDailyDigest(): void`
  - `sendTestDigest(): void`
  - `previewDigest(): string`
  - `installWeekdayMorningTriggers(): void`
  - `deleteProjectTriggers(): void`
  - `collectDigest(now?: Date): { model: DigestModel, skip: { skip: boolean, reason: string } }`
  - `parseFeedXml(xml: string, outlet: OutletConfig): HeadlineItem[]`

- [ ] **Step 1: Write the failing Apps Script contract test**

Create `tests/appsScriptContract.test.js`:

```javascript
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
```

- [ ] **Step 2: Run tests to verify the contract fails**

Run:

```bash
npm test
```

Expected: FAIL because `apps-script/Code.gs` does not exist.

- [ ] **Step 3: Create editable config and entrypoints**

Create `apps-script/Code.gs` with config at the top and these functions:

```javascript
const NEWS_DIGEST_CONFIG = {
  recipients: ["your-email@example.com"],
  senderName: "News Headline Digest",
  maxItemsPerOutlet: 2,
  manualHolidayDates: [],
  holidayCalendarId: "",
  outlets: [
    {
      id: "chosun",
      name: "Chosun Ilbo",
      group: "General conservative",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.chosun.com&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "joongang",
      name: "JoongAng Ilbo",
      group: "General conservative",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.joongang.co.kr&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "hani",
      name: "Hankyoreh",
      group: "General progressive",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.hani.co.kr&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "kyunghyang",
      name: "Kyunghyang Shinmun",
      group: "General progressive",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.khan.co.kr&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "hankook",
      name: "Hankook Ilbo",
      group: "General moderate",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.hankookilbo.com&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "yonhap",
      name: "Yonhap News",
      group: "Wire and broadcast",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.yna.co.kr&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "kbs",
      name: "KBS News",
      group: "Wire and broadcast",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Anews.kbs.co.kr&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "mk",
      name: "Maeil Business Newspaper",
      group: "Economy and markets",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.mk.co.kr&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "hankyung",
      name: "Korea Economic Daily",
      group: "Economy and markets",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.hankyung.com&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "etnews",
      name: "Electronic Times",
      group: "Technology and industry",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.etnews.com&hl=ko&gl=KR&ceid=KR%3Ako",
    },
    {
      id: "bbc-korea",
      name: "BBC Korea",
      group: "International perspective",
      feedUrl: "https://feeds.bbci.co.uk/korean/rss.xml",
    },
    {
      id: "reuters",
      name: "Reuters",
      group: "International perspective",
      feedUrl:
        "https://news.google.com/rss/search?q=site%3Awww.reuters.com%20Korea&hl=en-US&gl=US&ceid=US%3Aen",
    },
  ],
};

function sendDailyDigest() {
  const result = collectDigest(new Date());
  if (result.skip.skip) {
    console.log("Digest skipped: " + result.skip.reason);
    return;
  }

  if (!result.model.items.length) {
    const notice = NewsDigestCore.renderFailureNotice({
      now: new Date(),
      failures: result.model.failures,
    });
    MailApp.sendEmail({
      to: NEWS_DIGEST_CONFIG.recipients.join(","),
      subject: notice.subject,
      body: notice.textBody,
      htmlBody: notice.htmlBody,
      name: NEWS_DIGEST_CONFIG.senderName,
    });
    return;
  }

  const subject = "[뉴스 헤드라인] " + result.model.dateLabel + " 주요 매체 톱뉴스";
  MailApp.sendEmail({
    to: NEWS_DIGEST_CONFIG.recipients.join(","),
    subject: subject,
    body: NewsDigestCore.renderTextDigest(result.model),
    htmlBody: NewsDigestCore.renderHtmlDigest(result.model),
    name: NEWS_DIGEST_CONFIG.senderName,
  });
}

function sendTestDigest() {
  const result = collectDigest(new Date());
  const model = result.model;
  const subject = "[뉴스 헤드라인 TEST] " + model.dateLabel + " 주요 매체 톱뉴스";
  MailApp.sendEmail({
    to: NEWS_DIGEST_CONFIG.recipients.join(","),
    subject: subject,
    body: NewsDigestCore.renderTextDigest(model),
    htmlBody: NewsDigestCore.renderHtmlDigest(model),
    name: NEWS_DIGEST_CONFIG.senderName,
  });
}

function previewDigest() {
  const result = collectDigest(new Date());
  const html = NewsDigestCore.renderHtmlDigest(result.model);
  console.log(html);
  return html;
}
```

- [ ] **Step 4: Add collection, holiday, fetch, and XML parsing functions**

Append these functions to `apps-script/Code.gs`:

```javascript
function collectDigest(now) {
  const currentDate = now || new Date();
  const manualSkip = NewsDigestCore.shouldSkipDate(currentDate, {
    manualHolidayDates: NEWS_DIGEST_CONFIG.manualHolidayDates,
  });
  if (manualSkip.skip) {
    return {
      skip: manualSkip,
      model: NewsDigestCore.buildDigestModel({
        now: currentDate,
        items: [],
        failures: [],
      }),
    };
  }

  if (isCalendarHoliday(currentDate)) {
    return {
      skip: { skip: true, reason: "calendar-holiday" },
      model: NewsDigestCore.buildDigestModel({
        now: currentDate,
        items: [],
        failures: [],
      }),
    };
  }

  const items = [];
  const failures = [];

  NEWS_DIGEST_CONFIG.outlets.forEach(function (outlet) {
    try {
      const xml = fetchFeed(outlet);
      const parsedItems = parseFeedXml(xml, outlet).slice(
        0,
        outlet.maxItems || NEWS_DIGEST_CONFIG.maxItemsPerOutlet,
      );
      if (!parsedItems.length) {
        failures.push({ outletName: outlet.name, reason: "empty feed" });
      }
      parsedItems.forEach(function (item) {
        items.push(item);
      });
    } catch (error) {
      failures.push({
        outletName: outlet.name,
        reason: String(error && error.message ? error.message : error),
      });
    }
  });

  return {
    skip: { skip: false, reason: "" },
    model: NewsDigestCore.buildDigestModel({
      now: currentDate,
      items: items,
      failures: failures,
    }),
  };
}

function isCalendarHoliday(date) {
  if (!NEWS_DIGEST_CONFIG.holidayCalendarId) return false;
  const calendar = CalendarApp.getCalendarById(NEWS_DIGEST_CONFIG.holidayCalendarId);
  if (!calendar) return false;
  return calendar.getEventsForDay(date).length > 0;
}

function fetchFeed(outlet) {
  const response = UrlFetchApp.fetch(outlet.feedUrl, {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: {
      "User-Agent": "news-headline-emailer/0.1",
    },
  });
  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error("HTTP " + status);
  }
  return response.getContentText();
}

function parseFeedXml(xml, outlet) {
  const document = XmlService.parse(xml);
  const root = document.getRootElement();
  const rootName = root.getName().toLowerCase();

  if (rootName === "rss") {
    return parseRssItems(root, outlet);
  }
  if (rootName === "feed") {
    return parseAtomItems(root, outlet);
  }
  throw new Error("unsupported feed root: " + root.getName());
}

function parseRssItems(root, outlet) {
  const channel = firstChild(root, "channel");
  if (!channel) return [];
  return children(channel, "item").map(function (item) {
    return {
      outletId: outlet.id,
      outletName: outlet.name,
      outletGroup: outlet.group,
      title: textOf(item, "title"),
      link: textOf(item, "link"),
      publishedAt: textOf(item, "pubDate"),
      description: textOf(item, "description"),
    };
  });
}

function parseAtomItems(root, outlet) {
  return children(root, "entry").map(function (entry) {
    const linkElement = firstChild(entry, "link");
    const href = linkElement ? linkElement.getAttribute("href") : null;
    return {
      outletId: outlet.id,
      outletName: outlet.name,
      outletGroup: outlet.group,
      title: textOf(entry, "title"),
      link: href ? href.getValue() : textOf(entry, "link"),
      publishedAt: textOf(entry, "updated") || textOf(entry, "published"),
      description: textOf(entry, "summary") || textOf(entry, "content"),
    };
  });
}

function firstChild(element, name) {
  const found = children(element, name);
  return found.length ? found[0] : null;
}

function children(element, name) {
  return element
    .getChildren()
    .filter(function (child) {
      return child.getName().toLowerCase() === name.toLowerCase();
    });
}

function textOf(element, name) {
  const child = firstChild(element, name);
  return child ? child.getText() : "";
}
```

- [ ] **Step 5: Add trigger management helpers**

Append these functions to `apps-script/Code.gs`:

```javascript
function installWeekdayMorningTriggers() {
  deleteProjectTriggers();
  [
    ScriptApp.WeekDay.MONDAY,
    ScriptApp.WeekDay.TUESDAY,
    ScriptApp.WeekDay.WEDNESDAY,
    ScriptApp.WeekDay.THURSDAY,
    ScriptApp.WeekDay.FRIDAY,
  ].forEach(function (weekday) {
    ScriptApp.newTrigger("sendDailyDigest")
      .timeBased()
      .onWeekDay(weekday)
      .atHour(7)
      .nearMinute(30)
      .create();
  });
}

function deleteProjectTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    ScriptApp.deleteTrigger(trigger);
  });
}
```

- [ ] **Step 6: Run tests to verify the runtime contract passes**

Run:

```bash
npm test
```

Expected: PASS for both `tests/newsDigestCore.test.js` and `tests/appsScriptContract.test.js`.

- [ ] **Step 7: Commit Task 2**

Run:

```bash
git add apps-script/Code.gs tests/appsScriptContract.test.js
git -c user.name="Codex" -c user.email="codex@local" commit -m "Add Apps Script runtime"
```

Expected: Commit succeeds.

---

### Task 3: Setup Documentation

**Files:**
- Create: `README.md`
- Modify: `tests/appsScriptContract.test.js`

**Interfaces:**
- Consumes: `apps-script/NewsDigestCore.gs` and `apps-script/Code.gs`.
- Produces: A setup guide that lets the user install, authorize, preview, test-send, schedule, and maintain the digest.

- [ ] **Step 1: Extend the contract test for README coverage**

Modify `tests/appsScriptContract.test.js` by appending this test:

```javascript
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
```

- [ ] **Step 2: Run tests to verify README coverage fails**

Run:

```bash
npm test
```

Expected: FAIL because `README.md` does not exist.

- [ ] **Step 3: Create README**

Create `README.md`:

```markdown
# News Headline Emailer

Daily weekday morning headline digest for balanced Korean and international news monitoring.

The first version uses Google Apps Script. It fetches public feeds, formats the top headlines by outlet group, skips weekends and configured Korean public holidays, and sends an HTML plus plain-text email through the authorized Google account.

## Source Balance

- Chosun Ilbo, JoongAng Ilbo
- Hankyoreh, Kyunghyang Shinmun
- Hankook Ilbo
- Yonhap News, KBS News
- Maeil Business Newspaper, Korea Economic Daily
- Electronic Times
- BBC Korea, Reuters

Most Korean outlet defaults use Google News RSS `site:` feeds because official RSS availability differs by outlet. BBC Korea uses its public RSS feed. You can replace any `feedUrl` in `NEWS_DIGEST_CONFIG.outlets`.

## Local Verification

Run:

```bash
npm test
```

Expected result: all Node tests pass. These tests verify the pure digest logic and the Apps Script source contract.

## Google Apps Script Setup

1. Open <https://script.google.com/>.
2. Create a new Apps Script project.
3. Create a file named `NewsDigestCore.gs` and paste the contents of `apps-script/NewsDigestCore.gs`.
4. Create a file named `Code.gs` and paste the contents of `apps-script/Code.gs`.
5. In `NEWS_DIGEST_CONFIG.recipients`, replace `your-email@example.com` with your address.
6. Review `NEWS_DIGEST_CONFIG.outlets` and edit feed URLs or outlet order if desired.
7. Save the project.

## Holiday Setup

Weekend skipping works without extra setup.

For public holidays, use one or both options:

- Add fixed dates to `manualHolidayDates`, for example `["2026-08-17", "2026-10-05"]`.
- Set `holidayCalendarId` to a Google Calendar ID for a Korean holiday calendar you can access.

If both are empty, the digest still skips weekends and sends on weekdays.

## Preview And Test Send

In Apps Script, run:

```text
previewDigest
```

Expected result: execution log contains the generated HTML.

Then run:

```text
sendTestDigest
```

Expected result: a test email arrives at the configured recipient address. Google will ask for authorization the first time.

## Schedule

After the test email looks right, run:

```text
installWeekdayMorningTriggers
```

Expected result: five weekday triggers are installed for about 07:30 Asia/Seoul time. Apps Script time-driven triggers can run within a small time window rather than at an exact second.

To remove installed triggers, run:

```text
deleteProjectTriggers
```

## Daily Operation

The scheduled function is `sendDailyDigest`.

On weekends or configured holidays, it logs a skip reason and sends nothing. If some outlets fail, the digest still sends and lists those failures. If every outlet fails, it sends a short failure notice so the problem is visible.

## Legal And Content Notes

This project does not bypass paywalls, scrape paid PDFs, or copy article bodies. It uses public feed titles, feed descriptions, timestamps, and links to original outlets.
```

- [ ] **Step 4: Run tests to verify README passes**

Run:

```bash
npm test
```

Expected: PASS for all tests.

- [ ] **Step 5: Commit Task 3**

Run:

```bash
git add README.md tests/appsScriptContract.test.js
git -c user.name="Codex" -c user.email="codex@local" commit -m "Document Apps Script setup"
```

Expected: Commit succeeds.

---

## Final Verification

- [ ] Run `npm test`.
- [ ] Confirm output reports all tests passing.
- [ ] Run `git status --short`.
- [ ] Confirm no uncommitted changes remain.
- [ ] Report the created files and Apps Script setup steps to the user.

## Self-Review Notes

- Spec coverage: Task 1 covers deduplication, keyword agenda, HTML/text rendering, failure notice, weekend/manual holiday skip. Task 2 covers Apps Script scheduling, fetch, XML parsing, optional Calendar holiday lookup, per-outlet failures, and email delivery. Task 3 covers README setup and manual verification.
- Scope: The plan stays within the first version and does not add AI summarization, PDF scraping, archiving, mailing-list management, or a dashboard.
- Type consistency: Later tasks consume `NewsDigestCore` functions defined in Task 1. Apps Script entrypoints in Task 2 are the same names documented and tested in Task 3.
