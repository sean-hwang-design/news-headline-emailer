# Task 1 Report: Pure Digest Core

## Implemented
- Added `package.json` with the `node --test` script.
- Created `apps-script/NewsDigestCore.gs` as a pure digest core module exporting:
  - `formatDateKst`
  - `shouldSkipDate`
  - `dedupeItems`
  - `extractCommonAgenda`
  - `buildDigestModel`
  - `renderHtmlDigest`
  - `renderTextDigest`
  - `renderFailureNotice`
- Created `tests/newsDigestCore.test.js` to cover:
  - weekend and manual-holiday skip rules
  - deduplication of repeated headlines and tracking URLs
  - agenda extraction
  - digest model building
  - HTML/text rendering
  - failure notice rendering

## TDD Evidence
### RED
- Initial test run failed as expected because `apps-script/NewsDigestCore.gs` did not exist.
- Captured failure:
  - `ENOENT: no such file or directory, open ...\\apps-script\\NewsDigestCore.gs`

### GREEN
- After implementing the core, `npm.cmd test` passed cleanly.
- Final test result:
  - `5` tests passed
  - `0` failed

## Files Changed
- `package.json`
- `apps-script/NewsDigestCore.gs`
- `tests/newsDigestCore.test.js`

## Self-Review Findings
- The core stays dependency-free and safe for both Apps Script and Node VM loading.
- HTML output escapes dynamic content and strips script/style tags from source text.
- URL normalization removes common tracking parameters before deduplication.
- The test harness loads the `.gs` file through `vm`, so object equality checks are done on fields rather than relying on prototype-sensitive deep equality.

## Concerns
- None for this task beyond the usual follow-up integration work in later tasks.
