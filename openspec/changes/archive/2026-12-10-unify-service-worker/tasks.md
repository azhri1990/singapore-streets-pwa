# Tasks

- [x] 1.1 Canonicalize SW: copy root sw.js → public/sw.js, delete root sw.js + workbox-config.js, repoint package.json main
- [x] 1.2 Checker: accept CORE_ASSETS precache name; assert dist/sw.js == public/sw.js bytes
- [x] 1.3 Verify: build + `npm test` pass; dist SW has new handler/cache name (depends on 1.1, 1.2)
