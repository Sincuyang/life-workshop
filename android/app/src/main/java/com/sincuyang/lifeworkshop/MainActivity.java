package com.sincuyang.lifeworkshop;

import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle state) {
        registerPlugin(ReminderPlugin.class);
        registerPlugin(TimelineBarsPlugin.class);
        super.onCreate(state);
        if (bridge == null) return;
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            private boolean pending;
            private long nextAllowed;

            @Override
            public void handleOnBackPressed() {
                if (pending || SystemClock.elapsedRealtime() < nextAllowed) return;
                pending = true;
                // dispatchEvent returns false when the app consumes this back action.
                bridge.getWebView().evaluateJavascript(
                    "window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))",
                    result -> {
                        pending = false;
                        nextAllowed = SystemClock.elapsedRealtime() + 200;
                        if ("true".equals(result) && !isFinishing() && !isDestroyed()) {
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }
}
