package io.github.romainromich.calendar;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Значок на рабочем столе в цвет темы приложения.
 * В манифесте десять обычных activity-alias (.IconMintDark … .IconRoseLight) и новогодние (.IconNy…), включён ровно один.
 * JS (boot.js → native.js) сообщает нужный вариант; переключаем, когда приложение уходит в фон:
 * на части лаунчеров смена ярлыка закрывает задачу или убирает значок с рабочего стола.
 * Заодно на Android 13+ выбираем системную заставку того же цвета — она действует со следующего запуска.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    static final String[] NAMES = {
        "MintDark", "MintLight", "AmberDark", "AmberLight", "IndigoDark",
        "IndigoLight", "LimeDark", "LimeLight", "RoseDark", "RoseLight",
        // новогодние (ny.js): по теме, «Огонёк» — для обычных тем зимой
        "NyFir", "NyVelvet", "NyFrost", "NyBerry", "NyAurora", "NySnow", "NyCabin", "NyCity", "NyLinen", "NyPearl", "NySpring",
        "NyLampMint", "NyLampAmber", "NyLampIndigo", "NyLampLime", "NyLampRose"
    };
    static final String DEFAULT = "MintDark";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("app_icon", Context.MODE_PRIVATE);
    }

    private static boolean known(String n) {
        for (String x : NAMES) if (x.equals(n)) return true;
        return false;
    }

    private ComponentName component(String n) {
        return new ComponentName(getContext().getPackageName(), MainActivity.class.getPackage().getName() + ".Icon" + n);
    }

    private boolean isOn(PackageManager pm, String n) {
        int s = pm.getComponentEnabledSetting(component(n));
        return s == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            || (s == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && DEFAULT.equals(n));
    }

    private String current() {
        PackageManager pm = getContext().getPackageManager();
        for (String n : NAMES) if (isOn(pm, n)) return n;
        return DEFAULT;
    }

    @PluginMethod
    public void set(PluginCall call) {
        String name = call.getString("name");
        if (name == null || !known(name)) {
            call.reject("Неизвестный значок: " + name);
            return;
        }
        prefs().edit().putString("want", name).apply();
        if (Build.VERSION.SDK_INT >= 33 && getActivity() != null) {
            int id = getContext().getResources().getIdentifier("Splash" + name, "style", getContext().getPackageName());
            if (id != 0) {
                try {
                    getActivity().getSplashScreen().setSplashScreenTheme(id);
                } catch (Exception e) {
                    // заставка останется прежней — не страшно
                }
            }
        }
        JSObject r = new JSObject();
        r.put("current", current());
        r.put("want", name);
        call.resolve(r);
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        apply();
    }

    private void apply() {
        String want = prefs().getString("want", null);
        if (want == null || !known(want)) return;
        PackageManager pm = getContext().getPackageManager();
        try {
            // сначала включаем нужный, потом гасим остальные — чтобы значок не пропадал совсем
            if (!isOn(pm, want)) {
                pm.setComponentEnabledSetting(component(want), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            }
            for (String n : NAMES) {
                if (!n.equals(want) && isOn(pm, n)) {
                    pm.setComponentEnabledSetting(component(n), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                }
            }
        } catch (Exception e) {
            // лаунчер не дал переключить — останется прежний значок
        }
    }
}
