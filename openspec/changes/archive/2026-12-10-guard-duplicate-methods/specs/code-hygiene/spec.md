# code-hygiene — delta spec

## ADDED Requirements

### Requirement: No shadowed duplicate methods in reachable graph
No class in any file reachable from `src/main.js` SHALL define the same
(kind, static, name) method more than once. The guard SHALL be enforced
by `tools/check-duplicate-methods.mjs` (acorn AST audit) wired into
`npm test`; a duplicate SHALL fail the test with file, class, method,
and both definition line numbers.

#### Scenario: Guard passes on the current graph and catches a fixture
- **WHEN** `node tools/check-duplicate-methods.mjs` runs on this repo
- **THEN** it exits 0 reporting 101 reachable files and 0 duplicate groups
- **AND** pointed at a fixture entry whose class defines a method twice,
  it exits 1 naming the file, class, method, and both lines
- **AND** `npm test` and `npm run build` pass
