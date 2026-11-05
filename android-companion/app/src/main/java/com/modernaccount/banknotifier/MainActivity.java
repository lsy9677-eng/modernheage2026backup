package com.modernaccount.banknotifier;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public class MainActivity extends Activity {
    private TextView status;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        KakaoBankNotificationService.ensureChannel(this);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 100);
        }
        setContentView(buildContent());
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateStatus();
    }

    private View buildContent() {
        int pad = dp(22);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(Color.rgb(244, 247, 246));

        TextView title = text("모던회계 입금알림", 25, Color.rgb(23, 46, 82));
        title.setGravity(Gravity.CENTER_HORIZONTAL);
        title.setTypeface(null, 1);
        root.addView(title, matchWrap());

        TextView description = text(
                "카카오뱅크 7917 계좌의 입금 알림만 감지합니다. 입금정보는 외부 서버에 저장하지 않으며, 알림을 눌렀을 때 모던회계 확인창으로 전달합니다.",
                15, Color.DKGRAY
        );
        description.setPadding(0, dp(18), 0, dp(18));
        root.addView(description, matchWrap());

        status = text("권한 상태 확인 중", 16, Color.rgb(180, 70, 50));
        status.setPadding(dp(14), dp(14), dp(14), dp(14));
        status.setBackgroundColor(Color.WHITE);
        root.addView(status, matchWrap());

        root.addView(button("1. 알림 접근 권한 설정", v -> {
            startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        }), matchWrapWithTop());

        root.addView(button("2. 테스트 입금 알림 만들기", v -> testDeposit()), matchWrapWithTop());
        root.addView(button("모던회계 열기", v -> {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(KakaoBankNotificationService.MODERN_APP_URL)));
        }), matchWrapWithTop());

        TextView caution = text(
                "사용 방법\n① 알림 접근 설정에서 ‘모던회계 입금알림’을 허용합니다.\n② 테스트 알림을 눌러 모던회계 확인창이 열리는지 확인합니다.\n③ 실제 입금 시 생성되는 모던회계 알림을 눌러 최종 항목을 확인합니다.",
                14, Color.DKGRAY
        );
        caution.setPadding(0, dp(22), 0, dp(10));
        root.addView(caution, matchWrap());

        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        return scroll;
    }

    private void testDeposit() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 100);
            return;
        }
        String sample = "입금 1원\n테스트회원 → 입출금통장(7917)\n잔액 3,342,889원";
        DepositAlert alert = DepositAlert.parse(sample);
        if (alert != null) KakaoBankNotificationService.showReviewNotification(this, "입금 1원", sample.substring(sample.indexOf('\n') + 1), alert);
    }

    private void updateStatus() {
        if (status == null) return;
        String enabled = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        boolean listener = enabled != null && enabled.contains(getPackageName());
        boolean notify = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        if (listener && notify) {
            status.setText("✅ 사용 준비 완료 — 카카오뱅크 7917 입금을 기다리는 중");
            status.setTextColor(Color.rgb(0, 120, 83));
        } else {
            status.setText("⚠️ 알림 접근 권한을 허용해 주세요.");
            status.setTextColor(Color.rgb(180, 70, 50));
        }
    }

    private Button button(String label, View.OnClickListener listener) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextSize(16);
        button.setAllCaps(false);
        button.setTextColor(Color.WHITE);
        button.setBackgroundColor(Color.rgb(23, 46, 82));
        button.setOnClickListener(listener);
        return button;
    }

    private TextView text(String value, int size, int color) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setLineSpacing(0, 1.25f);
        return view;
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private LinearLayout.LayoutParams matchWrapWithTop() {
        LinearLayout.LayoutParams params = matchWrap();
        params.topMargin = dp(12);
        return params;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
