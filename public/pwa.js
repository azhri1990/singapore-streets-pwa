// PWA registration + install prompt (extracted from index.html v4.184 for CSP).
    // No service worker on the local APK server (127.0.0.1/localhost): assets are
    // already local, and a SW cache there can serve stale bundles after updates.
    if ('serviceWorker' in navigator && location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js')
                .then(registration => {
                    console.log('Service Worker registered:', registration.scope);
                })
                .catch(error => {
                    console.error('Service Worker registration failed:', error);
                });
        });
    }
    
    let deferredPrompt;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
    });
    
    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
    });
