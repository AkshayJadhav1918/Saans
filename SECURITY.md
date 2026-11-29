# Security Policy

## Reporting a Vulnerability

Please report suspected vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/AkshayJadhav1918/Saans/security/advisories/new)
instead of opening a public issue. Include reproduction steps and the affected commit.

## Scope and Design Notes

- The Gemini API key is entered by the user, kept in memory only, and not written to `localStorage` or `sessionStorage` (`src/state/persist.test.ts`, `e2e/privacy.spec.ts`).
- Cloud AI payloads are restricted to an allowlist of categorical fields (`src/ai/payload.ts`).
- Response headers and the Content Security Policy are defined in `vercel.json` and `src/config/csp.ts` and checked by `src/config/csp.test.ts`.
- Dependencies are pinned, installed with `npm ci --ignore-scripts`, audited in CI (`npm run audit`), and updated through Dependabot.
