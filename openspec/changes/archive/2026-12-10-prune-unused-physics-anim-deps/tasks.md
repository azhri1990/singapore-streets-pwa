# Tasks

- [x] 1.1 Remove `cannon-es`, `gsap` from vite.config.js `optimizeDeps.include`
- [x] 1.2 Remove both from package.json; regenerate package-lock.json (`npm install --package-lock-only`)
- [x] 1.3 Verify: zero import references remain; `npm test` and `npm run build` pass (depends on 1.1, 1.2)
