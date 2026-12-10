# Tasks

- [ ] 1.1 Delete 32 dormant cluster files; strip SingaporeGame mobileOptimization field/setter/guarded calls (keep applyBatteryScaling/onPerformanceThrottle as no-op compat stubs); remove MasterCoordinator metrics entry
- [ ] 1.2 Verify: zero MobileOptimization refs in src/; reachable still 102; npm test + build pass (depends on 1.1)
- [ ] 1.3 Ship: commit+push, watch CI success (depends on 1.2)
