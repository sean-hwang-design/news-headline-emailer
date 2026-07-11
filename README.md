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

On Windows PowerShell, `npm` may be blocked by execution policy. In that case run:

```powershell
npm.cmd test
```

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
