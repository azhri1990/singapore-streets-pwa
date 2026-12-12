// Menu background video fade-in (extracted from index.html v4.184 for CSP).
document.getElementById('menu-bg-video')?.addEventListener('canplay', function(e){ e.target.style.opacity = '.55'; var f = document.getElementById('menu-bg-fallback'); if (f) f.style.display = 'none'; });
