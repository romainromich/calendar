package io.github.romainromich.calendar;

import android.content.Context;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.TextPaint;
import android.text.TextUtils;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Рисует виджеты картинкой. Почему не обычными TextView: рабочий стол открывает разметку виджета
 * в «ограниченном» контексте, и свой шрифт в ней не загружается, а внутренних бликов у стекла нет вовсе.
 * Все размеры — в dp; вместе с картинкой отдаёт области нажатия, их кладёт поверх CalWidget.
 */
class WidgetArt {

    static final int DATE_MONTH = 0, MONTH_BIG = 1, AGENDA = 2, DATE = 3, MONTH = 4, TILES = 5;

    static final String[] MON = { "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь" };
    static final String[] MON_GEN = { "января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря" };
    static final String[] MON_SHORT = { "янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек" };
    static final String[] DOW = { "Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб" };
    static final String[] DOW_LONG = { "Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота" };

    private static final float SHRINK = .86f;

    static class Zone {
        final RectF r;
        final String act, label;

        Zone(RectF r, String act, String label) {
            this.r = r;
            this.act = act;
            this.label = label;
        }
    }

    final List<Zone> zones = new ArrayList<>();
    /** Сетка дней для нажатий: клетки равные, первая — gridFirst. */
    RectF grid;
    int gridRows;
    LocalDate gridFirst;

    private final Context ctx;
    private final Canvas c;
    private final WidgetData data;
    private final WidgetStyle st;
    private final LocalDateTime now;
    private final LocalDate today;
    private final int offset;
    private final List<WidgetData.Item> items;
    private final boolean noData;
    private final Typeface f7, f8, f9;
    private final float fs;   // крупный шрифт в настройках телефона: строки чуть больше, сетка месяца — как есть
    private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

    WidgetArt(Context ctx, Canvas c, WidgetData data, WidgetStyle st, LocalDateTime now, int offset) {
        this.ctx = ctx;
        this.c = c;
        this.data = data;
        this.st = st;
        this.now = now;
        this.today = now.toLocalDate();
        this.offset = offset;
        this.noData = data.empty(today);
        this.items = noData ? new ArrayList<>() : data.ahead(now, 7) /* первая + шесть строк: зон нажатия в разметке восемь */;
        this.f7 = ctx.getResources().getFont(R.font.nunito_700);
        this.f8 = ctx.getResources().getFont(R.font.nunito_800);
        this.f9 = ctx.getResources().getFont(R.font.nunito_900);
        this.fs = Math.max(1f, Math.min(1.15f, ctx.getResources().getConfiguration().fontScale));
    }

    void draw(int kind, float w, float h) {
        switch (kind) {
            case MONTH_BIG: monthBig(w, h); break;
            case AGENDA: agenda(w, h); break;
            case DATE: date(w, h); break;
            case MONTH: month(w, h); break;
            case TILES: tiles(w, h); break;
            default: dateMonth(w, h);
        }
    }

    /* ---------- виджеты ---------- */

    private void dateMonth(float w, float h) {
        if (h < 130) {          // сжали до одного ряда: числа месяца стали бы нечитаемыми
            agenda(w, h);
            return;
        }
        glass(0, 0, w, h, 30);
        float left = 12, lw = Math.min(140, w * .36f), top = 12, bottom = h - 12;
        boolean two = h >= 150;
        float evH = two ? 36 : 18, z = Math.min(lw * .70f, (bottom - top - evH - 8) / 1.24f), bh = z * 1.24f;
        float y = (h - bh - 8 - evH) / 2, cx = left + lw / 2;
        big(cx, y, z);
        y += bh + 8;
        WidgetData.Item it = first();
        if (it == null) {
            text(noData ? "Откройте" : "Планов нет", cx, y + 9, 13 * fs, f8, st.ink, 0, lw);
            if (two && noData) text("календарь", cx, y + 26, 13 * fs, f8, st.ink, 0, lw);
            zone(left, y, left + lw, y + evH, noData ? "date|" + today : "new|" + today, noData ? "Открыть календарь" : "Добавить событие");
        } else if (two) {
            text(when(it), cx, y + 9, 13 * fs, f7, st.mute, 0, lw);
            text(it.title, cx, y + 26, 13 * fs, f8, st.ink, 0, lw);
            event(left, y, left + lw, y + evH, it);
        } else {
            text(when(it) + " " + it.title, cx, y + 9, 13 * fs, f8, st.ink, 0, lw);
            event(left, y, left + lw, y + evH, it);
        }
        zone(left, top, left + lw, y - 4, "date|" + today, "Открыть сегодня");

        float ml = left + lw + 8, mr = w - 13;
        LocalDate mon = today.withDayOfMonth(1);
        float cell = Math.min(46, (mr - ml) / 7), gl = mr - cell * 7;
        text(MON[mon.getMonthValue() - 1], mr - cell * .22f, 24, 17, f9, st.ink, 1, mr - ml);
        days(gl, 36, mr, h - 11, mon, false, false);
        zone(gl, 8, mr, h - 8, "month|" + mon, "Открыть месяц");
    }

    private void monthBig(float w, float h) {
        glass(0, 0, w, h, 30);
        float l = 16, r = w - 16;
        boolean foot = h >= 270;
        LocalDate mon = today.withDayOfMonth(1).plusMonths(offset);
        float hb = h >= 230 ? 40 : 30, top = 12;
        String name = MON[mon.getMonthValue() - 1], full = name + " " + mon.getYear();
        float nw = r - l - 10 - hb * 2 - 16;
        text(width(full, 17, f9) > nw && mon.getYear() == today.getYear() ? name : full, l + 10, top + hb / 2, 20, f9, st.ink, -1, nw);
        round(r - hb * 1.5f - 8, top + hb / 2, hb, 1);
        round(r - hb * .5f, top + hb / 2, hb, 2);
        zone(l, top, r - hb * 2 - 14, top + hb, "month|" + mon, "Открыть месяц");
        zone(r - hb * 2 - 8, top, r - hb - 8, top + hb, "nav|-1", "Предыдущий месяц");
        zone(r - hb, top, r, top + hb, "nav|1", "Следующий месяц");

        float gt = top + hb + 6, gb = foot ? h - 66 : h - 12;
        days(l, gt, r, gb, mon, true, true);
        if (!foot) {
            return;
        }
        float cy = h - 36, b = 44;
        WidgetData.Item it = first();
        // под месяцем осталось место (в месяце пять недель, виджет высокий) — показываем и следующие дела; зон нажатия всего восемь, поэтому не больше трёх
        float row = 26 * fs;
        int more = it == null ? 0 : Math.max(0, Math.min(Math.min(3, items.size() - 1), (int) ((cy - 22 - grid.bottom - 6) / row)));
        plus(r - b / 2, cy, b);
        if (more > 0) {
            float y = h - 14 - more * row, tw = r - l - 16;
            text(when(it) + " " + it.title, l + 8, it.place.isEmpty() ? y - 20 : y - 31, 15 * fs, f9, st.ink, -1, tw);
            if (!it.place.isEmpty()) text(it.place, l + 8, y - 12, 13 * fs, f7, st.mute, -1, tw);
            event(l, y - 42, r, y - 2, it);
            float tc = 0;
            for (int i = 1; i <= more; i++) tc = Math.max(tc, width(brief(items.get(i)), 15 * fs, f9));
            for (int i = 1; i <= more; i++, y += row) {
                WidgetData.Item n = items.get(i);
                float end = y + row > cy - b / 2 - 2 ? r - b - 8 : r;       // рядом с «плюсом» строка короче
                text(brief(n), l + 8, y + row / 2, 15 * fs, f9, st.ink, -1, tc);
                text(n.title, l + 8 + tc + 10, y + row / 2, 15 * fs, f8, st.ink, -1, end - l - 8 - tc - 10);
                event(l, y, end, y + row, n);
            }
            return;
        }
        if (it == null) {
            text(noData ? "Откройте календарь" : "Планов нет", l + 8, cy, 15 * fs, f9, st.ink, -1, r - l - b - 20);
            zone(l, cy - 22, r - b - 8, cy + 22, "date|" + today, "Открыть календарь");
        } else {
            WidgetData.Item n = items.size() > 1 ? items.get(1) : null;
            String sub = it.place;
            if (n != null && n.date.equals(it.date) && !n.allDay) sub += (sub.isEmpty() ? "Потом " : ", потом ") + n.title + " в " + hm(n.start);
            text(when(it) + " " + it.title, l + 8, sub.isEmpty() ? cy : cy - 9, 15 * fs, f9, st.ink, -1, r - l - b - 20);
            if (!sub.isEmpty()) text(sub, l + 8, cy + 10, 13 * fs, f7, st.mute, -1, r - l - b - 20);
            event(l, cy - 22, r - b - 8, cy + 22, it);
        }
    }

    private void agenda(float w, float h) {
        glass(0, 0, w, h, 30);
        float lw = Math.min(150, w * .36f), z = Math.min(lw * .78f, (h - 28) / 1.24f);
        big(12 + lw / 2, (h - z * 1.24f) / 2, z);
        zone(12, 10, 12 + lw, h - 10, "date|" + today, "Открыть сегодня");
        float l = 12 + lw + 14, r = w - 16, tw = r - l;
        WidgetData.Item it = first();
        if (it == null) {
            text(noData ? "Чтобы показать дела" : "Ближайшие дни", l, h / 2 - 12, 14 * fs, f7, st.mute, -1, tw);
            text(noData ? "Откройте календарь" : "Планов нет", l, h / 2 + 10, (noData ? 16 : 18) * fs, f9, st.ink, -1, tw);
            zone(l - 6, 10, r, h - 10, noData ? "date|" + today : "new|" + today, noData ? "Открыть календарь" : "Добавить событие");
            return;
        }
        // длинное название — в две строки, если есть место
        String t1 = it.title, t2 = null;
        if (width(t1, 18 * fs * SHRINK, f9) > tw && h >= 140) {
            int cut = tp.breakText(t1, true, tw, null), sp = t1.lastIndexOf(' ', cut);
            if (sp > 3) {
                t2 = t1.substring(sp + 1);
                t1 = t1.substring(0, sp);
            }
        }
        float head = 18 * fs + 24 * fs + (t2 != null ? 21 * fs : 0) + (it.place.isEmpty() ? 0 : 18 * fs), row = 24 * fs;
        int rows = Math.max(0, Math.min(items.size() - 1, (int) ((h - 24 - head - 10) / row)));
        float y = (h - head - (rows > 0 ? 10 + rows * row : 0)) / 2, y0 = y;
        text(whenLong(it), l, y + 9 * fs, 14 * fs, f7, st.mute, -1, tw);
        y += 18 * fs;
        text(t1, l, y + 12 * fs, 18 * fs, f9, st.ink, -1, tw);
        if (t2 != null) text(t2, l, (y += 21 * fs) + 12 * fs, 18 * fs, f9, st.ink, -1, tw);
        y += 24 * fs;
        if (!it.place.isEmpty()) {
            text(it.place, l, y + 9 * fs, 14 * fs, f7, st.mute, -1, tw);
            y += 18 * fs;
        }
        event(l - 6, y0 - 4, r, y + 2, it);
        y += 10;
        // время выравниваем отдельно у сегодняшних («15:00») и у следующих дней («сб 10:10»): так названиям больше места
        float[] tcol = new float[2];
        for (int i = 1; i <= rows; i++) {
            int g = items.get(i).date.equals(today) ? 0 : 1;
            tcol[g] = Math.max(tcol[g], width(brief(items.get(i)), 15 * fs, f9));
        }
        for (int i = 1; i <= rows; i++) {
            WidgetData.Item n = items.get(i);
            float tc = Math.min(tcol[n.date.equals(today) ? 0 : 1], tw * .5f);
            text(brief(n), l, y + row / 2, 15 * fs, f9, st.ink, -1, tc);
            text(n.title, l + tc + 10, y + row / 2, 15 * fs, f8, st.ink, -1, tw - tc - 10);
            event(l - 6, y, r, y + row, n);
            y += row;
        }
    }

    private void date(float w, float h) {
        glass(0, 0, w, h, 30);
        dateBlock(0, 0, w, h);
        int n = noData ? 0 : data.leftToday(now);
        String s = noData ? "откройте календарь" : n > 0 ? "ещё " + n + " " + plural(n, "событие", "события", "событий")
            : data.on(today).isEmpty() ? "сегодня свободно" : "на сегодня всё";
        text(s, w / 2, h - (h - Math.min(w * .60f, (h - 48) / 1.24f) * 1.24f - 26) / 2 - 9, 14 * fs, f8, st.ink, 0, w - 16);
        zone(0, 0, w, h, "date|" + today, "Открыть сегодня, " + s);
    }

    private void dateBlock(float l, float t, float w, float h) {
        float z = Math.min(w * .60f, (h - 48) / 1.24f);
        big(l + w / 2, t + (h - z * 1.24f - 26) / 2, z);
    }

    private void month(float w, float h) {
        glass(0, 0, w, h, 30);
        LocalDate mon = today.withDayOfMonth(1);
        float cell = Math.min(46, (w - 20) / 7), l = (w - cell * 7) / 2;
        text(MON[mon.getMonthValue() - 1], l + cell * .22f, 23, 16, f9, st.ink, -1, w - 24);
        days(l, 34, l + cell * 7, h - 9, mon, false, false);
        zone(0, 0, w, h, "month|" + mon, "Открыть месяц: " + MON[mon.getMonthValue() - 1]);
    }

    private void tiles(float w, float h) {
        float g = 8;
        boolean strip = h >= 216;
        float sh = strip ? Math.max(76, Math.min(92, h * .30f)) : 0, th = strip ? h - sh - g : h, lw = (w - g) * .405f;
        glass(0, 0, lw, th, 30);
        float z = Math.min(lw * .66f, (th - 24) / 1.24f);
        big(lw / 2, (th - z * 1.24f) / 2, z);
        zone(0, 0, lw, th, "date|" + today, "Открыть сегодня");
        float l = lw + g, half = (th - g) / 2;
        glass(l, 0, w, half, 28);
        glass(l, half + g, w, th, 28);
        WidgetData.Item a = first(), b = items.size() > 1 ? items.get(1) : null;
        tile(l, 0, w, half, a, noData ? "Чтобы показать дела" : "Ближайшие дни", noData ? "Откройте календарь" : "Планов нет", 0);
        tile(l, half + g, w, th, b, noData ? "Новое событие" : a == null ? "Новое событие" : "Дальше", a == null ? "Добавить" : "Свободно", 52);
        plus(w - 14 - 22, half + g + (th - half - g) / 2, Math.min(44, half - 8));
        if (strip) week(0, th + g, w, h);
    }

    private void tile(float l, float t, float r, float b, WidgetData.Item it, String s1, String s2, float right) {
        float x = l + 18, tw = r - x - 14 - right, cy = (t + b) / 2;
        if (it != null) {
            s1 = when(it) + (it.place.isEmpty() ? "" : ", " + it.place);
            s2 = it.title;
        }
        text(s1, x, cy - 10, 14 * fs, f7, st.mute, -1, tw);
        text(s2, x, cy + 11, 17 * fs, f9, st.ink, -1, tw);
        if (it != null) event(l, t, r - right - 8, b, it);
        else zone(l, t, r - right - 8, b, right > 0 ? "new|" + today : "date|" + today, s2);
    }

    private void week(float l, float t, float r, float b) {
        glass(l, t, r, b, 30);
        LocalDate d0 = today.minusDays((today.getDayOfWeek().getValue() % 7 - data.weekStart + 7) % 7);
        float x0 = l + 8, cw = (r - l - 16) / 7, k = Math.min(1.1f, (b - t) / 88);
        for (int i = 0; i < 7; i++) {
            LocalDate d = d0.plusDays(i);
            boolean on = d.equals(today);
            float cx = x0 + cw * (i + .5f), cy = (t + b) / 2;
            int col = on ? st.on : st.ink;
            if (on) fill(cx - Math.min(23, cw / 2 - 1), t + 8, cx + Math.min(23, cw / 2 - 1), b - 8, 20, st.ink);
            text(DOW[d.getDayOfWeek().getValue() % 7], cx, cy - 20 * k, 13 * k, f8, col, on ? 2 : 0, cw);
            text(String.valueOf(d.getDayOfMonth()), cx, cy + 1 * k, 21 * k, f9, col, on ? 2 : 0, cw);
            float len = Math.min(26, cw - 14) * data.load(d);
            if (len > 0) fill(cx - Math.max(4, len) / 2, cy + 18 * k, cx + Math.max(4, len) / 2, cy + 22 * k, 2, col);
        }
        grid = new RectF(x0, t, r - 8, b);
        gridRows = 1;
        gridFirst = d0;
    }

    /* ---------- части ---------- */

    /** Сетка месяца. tap — каждая клетка нажимается; extra — соседние месяцы и полоса текущей недели. */
    private void days(float l, float t, float r, float b, LocalDate mon, boolean extra, boolean tap) {
        LocalDate d0 = mon.minusDays((mon.getDayOfWeek().getValue() % 7 - data.weekStart + 7) % 7);
        int rows = (int) Math.ceil((ChronoUnit.DAYS.between(d0, mon) + mon.lengthOfMonth()) / 7.0);
        float cw = (r - l) / 7, dh = Math.max(15, Math.min(24, (b - t) * .12f)), rh = Math.min(46, (b - t - dh) / rows);
        float z = Math.min(17, Math.min(rh * .64f, cw * .56f)), disc = Math.min(36, Math.min(rh, cw) * .94f);
        for (int i = 0; i < 7; i++) text(DOW[(data.weekStart + i) % 7], l + cw * (i + .5f), t + dh / 2 - 1, Math.min(14, z * .92f), f8, st.mute, 0, cw + 4);
        float y0 = t + dh;
        for (int i = 0; i < rows * 7; i++) {
            LocalDate d = d0.plusDays(i);
            boolean out = d.getMonthValue() != mon.getMonthValue(), now = d.equals(today), past = d.isBefore(today);
            float cx = l + cw * (i % 7 + .5f), cy = y0 + rh * (i / 7 + .5f);
            if (extra && i % 7 == 0 && !today.isBefore(d) && today.isBefore(d.plusDays(7))) fill(l, cy - rh / 2, r, cy + rh / 2, rh / 2, st.band);
            if (out && !extra) continue;
            if (now) {
                p.setShader(null);
                p.setStyle(Paint.Style.FILL);
                p.setColor(st.ink);
                c.drawCircle(cx, cy, disc / 2, p);
            }
            boolean pale = out || past;
            int col = now ? st.on : pale ? st.mute : st.ink;
            text(String.valueOf(d.getDayOfMonth()), cx, cy, z, pale && !now ? f7 : f9, out ? WidgetStyle.withAlpha(col, .72f) : col, now ? 2 : 0, cw + 4);
            int m = now || past || out ? 0 : data.mark(d);
            if (m > 0 && rh >= 15) {
                float mw = m == 2 ? z * .82f : Math.max(3, z * .26f), mh = Math.max(2.5f, z * .22f), my = Math.min(cy + z * .35f + mh * .9f, cy + rh / 2 - mh);
                fill(cx - mw / 2, my, cx + mw / 2, my + mh, mh / 2, st.ink);
            }
        }
        if (tap) {
            grid = new RectF(l, y0, r, y0 + rh * rows);
            gridRows = rows;
            gridFirst = d0;
        }
    }

    /** «ПТ» над числом; занимает 1,24 от размера цифр. */
    private void big(float cx, float top, float z) {
        text(DOW[today.getDayOfWeek().getValue() % 7].toUpperCase(), cx, top + z * .20f, z * .40f, f9, st.ink, 0, 999);
        text(String.valueOf(today.getDayOfMonth()), cx, top + z * .83f, z, f9, st.ink, 0, 999);
    }

    private void glass(float l, float t, float r, float b, float rad) {
        rad = Math.min(rad, (b - t) / 2);
        if (Build.VERSION.SDK_INT >= 31) {
            // лаунчер скругляет виджет сам; наш угол не меньше системного, чтобы грань не срезало
            float d = ctx.getResources().getDisplayMetrics().density;
            rad = Math.max(rad, Math.min(36, ctx.getResources().getDimension(android.R.dimen.system_app_widget_background_radius) / d));
        }
        RectF rc = new RectF(l, t, r, b);
        Path body = new Path();
        body.addRoundRect(rc, rad, rad, Path.Direction.CW);
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xFF000000);
        p.setShader(new LinearGradient(l + (r - l) * .25f, t, l + (r - l) * .75f, b, st.fillA, st.fillB, Shader.TileMode.CLAMP));
        c.drawPath(body, p);
        p.setShader(null);
        if (st.volume) {
            c.save();
            c.clipPath(body);
            shine(rc, rad, 16, 0, 0, 0, .20f);
            shine(rc, rad, 10, 5, 6, 6, .55f);
            shine(rc, rad, 10, -5, -6, 6, .32f);
            c.restore();
        }
        int g = st.glow;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.5f);
        p.setColor(0xFF000000);
        p.setShader(new LinearGradient(l, t, r, b, new int[] { WidgetStyle.withAlpha(g, st.rim[0]), WidgetStyle.withAlpha(g, st.rim[1]),
            WidgetStyle.withAlpha(g, st.rim[1]), WidgetStyle.withAlpha(g, st.rim[2]) }, new float[] { 0, .4f, .65f, 1 }, Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(l + .75f, t + .75f, r - .75f, b - .75f), rad - .75f, rad - .75f, p);
        p.setShader(null);
        p.setStyle(Paint.Style.FILL);
    }

    /** Блик внутри края: размытая рамка вокруг стекла, видна только её часть, попавшая внутрь. */
    private void shine(RectF rc, float rad, float blur, float dx, float dy, float grow, float a) {
        RectF hole = new RectF(rc.left - grow + dx, rc.top - grow + dy, rc.right + grow + dx, rc.bottom + grow + dy);
        Path ring = new Path();
        ring.setFillType(Path.FillType.EVEN_ODD);
        ring.addRect(rc.left - 40, rc.top - 40, rc.right + 40, rc.bottom + 40, Path.Direction.CW);
        ring.addRoundRect(hole, rad + grow, rad + grow, Path.Direction.CW);
        Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
        q.setColor(WidgetStyle.withAlpha(st.glow, a));
        q.setMaskFilter(new BlurMaskFilter(blur * .87f, BlurMaskFilter.Blur.NORMAL));
        c.drawPath(ring, q);
    }

    private void fill(float l, float t, float r, float b, float rad, int color) {
        p.setShader(null);
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        c.drawRoundRect(new RectF(l, t, r, b), rad, rad, p);
    }

    /** Круглая кнопка: 0 — плюс, 1 — назад, 2 — вперёд. */
    private void round(float cx, float cy, float d, int icon) {
        fill(cx - d / 2, cy - d / 2, cx + d / 2, cy + d / 2, d / 2, st.band);
        float k = d / 44;
        Path q = new Path();
        if (icon == 0) {
            q.moveTo(cx, cy - 6.5f * k);
            q.lineTo(cx, cy + 6.5f * k);
            q.moveTo(cx - 6.5f * k, cy);
            q.lineTo(cx + 6.5f * k, cy);
        } else {
            float s = icon == 1 ? 1 : -1;
            q.moveTo(cx + 2.6f * k * s, cy - 5.6f * k);
            q.lineTo(cx - 2.8f * k * s, cy);
            q.lineTo(cx + 2.6f * k * s, cy + 5.6f * k);
        }
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setStrokeWidth(2.7f * k);
        p.setColor(st.ink);
        c.drawPath(q, p);
        p.setStyle(Paint.Style.FILL);
    }

    private void plus(float cx, float cy, float d) {
        round(cx, cy, d, 0);
        zone(cx - 24, cy - 24, cx + 24, cy + 24, "new|" + today, "Добавить событие");
    }

    /** align: −1 слева, 0 по центру, 1 справа, 2 по центру без тени (на светлом кружке). cy — середина строки. */
    private void text(String s, float x, float cy, float size, Typeface f, int color, int align, float max) {
        tp.setTypeface(f);
        tp.setTextSize(size);
        tp.setColor(color);
        if (st.halo != 0 && align != 2) tp.setShadowLayer(st.haloR, 0, st.shadow ? 1 : 0, st.halo);
        else tp.clearShadowLayer();
        float full = tp.measureText(s);
        if (full > max && max / full >= SHRINK) {   // чуть уменьшаем, если тогда влезет целиком; иначе обрезаем многоточием
            size *= max / full * .995f;
            tp.setTextSize(size);
        }
        String v = TextUtils.ellipsize(s, tp, max, TextUtils.TruncateAt.END).toString();
        float tw = tp.measureText(v);
        c.drawText(v, align == -1 ? x : align == 1 ? x - tw : x - tw / 2, cy + size * .353f, tp);
    }

    /** Как when, но завтрашний день — тоже днём недели: «сб 10:10» короче, чем «завтра 10:10». */
    private String brief(WidgetData.Item it) {
        return ChronoUnit.DAYS.between(today, it.date) == 1 ? DOW[it.date.getDayOfWeek().getValue() % 7].toLowerCase() + (it.allDay ? "" : " " + hm(it.start)) : when(it);
    }

    private float width(String s, float size, Typeface f) {
        tp.setTypeface(f);
        tp.setTextSize(size);
        return tp.measureText(s) + 1;
    }

    private void zone(float l, float t, float r, float b, String act, String label) {
        zones.add(new Zone(new RectF(l, t, r, b), act, label));
    }

    private void event(float l, float t, float r, float b, WidgetData.Item it) {
        zone(l, t, r, b, "event|" + it.date + "|" + it.id, whenLong(it) + ": " + it.title + (it.place.isEmpty() ? "" : ", " + it.place));
    }

    private WidgetData.Item first() {
        return items.isEmpty() ? null : items.get(0);
    }

    /* ---------- слова ---------- */

    static String hm(int m) {
        m %= 1440;
        return m / 60 + ":" + (m % 60 < 10 ? "0" : "") + m % 60;
    }

    private String when(WidgetData.Item it) {
        if (it.now) return "до " + hm(it.end);
        long n = ChronoUnit.DAYS.between(today, it.date);
        String t = it.allDay ? "" : hm(it.start);
        if (n == 0) return it.allDay ? "весь день" : t;
        String d = n == 1 ? "завтра" : n < 7 ? DOW[it.date.getDayOfWeek().getValue() % 7].toLowerCase() : it.date.getDayOfMonth() + " " + MON_SHORT[it.date.getMonthValue() - 1];
        return n >= 7 || it.allDay ? d : d + " " + t;
    }

    private String whenLong(WidgetData.Item it) {
        if (it.now) return "Сейчас, до " + hm(it.end);
        long n = ChronoUnit.DAYS.between(today, it.date);
        String d = n == 0 ? (it.allDay ? "Сегодня" : "Дальше") : n == 1 ? "Завтра" : n < 7 ? DOW_LONG[it.date.getDayOfWeek().getValue() % 7]
            : it.date.getDayOfMonth() + " " + MON_GEN[it.date.getMonthValue() - 1];
        return d + (it.allDay ? ", весь день" : ", в " + hm(it.start));
    }

    static String plural(int n, String one, String few, String many) {
        int a = n % 10, b = n % 100;
        return a == 1 && b != 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
    }

    /** Что прочитает TalkBack про весь виджет. */
    String describe() {
        StringBuilder s = new StringBuilder(DOW_LONG[today.getDayOfWeek().getValue() % 7]).append(", ").append(today.getDayOfMonth()).append(" ").append(MON_GEN[today.getMonthValue() - 1]);
        for (int i = 0; i < Math.min(2, items.size()); i++) s.append(". ").append(whenLong(items.get(i))).append(": ").append(items.get(i).title);
        return s.toString();
    }
}
