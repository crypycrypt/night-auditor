# Night Auditor

An overnight data-integrity and repo-health crew for a small developer team, built on Omega.

Nobody wants to watch a public data feed and a code-quality dashboard at 3 AM; these agents do, and leave an honest morning report.

## Architecture

1. **Watcher**: Every 15 minutes it fetches a public read-only API (DexScreener public API) plus a small labelled fixture file in the repo (`fixtures/reference-tokens.json`), and runs deterministic checks only:
   - Stale timestamps (> 30 days)
   - Impossible values (price change above +10,000%)
   - Vanished liquidity ($0 USD)
   - Duplicate records
   - Percentages/ratios reported without a denominator
   *Every finding records the raw values it came from. The LLM summarises findings without inventing numbers; if unavailable, the deterministic report completes successfully.*

2. **Auditor**: Once an hour it reads SonarQube Cloud results for the public project (quality gate status and open issues from environment variables), records what changed since the last cycle, and writes a short, safe fix proposal for a human. It never merges, pushes, or edits code by itself.

## Hard Requirements Met
- **Crash-safe & Idempotent**: Saves progress to disk (`runs/state.json`) after every step so restarted processes resume from their last saved step and never repeat finished work.
- **Timestamped Logging & Morning Report**: Every step is logged to `runs/night-auditor.log` and a one-page Markdown morning report is written to `runs/morning-report-<date>.md`.
- **Unattended Operation**: Built to run for 6+ hours with exponential backoff on network failures (never fatal).
- **Test & Once Modes**: `--once` mode for single execution and `--test-mode` for rapid verification.
- **Secure**: `.env.example` only, no secrets in repo. No trading, wallets, or private data — public APIs and labelled fixtures only.
- **Fully Tested**: Includes unit tests for deterministic checks and crash-resume persistence.

## Setup Steps

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (optional for local/test mode):
   ```bash
   cp .env.example .env
   ```

## How to Run

- **Run a single cycle (Once mode)**:
  `npm run once`
- **Run in test mode (short cycles)**:
  `npm run test-mode`
- **Run test suite**:
  `npm test`

## The Pull-the-Plug Test (Crash-Resume Verification)
To verify crash-safety:
1. Start the agent in test mode: `npm run test-mode`
2. Let it complete at least one cycle (check `runs/state.json`).
3. Force-terminate the process (`Ctrl+C` or `kill -9`).
4. Restart the process: `npm run test-mode`
5. Verify via logs and `runs/state.json` that completed cycle IDs are preserved and work is never repeated.

## Honest Tools List
- Built with **Tirion**
- Runs on **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`)
- Planning assisted by **Muse**
