package com.sincuyang.lifeworkshop;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "LifeReminders", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public final class ReminderPlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("allowed", ReminderReceiver.allowed(getContext()))
            .put("precise", ReminderReceiver.precise(getContext())));
    }

    @PluginMethod
    public void precisionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31 && !ReminderReceiver.precise(getContext())) {
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(intent);
            } catch (RuntimeException unavailable) {
                call.reject("请从系统设置中打开闹钟和提醒");
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void enable(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 &&
            getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("notifications", call, "permissionResult");
        } else {
            status(call);
        }
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        status(call);
    }

    @PluginMethod
    public void replace(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null) {
            call.reject("缺少提醒列表");
            return;
        }
        try {
            boolean allowed = ReminderReceiver.replace(getContext(), items);
            call.resolve(new JSObject().put("allowed", allowed));
        } catch (Exception failure) {
            call.reject("无法更新本机提醒");
        }
    }
}
