package io.github.romainromich.calendar;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppSettingsPlugin.class);   // свой мини-плагин: открыть настройки приложения
        registerPlugin(AppIconPlugin.class);       // свой мини-плагин: значок на рабочем столе в цвет темы
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
