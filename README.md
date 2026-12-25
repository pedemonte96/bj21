# BJ21

A mobile-first blackjack strategy trainer. Choose an action, compare its expected return with the alternatives, and revisit your most expensive mistakes. No betting, casino accounts or tracking scripts.

## Practice

- **Adaptive** mixes natural deals with targeted review. The default mix is 30% natural and 70% adaptive.
- **Random** deals from a fresh shoe, conditional on reaching an opening decision.
- **Exam** gives 20 random opening decisions with feedback at the end.
- **Drill** starts from a cell in Strategy or Analytics. Select the practice mode menu to leave the drill.
- **Continue after hitting** adds cards until you stop, bust or reach 21. A split or double ends the question. Follow-ups are disabled in exams and single-cell drills.

Use H, S, D, P or R to answer. Use Space to advance. On iPhone, open the deployed production URL in Safari and choose Share → Add to Home Screen. Let the first online load finish before using it offline. Close all open windows of the app to activate a newly installed version.

## Strategy model

The engine enumerates 540 unordered player compositions and dealer upcards, grouped into 330 two-card decisions. Aces are recorded as 1, all ten-valued cards as 10. Naturals never need a decision. A payout setting therefore has no effect on the training sample.

The Barcelona preset uses [Casino Barcelona’s published guide](https://www.casinobarcelona.com/ca/guies-de-joc/blackjack-2) for six decks, S17, doubling on 9–11, a deferred dealer second card, 3:2 naturals and one card to split aces. Full liability against dealer blackjack, doubling after a split, four hands maximum, no resplitting aces and no surrender are editable assumptions. Check the actual table before using a preset.

The recursive engine removes visible ranks and marginalizes dealer outcomes. Peek decisions condition on no dealer blackjack, except early surrender, which is valued before the check. European no-hole-card play (ENHC) risks additional bets against blackjack. Original bets only (OBO) protects them. Late surrender loses the full stake against an unresolved dealer natural. No insurance or side bets are modeled.

**Basic** averages action values over the two-card compositions within each cell, weighted by deal probability. **Composition** uses the actual ranks. Follow-up hit/stand decisions use the visible cards in both modes. Continuation values optimize subsequent hit/stand decisions, with standing on hard 17+ or soft 19+. Split values estimate sibling hands independently while tracking resplit ranks and the maximum hand count. This approximation can affect close decisions, especially with few decks. This is a training model, not an exact joint split-hand solver.

The default values are generated at build time. Other tables run in a Web Worker. Tests use numerical benchmarks from [Wizard of Odds, six decks S17](https://wizardofodds.com/games/blackjack/appendix/9/6ds17r4/) and [infinite decks](https://wizardofodds.com/games/blackjack/expected-return-infinite-deck/).

## Analytics

- EV is the expected net payoff per unit originally wagered. Loss is the best action EV minus the chosen action EV. Neither is a realized casino outcome.
- Adaptive sampling uses natural frequency times a positive weight based on decayed mistakes, loss, uncertainty and elapsed review time. It keeps the last 60 opening attempts per cell, discounting older ones by 0.86 per attempt. It keeps a nonzero chance of drawing every cell.
- Standardized metrics are self-normalized importance estimates with weight p/q for natural probability p and sampled probability q. They exclude drills and follow-up hits. Small samples can be noisy. Costliest mistakes ranks mean observed opening loss times natural cell probability.
- Trends group by local practice day or by decision block for a single day. Mastery requires at least 9 correct answers in the last 10 attempts in a cell. Session metrics restart on reload or rule changes. History is kept separately by complete ruleset.

## Data

Every decision has an ID, timestamp, visible ranks, chosen and optimal actions, legal action EVs, response time, mode, sampling probabilities, rules and engine version. The device saves a plain JSON file in browser-private file storage, with a JSON string fallback for browsers without file writes. No IndexedDB or database service is used. Clearing site data, changing origins or removing the app may remove access to the local history.

Use Settings → JSON for backups. Import merges IDs and restores the backed-up settings. CSV is intended for analysis and contains all decisions. The app works with no secrets or server configuration.

## Optional private sync

The public site works independently on each device. To share your own history across devices, configure the single-owner sync endpoint once.

1. [Create a private repository](https://github.com/new?name=bj21-data) named `pedemonte96/bj21-data` with a README and a `main` branch. Keep it private and separate from this deployment.
2. [Create a fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) limited to that single private repository, with Contents read and write. No access to this public repository is needed.
3. In the Vercel project’s **Production** environment variables, set `BJ21_GITHUB_TOKEN` to that token and `BJ21_SYNC_KEY` to a separate, random password-manager-generated key of at least 32 characters. Keep both secret. Never prefix either with VITE_. Redeploy the GitHub build.
4. In BJ21 → Settings → Private GitHub sync, enter only the sync key on each trusted device. This merges that device’s decisions into the private history. Sign out before giving another person access to the device. Signing out leaves local files intact.

The API verifies that the target is private and uses a signed, HTTP-only, secure 30-day cookie. Monthly files live under `decisions/YYYY-MM.json`. Rules are embedded in decisions. Presets and preferences are stored in `settings.json` using the most recent settings timestamp. Pending decisions sync in batches while open, on reconnect and on returning to the app. Use Sync now before switching devices. Writes include the previous blob SHA to prevent stale overwrites. A conflicting sync is retried on the next cycle. Large monthly histories may hit the serverless response limit. Local export remains available.

## Development

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. Dev and production builds first generate the default EV table. A plain Vite server runs the local-only app. Vercel hosts the optional API.

- `npm test` runs engine, sampling, backup and sync tests.
- `npm run build` type-checks, bundles the UI, generates installation icons and creates a versioned offline cache.
- `npx playwright install chromium` then `npm run e2e` exercises the production build. Set CHROMIUM_PATH to use a system Chromium.
- `npm run preview` serves the production bundle locally.

Deploy by importing this GitHub repository as a Vite project with production branch main. Keep the data repository disconnected from deployment hooks.
