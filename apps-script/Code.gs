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
  return calendar.getEventsForDay(date).some(function (event) {
    return event.isAllDayEvent();
  });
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
