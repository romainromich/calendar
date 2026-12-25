package io.github.romainromich.calendar;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.RectF;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Виджеты рабочего стола. Каждый вид — отдельный подкласс: так Android показывает их в списке по одному.
 * Обновляются, когда меняется календарь (CalWidgetPlugin), на границе события и в полночь (WidgetTick),
 * и раз в полчаса — чтобы подхватить новые обои.
 */
public abstract class CalWidget extends AppWidgetProvider {

    public static class DateMonth extends CalWidget { int kind() { return WidgetArt.DATE_MONTH; } }
    public static class MonthBig extends CalWidget { int kind() { return WidgetArt.MONTH_BIG; } }
    public static class Agenda extends CalWidget { int kind() { return WidgetArt.AGENDA; } }
    public static class DateSmall extends CalWidget { int kind() { return WidgetArt.DATE; } }
    public static class MonthSmall extends CalWidget { int kind() { return WidgetArt.MONTH; } }
    public static class Tiles extends CalWidget { int kind() { return WidgetArt.TILES; } }

    // порядок — как номера видов в WidgetArt
    static final Class<?>[] ALL = { DateMonth.class, MonthBig.class, Agenda.class, DateSmall.class, MonthSmall.class, Tiles.class };
    static final int[][] SIZE = { { 352, 192 }, { 352, 384 }, { 352, 192 }, { 172, 192 }, { 172, 192 }, { 352, 288 } };
    static final String ACT = "io.github.romainromich.calendar.W|", NAV = "io.github.romainromich.calendar.NAV|";
    /** Листали месяц и ушли — через столько минут виджет вернётся к текущему. */
    private static final int BACK_MIN = 15;

    private static final int[] ZONE = { R.id.z0, R.id.z1, R.id.z2, R.id.z3, R.id.z4, R.id.z5, R.id.z6, R.id.z7 };
    private static final int[] TAP = { R.id.t0, R.id.t1, R.id.t2, R.id.t3, R.id.t4, R.id.t5, R.id.t6, R.id.t7 };
    private static final int[] ROW = { R.id.r0, R.id.r1, R.id.r2, R.id.r3, R.id.r4, R.id.r5 };

    abstract int kind();

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (a != null && a.startsWith(NAV)) {
            String[] x = a.substring(NAV.length()).split("\\|");
            int id = Integer.parseInt(x[0]), by = Integer.parseInt(x[1]);
            WidgetData.prefs(c).edit().putInt("off_" + id, offset(c, id) + by).putLong("offAt_" + id, System.currentTimeMillis()).commit();
            later(c, new int[] { id });
            return;
        }
        super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        if (ids.length > 0) WidgetHint.show(c, ids[ids.length - 1]);
        later(c, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        later(c, new int[] { id });
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        WidgetStyle.forget(c, ids);
    }

    /** Рисуем не в главном потоке: система ждёт ответа приёмника недолго. */
    private void later(Context c, int[] ids) {
        final PendingResult done = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                for (int id : ids) show(app, id, kind());
                plan(app);
            } finally {
                if (done != null) done.finish();
            }
        }).start();
    }

    static synchronized void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int k = 0; k < ALL.length; k++) {
            for (int id : m.getAppWidgetIds(new ComponentName(c, ALL[k]))) show(c, id, k);
        }
        plan(c);
    }

    static boolean any(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : ALL) if (m.getAppWidgetIds(new ComponentName(c, k)).length > 0) return true;
        return false;
    }

    /** Следующая перерисовка — ровно тогда, когда меняется содержание. Экран ради неё не будим. */
    static void plan(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, new Intent(c, WidgetTick.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        if (!any(c)) {
            am.cancel(pi);
            return;
        }
        long at = WidgetData.load(c).nextChange(LocalDateTime.now()) + 500;
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExact(AlarmManager.RTC, at, pi);
        else am.setWindow(AlarmManager.RTC, at, 600000, pi);
    }

    static int offset(Context c, int id) {
        SharedPreferences p = WidgetData.prefs(c);
        return System.currentTimeMillis() - p.getLong("offAt_" + id, 0) > BACK_MIN * 60000L ? 0 : p.getInt("off_" + id, 0);
    }

    static void show(Context c, int id, int kind) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] port = size(m, id, kind, true), land = size(m, id, kind, false);
        boolean two = port[0] != land[0] || port[1] != land[1];
        WidgetData d = WidgetData.load(c);
        // картинки одного виджета вместе не должны превышать предел Android (полтора экрана)
        DisplayMetrics dm = c.getResources().getDisplayMetrics();
        boolean pair = Build.VERSION.SDK_INT >= 31 && WidgetStyle.of(c, id, false).followsNight;
        double need = ((double) port[0] * port[1] + (two ? (double) land[0] * land[1] : 0)) * dm.density * dm.density * (pair ? 2 : 1);
        double room = dm.widthPixels * (double) dm.heightPixels * 1.1;
        float px = (float) (dm.density * Math.min(1, Math.sqrt(room / need)));
        LocalDateTime now = LocalDateTime.now();
        RemoteViews v = build(c, id, kind, d, port, px, pair, now);
        m.updateAppWidget(id, two ? new RemoteViews(build(c, id, kind, d, land, px, pair, now), v) : v);
    }

    static int[] size(AppWidgetManager m, int id, int kind, boolean portrait) {
        Bundle o = m.getAppWidgetOptions(id);
        int w = o.getInt(portrait ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
        int h = o.getInt(portrait ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        return w < 40 || h < 40 ? SIZE[kind] : new int[] { Math.min(w, 900), Math.min(h, 900) };
    }

    static WidgetArt paint(Context c, Bitmap[] out, int kind, WidgetData d, WidgetStyle st, int[] dp, float px, LocalDateTime now, int off) {
        out[0] = Bitmap.createBitmap(Math.max(1, Math.round(dp[0] * px)), Math.max(1, Math.round(dp[1] * px)), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(out[0]);
        cv.scale(px, px);
        WidgetArt a = new WidgetArt(c, cv, d, st, now, off);
        a.draw(kind, dp[0], dp[1]);
        return a;
    }

    static RemoteViews build(Context c, int id, int kind, WidgetData d, int[] dp, float px, boolean pair, LocalDateTime now) {
        int off = offset(c, id);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cal);
        Bitmap[] b = new Bitmap[1];
        WidgetArt a;
        if (pair) {
            paint(c, b, kind, d, WidgetStyle.of(c, id, true), dp, px, now, off);
            Icon night = Icon.createWithBitmap(b[0]);
            a = paint(c, b, kind, d, WidgetStyle.of(c, id, false), dp, px, now, off);
            v.setIcon(R.id.img, "setImageIcon", Icon.createWithBitmap(b[0]), night);
        } else {
            a = paint(c, b, kind, d, WidgetStyle.of(c, id, WidgetStyle.isNight(c)), dp, px, now, off);
            v.setImageViewBitmap(R.id.img, b[0]);
        }
        v.setContentDescription(R.id.img, a.describe());

        float den = c.getResources().getDisplayMetrics().density;
        for (int i = 0; i < ZONE.length; i++) {
            boolean on = i < a.zones.size();
            v.setViewVisibility(ZONE[i], on ? View.VISIBLE : View.GONE);
            if (!on) continue;
            WidgetArt.Zone z = a.zones.get(i);
            pad(v, ZONE[i], z.r, dp, den);
            v.setContentDescription(TAP[i], z.label);
            v.setOnClickPendingIntent(TAP[i], z.act.startsWith("nav|") ? nav(c, id, kind, z.act.substring(4)) : open(c, z.act));
        }
        v.setViewVisibility(R.id.grid, a.grid != null ? View.VISIBLE : View.GONE);
        if (a.grid != null) {
            pad(v, R.id.grid, a.grid, dp, den);
            String pkg = c.getPackageName();
            for (int r = 0; r < ROW.length; r++) {
                v.setViewVisibility(ROW[r], r < a.gridRows ? View.VISIBLE : View.GONE);
                for (int k = r * 7; r < a.gridRows && k < r * 7 + 7; k++) {
                    LocalDate day = a.gridFirst.plusDays(k);
                    int cell = c.getResources().getIdentifier("c" + k, "id", pkg), n = d.on(day).size();
                    v.setOnClickPendingIntent(cell, open(c, "date|" + day));
                    v.setContentDescription(cell, day.getDayOfMonth() + " " + WidgetArt.MON_GEN[day.getMonthValue() - 1] + (n > 0 ? ", событий: " + n : ""));
                }
            }
        }
        return v;
    }

    /** Область нажатия ставим отступами: менять положение вида напрямую Android разрешает только с 12-й версии. */
    private static void pad(RemoteViews v, int id, RectF r, int[] dp, float d) {
        v.setViewPadding(id, Math.max(0, Math.round(r.left * d)), Math.max(0, Math.round(r.top * d)),
            Math.max(0, Math.round((dp[0] - r.right) * d)), Math.max(0, Math.round((dp[1] - r.bottom) * d)));
    }

    /** Действие едет в самом intent.action: у намерений с разным action отдельные PendingIntent. */
    private static PendingIntent open(Context c, String act) {
        Intent i = new Intent(c, MainActivity.class).setAction(ACT + act).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent nav(Context c, int id, int kind, String by) {
        Intent i = new Intent(c, ALL[kind]).setAction(NAV + id + "|" + by);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
