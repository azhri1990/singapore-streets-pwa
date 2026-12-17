# iOS Distribution Decision (Phase 6)

Status: **open decision - needs producer sign-off.** Android ships as a
PWA + Trusted Web Activity; iOS has no decided path yet
(`STORE-COMPLIANCE.md` marks App Store Connect metadata TODO).

## The constraint

App Store Review Guideline **4.2 Minimum Functionality** rejects apps that
are "simply a repackaged website": the app must include features, content
and UI that *elevate it beyond a repackaged website*. A bare Capacitor
shell that loads the live site (for example via `server.url`) is the
classic rejection. Pure PWAs cannot be listed on the App Store at all -
iOS distribution requires a native wrapper.

## Options

### A. Capacitor wrapper with real native value (recommended if iOS matters)
Bundle the built web assets inside the app (no remote URL), then add
genuinely native capability:
- offline play from bundled assets (the PWA is already offline-capable)
- haptics on driving/combat feedback, native share sheet
- store-quality iOS-only chrome: safe-area/touch HUD tuning, native splash
- optional: Game Center leaderboards for the benchmark/COE stats panel

Effort: medium. Risks: 4.2 is still reviewed case-by-case; a wrapper that
looks like the website will be rejected even with a few plugins.
Hard prerequisite: an iOS build needs **macOS + Xcode** (or a macOS CI
runner such as Codemagic/GitHub Actions). Nothing on Termux/Android can
produce or sign an iOS binary.

### B. PWA only (no App Store presence)
Zero extra work. iOS users install via Safari "Add to Home Screen".
Trade-off: no App Store discovery, no iOS listing, but no rejection risk
and no Apple account dependency.

### C. Defer iOS
Keep the decision open until the Android release is live and the store
listing is stable. Revisit with real player feedback.

## Recommendation

If iOS is wanted in this phase: **A**, but only with bundled assets and at
least two native iOS-only features (haptics + Game Center or share).
Otherwise **C** - do not submit a bare wrapper, it will be rejected under
4.2 and burn a review cycle.

## Decision needed from the producer
1. Do you have access to macOS/Xcode or a macOS CI runner for iOS builds?
2. Is App Store presence required in Phase 6, or is Android + PWA enough?

If the answer to both is yes/wanted, the next slice is a `capacitor/ios`
scaffold with bundled assets and the haptics/share plugins (needs explicit
approval before generating it).
