# code-hygiene — delta spec

## ADDED Requirements

### Requirement: Console chatter gated at entry
`console.log` SHALL be suppressed by default at runtime via the Log
gate installed from `src/main.js`; `console.warn` and `console.error`
SHALL always pass through. Dev mode (`localStorage sg_dev_logs=1` or
`?dev=1` in the URL) SHALL restore log output. No existing call-site
shall be required to change.

#### Scenario: Gate behavior verified headlessly
- **WHEN** `installLogGate()` runs in a stubbed-global harness
- **THEN** `console.log` is a no-op by default and passes through in dev
  mode, while `console.warn`/`console.error` always pass through
- **AND** `npm test` and `npm run build` pass
