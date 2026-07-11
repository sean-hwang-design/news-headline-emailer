# Daily News Headline Emailer Design

## Purpose

Build a low-maintenance daily email that summarizes what major news outlets are treating as top stories each weekday morning, excluding weekends and Korean public holidays.

The digest should help the reader compare the Korean news agenda across ideological, format, and subject-area perspectives without trying to reproduce paid newspaper front pages.

## Recommended Media Set

The default source list balances Korean general newspapers, public/broadcast news, economic outlets, technology/industry coverage, and international perspective.

| Group | Outlets | Role |
| --- | --- | --- |
| Conservative or center-right general press | Chosun Ilbo, JoongAng Ilbo | Capture agenda-setting conservative and center-right coverage. |
| Progressive or reform-oriented general press | Hankyoreh, Kyunghyang Shinmun | Capture progressive and labor/civil-society-oriented framing. |
| Moderate general press | Hankook Ilbo | Provide a less factional comparison point. |
| Wire and broadcast | Yonhap News, KBS News | Identify broad common agenda and public-service framing. |
| Economy and markets | Maeil Business Newspaper, Korea Economic Daily | Track business, markets, policy, real estate, and industry stories. |
| Technology and industry | Electronic Times | Keep technology, semiconductors, AI, platforms, and industrial policy visible. |
| International perspective | BBC Korea, Reuters | Add external framing for global and Korea-related stories. |

This is a starting set. The implementation should keep outlet configuration in one place so the user can add, remove, or reorder outlets later.

## Source Strategy

The system will not scrape full newspaper front-page PDFs or paid article bodies. That path is brittle and creates copyright, login, paywall, and layout-parsing risk.

Instead, it will use public RSS feeds or stable news feed URLs where available. For each outlet, it will fetch the latest feed items in the morning and treat the top one to three items as that outlet's current top agenda. This is not identical to a printed front page, so the email should describe the result as "top headlines" or "main headlines," not "newspaper front page."

Each headline item should include:

- Outlet name
- Group label
- Title
- Link
- Published timestamp, when available
- Short source-provided description, when available

The first version will avoid AI summarization and full article extraction. It will only aggregate and format titles/descriptions supplied by the feed. This keeps the workflow simple, cheaper to run, and less legally sensitive.

## Delivery Strategy

Use Google Apps Script as the primary runtime.

Apps Script is a good default because it provides all needed primitives in one hosted environment:

- Time-driven triggers for scheduled runs.
- `UrlFetchApp` for retrieving RSS or feed URLs.
- `XmlService` for parsing RSS and Atom XML.
- `MailApp.sendEmail` for sending HTML email from the user's Google account.
- `CalendarApp` for optionally checking a Korean holiday calendar.

The default trigger should run Monday through Friday at about 07:30 Asia/Seoul time. Apps Script time-driven triggers can fire within a time window rather than at an exact second, so the design should tolerate small timing variation.

## Weekend And Holiday Policy

The digest should skip:

- Saturday
- Sunday
- Korean public holidays

For holidays, the first version should support two paths:

1. A configurable Google Calendar ID for a Korean holiday calendar. If configured, the script checks all-day holiday events for the current date and skips sending when an event exists.
2. A manual holiday list in configuration as a fallback for users who do not want Calendar access.

Calendar lookup should be optional. If no holiday calendar or manual holiday entry is configured, the script should still skip weekends and send on weekdays.

## Email Format

The email subject should be:

`[뉴스 헤드라인] YYYY-MM-DD 주요 매체 톱뉴스`

The HTML body should be compact and scannable:

1. Header with date and run time.
2. "오늘의 공통 의제" section based on repeated keywords across titles.
3. "매체별 톱 헤드라인" grouped by outlet group.
4. "수집 실패/주의" section listing feeds that failed, timed out, or returned no usable item.
5. Footer noting that the digest uses public feeds and links to original outlets.

The plain-text body should also be generated for clients that do not render HTML.

## Data Flow

1. Scheduled trigger calls `sendDailyDigest`.
2. Runtime checks whether today is a weekend or configured holiday.
3. If today should be skipped, the script logs the reason and exits without sending.
4. The script loads outlet configuration.
5. The script fetches each feed with a timeout and user-agent header.
6. Each XML feed is parsed as RSS or Atom.
7. Top items are normalized into a common item shape.
8. Duplicate links or near-identical titles are removed.
9. The script derives simple repeated-keyword signals for "common agenda."
10. HTML and text email bodies are rendered.
11. Email is sent to configured recipients.
12. Run metadata is logged.

## Configuration

The implementation should keep user-editable values near the top of the script:

- Recipient email addresses
- Run label and sender display name
- Outlet list
- Per-outlet feed URL
- Per-outlet group
- Maximum items per outlet
- Manual holiday dates
- Optional Google holiday calendar ID

Secrets should not be needed for the Apps Script version because sending is authorized through the user's Google account.

## Error Handling

The system should never fail the entire digest because one outlet breaks.

Expected handling:

- Feed fetch failure: record outlet as failed and continue.
- Invalid XML: record outlet as failed and continue.
- Empty feed: record outlet as empty and continue.
- No successful outlets: send a short failure notice to the recipient so silent failures are visible.
- Email send failure: let Apps Script surface the execution error to the script owner.

## Testing And Verification

Because Apps Script itself is normally verified in Google's runtime, the repository should include:

- A README with manual setup and test-send instructions.
- A local JavaScript test harness where practical for pure functions such as keyword extraction, deduplication, and rendering.
- A sample fixture or documented sample items to validate email output without sending a real email.

Manual verification should include:

- Running a dry-render function.
- Running a test-send function to the user's own address.
- Confirming weekend skip behavior by testing a fixed Saturday date.
- Confirming manual holiday skip behavior with a configured test date.

## Non-Goals

The first version will not:

- Bypass paywalls.
- Scrape paid newspaper PDFs.
- Store a long-term archive.
- Use LLM summarization.
- Send to mailing lists with unsubscribe management.
- Provide a web dashboard.

Those can be added later if the simple digest proves useful.
