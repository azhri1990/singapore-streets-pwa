package com.singapurasia.streets;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.content.res.AssetManager;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Singapore Streets — self-contained Android wrapper.
 * Serves the Vite-built game from APK assets over a tiny local HTTP server
 * (127.0.0.1) so ES modules/service workers work offline (file:// would be
 * blocked by CORS for module scripts), then loads it in a fullscreen WebView.
 */
public class MainActivity extends Activity {

    private WebView webView;
    private LocalAssetServer server;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF040A12); // v4.163: match loading palette (no white cold-start flash)
        // v4.135 (WebView WebGL playbook): render WebView directly to the
        // window surface instead of an offscreen HW layer buffer.
        webView.setLayerType(View.LAYER_TYPE_NONE, null);
        // v4.161: DevTools only on debuggable builds (Android docs guidance;
        // release APKs must not expose the WebView over adb/USB)
        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debuggable);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    showBootError(view, "Load error " + error.getErrorCode() + ": " + error.getDescription()
                            + " — " + request.getUrl());
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request.isForMainFrame()) {
                    showBootError(view, "HTTP " + errorResponse.getStatusCode() + " — " + request.getUrl());
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            private final java.util.Set<String> seenErrors = new java.util.HashSet<>();
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                String text = "[JS " + message.messageLevel() + "] " + message.message()
                        + " @" + message.sourceId() + ":" + message.lineNumber();
                android.util.Log.i("SGStreets", text);
                // Browser-generated CORS network logs (e.g. local OmniRoute probe)
                // are non-fatal noise — keep them out of the boot-error overlay.
                if (text.contains("CORS") || text.contains("Access to fetch at")) return true;
                if (text.contains("report this bug to chromium") || text.contains("UnknownError")) return true;
                if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    // Dedupe repeats (e.g. a recurring throw): without this, one
                    // flooding error spammed evaluateJavascript + overlay rebuilds.
                    if (seenErrors.size() >= 50) seenErrors.clear();
                    if (seenErrors.add(text)) showBootError(webView, text);
                }
                return true;
            }
        });
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        // v4.162: page + all assets are served over http://127.0.0.1 by
        // LocalAssetServer (no file:// or content:// references anywhere
        // in src/), so file/content access is unnecessary attack surface.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        setContentView(webView);
        hideSystemBars();
        registerBackCallback();

        server = new LocalAssetServer(getAssets());
        try {
            int port = server.start();
            webView.loadUrl("http://127.0.0.1:" + port + "/index.html");
        } catch (IOException e) {
            webView.loadData("<html><body style='background:#040a12;color:#fff;font-family:sans-serif'>" + // v4.154 theme palette
                    "<h2>Singapore Streets</h2><p>Failed to start local server: " + e.getMessage() + "</p></body></html>",
                    "text/html", "utf-8");
        }
    }

    /** Mirror native load/console errors into the page's #boot-errors overlay. */
    private void showBootError(WebView view, String msg) {
        try {
            String js = "(function(m){window.__bootErrors=window.__bootErrors||[];window.__nativeBootSeen=window.__nativeBootSeen||{};if(window.__nativeBootSeen[m]){window.__nativeBootSeen[m]++;return;}window.__nativeBootSeen[m]=1;window.__bootErrors.push(m);if(window.__bootErrors.length>20)window.__bootErrors.splice(0,window.__bootErrors.length-20);"
                    + "var d=document.getElementById('boot-errors');"
                    + "if(!d){d=document.createElement('div');d.id='boot-errors';"
                    + "d.style.cssText='position:fixed;left:8px;top:8px;z-index:2147483647;max-width:92vw;max-height:60vh;overflow:auto;background:rgba(0,0,0,.88);color:#fca5a5;font:12px monospace;padding:10px;border:2px solid #f00;white-space:pre-wrap;';"
                    + "(document.body||document.documentElement).appendChild(d);}"
                    + "d.textContent='BOOT ERRORS:\\n'+window.__bootErrors.join('\\n');})("
                    + JSONObject.quote(msg) + ");";
            view.evaluateJavascript(js, null);
        } catch (Exception ignored) { }
    }

    @SuppressLint("InlinedApi")
    private void hideSystemBars() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
    // API 36 future-proofing: with targetSdk 36 onBackPressed is no longer
    // called (predictive back defaults on). Register an OnBackInvokedCallback
    // on API 33+ that keeps the exact same behavior; guarded so nothing
    // changes on older devices (no dispatcher exists there).
    private void registerBackCallback() {
        if (android.os.Build.VERSION.SDK_INT < 33) return;
        try {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::onBackPressed);
        } catch (Throwable ignored) { }
    }

    @Override
    protected void onPause() {
        super.onPause();
        // v4.118: pause WebView timers/animations with the activity
        // (JS intervals + rAF pause too; audio suspends via visibilitychange)
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (server != null) server.stop();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /** Minimal single-purpose static file server for APK assets on loopback. */
    static class LocalAssetServer {
        private final AssetManager assets;
        private final ExecutorService pool = Executors.newCachedThreadPool();
        private ServerSocket socket;
        private volatile boolean running = false;

        LocalAssetServer(AssetManager assets) {
            this.assets = assets;
        }

        int start() throws IOException {
            // v4.164: stable loopback port so the origin (and therefore the
            // service-worker CacheStorage + HTTP cache) persists across boots.
            // Ephemeral ports made every launch a new origin — offline shell
            // could never hit cache. Fall back to ephemeral if taken.
            try {
                socket = new ServerSocket(8765, 50, InetAddress.getByName("127.0.0.1"));
            } catch (IOException taken) {
                socket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
            }
            running = true;
            Thread t = new Thread(() -> {
                while (running) {
                    try {
                        Socket client = socket.accept();
                        pool.execute(() -> handle(client));
                    } catch (IOException e) {
                        if (running) android.util.Log.w("SGStreets", "accept failed", e);
                    }
                }
            });
            t.setName("sg-assets-server");
            t.start();
            return socket.getLocalPort();
        }

        void stop() {
            running = false;
            pool.shutdownNow();
            try { if (socket != null) socket.close(); } catch (IOException ignored) { }
        }

        private void handle(Socket client) {
            try (Socket c = client) {
                InputStream in = c.getInputStream();
                String requestLine = readLine(in);
                if (requestLine == null) return;
                String[] parts = requestLine.split(" ");
                String rawPath = parts.length > 1 ? parts[1] : "/";
                // Drain headers, capturing Range for media streaming (v4.73)
                String line;
                String rangeHeader = null;
                while ((line = readLine(in)) != null && !line.isEmpty()) {
                    if (rangeHeader == null && line.toLowerCase(Locale.US).startsWith("range:")) {
                        rangeHeader = line.substring(line.indexOf(':') + 1).trim();
                    }
                }

                String path = URLDecoder.decode(rawPath.split("\\?")[0], StandardCharsets.UTF_8.name());
                if (path.equals("/") || path.isEmpty()) path = "/index.html";
                if (path.contains("..")) { writeSimple(c, 400, "Bad Request"); return; }
                String assetPath = path.startsWith("/") ? path.substring(1) : path;

                byte[] body;
                try (InputStream asset = assets.open(assetPath)) {
                    body = readAll(asset);
                } catch (FileNotFoundException e) {
                    writeSimple(c, 404, "Not Found: " + assetPath);
                    return;
                }
                String mime = mimeFor(assetPath);
                // v4.165: Vite-hashed bundles are immutable within a build —
                // long-cache them (now effective: stable origin since v4.164).
                // Unhashed paths (index.html, /models/*.glb, media) revalidate.
                boolean immutable = assetPath.matches("assets/.+-[A-Za-z0-9_-]{8,}\\.[^/]+$");
                String cacheControl = immutable
                        ? "private, max-age=31536000, immutable"
                        : "private, max-age=0, must-revalidate";
                OutputStream out = c.getOutputStream();
                // v4.73: single-range Range support for media streaming/seek.
                // Invalid or multi-range requests fall back to the full 200 body.
                long rangeStart = -1, rangeEnd = -1;
                if (rangeHeader != null) {
                    try {
                        String spec = rangeHeader.trim();
                        if (spec.startsWith("bytes=") && !spec.contains(",")) {
                            String[] rangeParts = spec.substring(6).split("-", -1);
                            if (rangeParts.length == 2) {
                                if (rangeParts[0].isEmpty()) {
                                    long suffix = Long.parseLong(rangeParts[1].trim());
                                    if (suffix > 0) { rangeStart = Math.max(0, body.length - suffix); rangeEnd = body.length - 1; }
                                } else {
                                    rangeStart = Long.parseLong(rangeParts[0].trim());
                                    rangeEnd = rangeParts[1].trim().isEmpty() ? body.length - 1 : Math.min(Long.parseLong(rangeParts[1].trim()), body.length - 1);
                                }
                            }
                        }
                    } catch (NumberFormatException ignored) { rangeStart = -1; rangeEnd = -1; }
                    if (rangeStart < 0 || rangeEnd < rangeStart || rangeStart >= body.length) { rangeStart = -1; rangeEnd = -1; }
                }
                if (rangeStart >= 0) {
                    int len = (int) (rangeEnd - rangeStart + 1);
                    String head = "HTTP/1.1 206 Partial Content\r\n"
                            + "Content-Type: " + mime + "\r\n"
                            + "Content-Length: " + len + "\r\n"
                            + "Content-Range: bytes " + rangeStart + "-" + rangeEnd + "/" + body.length + "\r\n"
                            + "Accept-Ranges: bytes\r\n"
                            + "Cache-Control: " + cacheControl + "\r\n"
                            + "Connection: close\r\n\r\n";
                    out.write(head.getBytes(StandardCharsets.US_ASCII));
                    out.write(body, (int) rangeStart, len);
                } else {
                    String head = "HTTP/1.1 200 OK\r\n"
                            + "Content-Type: " + mime + "\r\n"
                            + "Content-Length: " + body.length + "\r\n"
                            + "Accept-Ranges: bytes\r\n"
                            + "Cache-Control: " + cacheControl + "\r\n"
                            + "Connection: close\r\n\r\n";
                    out.write(head.getBytes(StandardCharsets.US_ASCII));
                    out.write(body);
                }
                out.flush();
            } catch (IOException ignored) {
            }
        }

        private void writeSimple(Socket c, int code, String msg) throws IOException {
            byte[] body = msg.getBytes(StandardCharsets.UTF_8);
            OutputStream out = c.getOutputStream();
            out.write(("HTTP/1.1 " + code + " " + msg.split(":")[0] + "\r\n"
                    + "Content-Type: text/plain; charset=utf-8\r\n"
                    + "Content-Length: " + body.length + "\r\n"
                    + "Connection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            out.write(body);
            out.flush();
        }

        private String readLine(InputStream in) throws IOException {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            int b;
            boolean any = false;
            while ((b = in.read()) != -1) {
                any = true;
                if (b == '\n') break;
                if (b != '\r') buf.write(b);
                if (buf.size() > 8192) break;
            }
            if (!any && buf.size() == 0) return null;
            return buf.toString(StandardCharsets.ISO_8859_1.name());
        }

        private byte[] readAll(InputStream in) throws IOException {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = in.read(chunk)) != -1) buf.write(chunk, 0, n);
            return buf.toByteArray();
        }

        private String mimeFor(String path) {
            String p = path.toLowerCase(Locale.US);
            if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html; charset=utf-8";
            if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript; charset=utf-8";
            if (p.endsWith(".css")) return "text/css; charset=utf-8";
            if (p.endsWith(".json")) return "application/json; charset=utf-8";
            if (p.endsWith(".png")) return "image/png";
            if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
            if (p.endsWith(".webp")) return "image/webp";
            if (p.endsWith(".svg")) return "image/svg+xml";
            if (p.endsWith(".glb")) return "model/gltf-binary";
            if (p.endsWith(".ktx2")) return "image/ktx2";
            if (p.endsWith(".mp4")) return "video/mp4";
            if (p.endsWith(".webm")) return "video/webm";
            if (p.endsWith(".mp3")) return "audio/mpeg";
            if (p.endsWith(".ogg")) return "audio/ogg";
            if (p.endsWith(".wav")) return "audio/wav";
            if (p.endsWith(".m4a")) return "audio/mp4";
            if (p.endsWith(".wasm")) return "application/wasm";
            if (p.endsWith(".woff2")) return "font/woff2";
            if (p.endsWith(".woff")) return "font/woff";
            return "application/octet-stream";
        }
    }
}
