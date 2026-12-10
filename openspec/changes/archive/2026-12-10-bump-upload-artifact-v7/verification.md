# Verification — bump-upload-artifact-v7 (2026-12-10)

## 1.1 Bump
- apk-build.yml lines 245/254: `actions/upload-artifact@v4` -> `@v7` (x2).
- Inputs unchanged; v7 keeps zip-by-default (archive opt-in only).
- File was git-clean pre-edit (owner edits already in v2.35 commit).

## 1.2 CI proof (run 48448540923 @ 24e2849)
- Commit `24e2849 ci: bump actions/upload-artifact v4 -> v7` pushed.
- Build APK run completed/success; "Upload APK artifact" step success.
- Logs show `Download action repository 'actions/upload-artifact@v7'`
  and `Run actions/upload-artifact@v7` with NO Node.js 20 deprecation /
  forced-runtime lines (broad grep hits were unrelated npm deprecations
  inside the pinned Bubblewrap install step).
