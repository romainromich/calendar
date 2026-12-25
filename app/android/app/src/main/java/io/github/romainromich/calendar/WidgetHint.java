package io.github.romainromich.calendar;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.Toast;

/**
 * Один раз, после первого поставленного виджета, рассказываем, где меняется его вид.
 * До Android 12 подсказка не нужна: там настройки открываются сами при установке виджета, а потом до них не добраться.
 */
class WidgetHint {

    private static final String CHANNEL = "widget";
    private static final int ID = 0x57494447;

    static synchronized void show(Context c, int id) {
        if (Build.VERSION.SDK_INT < 31 || WidgetData.prefs(c).getBoolean("hinted", false)) return;
        WidgetData.prefs(c).edit().putBoolean("hinted", true).commit();
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, "Подсказки о виджетах", NotificationManager.IMPORTANCE_DEFAULT));
        if (!m.areNotificationsEnabled()) {
            Toast.makeText(c, "Сменить вид виджета: удерживайте его, затем «Настройки»", Toast.LENGTH_LONG).show();
            return;
        }
        Intent i = new Intent(c, WidgetSettingsActivity.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String line = "Сменить вид: удерживайте его → «Настройки»";
        m.notify(ID, new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_cal).setColor(0xFF0FA98F)
            .setContentTitle("Виджет на месте").setContentText(line)
            .setStyle(new Notification.BigTextStyle().bigText(line + "\nТам меняются цвета и прозрачность. Можно просто нажать сюда."))
            .setContentIntent(PendingIntent.getActivity(c, ID, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true).build());
    }

    static void hide(Context c) {
        c.getSystemService(NotificationManager.class).cancel(ID);
    }
}
