package com.oakhaven.blackout;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.Display;
import android.view.Surface;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity implements SensorEventListener {
    private static final String VIRTUAL_HOST = "blackout.local";
    private static final int REQ_RECORD_AUDIO = 9001;
    private WebView webView;
    private long lastBackPressMs = 0L;
    private PermissionRequest pendingWebPermissionRequest = null;

    // Native hardware gyroscope aiming state (zero gimbal lock, low latency!)
    private SensorManager sensorManager;
    private Sensor gyroSensor;
    private volatile boolean gyroEnabled = true;
    private boolean gyroRegistered = false;
    private long lastGyroTimestampNs = 0L;
    private final Object gyroLock = new Object();
    private float gyroAccYaw = 0f;
    private float gyroAccPitch = 0f;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep screen awake & edge-to-edge cutout support for notched mobile phones
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        // Initialize native hardware gyroscope sensor
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            gyroSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#05070A"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        ws.setSupportZoom(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean wantsAudio = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            wantsAudio = true;
                            break;
                        }
                    }
                    if (!wantsAudio) {
                        request.deny();
                        return;
                    }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{ PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                    } else {
                        if (pendingWebPermissionRequest != null) {
                            try { pendingWebPermissionRequest.deny(); } catch (Exception ignored) {}
                        }
                        pendingWebPermissionRequest = request;
                        requestPermissions(new String[]{ Manifest.permission.RECORD_AUDIO }, REQ_RECORD_AUDIO);
                    }
                });
            }
        });

        final AssetManager assets = getAssets();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())) {
                    String path = uri.getPath();
                    if (path == null || path.equals("/") || path.isEmpty()) {
                        path = "/index.html";
                    }
                    String assetPath = "game" + path;
                    try {
                        InputStream stream = assets.open(assetPath);
                        String mime = guessMime(assetPath);
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Access-Control-Allow-Origin", "*");
                        headers.put("Cache-Control", "no-cache");
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream);
                    } catch (IOException ignored) {
                        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        setContentView(webView);
        applyImmersiveMode();
        webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html");
    }

    private void updateGyroRegistration() {
        if (sensorManager == null || gyroSensor == null) return;
        if (gyroEnabled && !gyroRegistered) {
            lastGyroTimestampNs = 0L;
            synchronized (gyroLock) {
                gyroAccYaw = 0f;
                gyroAccPitch = 0f;
            }
            sensorManager.registerListener(this, gyroSensor, SensorManager.SENSOR_DELAY_GAME);
            gyroRegistered = true;
        } else if (!gyroEnabled && gyroRegistered) {
            sensorManager.unregisterListener(this);
            gyroRegistered = false;
        }
    }

    @SuppressWarnings("deprecation")
    private int getDisplayRotation() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Display d = getDisplay();
                if (d != null) return d.getRotation();
            }
            WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            if (wm != null && wm.getDefaultDisplay() != null) {
                return wm.getDefaultDisplay().getRotation();
            }
        } catch (Exception ignored) {
        }
        return Surface.ROTATION_90;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!gyroEnabled || event.sensor.getType() != Sensor.TYPE_GYROSCOPE) return;
        if (lastGyroTimestampNs == 0L) {
            lastGyroTimestampNs = event.timestamp;
            return;
        }
        float dt = (event.timestamp - lastGyroTimestampNs) * 1e-9f;
        lastGyroTimestampNs = event.timestamp;
        if (dt <= 0f || dt > 0.08f) return;

        float wx = event.values[0];
        float wy = event.values[1];
        float yawRate;
        float pitchRate;

        // Map hardware gyro axes cleanly to screen-relative FPS yaw & pitch for any phone orientation!
        int rot = getDisplayRotation();
        if (rot == Surface.ROTATION_90) {
            // Standard landscape (top edge left): +X points up -> yaw, +Y points left -> pitch
            yawRate = wx;
            pitchRate = wy;
        } else if (rot == Surface.ROTATION_270) {
            // Reverse landscape (top edge right): axes flip 180 deg
            yawRate = -wx;
            pitchRate = -wy;
        } else if (rot == Surface.ROTATION_180) {
            yawRate = -wy;
            pitchRate = wx;
        } else {
            // Portrait fallback
            yawRate = wy;
            pitchRate = -wx;
        }

        // Tiny hardware noise deadzone so holding phone still has zero drift
        if (Math.abs(yawRate) < 0.012f) yawRate = 0f;
        if (Math.abs(pitchRate) < 0.012f) pitchRate = 0f;

        if (yawRate != 0f || pitchRate != 0f) {
            synchronized (gyroLock) {
                gyroAccYaw += yawRate * dt;
                gyroAccPitch += pitchRate * dt;
            }
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }

    private String guessMime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController ctrl = getWindow().getInsetsController();
            if (ctrl != null) {
                ctrl.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
            );
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (sensorManager != null && gyroRegistered) {
            sensorManager.unregisterListener(this);
            gyroRegistered = false;
        }
        if (webView != null) {
            webView.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("window.dispatchEvent(new Event('android-resume'));", null);
        }
        updateGyroRegistration();
        applyImmersiveMode();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        long now = System.currentTimeMillis();
        if (webView != null) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('android-back'));", null);
        }
        if (now - lastBackPressMs < 1400L) {
            super.onBackPressed();
        } else {
            lastBackPressMs = now;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RECORD_AUDIO && pendingWebPermissionRequest != null) {
            PermissionRequest req = pendingWebPermissionRequest;
            pendingWebPermissionRequest = null;
            boolean granted = grantResults != null && grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            try {
                if (granted) {
                    req.grant(new String[]{ PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                } else {
                    req.deny();
                }
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    protected void onDestroy() {
        if (sensorManager != null && gyroRegistered) {
            sensorManager.unregisterListener(this);
            gyroRegistered = false;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    public static class AndroidBridge {
        private static final String PREFS_NAME = "oakhaven_blackout_prefs";
        private static final String KEY_SETTINGS = "settings_json_v2";
        private final MainActivity activity;
        private final Context ctx;
        private final SharedPreferences prefs;

        AndroidBridge(MainActivity activity) {
            this.activity = activity;
            this.ctx = activity.getApplicationContext();
            this.prefs = this.ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        }

        @JavascriptInterface
        public boolean saveSettingsJson(String json) {
            if (json == null || prefs == null) return false;
            try {
                // Synchronous commit() guarantees settings are flushed to disk immediately
                // even if the user closes/kills the Android app right after clicking Save.
                return prefs.edit().putString(KEY_SETTINGS, json).commit();
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String loadSettingsJson() {
            if (prefs == null) return "";
            try {
                return prefs.getString(KEY_SETTINGS, "");
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean hasGyroscope() {
            return activity.gyroSensor != null;
        }

        @JavascriptInterface
        public void setGyroActive(boolean enabled) {
            activity.gyroEnabled = enabled;
            activity.runOnUiThread(activity::updateGyroRegistration);
        }

        @JavascriptInterface
        public String consumeGyro() {
            float dyaw;
            float dpitch;
            synchronized (activity.gyroLock) {
                dyaw = activity.gyroAccYaw;
                dpitch = activity.gyroAccPitch;
                activity.gyroAccYaw = 0f;
                activity.gyroAccPitch = 0f;
            }
            if (dyaw == 0f && dpitch == 0f) return "0,0";
            return String.format(Locale.US, "%.6f,%.6f", dyaw, dpitch);
        }

        @JavascriptInterface
        public void vibrate(int durationMs) {
            int clamped = Math.max(8, Math.min(180, durationMs));
            try {
                Vibrator vib;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    vib = vm != null ? vm.getDefaultVibrator() : null;
                } else {
                    @SuppressWarnings("deprecation")
                    Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
                    vib = v;
                }
                if (vib != null && vib.hasVibrator()) {
                    vib.vibrate(VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE));
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void exitApp() {
            activity.runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        activity.finishAndRemoveTask();
                    } else {
                        activity.finishAffinity();
                    }
                } catch (Exception ignored) {
                    activity.finish();
                }
            });
        }
    }
}
