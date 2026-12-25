package io.github.romainromich.calendar;

import android.content.Intent;
import android.content.res.Configuration;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Связь календаря с виджетами рабочего стола.
 * update({json}) — готовый список событий по дням; событие «open» — на виджете нажали день, событие или плюс.
 */
@CapacitorPlugin(name = "CalWidget")
public class CalWidgetPlugin extends Plugin {

    @Override
    public void load() {
        opened(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        opened(intent);
    }

    private void opened(Intent i) {
        String a = i == null ? null : i.getAction();
        if (a == null || !a.startsWith(CalWidget.ACT)) return;
        // открыли из списка недавних — это уже не нажатие на виджет
        if ((i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        i.setAction(Intent.ACTION_MAIN);
        JSObject d = new JSObject();
        d.put("act", a.substring(CalWidget.ACT.length()));
        notifyListeners("open", d, true);   // при холодном запуске событие дождётся, пока страница загрузится
    }

    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("Нет данных");
            return;
        }
        if (WidgetData.store(getContext(), json)) CalWidget.refreshAll(getContext());
        call.resolve();
    }

    /** Приложение открыли или закрыли: заодно подхватываем новые обои. */
    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        redraw();
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration cfg) {
        super.handleOnConfigurationChanged(cfg);
        redraw();
    }

    private void redraw() {
        final android.content.Context app = getContext().getApplicationContext();
        new Thread(() -> {
            if (CalWidget.any(app)) CalWidget.refreshAll(app);
        }).start();
    }
}
