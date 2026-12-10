# Change: prune unused cannon-es / gsap dependencies

## Why
`cannon-es` and `gsap` are declared in package.json and prebundled via
`optimizeDeps.include`, but nothing imports them:
- `gsap`: the string occurs ONLY in vite.config.js (`optimizeDeps.include`).
- `cannon-es`: occurs in two comments, a joke notification string
  ("Soap cannon deployed"), and the same config line. Zero imports,
  zero dynamic imports, zero HTML/script-tag usage.
Dev-server prebundling of unused deps wastes startup time on this phone;
declared-but-unused deps mislead audits (DIAGNOSTICS v1.18 already noted
"barely/never imported").

## What Changes
- Remove `cannon-es` and `gsap` from `vite.config.js` `optimizeDeps.include`.
- Remove both from `package.json` dependencies; regenerate
  `package-lock.json` (`npm install --package-lock-only`).
- `node_modules/` untouched by this change (pruned on next install).

## Impact
- Modified: `vite.config.js`, `package.json`, `package-lock.json`.
- No `src/` changes. Gates: `npm test` + `npm run build` must pass.
