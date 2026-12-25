package io.github.romainromich.calendar;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * События для виджетов. Повторы, отмены и скрытые календари считает сам календарь (native.js, «виджет»)
 * и присылает готовый список по дням, поэтому второй раз эти правила здесь не описаны.
 */
class WidgetData {

    static final String PREFS = "cal_widget";
    private static final String KEY = "data";

    static class Item {
        LocalDate date;
        String id, title, place;
        int start, end;
        boolean key, allDay, cont;
        boolean now;   // идёт прямо сейчас
    }

    private JSONObject days = new JSONObject();
    private LocalDate to;
    int weekStart = 1;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Возвращает false, если пришло то же самое: перерисовывать нечего. */
    static boolean store(Context c, String json) {
        if (json.equals(prefs(c).getString(KEY, null))) return false;
        prefs(c).edit().putString(KEY, json).commit();
        return true;
    }

    static WidgetData load(Context c) {
        return parse(prefs(c).getString(KEY, null));
    }

    static WidgetData parse(String json) {
        WidgetData d = new WidgetData();
        if (json == null) return d;
        try {
            JSONObject o = new JSONObject(json);
            d.weekStart = o.optInt("ws", 1);
            d.to = LocalDate.parse(o.getString("to"));
            d.days = o.getJSONObject("days");
        } catch (Exception e) {
            d.to = null;   // испорченные данные — как будто их ещё нет
        }
        return d;
    }

    /** Календарь ещё не открывали или открывали так давно, что список кончился. */
    boolean empty(LocalDate today) {
        return to == null || today.isAfter(to);
    }

    List<Item> on(LocalDate date) {
        List<Item> out = new ArrayList<>();
        JSONArray a = days.optJSONArray(date.toString());
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject e = a.optJSONObject(i);
            if (e == null) continue;
            Item it = new Item();
            it.date = date;
            it.id = e.optString("i");
            it.start = e.optInt("s");
            it.end = e.optInt("e");
            it.title = e.optString("t").trim();
            if (it.title.isEmpty()) it.title = "Без названия";
            it.place = e.optString("p").trim();
            it.key = e.optInt("k") == 1;
            it.allDay = e.optInt("a") == 1;
            it.cont = e.optInt("c") == 1;
            out.add(it);
        }
        return out;
    }

    /** Что идёт сейчас и что дальше: сначала сегодня по времени, потом «весь день», потом следующие дни. */
    List<Item> ahead(LocalDateTime now, int max) {
        List<Item> cur = new ArrayList<>(), next = new ArrayList<>(), whole = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        LocalDate today = now.toLocalDate();
        int m = now.getHour() * 60 + now.getMinute();
        for (Item it : on(today)) {
            if (it.allDay) {
                whole.add(it);
                seen.add(it.id);
            } else if (it.start <= m && it.end > m) {
                it.now = true;
                cur.add(it);
            } else if (it.start > m) {
                next.add(it);
            }
        }
        List<Item> out = new ArrayList<>(cur);
        out.addAll(next);
        out.addAll(whole);
        for (int i = 1; i <= 60 && out.size() < max; i++) {
            for (Item it : on(today.plusDays(i))) {
                // хвост ночного события и второй день многодневного уже показаны
                if (it.cont || (it.allDay && !seen.add(it.id))) continue;
                out.add(it);
            }
        }
        return out.size() > max ? new ArrayList<>(out.subList(0, max)) : out;
    }

    /** Сколько ещё сегодня: не закончившиеся по времени и «весь день». */
    int leftToday(LocalDateTime now) {
        int m = now.getHour() * 60 + now.getMinute(), n = 0;
        for (Item it : on(now.toLocalDate())) if (it.allDay || it.end > m) n++;
        return n;
    }

    /** 0 — пусто, 1 — есть события, 2 — есть срок или экзамен. */
    int mark(LocalDate d) {
        int r = 0;
        for (Item it : on(d)) {
            if (it.key) return 2;
            r = 1;
        }
        return r;
    }

    /** Насколько занят день: 0…1, полный день — восемь часов. */
    float load(LocalDate d) {
        int sum = 0;
        for (Item it : on(d)) sum += it.allDay ? 60 : Math.max(0, Math.min(it.end, 1440) - it.start);
        return Math.min(1f, sum / 480f);
    }

    /** Когда картинка изменится сама: начало или конец ближайшего события либо полночь. */
    long nextChange(LocalDateTime now) {
        int m = now.getHour() * 60 + now.getMinute(), best = 1440;
        for (Item it : on(now.toLocalDate())) {
            if (it.allDay) continue;
            if (it.start > m) best = Math.min(best, it.start);
            if (it.end > m) best = Math.min(best, it.end);
        }
        LocalDateTime t = now.toLocalDate().atStartOfDay().plusMinutes(best);
        return t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
}
