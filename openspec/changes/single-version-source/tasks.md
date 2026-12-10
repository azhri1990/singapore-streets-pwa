# Tasks

- [ ] 1.1 CI heredoc derives VERSION_NAME from build-apk.sh; code = local*1000 + (run_number % 1000)
- [ ] 1.2 Delete root twa-manifest.json (generated artifact); extend verify-twa-links.mjs with version-drift guard
- [ ] 1.3 Verify: checker pass, tampered-workflow negative exit 1, npm test+build pass (depends on 1.1, 1.2)
- [ ] 1.4 Ship: commit+push, watch CI Build APK success (depends on 1.3)
