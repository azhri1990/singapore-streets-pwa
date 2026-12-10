package com.singapurasia.streets;

import android.annotation.SuppressLint;
import android.app.Activity;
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
        WebView.setWebContentsDebuggingEnabled(true);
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
                    showBootError(webView, text);
                }
                return true;
            }
        });
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        setContentView(webView);
        hideSystemBars();

        server = new LocalAssetServer(getAssets());
        try {
            int port = server.start();
            webView.loadUrl("http://127.0.0.1:" + port + "/index.html");
        } catch (IOException e) {
            webView.loadData("<html><body style='background:#04111a;color:#fff;font-family:sans-serif'>" +
                    "<h2>Singapore Streets</h2><p>Failed to start local server: " + e.getMessage() + "</p></body></html>",
                    "text/html", "utf-8");
        }
    }

    /** Mirror native load/console errors into the page's #boot-errors overlay. */
    private void showBootError(WebView view, String msg) {
        try {
            String js = "(function(m){window.__bootErrors=window.__bootErrors||[];window.__bootErrors.push(m);"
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
            socket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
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
                // Drain headers
                String line;
                while ((line = readLine(in)) != null && !line.isEmpty()) { /* discard */ }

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
                OutputStream out = c.getOutputStream();
                String head = "HTTP/1.1 200 OK\r\n"
                        + "Content-Type: " + mime + "\r\n"
                        + "Content-Length: " + body.length + "\r\n"
                        + "Cache-Control: private, max-age=0, must-revalidate\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(head.getBytes(StandardCharsets.US_ASCII));
                out.write(body);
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
            if (p.endsWith(".wasm")) return "application/wasm";
            if (p.endsWith(".woff2")) return "font/woff2";
            if (p.endsWith(".woff")) return "font/woff";
            return "application/octet-stream";
        }
    }
}
