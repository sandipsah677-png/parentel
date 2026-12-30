package com.remotedesk.control;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class ConnectionMonitorService extends Service {
    public static final String EXTRA_ADDRESS_ID = "address_id";
    public static final String EXTRA_SUPABASE_URL = "supabase_url";
    public static final String EXTRA_SUPABASE_KEY = "supabase_key";
    public static final String EXTRA_APPROVE_SESSION_ID = "approve_session_id";
    public static final String ACTION_STOP_MONITOR = "com.remotedesk.control.STOP_MONITOR";

    private static final String PREFS = "pcg_monitor_prefs";
    private static final String STATUS_CHANNEL_ID = "pcg_connection_channel";
    private static final String REQUEST_CHANNEL_ID = "pcg_request_channel";
    private static final int STATUS_NOTIFICATION_ID = 7000;
    public static final int REQUEST_NOTIFICATION_ID = 7002;

    private ScheduledExecutorService scheduler;
    private String addressId = "";
    private String supabaseUrl = "";
    private String supabaseKey = "";
    private String lastNotifiedSessionId = "";
    private long lastHeartbeatMs = 0L;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP_MONITOR.equals(intent.getAction())) {
            stopScheduler();
            stopSelf();
            return START_NOT_STICKY;
        }

        SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (intent != null) {
            String a = intent.getStringExtra(EXTRA_ADDRESS_ID);
            String u = intent.getStringExtra(EXTRA_SUPABASE_URL);
            String k = intent.getStringExtra(EXTRA_SUPABASE_KEY);
            if (a != null && !a.isEmpty()) {
                addressId = a;
                prefs.edit().putString(EXTRA_ADDRESS_ID, a).apply();
            }
            if (u != null && !u.isEmpty()) {
                supabaseUrl = u;
                prefs.edit().putString(EXTRA_SUPABASE_URL, u).apply();
            }
            if (k != null && !k.isEmpty()) {
                supabaseKey = k;
                prefs.edit().putString(EXTRA_SUPABASE_KEY, k).apply();
            }
        }

        if (addressId.isEmpty()) addressId = prefs.getString(EXTRA_ADDRESS_ID, "");
        if (supabaseUrl.isEmpty()) supabaseUrl = prefs.getString(EXTRA_SUPABASE_URL, "");
        if (supabaseKey.isEmpty()) supabaseKey = prefs.getString(EXTRA_SUPABASE_KEY, "");

        startMonitorForeground();
        startPolling();
        return START_STICKY;
    }

    private void startMonitorForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel statusCh = new NotificationChannel(
                    STATUS_CHANNEL_ID,
                    "Parental Control Connection",
                    NotificationManager.IMPORTANCE_MIN
            );
            nm.createNotificationChannel(statusCh);

            NotificationChannel reqCh = new NotificationChannel(
                    REQUEST_CHANNEL_ID,
                    "Live Screen Requests",
                    NotificationManager.IMPORTANCE_HIGH
            );
            reqCh.setDescription("Alerts when Dashboard requests Live Screen sharing");
            nm.createNotificationChannel(reqCh);
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPi = PendingIntent.getActivity(this, 100, openIntent, piFlags);

        Notification notification = new NotificationCompat.Builder(this, STATUS_CHANNEL_ID)
                .setContentTitle("Parental Control Guide")
                .setContentText("Connected to Dashboard • Ready for Live Screen")
                .setSmallIcon(android.R.drawable.ic_menu_view)
                .setContentIntent(openPi)
                .setOngoing(true)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(STATUS_NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(STATUS_NOTIFICATION_ID, notification);
        }
    }

    private void startPolling() {
        if (scheduler != null && !scheduler.isShutdown()) {
            return;
        }
        scheduler = Executors.newSingleThreadScheduledExecutor();
        scheduler.scheduleWithFixedDelay(() -> {
            if (addressId.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) return;
            try {
                long now = System.currentTimeMillis();
                if (now - lastHeartbeatMs >= 15000L) {
                    lastHeartbeatMs = now;
                    sendDeviceHeartbeat();
                }
                checkIncomingRingingSession();
            } catch (Throwable ignored) {
                // Retry next tick
            }
        }, 1, 4, TimeUnit.SECONDS);
    }

    private void sendDeviceHeartbeat() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rd_devices?address_id=eq." + addressId);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4000);
            conn.setDoOutput(true);
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Prefer", "return=minimal");

            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
            String isoNow = sdf.format(new Date());

            String json = "{\"is_online\":true,\"last_seen_at\":\"" + isoNow + "\"}";
            try (OutputStream os = conn.getOutputStream()) {
                os.write(json.getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
            conn.getResponseCode();
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void checkIncomingRingingSession() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(
                    supabaseUrl
                            + "/rest/v1/rd_sessions?callee_address=eq."
                            + addressId
                            + "&status=eq.ringing&order=created_at.desc&limit=1&select=id,caller_name"
            );
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4000);
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);

            if (conn.getResponseCode() == 200) {
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) {
                        sb.append(line);
                    }
                }
                JSONArray arr = new JSONArray(sb.toString());
                if (arr.length() > 0) {
                    JSONObject obj = arr.getJSONObject(0);
                    String sid = obj.optString("id", "");
                    String callerName = obj.optString("caller_name", "Dashboard");
                    if (!sid.isEmpty() && !sid.equals(lastNotifiedSessionId)) {
                        lastNotifiedSessionId = sid;
                        showApproveRequestNotification(sid, callerName);
                    }
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void showApproveRequestNotification(String sessionId, String callerName) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent approveIntent = new Intent(this, MainActivity.class);
        approveIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        approveIntent.putExtra(EXTRA_APPROVE_SESSION_ID, sessionId);

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent approvePi = PendingIntent.getActivity(this, 202, approveIntent, piFlags);

        Notification reqNotif = new NotificationCompat.Builder(this, REQUEST_CHANNEL_ID)
                .setContentTitle("Live Screen Request (" + callerName + ")")
                .setContentText("Tap here to approve Android screen sharing immediately")
                .setSmallIcon(android.R.drawable.ic_menu_view)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setAutoCancel(true)
                .setContentIntent(approvePi)
                .build();

        nm.notify(REQUEST_NOTIFICATION_ID, reqNotif);
    }

    private void stopScheduler() {
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
    }

    @Override
    public void onDestroy() {
        stopScheduler();
        super.onDestroy();
    }
}
