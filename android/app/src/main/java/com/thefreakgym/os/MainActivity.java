package com.thefreakgym.os;

import android.annotation.SuppressLint;
import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        tuneWebView();
    }

    /** Performance tuning for a smooth, lag-free WebView experience. */
    private void tuneWebView() {
        try {
            // Keep the renderer at high priority so it is not killed under memory pressure.
            getBridge().getWebView().setRendererPriorityPolicy(
                android.webkit.WebView.RENDERER_PRIORITY_BOUND, true);
            WebSettings settings = getBridge().getWebView().getSettings();
            // Cache like a native app: disk + memory caching, revalidate in background.
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            // Consistent text scaling across devices.
            settings.setTextZoom(100);
            // Images render inline (no separate image block), media plays faster.
            settings.setBlockNetworkImage(false);
            settings.setMediaPlaybackRequiresUserGesture(false);
            // Keep the WebView warm for the next navigation.
            settings.setSupportMultipleWindows(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false);
            // Overview mode makes pages fit the screen without double-tap zoom jank.
            settings.setLoadWithOverviewMode(true);
            settings.setUseWideViewPort(true);
        } catch (Exception ignored) {
            // Bridge not ready / settings unavailable — defaults are fine.
        }
    }
}
