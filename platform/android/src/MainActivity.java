package org.papanda.guitar.publicapp;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://papanda.invalid";
    private static final int MIC_REQUEST = 21;
    private static final int AUDIO_FILE = 22;
    private static final String POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; "
        + "connect-src 'self'; media-src 'self' blob:; img-src 'self'; base-uri 'none'; "
        + "frame-ancestors 'none'; form-action 'none'";
    private final ExecutorService relay = Executors.newSingleThreadExecutor();
    private WebView web;
    private PermissionRequest microphone;
    private ValueCallback<Uri[]> picker;
    private boolean immersive;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247, 243, 234));
        applyBars();
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (trusted(uri)) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getEncodedPath();
                if (!"GET".equals(request.getMethod()) || !trusted(uri) || path == null
                    || !path.matches("/(?:index\\.html|style\\.css|(?:core|ui)/[a-z-]+\\.mjs|content/[a-z-]+\\.json)")) {
                    return missing();
                }
                String type = path.endsWith(".mjs") ? "text/javascript" : path.endsWith(".css") ? "text/css"
                    : path.endsWith(".json") ? "application/json" : "text/html";
                Map<String, String> headers = new HashMap<>();
                headers.put("Content-Security-Policy", POLICY);
                headers.put("Permissions-Policy", "microphone=(self), camera=(), geolocation=()");
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Cache-Control", "no-store");
                try {
                    return new WebResourceResponse(type, "UTF-8", 200, "OK", headers, getAssets().open(path.substring(1)));
                } catch (IOException ignored) {
                    return missing();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!trusted(request.getOrigin()) || microphone != null
                        || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                        request.deny();
                    } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        grantMicrophone(request);
                    } else {
                        microphone = request;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC_REQUEST);
                    }
                });
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (microphone == request) microphone = null;
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                boolean audio = Arrays.asList(params.getAcceptTypes()).contains("audio/*");
                intent.setType(audio ? "audio/*" : "*/*");
                try { startActivityForResult(intent, AUDIO_FILE); }
                catch (ActivityNotFoundException ignored) { picker.onReceiveValue(null); picker = null; }
                return true;
            }
        });
        web.addJavascriptInterface(new NativeBridge(), "PapandaNative");
        setContentView(web);
        web.loadUrl(ORIGIN + "/index.html");
    }

    private static boolean trusted(Uri uri) {
        return "https".equals(uri.getScheme()) && "papanda.invalid".equals(uri.getEncodedAuthority());
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(),
            new ByteArrayInputStream(new byte[0]));
    }

    private static void grantMicrophone(PermissionRequest request) {
        request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != MIC_REQUEST || microphone == null) return;
        PermissionRequest request = microphone;
        microphone = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantMicrophone(request);
        else request.deny();
    }

    @Override protected void onActivityResult(int code, int status, Intent data) {
        super.onActivityResult(code, status, data);
        if (code != AUDIO_FILE || picker == null) return;
        ValueCallback<Uri[]> callback = picker;
        picker = null;
        Uri[] files = WebChromeClient.FileChooserParams.parseResult(status, data);
        callback.onReceiveValue(files != null && files.length == 1 && "content".equals(files[0].getScheme()) ? files : null);
    }

    private void applyBars() {
        int visible = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int fullscreen = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
        getWindow().getDecorView().setSystemUiVisibility(immersive ? fullscreen : visible);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) applyBars();
    }

    @Override public void onBackPressed() {
        if (immersive) {
            immersive = false;
            applyBars();
            web.evaluateJavascript("window.papandaExitFullscreen && window.papandaExitFullscreen()", null);
            return;
        }
        web.evaluateJavascript("window.papandaBack && window.papandaBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override protected void onDestroy() {
        relay.shutdownNow();
        if (microphone != null) microphone.deny();
        if (picker != null) picker.onReceiveValue(null);
        if (web != null) {
            web.removeJavascriptInterface("PapandaNative");
            setContentView(new View(this));
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private static boolean privateAddress(String address) {
        if (address == null || !address.matches("(0|[1-9][0-9]{0,2})(\\.(0|[1-9][0-9]{0,2})){3}")) return false;
        String[] segments = address.split("\\.");
        int[] octets = new int[4];
        for (int i = 0; i < octets.length; i++) {
            octets[i] = Integer.parseInt(segments[i]);
            if (octets[i] > 255) return false;
        }
        return octets[0] == 10 || (octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31)
            || (octets[0] == 192 && octets[1] == 168);
    }

    private static String exchange(String address, String envelope) throws IOException {
        if (!privateAddress(address) || envelope == null || envelope.length() > 3000) throw new IOException();
        URL url = new URL("http://" + address + ":48766/pair/v1/exchange");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection(java.net.Proxy.NO_PROXY);
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(1800);
            connection.setReadTimeout(1800);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            byte[] bytes = envelope.getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(bytes.length);
            try (java.io.OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            int status = connection.getResponseCode();
            if (status != 200 && status != 400 && status != 404) throw new IOException();
            try (InputStream input = status == 200 ? connection.getInputStream() : connection.getErrorStream()) {
                if (input == null) throw new IOException();
                ByteArrayOutputStream reply = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                for (int length; (length = input.read(buffer)) != -1;) {
                    if (reply.size() + length > 4096) throw new IOException();
                    reply.write(buffer, 0, length);
                }
                return new String(reply.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            connection.disconnect();
        }
    }

    public final class NativeBridge {
        @JavascriptInterface public void fullScreen(boolean enabled) {
            runOnUiThread(() -> { immersive = enabled; applyBars(); });
        }

        @JavascriptInterface public void exchange(int id, String address, String envelope) {
            relay.execute(() -> {
                String reply;
                try { reply = MainActivity.exchange(address, envelope); }
                catch (IOException exception) { reply = "{\"error\":\"Нет ответа от ноутбука.\"}"; }
                final String packet = reply;
                runOnUiThread(() -> {
                    if (web != null) web.evaluateJavascript("window.papandaRelayReply(" + id + ","
                        + JSONObject.quote(packet) + ")", null);
                });
            });
        }
    }
}
