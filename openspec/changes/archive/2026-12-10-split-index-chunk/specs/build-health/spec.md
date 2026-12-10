# build-health — delta spec

## ADDED Requirements

### Requirement: Entry chunk under warning limit
The built entry chunk SHALL be under 1000 kB (no chunk-size warning), by
placing `src/systems/GTAExpansionSystem.js` in its own manual chunk named
`expansion`. No chunk SHALL exceed the limit, and the build SHALL NOT emit
circular-dependency warnings between chunks.

#### Scenario: Split build is clean
- **WHEN** `npm run build` runs with the expansion manual chunk
- **THEN** exit is 0, an `expansion-*.js` chunk exists, the `index-*.js`
  chunk is under 1000 kB, and no >1000 kB or circular warnings appear

#### Scenario: Split output still serves and validates
- **WHEN** `npm test` runs and the preview server serves the build
- **THEN** dist asset validation passes (16 refs) and `/` plus every
  emitted chunk URL return HTTP 200
