package com.remotedesk.control;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ScreenCapturePlugin.class);
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        301
                );
            }
        }

        handleApproveIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleApproveIntent(intent);
    }

    private void handleApproveIntent(Intent intent) {
        if (intent == null) return;
        String sessionId = intent.getStringExtra(ConnectionMonitorService.EXTRA_APPROVE_SESSION_ID);
        if (sessionId != null && !sessionId.isEmpty()) {
            intent.removeExtra(ConnectionMonitorService.EXTRA_APPROVE_SESSION_ID);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(ConnectionMonitorService.REQUEST_NOTIFICATION_ID);
            }
            ScreenCapturePlugin.onNotificationApproveSession(sessionId);
        }
    }
}
