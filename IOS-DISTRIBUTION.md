# iOS Distribution Decision (Phase 6)

Status: **DECIDED by the producer (2026-12-18): PWA only, no App
Store.** Android ships as a PWA + Trusted Web Activity; iOS is
distributed as the installable PWA (Safari "Add to Home Screen") with
no App Store listing. No Capacitor/Xcode work is planned.

## Why (recorded rationale)

- Avoids the App Store review cycle and Guideline 4.2 risk entirely.
- No macOS/Xcode build dependency.
- The game is fully playable as a PWA; iOS users get the same offline
  experience via the service worker.

## The constraint that would have applied

App Store Review Guideline **4.2 Minimum Functionality** rejects apps that
are "simply a repackaged website": the app must include features, content
and UI that *elevate it beyond a repackaged website*. A bare Capacitor
shell that loads the live site (for example via `server.url`) is the
classic rejection. Pure PWAs cannot be listed on the App Store at all -
iOS App Store distribution would require a native wrapper.

## If this is ever revisited

Option A (recommended if iOS matters then): Capacitor wrapper with
bundled assets (no remote URL) plus genuinely native capability -
haptics, native share sheet, iOS-tuned touch HUD, optionally Game Center.
Hard prerequisite: macOS + Xcode (or a macOS CI runner). Do not submit a
bare wrapper; it will be rejected under 4.2.

