var NewsDigestCore = (function () {
  "use strict";

  var STOP_WORDS = {
    그리고: true,
    그러면: true,
    오늘: true,
    주요: true,
    보도: true,
    분석: true,
    기사: true,
    영상: true,
    기자: true,
    관련: true,
    뉴스: true,
    with: true,
    from: true,
    that: true,
    this: true,
    after: true,
    over: true,
    into: true,
    about: true,
  };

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
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul",
      weekday: "short",
    }).format(date);
  }

  function shouldSkipDate(date, options) {
    var settings = options || {};
    var weekday = kstWeekday(date);
    if (weekday === "Sat" || weekday === "Sun") {
      return { skip: true, reason: "weekend" };
    }

    var dateLabel = formatDateKst(date);
    var manualHolidayDates = settings.manualHolidayDates || [];
    if (manualHolidayDates.indexOf(dateLabel) !== -1) {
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

    if (!/^https?:\/\//i.test(raw)) {
      return "";
    }

    var hashIndex = raw.indexOf("#");
    if (hashIndex !== -1) {
      raw = raw.slice(0, hashIndex);
    }

    var queryIndex = raw.indexOf("?");
    if (queryIndex === -1) {
      return raw;
    }

    var base = raw.slice(0, queryIndex);
    var query = raw.slice(queryIndex + 1);
    var kept = [];
    query.split("&").forEach(function (pair) {
      if (!pair) return;
      var key = pair.split("=")[0].toLowerCase();
      if (key.indexOf("utm_") === 0) return;
      if (key === "fbclid" || key === "gclid" || key === "ocid" || key === "ref") {
        return;
      }
      kept.push(pair);
    });

    return kept.length ? base + "?" + kept.join("&") : base;
  }

  function renderLinkedTitle(item) {
    if (!item.link) {
      return escapeHtml(item.title);
    }
    return (
      '<a href="' +
      escapeHtml(item.link) +
      '">' +
      escapeHtml(item.title) +
      "</a>"
    );
  }

  function normalizeTitle(title) {
    return stripHtml(title)
      .replace(/\[[^\]]+\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function canonicalItem(item) {
    return {
      outletId: item.outletId || "",
      outletName: item.outletName || "",
      outletGroup: item.outletGroup || "Other",
      title: stripHtml(item.title),
      link: normalizeUrl(item.link),
      publishedAt: item.publishedAt || "",
      description: stripHtml(item.description || ""),
    };
  }

  function dedupeItems(items) {
    var seen = {};
    var output = [];

    (items || []).forEach(function (item) {
      var normalized = canonicalItem(item);
      var titleKey = normalizeTitle(normalized.title);
      var urlKey = normalized.link;
      var outletKey = normalized.outletId || normalized.outletName || "unknown";
      var key = outletKey + "::" + (titleKey || urlKey);
      var outletUrlKey = urlKey ? outletKey + "::" + urlKey : "";

      if (!key || seen[key]) return;
      if (outletUrlKey && seen[outletUrlKey]) return;

      seen[key] = true;
      if (outletUrlKey) {
        seen[outletUrlKey] = true;
      }
      output.push(normalized);
    });

    return output;
  }

  function tokenizeTitle(title) {
    var cleaned = stripHtml(title)
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return [];

    return cleaned
      .split(" ")
      .map(function (token) {
        return token.trim();
      })
      .filter(function (token) {
        if (token.length < 2) return false;
        return !STOP_WORDS[token] && !STOP_WORDS[token.toLowerCase()];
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

  function renderAgendaHtml(agenda) {
    if (!agenda.length) {
      return "<p>반복되는 의제가 없습니다.</p>";
    }

    return agenda
      .map(function (term) {
        return (
          '<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 8px;border:1px solid #d0d7de;border-radius:999px;">' +
          escapeHtml(term.term) +
          " (" +
          term.count +
          ")</span>"
        );
      })
      .join("");
  }

  function renderHtmlDigest(model) {
    var groups = groupByOutletGroup(model.items);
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
              "</strong>: " +
              renderLinkedTitle(item) +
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
      renderAgendaHtml(model.agenda) +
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
      lines.push("- 반복되는 의제가 없습니다.");
    }

    lines.push("", "매체별 톱 헤드라인");
    groupByOutletGroup(model.items).forEach(function (group) {
      lines.push("", "[" + group.groupName + "]");
      group.items.forEach(function (item) {
        lines.push("- " + item.outletName + ": " + item.title);
        if (item.link) {
          lines.push("  " + item.link);
        }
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
    var now = input.now || new Date();
    var model = {
      dateLabel: formatDateKst(now),
      generatedAtLabel: formatDateTimeKst(now),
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
