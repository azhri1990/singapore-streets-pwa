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

    // User-controlled update: when a new service worker takes over, offer a
    // reload instead of silently swapping code under the player.
    let hadController = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!hadController) { hadController = true; return; } // first install
            if (document.getElementById('sg-update-toast')) return;
            const toast = document.createElement('div');
            toast.id = 'sg-update-toast';
            toast.setAttribute('role', 'status');
            toast.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));z-index:10050;display:flex;gap:10px;align-items:center;padding:10px 14px;border:1px solid rgba(255,255,255,.22);border-radius:10px;background:rgba(6,12,20,.94);color:#eef4fb;font:13px Arial,Helvetica,sans-serif;';
            toast.innerHTML = '<span>A new version is ready.</span><button id="sg-update-reload" style="padding:8px 14px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:#e8eef6;color:#06121f;font-weight:800">Reload</button>';
            document.body.appendChild(toast);
            document.getElementById('sg-update-reload').addEventListener('click', () => location.reload());
        });
    }
