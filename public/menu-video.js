// Menu background video + title intro (extracted from index.html v4.184 for CSP).
// Title intro choreography lives in index.html CSS (.intro-* keyframes on
// #loading); this script owns the JS-driven parts only:
//   - per-letter wordmark split (CSS staggers via --i; word-level CSS slam
//     is the no-JS fallback, .intro-letters disables it once split)
//   - poster <-> video attract crossfade: the clip's native `loop` is
//     removed so 'ended' can fade back to the Ken Burns poster, then replay
//   - skip: any pointerdown on #loading, or Enter, ends the intro at once
//     (.intro-done = resting title + attract drift + press-start pulse);
//     the age-gate tap still dismisses via main.js's capture delegate
//   - pauses the clip when the tab hides or #loading is dismissed, so the
//     decoder is not running behind the game
// Reduced motion: no split, no skip binding, video paused on the poster
// (CSS media query also kills every intro animation).
// All handlers are arrows (no `this` rebinding) and nothing is exported
// to window; the only DOM ids touched are the pre-existing title hooks.
(function () {
    var loading = document.getElementById('loading');
    var video = document.getElementById('menu-bg-video');
    if (!loading) return;

    var reduceMotion = false;
    try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }

    var goLive = () => loading.classList.add('video-live');
    var goPoster = () => loading.classList.remove('video-live');
    var playVideo = () => {
        if (!video) return;
        try {
            var p = video.play();
            if (p && p.catch) p.catch(() => {});
        } catch (e) { /* poster stays */ }
    };
    var pauseVideo = () => {
        if (!video) return;
        try { video.pause(); } catch (e) { /* ignore */ }
    };

    if (video) {
        video.removeAttribute('loop'); // JS drives the crossfade loop
        if (reduceMotion) {
            pauseVideo();
        } else {
            video.addEventListener('canplay', () => goLive());
            video.addEventListener('playing', () => goLive());
            video.addEventListener('error', () => goPoster());
            video.addEventListener('ended', () => {
                goPoster(); // fade to Ken Burns poster, then replay under a fade-in
                setTimeout(() => {
                    try { video.currentTime = 0; } catch (e) { /* ignore */ }
                    playVideo();
                }, 1000);
            });
            if (video.readyState >= 3) goLive();
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) pauseVideo();
                else if (loading.style.display !== 'none') playVideo();
            });
            try {
                new MutationObserver(() => {
                    if (loading.style.display === 'none') pauseVideo();
                }).observe(loading, { attributes: true, attributeFilter: ['style'] });
            } catch (e) { /* older WebView: clip keeps looping muted */ }
        }
    }

    if (reduceMotion) {
        loading.classList.add('intro-done');
        return;
    }

    // Wordmark split: letters are aria-hidden; the h1 carries aria-label.
    loading.classList.add('intro-letters');
    document.querySelectorAll('.logo-word').forEach((wordEl) => {
        var text = wordEl.textContent || '';
        wordEl.textContent = '';
        wordEl.setAttribute('aria-hidden', 'true');
        Array.from(text).forEach((ch, i) => {
            var s = document.createElement('span');
            s.className = 'logo-letter';
            s.style.setProperty('--i', String(i));
            s.textContent = ch;
            wordEl.appendChild(s);
        });
    });

    // Skip the intro instantly (tap anywhere / Enter / auto after settle).
    var introDone = false;
    var finishIntro = () => {
        if (introDone) return;
        introDone = true;
        loading.classList.add('intro-done');
        try { loading.removeEventListener('pointerdown', onTap); } catch (e) { /* ignore */ }
        try { document.removeEventListener('keydown', onKey); } catch (e) { /* ignore */ }
    };
    var onTap = () => finishIntro();
    var onKey = (e) => {
        if (e.key === 'Enter' && !e.repeat) finishIntro();
    };
    loading.addEventListener('pointerdown', onTap);
    document.addEventListener('keydown', onKey);
    setTimeout(() => finishIntro(), 3400);
})();
