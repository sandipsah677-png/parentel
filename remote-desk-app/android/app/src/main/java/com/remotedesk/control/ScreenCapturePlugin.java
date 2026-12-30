package com.remotedesk.control;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.os.Build;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ScreenCapture")
public class ScreenCapturePlugin extends Plugin {

    private static volatile ScreenCapturePlugin activeInstance;
    private static volatile String pendingNotificationSessionId = "";

    private String pendingSessionId = "";
    private String pendingSupabaseUrl = "";
    private String pendingSupabaseKey = "";

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    public static void onNotificationApproveSession(String sessionId) {
        if (sessionId == null || sessionId.isEmpty()) return;
        pendingNotificationSessionId = sessionId;
        ScreenCapturePlugin inst = activeInstance;
        if (inst != null) {
            JSObject payload = new JSObject();
            payload.put("sessionId", sessionId);
            inst.notifyListeners("notificationApproveSession", payload);
        }
    }

    @PluginMethod
    public void startMonitorService(PluginCall call) {
        String addressId = call.getString("addressId", "");
        String supabaseUrl = call.getString("supabaseUrl", "");
        String supabaseKey = call.getString("supabaseKey", "");
        if (addressId.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
            call.reject("Missing monitor service parameters");
            return;
        }
        Intent monitorIntent = new Intent(getContext(), ConnectionMonitorService.class);
        monitorIntent.putExtra(ConnectionMonitorService.EXTRA_ADDRESS_ID, addressId);
        monitorIntent.putExtra(ConnectionMonitorService.EXTRA_SUPABASE_URL, supabaseUrl);
        monitorIntent.putExtra(ConnectionMonitorService.EXTRA_SUPABASE_KEY, supabaseKey);
        ContextCompat.startForegroundService(getContext(), monitorIntent);

        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingNotificationSession(PluginCall call) {
        String sid = pendingNotificationSessionId;
        pendingNotificationSessionId = "";
        JSObject ret = new JSObject();
        ret.put("sessionId", sid);
        call.resolve(ret);
    }

    @PluginMethod
    public void startCapture(PluginCall call) {
        MediaProjectionManager mpm = (MediaProjectionManager)
                getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) {
            call.reject("MediaProjectionManager unavailable");
            return;
        }

        pendingSessionId = call.getString("sessionId", "");
        pendingSupabaseUrl = call.getString("supabaseUrl", "");
        pendingSupabaseKey = call.getString("supabaseKey", "");

        ScreenCaptureService.setFrameListener(new ScreenCaptureService.FrameListener() {
            @Override
            public void onFrame(String base64Jpeg, int width, int height) {
                // Only notify WebView when app is in foreground to avoid queueing JS when user uses other apps
                Activity act = getActivity();
                if (act != null && !act.isFinishing() && act.hasWindowFocus()) {
                    JSObject payload = new JSObject();
                    payload.put("dataUrl", "data:image/jpeg;base64," + base64Jpeg);
                    payload.put("width", width);
                    payload.put("height", height);
                    notifyListeners("screenFrame", payload);
                }
            }

            @Override
            public void onStopped() {
                JSObject payload = new JSObject();
                payload.put("stopped", true);
                notifyListeners("captureStopped", payload);
            }
        });

        // Android 14+ (API 34+): Explicitly request FULL DISPLAY capture so Android never locks to a single app (e.g. WhatsApp)
        Intent captureIntent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            captureIntent = mpm.createScreenCaptureIntent(
                    MediaProjectionConfig.createConfigForDefaultDisplay()
            );
        } else {
            captureIntent = mpm.createScreenCaptureIntent();
        }

        startActivityForResult(call, captureIntent, "handleCaptureResult");
    }

    @ActivityCallback
    private void handleCaptureResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Screen capture permission denied by user");
            return;
        }

        Intent serviceIntent = new Intent(getContext(), ScreenCaptureService.class);
        serviceIntent.putExtra(ScreenCaptureService.EXTRA_RESULT_CODE, result.getResultCode());
        serviceIntent.putExtra(ScreenCaptureService.EXTRA_RESULT_DATA, result.getData());
        serviceIntent.putExtra(ScreenCaptureService.EXTRA_SESSION_ID, pendingSessionId);
        serviceIntent.putExtra(ScreenCaptureService.EXTRA_SUPABASE_URL, pendingSupabaseUrl);
        serviceIntent.putExtra(ScreenCaptureService.EXTRA_SUPABASE_KEY, pendingSupabaseKey);
        ContextCompat.startForegroundService(getContext(), serviceIntent);

        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopCapture(PluginCall call) {
        ScreenCaptureService.setFrameListener(null);
        Intent stopIntent = new Intent(getContext(), ScreenCaptureService.class);
        stopIntent.setAction(ScreenCaptureService.ACTION_STOP);
        getContext().startService(stopIntent);

        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        String title = call.getString("title", "Share RemoteDesk Address");
        Intent sendIntent = new Intent(Intent.ACTION_SEND);
        sendIntent.setType("text/plain");
        sendIntent.putExtra(Intent.EXTRA_TEXT, text);

        // Open external share target (e.g. WhatsApp) in a clean new task so Back/Home/Recents work normally
        Intent chooser = Intent.createChooser(sendIntent, title);
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(chooser);

        JSObject ret = new JSObject();
        ret.put("shared", true);
        call.resolve(ret);
    }
}
