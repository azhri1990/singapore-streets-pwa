# build-health — delta spec

## ADDED Requirements

### Requirement: Workflow actions on supported runtimes
Workflow action pins in `.github/workflows/*.yml` SHALL NOT use versions
targeting the deprecated Node.js 20 runtime. In particular
`actions/upload-artifact` SHALL be v7 or newer.

#### Scenario: No Node 20 deprecation annotation
- **WHEN** the Build Singapore Streets APK workflow runs on a push to main
- **THEN** it completes successfully
- **AND** its annotations contain no Node.js 20 deprecation warning for
  upload-artifact
