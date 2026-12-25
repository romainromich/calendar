package io.github.romainromich.calendar;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Перерисовка по часам: граница события, полночь, перевод времени или часового пояса. */
public class WidgetTick extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent i) {
        final PendingResult done = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                CalWidget.refreshAll(app);
            } finally {
                if (done != null) done.finish();
            }
        }).start();
    }
}
