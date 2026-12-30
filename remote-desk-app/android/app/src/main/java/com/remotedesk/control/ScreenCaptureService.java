package com.remotedesk.control;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import androidx.core.app.NotificationCompat;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class ScreenCaptureService extends Service {
    public static final String EXTRA_RESULT_CODE = "result_code";
    public static final String EXTRA_RESULT_DATA = "result_data";
    public static final String EXTRA_SESSION_ID = "session_id";
    public static final String EXTRA_SUPABASE_URL = "supabase_url";
    public static final String EXTRA_SUPABASE_KEY = "supabase_key";
    public static final String ACTION_STOP = "com.remotedesk.control.STOP_CAPTURE";
    private static final String CHANNEL_ID = "remotedesk_capture_channel";
    private static final int NOTIFICATION_ID = 7001;

    public interface FrameListener {
        void onFrame(String base64Jpeg, int width, int height);
        void onStopped();
    }

    private static volatile FrameListener frameListener;

    public static void setFrameListener(FrameListener listener) {
        frameListener = listener;
    }

    private MediaProjection mediaProjection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread handlerThread;
    private Handler captureHandler;
    private ExecutorService networkExecutor;
    private final AtomicBoolean isSending = new AtomicBoolean(false);
    private long lastFrameTimeMs = 0L;
    private long lastStatusCheckMs = 0L;
    private int captureWidth = 480;
    private int captureHeight = 854;
    private String sessionId = "";
    private String supabaseUrl = "";
    private String supabaseKey = "";

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopCaptureInternal();
            stopSelf();
            return START_NOT_STICKY;
        }

        startForegroundNotification();

        int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
        Intent resultData = intent.getParcelableExtra(EXTRA_RESULT_DATA);
        sessionId = intent.getStringExtra(EXTRA_SESSION_ID);
        supabaseUrl = intent.getStringExtra(EXTRA_SUPABASE_URL);
        supabaseKey = intent.getStringExtra(EXTRA_SUPABASE_KEY);
        if (sessionId == null) sessionId = "";
        if (supabaseUrl == null) supabaseUrl = "";
        if (supabaseKey == null) supabaseKey = "";

        if (resultData == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        stopCaptureInternal();

        handlerThread = new HandlerThread("RemoteDeskCaptureThread");
        handlerThread.start();
        captureHandler = new Handler(handlerThread.getLooper());
        networkExecutor = Executors.newSingleThreadExecutor();

        mediaProjection = mpm.getMediaProjection(resultCode, resultData);
        if (mediaProjection == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        mediaProjection.registerCallback(new MediaProjection.Callback() {
            @Override
            public void onStop() {
                stopCaptureInternal();
                if (frameListener != null) {
                    frameListener.onStopped();
                }
                stopSelf();
            }
        }, captureHandler);

        DisplayMetrics metrics = new DisplayMetrics();
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (wm != null) {
            wm.getDefaultDisplay().getRealMetrics(metrics);
        } else {
            metrics = getResources().getDisplayMetrics();
        }

        int screenW = Math.max(metrics.widthPixels, 360);
        int screenH = Math.max(metrics.heightPixels, 640);
        int density = Math.max(metrics.densityDpi, 160);

        float scale = 480f / (float) screenW;
        if (scale > 1f) scale = 1f;
        captureWidth = Math.max(320, Math.round(screenW * scale));
        captureHeight = Math.max(480, Math.round(screenH * scale));

        imageReader = ImageReader.newInstance(captureWidth, captureHeight, PixelFormat.RGBA_8888, 2);
        imageReader.setOnImageAvailableListener(reader -> {
            Image image = null;
            try {
                image = reader.acquireLatestImage();
                if (image == null) return;

                long now = System.currentTimeMillis();
                if (now - lastFrameTimeMs < 380) {
                    return;
                }
                if (isSending.get()) {
                    return;
                }
                lastFrameTimeMs = now;

                Image.Plane[] planes = image.getPlanes();
                ByteBuffer buffer = planes[0].getBuffer();
                int pixelStride = planes[0].getPixelStride();
                int rowStride = planes[0].getRowStride();
                int rowPadding = rowStride - pixelStride * captureWidth;

                Bitmap fullBitmap = Bitmap.createBitmap(
                        captureWidth + rowPadding / pixelStride,
                        captureHeight,
                        Bitmap.Config.ARGB_8888
                );
                fullBitmap.copyPixelsFromBuffer(buffer);

                Bitmap cropped = Bitmap.createBitmap(fullBitmap, 0, 0, captureWidth, captureHeight);
                fullBitmap.recycle();

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                cropped.compress(Bitmap.CompressFormat.JPEG, 45, baos);
                cropped.recycle();

                final String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                final int fw = captureWidth;
                final int fh = captureHeight;

                // Broadcast directly from native background service so screen keeps updating
                // across Home Screen, Back button, Recent Apps, WhatsApp, Chrome, Settings, Gallery!
                if (!sessionId.isEmpty() && !supabaseUrl.isEmpty() && !supabaseKey.isEmpty() && networkExecutor != null) {
                    isSending.set(true);
                    networkExecutor.execute(() -> {
                        try {
                            broadcastFrameToSupabase(b64, fw, fh);
                            long nowCheck = System.currentTimeMillis();
                            if (nowCheck - lastStatusCheckMs >= 3000L) {
                                lastStatusCheckMs = nowCheck;
                                if (isSessionEndedOnServer()) {
                                    stopCaptureInternal();
                                    FrameListener l = frameListener;
                                    if (l != null) {
                                        l.onStopped();
                                    }
                                    stopSelf();
                                }
                            }
                        } finally {
                            isSending.set(false);
                        }
                    });
                }

                FrameListener listener = frameListener;
                if (listener != null) {
                    listener.onFrame(b64, fw, fh);
                }
            } catch (Throwable ignored) {
                // Skip transient frame errors
            } finally {
                if (image != null) {
                    image.close();
                }
            }
        }, captureHandler);

        virtualDisplay = mediaProjection.createVirtualDisplay(
                "RemoteDeskDisplay",
                captureWidth,
                captureHeight,
                density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.getSurface(),
                null,
                captureHandler
        );

        return START_STICKY;
    }

    private void broadcastFrameToSupabase(String b64, int w, int h) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(supabaseUrl + "/realtime/v1/api/broadcast");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4000);
            conn.setDoOutput(true);
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setRequestProperty("Content-Type", "application/json");

            String json = "{\"messages\":[{\"topic\":\"rd_frames_" + sessionId
                    + "\",\"event\":\"frame\",\"payload\":{\"dataUrl\":\"data:image/jpeg;base64,"
                    + b64 + "\",\"w\":" + w + ",\"h\":" + h + "}}]}";

            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }
            conn.getResponseCode();
        } catch (Throwable ignored) {
            // Non-fatal network drop on individual frame
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private boolean isSessionEndedOnServer() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rd_sessions?id=eq." + sessionId + "&select=status");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(3500);
            conn.setReadTimeout(3500);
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
                String body = sb.toString();
                return body.contains("\"ended\"") || body.contains("\"rejected\"");
            }
        } catch (Throwable ignored) {
            // Keep running on transient network error
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
        return false;
    }

    private void startForegroundNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Parental Control Screen Sharing",
                    NotificationManager.IMPORTANCE_LOW
            );
            nm.createNotificationChannel(channel);
        }

        Intent stopIntent = new Intent(this, ScreenCaptureService.class);
        stopIntent.setAction(ACTION_STOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent stopPendingIntent = PendingIntent.getService(this, 101, stopIntent, piFlags);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Parental Control Guide — Live Sharing Active")
                .setContentText("Screen sharing is active. Tap Stop Sharing anytime.")
                .setSmallIcon(android.R.drawable.ic_menu_view)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop Sharing", stopPendingIntent)
                .setOngoing(true)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void stopCaptureInternal() {
        if (virtualDisplay != null) {
            virtualDisplay.release();
            virtualDisplay = null;
        }
        if (imageReader != null) {
            imageReader.setOnImageAvailableListener(null, null);
            imageReader.close();
            imageReader = null;
        }
        if (mediaProjection != null) {
            try {
                mediaProjection.stop();
            } catch (Throwable ignored) {}
            mediaProjection = null;
        }
        if (networkExecutor != null) {
            networkExecutor.shutdownNow();
            networkExecutor = null;
        }
        if (handlerThread != null) {
            handlerThread.quitSafely();
            handlerThread = null;
        }
        isSending.set(false);
    }

    @Override
    public void onDestroy() {
        stopCaptureInternal();
        super.onDestroy();
    }
}
