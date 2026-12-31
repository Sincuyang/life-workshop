package com.sincuyang.lifeworkshop;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.AtomicFile;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.GregorianCalendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class ReminderReceiver extends BroadcastReceiver {
    private static final String ALARM = "com.sincuyang.lifeworkshop.REMINDER";
    private static final String CHANNEL = "life_reminders";
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    static boolean precise(Context context) {
        return Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean allowed(Context context) {
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = context.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL);
            if (channel != null && channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return true;
    }

    static boolean replace(Context context, JSONArray items) throws IOException, JSONException {
        return reconcile(context, items, true);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        boolean due = ALARM.equals(action);
        boolean permission = Build.VERSION.SDK_INT >= 31 && AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action);
        if (!due && !permission && !Intent.ACTION_BOOT_COMPLETED.equals(action) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            && !Intent.ACTION_TIME_CHANGED.equals(action) && !Intent.ACTION_TIMEZONE_CHANGED.equals(action)) return;
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                reconcile(context.getApplicationContext(), null, due);
            } catch (Exception ignored) {
                Log.w("LifeReminders", "Could not reschedule local reminders");
            } finally {
                result.finish();
            }
        }, "LifeReminders").start();
    }

    // Both app refreshes and alarms claim occurrences under this lock. An old broadcast carries
    // no title, ID or schedule: it can only wake the latest authoritative local queue.
    private static synchronized boolean reconcile(Context context, JSONArray incoming, boolean deliver)
        throws IOException, JSONException {
        AtomicFile file = new AtomicFile(new File(context.getNoBackupFilesDir(), "life-reminders.json"));
        JSONObject saved;
        try {
            saved = new JSONObject(new String(file.readFully(), StandardCharsets.UTF_8));
        } catch (FileNotFoundException absent) {
            saved = new JSONObject();
        }
        JSONArray rows = saved.optJSONArray("items");
        if (rows == null) rows = new JSONArray();
        HashMap<String, JSONObject> previous = new HashMap<>();
        for (int i=0; i<rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            previous.put(row.getString("id"), row);
        }
        boolean enabled = allowed(context);
        String zone = TimeZone.getDefault().getID();
        boolean zoneChanged = !zone.equals(saved.optString("zone", zone));
        JSONArray source = incoming == null ? rows : incoming;
        JSONArray next = new JSONArray();
        ArrayList<JSONObject> due = new ArrayList<>();
        HashSet<String> ids = new HashSet<>();
        long now = System.currentTimeMillis(), earliest = Long.MAX_VALUE;
        NotificationManager notices = context.getSystemService(NotificationManager.class);
        for (int i=0; enabled && i<source.length(); i++) {
            JSONObject row = source.getJSONObject(i);
            String id = row.getString("id");
            if (id.isEmpty() || !ids.add(id)) throw new JSONException("Invalid reminder ID");
            JSONObject old = previous.get(id);
            Schedule slot = new Schedule(row.getString("day"), row.getString("time"), row.getInt("lead"),
                row.getBoolean("yearly"), row.getLong("at"));
            boolean same = old != null && slot.matches(old.getString("day"), old.getString("time"),
                old.getInt("lead"), old.getBoolean("yearly"));
            boolean armed = old != null && old.getLong("at") == slot.at;
            if (same || armed) slot.through = old.optInt("through");
            if (same) {
                if (row.getString("title").equals(old.getString("title"))) previous.remove(id);
            }
            if (zoneChanged && incoming == null) slot.rebase();
            if (slot.advance(now, deliver && !zoneChanged && armed)) due.add(row);
            if (slot.at > now && !slot.consumed()) earliest = Math.min(earliest, slot.at);
            next.put(new JSONObject().put("id", id).put("title", row.getString("title"))
                .put("time", slot.time).put("lead", slot.lead).put("yearly", slot.yearly)
                .put("at", slot.at).put("day", slot.day).put("through", slot.through));
        }

        // Mark delivered days before posting. A concurrent foreground sync cannot send them again.
        if (next.length()==0) file.delete();
        else {
            JSONObject updated = new JSONObject().put("zone", zone).put("items", next);
            String value = updated.toString();
            if (!value.equals(saved.toString())) write(file, value);
        }
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent tick = PendingIntent.getBroadcast(context, 0,
            new Intent(context, ReminderReceiver.class).setAction(ALARM), FLAGS);
        if (earliest == Long.MAX_VALUE) alarms.cancel(tick);
        else if (precise(context)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, earliest, tick);
            } catch (SecurityException revoked) {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, earliest, tick);
            }
        } else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, earliest, tick);
        for (String removed : previous.keySet()) notices.cancel(removed, 1);
        if (enabled && next.length()>0 && Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "事项提醒", NotificationManager.IMPORTANCE_HIGH);
            channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
            notices.createNotificationChannel(channel);
        }
        for (JSONObject row : due) {
            if (!allowed(context)) return false;
            Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            Notification message = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_reminder).setContentTitle(row.getString("title"))
                .setContentText(row.getString("day") + "  " + row.getString("time"))
                .setVisibility(NotificationCompat.VISIBILITY_SECRET).setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(PendingIntent.getActivity(context, 0, open, FLAGS)).setAutoCancel(true).build();
            try {
                notices.notify(row.getString("id"), 1, message);
            } catch (SecurityException revoked) {
                return false;
            }
        }
        return enabled;
    }

    private static void write(AtomicFile file, String value) throws IOException {
        FileOutputStream output = file.startWrite();
        try {
            output.write(value.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(output);
        } catch (IOException failure) {
            file.failWrite(output);
            throw failure;
        }
    }

    // GregorianCalendar also works on Android 6/7. Keep the event's local date separately from
    // the instant, since a lead can put a January reminder in the previous calendar year.
    static final class Schedule {
        String day;
        final String time;
        final int lead;
        final boolean yearly;
        long at;
        int through;

        Schedule(String day, String time, int lead, boolean yearly, long at) {
            if (!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") || !time.matches("([01][0-9]|2[0-3]):[0-5][0-9]")
                || lead<0 || lead>1440) throw new IllegalArgumentException("Invalid reminder");
            this.day=day;
            this.time=time;
            this.lead=lead;
            this.yearly=yearly;
            this.at=at;
            GregorianCalendar check = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
            check.clear();
            check.setLenient(false);
            check.set(year(), month(), date());
            check.getTimeInMillis();
        }

        boolean matches(String date, String clock, int minutes, boolean repeats) {
            return yearly==repeats && lead==minutes && time.equals(clock)
                && (yearly ? day.substring(4).equals(date.substring(4)) : day.equals(date));
        }

        private int year() { return Integer.parseInt(day.substring(0,4)); }
        private int month() { return Integer.parseInt(day.substring(5,7))-1; }
        private int date() { return Integer.parseInt(day.substring(8)); }
        boolean consumed() { return year()<=through; }

        void rebase() {
            GregorianCalendar local = new GregorianCalendar();
            local.clear();
            local.set(year(), month(), date(), Integer.parseInt(time.substring(0,2)), Integer.parseInt(time.substring(3)));
            long instant = local.getTimeInMillis();
            // On a repeated wall hour Calendar chooses the later instant. JS Date chooses the first.
            TimeZone zone = local.getTimeZone();
            int previous = zone.getOffset(instant - 86400000L);
            long first = instant + zone.getOffset(instant) - previous;
            if (first < instant && zone.getOffset(first) == previous) instant = first;
            at = instant - lead * 60000L;
        }

        boolean advance(long now, boolean armed) {
            boolean notify = armed && !consumed() && at<=now && at>=now-12*3600000L;
            while (at<=now || consumed()) {
                through = Math.max(through,year());
                if (!yearly || through>=9999) break;
                int next = through+1;
                if (month()==1 && date()==29) {
                    GregorianCalendar calendar = new GregorianCalendar();
                    while (next<=9999 && !calendar.isLeapYear(next)) next++;
                }
                if (next>9999) break;
                day = String.format(Locale.US, "%04d",next) + day.substring(4);
                rebase();
            }
            return notify;
        }
    }
}
