package com.sincuyang.lifeworkshop;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Short landscape phones opt in automatically. Explicit fullscreen works on tablets too. */
@CapacitorPlugin(name = "TimelineBars")
public final class TimelineBarsPlugin extends Plugin {
    private boolean requested;
    private boolean fullscreen;
    private boolean immersive;
    private int previousBehavior;
    private Drawable previousBackground;
    private final ColorDrawable edge = new ColorDrawable();

    @PluginMethod
    public void setActive(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            requested = call.getBoolean("active", false);
            fullscreen = call.getBoolean("fullscreen", false);
            if (requested) edge.setColor(0xff000000 | call.getInt("rgb", 0x16181c));
            update();
            call.resolve();
        });
    }

    // WebView height varies when the bars or keyboard appear. Use stable window bounds
    // so showing/hiding system bars cannot toggle the layout back across a breakpoint.
    @SuppressWarnings("deprecation")
    private boolean allowImmersive(Activity activity) {
        if (Build.VERSION.SDK_INT >= 24 && activity.isInMultiWindowMode()) return false;
        if (fullscreen) return true;
        int width, height;
        if (Build.VERSION.SDK_INT >= 30) {
            Rect bounds = activity.getWindowManager().getCurrentWindowMetrics().getBounds();
            width = bounds.width();
            height = bounds.height();
        } else {
            DisplayMetrics metrics = new DisplayMetrics();
            activity.getWindowManager().getDefaultDisplay().getRealMetrics(metrics);
            width = metrics.widthPixels;
            height = metrics.heightPixels;
        }
        float density = activity.getResources().getDisplayMetrics().density;
        return width > height && height <= 600 * density;
    }

    private void update() {
        Activity activity = getActivity();
        if (activity.isFinishing() || activity.isDestroyed()) return;
        boolean enable = requested && allowImmersive(activity);
        if (!enable && !immersive) return;
        Window window = activity.getWindow();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        // Keep Capacitor's displayCutout margins and its insets listener intact.
        // Tint only the area behind those margins, never the WebView or system bars.
        View host = (View) getBridge().getWebView().getParent();
        if (enable) {
            if (!immersive) {
                previousBehavior = bars.getSystemBarsBehavior();
                if (host != null) {
                    previousBackground = host.getBackground();
                    host.setBackground(edge);
                }
            }
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.systemBars());
        } else {
            bars.setSystemBarsBehavior(previousBehavior);
            bars.show(WindowInsetsCompat.Type.systemBars());
            if (host != null && host.getBackground() == edge) host.setBackground(previousBackground);
            previousBackground = null;
        }
        immersive = enable;
    }

    @Override protected void handleOnConfigurationChanged(Configuration config) { update(); }
    @Override protected void handleOnResume() { update(); }
}
