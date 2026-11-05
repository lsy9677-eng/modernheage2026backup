package com.modernaccount.banknotifier;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

public class KakaoBankNotificationService extends NotificationListenerService {
    static final String KAKAO_BANK_PACKAGE = "com.kakaobank.channel";
    static final String CHANNEL_ID = "modern_deposit_review";
    static final String MODERN_APP_URL = "https://modern-app.pages.dev/";

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel(this);
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || !KAKAO_BANK_PACKAGE.equals(sbn.getPackageName())) return;
        Notification notification = sbn.getNotification();
        if (notification == null) return;

        String title = text(notification.extras, Notification.EXTRA_TITLE);
        String combined = collectNotificationText(notification.extras);
        DepositAlert alert = DepositAlert.parse((title + "\n" + combined).trim());
        if (alert == null) return;

        String fingerprint = sbn.getKey() + "|" + sbn.getPostTime() + "|" + alert.originalText;
        String last = getSharedPreferences("state", MODE_PRIVATE).getString("last_fingerprint", "");
        if (fingerprint.equals(last)) return;
        getSharedPreferences("state", MODE_PRIVATE).edit().putString("last_fingerprint", fingerprint).apply();

        showReviewNotification(this, title, combined, alert);
    }

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "모던계좌 입금 확인",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("카카오뱅크 7917 계좌 입금을 모던회계에서 확인합니다.");
            context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    static void showReviewNotification(Context context, String title, String body, DepositAlert alert) {
        ensureChannel(context);
        String safeTitle = title == null || title.trim().isEmpty() ? "입금 " + alert.amount + "원" : title;
        String safeBody = body == null || body.trim().isEmpty() ? alert.originalText : body;
        String url = MODERN_APP_URL + "#bank-alert?title=" + Uri.encode(safeTitle) + "&text=" + Uri.encode(safeBody);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
                context,
                (int) (System.currentTimeMillis() & 0x7fffffff),
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification review = new Notification.Builder(context, CHANNEL_ID)
                .setSmallIcon(com.modernaccount.banknotifier.R.drawable.ic_modern_account)
                .setContentTitle(String.format(Locale.KOREA, "%s님 %,d원 입금", alert.sender, alert.amount))
                .setContentText("눌러서 월회비·찬조금 항목을 확인하세요.")
                .setStyle(new Notification.BigTextStyle().bigText(
                        alert.originalText + "\n\n눌러서 모던회계 장부 입력을 확인하세요."
                ))
                .setContentIntent(pending)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_REMINDER)
                .build();

        context.getSystemService(NotificationManager.class)
                .notify((int) (System.currentTimeMillis() & 0x7fffffff), review);
    }

    private static String collectNotificationText(Bundle extras) {
        Set<String> values = new LinkedHashSet<>();
        add(values, text(extras, Notification.EXTRA_TEXT));
        add(values, text(extras, Notification.EXTRA_BIG_TEXT));
        CharSequence[] lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (lines != null) for (CharSequence line : lines) add(values, line == null ? "" : line.toString());
        return String.join("\n", values);
    }

    private static String text(Bundle extras, String key) {
        CharSequence value = extras == null ? null : extras.getCharSequence(key);
        return value == null ? "" : value.toString().trim();
    }

    private static void add(Set<String> values, String value) {
        if (value != null && !value.trim().isEmpty()) values.add(value.trim());
    }
}
