package io.github.romainromich.calendar;

import android.app.WallpaperColors;
import android.app.WallpaperManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;

/**
 * Цвета виджета под телефон. Тему календаря сюда не переносим (решение автора): виджет живёт на чужих обоях.
 * Стекло — светлый или тёмный текст по обоям, палитра — цвета Material You, сплошной — без прозрачности.
 */
class WidgetStyle {

    static final String GLASS = "glass", PALETTE = "palette", SOLID = "solid";
    static final String AUTO = "auto", LIGHT = "light", DARK = "dark";

    int ink, mute, on, band, fillA, fillB, glow = Color.WHITE;
    float[] rim;
    boolean volume = true, shadow;
    /** Тень (у тёмного текста — светлый ореол): чем прозрачнее виджет, тем плотнее, иначе мелкие числа теряются на пёстрых обоях. */
    int halo;
    float haloR = 3;
    /** Вид зависит от ночного режима телефона: рисуем пару картинок, Android переключит их сам. */
    boolean followsNight;

    static boolean hasPalette() {
        return Build.VERSION.SDK_INT >= 31;
    }

    static String look(Context c, int id) {
        String v = WidgetData.prefs(c).getString("look_" + id, PALETTE)       /* так виджет выглядит сразу после установки: цвета телефона, фона почти нет */;
        return PALETTE.equals(v) && !hasPalette() ? GLASS : v;
    }

    static String text(Context c, int id) {
        return WidgetData.prefs(c).getString("text_" + id, AUTO);
    }

    static int clear(Context c, int id) {
        return WidgetData.prefs(c).getInt("clear_" + id, 100);
    }

    static void save(Context c, int id, String look, String text, int clear) {
        WidgetData.prefs(c).edit().putString("look_" + id, look).putString("text_" + id, text).putInt("clear_" + id, clear).apply();
    }

    static void forget(Context c, int[] ids) {
        SharedPreferences.Editor e = WidgetData.prefs(c).edit();
        for (int id : ids) e.remove("look_" + id).remove("text_" + id).remove("clear_" + id).remove("off_" + id).remove("offAt_" + id);
        e.apply();
    }

    static boolean isNight(Context c) {
        return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    static WidgetStyle of(Context c, int id, boolean night) {
        return make(c, look(c, id), text(c, id), clear(c, id), night);
    }

    static WidgetStyle make(Context c, String look, String text, int clear, boolean night) {
        WidgetStyle s = new WidgetStyle();
        if (SOLID.equals(look)) {
            s.followsNight = true;
            s.volume = false;
            boolean sys = hasPalette();
            if (night) {
                s.fillA = s.fillB = sys ? c.getColor(android.R.color.system_neutral1_900) : 0xFF1F2024;
                s.ink = sys ? c.getColor(android.R.color.system_neutral1_100) : 0xFFE3E2E6;
                s.mute = sys ? c.getColor(android.R.color.system_neutral2_200) : 0xFFC4C6D0;
                s.rim = new float[] { .16f, .06f, .10f };
            } else {
                s.fillA = s.fillB = sys ? c.getColor(android.R.color.system_neutral1_50) : 0xFFF4F5F7;
                s.ink = sys ? c.getColor(android.R.color.system_neutral1_900) : 0xFF1B1D20;
                s.mute = sys ? c.getColor(android.R.color.system_neutral2_700) : 0xFF454A52;
                s.rim = new float[] { .9f, .5f, .8f };
            }
            s.on = s.fillA;
        } else if (PALETTE.equals(look) && hasPalette()) {
            // фона почти нет — текст лежит прямо на обоях, значит, и светлоту выбираем по ним, а не по ночному режиму
            s.followsNight = clear <= 65;
            if (!s.followsNight) night = !wantsDarkText(c);
            if (night) {
                s.fillA = alpha(c.getColor(android.R.color.system_accent1_700), .62f, clear);
                s.fillB = alpha(c.getColor(android.R.color.system_accent1_800), .72f, clear);
                s.ink = c.getColor(android.R.color.system_accent1_100);
                s.mute = c.getColor(android.R.color.system_accent1_200);
                s.on = c.getColor(android.R.color.system_accent1_800);
                s.glow = s.ink;
                s.rim = new float[] { .70f, .12f, .42f };
            } else {
                s.fillA = alpha(c.getColor(android.R.color.system_accent1_50), .86f, clear);
                s.fillB = alpha(c.getColor(android.R.color.system_accent1_100), .90f, clear);
                s.ink = c.getColor(android.R.color.system_accent1_900);
                s.mute = c.getColor(android.R.color.system_accent1_700);
                s.on = c.getColor(android.R.color.system_accent1_50);
                s.rim = new float[] { 1f, .45f, .9f };
            }
        } else {
            boolean dark = DARK.equals(text) || (AUTO.equals(text) && wantsDarkText(c));
            if (dark) {
                s.fillA = alpha(Color.WHITE, .66f, clear);
                s.fillB = alpha(Color.WHITE, .52f, clear);
                s.ink = 0xFF18202B;
                s.mute = 0xFF333D4A;
                s.on = Color.WHITE;
                s.rim = new float[] { 1f, .45f, .9f };
            } else {
                s.fillA = alpha(0xFF202630, .42f, clear);
                s.fillB = alpha(0xFF141921, .56f, clear);
                s.ink = Color.WHITE;
                s.mute = 0xFFE9ECF0;
                s.on = 0xFF1C222B;
                s.shadow = true;
                s.rim = new float[] { .80f, .12f, .50f };
            }
        }
        float thin = SOLID.equals(look) ? 0 : Math.max(0, Math.min(100, clear) - 50) / 50f;      // 0 — как задумано, 1 — фона почти нет
        boolean lightInk = Color.luminance(s.ink) > .4f;
        if (s.shadow || thin > 0) s.halo = lightInk ? withAlpha(Color.BLACK, .35f + .45f * thin) : withAlpha(Color.WHITE, .75f * thin);
        s.haloR = 3 + 2 * thin;
        s.mute = mix(s.mute, s.ink, .7f * thin);
        s.band = withAlpha(s.ink, s.shadow || night ? .16f : .10f);
        return s;
    }

    /** Ползунок: 0 — плотный фон, 50 — как задумано, 100 — почти одни буквы. */
    private static int alpha(int color, float base, int clear) {
        float t = Math.max(0, Math.min(100, clear)) / 50f;
        float a = t <= 1 ? .95f + (base - .95f) * t : base + (.06f - base) * (t - 1);
        return withAlpha(color, a);
    }

    private static int mix(int a, int b, float t) {
        return Color.rgb(Math.round(Color.red(a) + (Color.red(b) - Color.red(a)) * t), Math.round(Color.green(a) + (Color.green(b) - Color.green(a)) * t),
            Math.round(Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t));
    }

    static int withAlpha(int color, float a) {
        return (color & 0x00FFFFFF) | (Math.round(255 * a) << 24);
    }

    /**
     * Светлые ли обои. Разрешение не нужно: система отдаёт только основные цвета, не саму картинку.
     * Живые обои могут не ответить — тогда белый текст на тёмном стекле: он читается на любых обоях.
     */
    static boolean wantsDarkText(Context c) {
        if (Build.VERSION.SDK_INT < 27) return false;
        try {
            WallpaperColors w = WallpaperManager.getInstance(c).getWallpaperColors(WallpaperManager.FLAG_SYSTEM);
            if (w == null) return false;
            if (Build.VERSION.SDK_INT >= 31) return (w.getColorHints() & WallpaperColors.HINT_SUPPORTS_DARK_TEXT) != 0;
            return w.getPrimaryColor().luminance() > .6f;
        } catch (Exception e) {
            return false;
        }
    }
}
