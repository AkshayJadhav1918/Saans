# Saans

> Urban air quality co-pilot calculating personalized inhaled PM2.5 exposure budgets and verified mitigation actions for families experiencing winter smog.

## 1. Overview

- **Live Application**: https://saans-phi.vercel.app
- **Security Headers**: Security headers (frame-ancestors, nosniff, HSTS, COOP, CORP) are sent by the Vercel deployment via vercel.json. The GitHub Pages build serves the same app without those headers. (`npm run test -- src/config/csp.test.ts`, `curl -sI https://saans-phi.vercel.app`)
- **Demo Video (about 3 min)**: https://youtu.be/jGfR11lPgOc?si=GgMkuK7yhmWwLCza
- **Platform Config Note**: `vercel.json` is the only config file outside build/lint tooling (`git ls-files | grep vercel`), added because Vercel needs it to serve HTTP response security headers that HTML `<meta>` elements do not set (`npm run test -- src/config/csp.test.ts`).

**Quick start** (Node >= 20.19): `npm ci --ignore-scripts`, then `npm run dev`. Run every gate with `npm run check` (details in section 10).

## 2. Chosen Vertical and Persona

- **Vertical**: Urban family and community smog co-pilot for severe winter atmospheric pollution.
- **Persona**: An urban parent in a high-smog city (Delhi-NCR, Lucknow, Patna) managing a multi-generational household with a school-age child and an elder with respiratory vulnerability. The parent needs deterministic operational decisions: identifying lower-pollution exercise windows (`src/domain/schedule.ts`, `src/domain/schedule.test.ts`), comparing commute options and purifier impact (`src/domain/actions.catalog.ts`, `src/domain/actions.test.ts`), and proposing school activity thresholds at Resident Welfare Association (RWA) meetings without navigating medical jargon or fabricated numbers.

## 3. Problem Statement Mapping

| Challenge Phrase                 | Visible Feature                                                                                                                                                                 | Source Files                                                            | Test Evidence (`npm run test`)                                             |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| severe winter smog               | Diurnal 24h PM2.5 tracking and US EPA AQI band categorization                                                                                                                   | `src/data/airquality.ts`, `src/features/location/`                      | `src/domain/aqi.test.ts`, `src/data/data.test.ts`                          |
| families and communities         | Multi-member household profiles with vulnerability flags & RWA advisory                                                                                                         | `src/features/household/`, `src/features/community/`                    | `src/domain/household.test.ts`, `src/domain/advisory.test.ts`              |
| low-emission daily routines      | Shifted outdoor play, indoor morning workouts, school run timing                                                                                                                | `src/domain/actions.catalog.ts`, `src/domain/schedule.ts`               | `src/domain/actions.test.ts`, `src/domain/schedule.test.ts`                |
| indoor air quality hacks         | Door gap sealing, damp mopping over dry sweeping, Corsi-Rosenthal boxes                                                                                                         | `src/domain/actions.catalog.ts`, `src/config/exposure-constants.ts`     | `src/domain/actions.test.ts`, `src/domain/exposure.test.ts`                |
| sustainable alternatives         | Public transit over two-wheelers, clean cooking fuels, do not burn waste                                                                                                        | `src/domain/actions.catalog.ts`                                         | `src/domain/actions.test.ts`                                               |
| tailored to location             | 8 Indian smog cities with geocoding search and manual PM2.5 fallback                                                                                                            | `src/data/cities.ts`, `src/data/geocode.ts`                             | `src/data/data.test.ts`                                                    |
| tailored to lifestyle            | Persisted member sensitivity, commute mode & purifier ownership driving baseline exposure and filtering (hourly activity slots fixed; no cooking-fuel or home-type UI controls) | `src/features/household/`, `src/domain/plan.ts`, `src/state/persist.ts` | `src/domain/plan.test.ts`, `src/state/persist.test.ts`, `e2e/flow.spec.ts` |
| clearly explaining direct impact | Deterministic inhaled dose (ug), cigarette-equivalents, and action deltas                                                                                                       | `src/domain/exposure.ts`, `src/domain/plan.ts`                          | `src/domain/plan.test.ts`, `src/domain/properties.test.ts`                 |

## 4. Approach and Logic

- **Exposure Budget Model**: Evaluates cumulative 24-hour inhaled PM2.5 particulate mass:
  $$Dose (\mu g) = \sum_{h=0}^{23} \left[ C_{pm2.5}[h] \times f_{env}[h] \times (1 - \eta_{mask}[h]) \times BR[role] \times (1 - \Delta_{purifier}[h]) + Additions[h] \right]$$
- **Action Deltas**: Impact is computed deterministically as the difference between baseline scenario and action-applied scenario: $\Delta Dose = Dose_{base} - Dose_{action}$ and $\Delta \% = \text{round}((\Delta Dose / Dose_{base}) \times 100)$.
- **AI Never Makes Numbers**: Numerical metrics are computed exclusively by pure TypeScript engines (`src/domain/`). AI only provides conversational wording. Numeric tokens in AI output are checked by `numbersAreGrounded` against pre-computed engine values (`src/ai/grounding.test.ts`).

## 5. How It Works

```mermaid
flowchart TD
  subgraph DataLayer ["Data & External APIs"]
    OM["Open-Meteo Air Quality & Geocoding"] --> HTTP["src/data/http.ts (8s timeout, Result)"]
    HTTP --> AQ["src/data/airquality.ts (Zod schema validation)"]
  end
  subgraph DomainLayer ["Pure Domain Engines (Deterministic)"]
    AQ --> EXP["src/domain/exposure.ts (Inhaled PM2.5 dosage)"]
    ACT["src/domain/actions.catalog.ts (19 catalog actions)"] --> PLAN["src/domain/plan.ts (Efficiency ranking)"]
    EXP --> PLAN
  end
  subgraph AILayer ["Privacy AI Layer"]
    PLAN --> SAN["src/ai/payload.ts (Allowlist sanitization)"]
    SAN --> AISEL["src/ai/select.ts"]
    AISEL --> GEM["Gemini 2.5 Flash (X-goog-api-key header)"]
    AISEL --> LOC["LocalProvider (Deterministic templates)"]
    GEM --> GRD["src/ai/grounding.ts (Number verification)"]
  end
  subgraph UILayer ["Accessible UI Shell"]
    PLAN --> UI["src/features/ (Plan, Location, Household, Community, Ask)"]
    GRD --> UI
    LOC --> UI
  end
```

Architectural decisions are tracked in `docs/adr/` (0001-stack, 0002-layering, 0003-ai-never-makes-numbers, 0004-exposure-budget-engine, 0005-data-privacy-and-gemini, 0006-accessible-component-kit).

## 6. Assumptions and Limits

- **Heuristic Constants**: Inhalation rates (EPA Chapter 6), infiltration factors (EPA IAQ), mask filtration (NIOSH/CDC), and cigarette equivalence divisor (22 ug/m3 via Berkeley Earth) are operational approximations, not medical diagnoses (`src/config/exposure-constants.ts`).
- **Modeled Baseline Routine & Combustion Assumption**: `buildBaselineScenario` (`src/domain/plan.ts`, `src/config/schedule-constants.ts`) models fixed diurnal hours (outdoor `06:00-07:59` and `17:00-17:59`, commute `08:00-09:59` and `18:00-18:59`, work/school `10:00-16:59`, home otherwise), assumes two-wheeler commute unless configured otherwise in Household, and assumes daily indoor biomass/incense smoke (`biomassBurning: true`, `+60 ug/m3` while home in `src/config/exposure-constants.ts`) until mitigated (`npm run test -- src/domain/plan.test.ts`).
- **AQI Standards**: Open-Meteo returns US EPA AQI breakpoints (`src/config/aqi-constants.ts`); Indian CPCB breakpoints differ slightly.
- **Spatial Resolution**: Regional forecast resolution is ~11 km; immediate roadside microclimates may vary.
- **Forecast vs Observation**: Uses 24-hour atmospheric forecasts from Copernicus CAMS; users can supply measured values via manual entry mode.

## 7. Code Structure

- **Directory Map & Layering Rules** (`AGENTS.md`, `docs/adr/0002-layering.md`, `eslint.config.js` via `npm run lint`):
  - `src/config/`: Domain, app, AI, AQI, CSP, model, and schedule constants (`src/config/schedule-constants.ts`, `npm run test`)
  - `src/domain/`: Pure deterministic TypeScript engines and the `Clock`, `IdGen`, and `Timers` ports (`src/domain/ports.ts`, `src/domain/timers.test.ts`; `Result<T, E>`, no React/Zustand/DOM/fetch/Zod; enforced by ESLint `no-restricted-imports` and `no-restricted-globals` in `eslint.config.js`, `npm run lint`)
  - `src/data/`: Open-Meteo adapters, `SessionCache`, `fetchJson`, Zod response schemas (`npm run test -- src/data/data.test.ts`)
  - `src/ai/`: Gemini and Local providers, allowlist payload builder, grounding, and prompt guard (`npm run test -- src/ai/ai-core.test.ts src/ai/ai-providers.test.ts src/ai/privacy.canary.test.ts`)
  - `src/state/`: Zustand client store (`src/state/store.ts`), versioned `localStorage` persistence, and migrations (`src/state/persist.ts`, `src/state/migrate.ts`, `npm run test -- src/state/persist.test.ts`)
  - `src/i18n/`: Typed EN/HI message dictionaries and key-parity tests (`npm run test -- src/i18n/i18n.test.ts`)
  - `src/exports/`: RFC 5545 `.ics` calendar and plain-text summary exporters (`npm run test -- src/exports/exports.test.ts`)
  - `src/shared/`: Accessible UI primitives and WCAG contrast/a11y identifiers (`npm run test -- src/shared/shared.test.tsx src/shared/contrast.test.ts`)
  - `src/features/`: Isolated feature panels (`location`, `household`, `plan`, `ask`, `community`); cross-feature imports disallowed by ESLint (`npm run lint`)
  - `src/app/`: Shell layout, WAI-ARIA roving-tabindex navigation, and persistence wiring (`npm run test -- src/app/app.test.tsx`)
- **Where Tests Live**: Unit and component tests are colocated with their owning modules in `src/**/*.test.{ts,tsx}` (shared test fixtures live in `tests/helpers.ts`, configured in `vitest.config.ts`, `npm run test:cov`); Playwright end-to-end specs live in `e2e/*.spec.ts` (`e2e/playwright.config.ts`, `npm run e2e`).
- **Verification Gates**:

| Command                | Purpose                                         | Config / Scope             |
| :--------------------- | :---------------------------------------------- | :------------------------- |
| `npm run format:check` | Verify Prettier code and Markdown formatting    | `.prettierrc.json`         |
| `npm run typecheck`    | Type-check app and Node configs                 | `tsconfig.json`            |
| `npm run lint`         | Enforce layering, complexity, and a11y rules    | `eslint.config.js`         |
| `npm run knip`         | Detect unused files, exports, and dependencies  | `knip.json`                |
| `npm run test:cov`     | Run Vitest suite with v8 coverage thresholds    | `vitest.config.ts`         |
| `npm run build`        | Build production bundle with CSP meta injection | `vite.config.ts`           |
| `npm run e2e`          | Run Playwright browser, a11y, and privacy specs | `e2e/playwright.config.ts` |
| `npm run audit`        | Check npm dependencies for low+ advisories      | `package-lock.json`        |

## 8. Evaluation Focus Table

| Evaluation Area       | Architectural Strategy                                                                      | Source Implementation                                   | Test & Verification Command                                                        |
| :-------------------- | :------------------------------------------------------------------------------------------ | :------------------------------------------------------ | :--------------------------------------------------------------------------------- |
| **Code Quality**      | Max 200 lines/file, max 60 lines/fn, complexity <= 10, no explicit `any`                    | `AGENTS.md`, `eslint.config.js`                         | `npm run lint` && `npm run typecheck`                                              |
| **Security**          | Data minimization payload, CSP headers/meta, 280-char guard, memory-only key, `SECURITY.md` | `src/config/csp.ts`, `vercel.json`, `src/ai/payload.ts` | `npm run test -- src/ai/privacy.canary.test.ts src/config/csp.test.ts`             |
| **Efficiency**        | Vite vendor chunk splitting, 30-minute `SessionCache`                                       | `vite.config.ts`, `src/data/cache.ts`                   | `npm run build` && `npm run test -- src/data/data.test.ts`                         |
| **Testing**           | >= 88% branch, >= 96% statement, and >= 97% line/fn thresholds, property & HTTP mocks       | `src/**/*.test.{ts,tsx}`, `vitest.config.ts`            | `npm run test:cov`                                                                 |
| **Accessibility**     | Dual-signal badges, WCAG 2.1 AA axe & contrast checks, SVG data table                       | `src/shared/`, `src/index.css`, `e2e/a11y.spec.ts`      | `npm run test -- src/shared/contrast.test.ts` && `npm run e2e -- e2e/a11y.spec.ts` |
| **Problem Alignment** | 19 catalog actions, 8 Indian cities, personalized exposure budget                           | `src/domain/actions.catalog.ts`                         | `npm run test -- src/domain/actions.test.ts`                                       |

## 9. Privacy and AI Disclosure

The cloud AI payload sent to Google Gemini is restricted to pre-approved categorical fields generated from `src/ai/payload.ts` (`DISCLOSURE_DESCRIPTIONS`):

1. `aqiBandKey`: Categorical air quality band (e.g. `unhealthy`).
2. `roundedPm25`: Ambient PM2.5 rounded integer concentration in ug/m3.
3. `memberKinds`: Demographic role classifications (`child`, `adult`, `elder`).
4. `actions`: Top 5 recommended action IDs with integer percentage deltas.
5. `language`: Interface language code (`en` or `hi`).
6. `userQuestion`: User question text (up to 280 characters, after validation guard).

City names, GPS coordinates, household names, nicknames, member IDs and notes are not sent. Your typed question is sent when Gemini is on (`npm run test -- src/ai/privacy.canary.test.ts`, `npm run e2e`).

## 10. Run, Test, and Build Commands

```bash
# Install exact pinned dependencies
npm ci --ignore-scripts

# Run core verification gates (format, types, lint, knip, test:cov, build)
npm run check

# Start local development server
npm run dev

# Run test suite with v8 coverage thresholds
npm run test:cov

# Build optimized production assets
npm run build

# Preview production build locally
npm run preview
```

## 11. Attribution

- **Air Quality & Forecasts**: [Open-Meteo Air Quality API](https://open-meteo.com/) using Copernicus Atmosphere Monitoring Service (CAMS) European Ensemble.
- **Geocoding**: Open-Meteo Geocoding API.
- **Generative AI**: Google Gemini API (`gemini-2.5-flash`, optional user-supplied key).
