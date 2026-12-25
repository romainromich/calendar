package io.github.romainromich.calendar;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import androidx.activity.EdgeToEdge;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.time.LocalDateTime;

/** Вид одного виджета: стекло, палитра телефона или сплошной фон. Образец лежит на настоящих обоях. */
public class WidgetSettingsActivity extends AppCompatActivity {

    private static final String[] LOOKS = { WidgetStyle.PALETTE, WidgetStyle.GLASS, WidgetStyle.SOLID };
    private static final String[] TEXTS = { WidgetStyle.AUTO, WidgetStyle.LIGHT, WidgetStyle.DARK };

    private int id, kind;
    private String look, text;
    private int clear;
    private ImageView sample;
    private View textBox, clearBox;
    private WidgetData data;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        setResult(Activity.RESULT_CANCELED);
        id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        kind = kindOf(this, id);
        if (kind < 0) {
            finish();
            return;
        }
        look = state != null ? state.getString("look") : WidgetStyle.look(this, id);
        text = state != null ? state.getString("text") : WidgetStyle.text(this, id);
        clear = state != null ? state.getInt("clear") : WidgetStyle.clear(this, id);
        WidgetHint.hide(this);
        data = WidgetData.load(this);
        setContentView(ui());
        sync();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("look", look);
        out.putString("text", text);
        out.putInt("clear", clear);
    }

    static int kindOf(Context c, int id) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int k = 0; k < CalWidget.ALL.length; k++) {
            for (int x : m.getAppWidgetIds(new ComponentName(c, CalWidget.ALL[k]))) if (x == id) return k;
        }
        return -1;
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private View ui() {
        boolean night = WidgetStyle.isNight(this);
        int ink = night ? 0xFFF0F2F5 : 0xFF14171C, soft = night ? 0xFFB4BAC4 : 0xFF555C66;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        sample = new ImageView(this);
        sample.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        sample.setPadding(dp(16), dp(16), dp(16), dp(16));
        sample.setContentDescription("Образец виджета");
        root.addView(sample, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(20), dp(20), dp(16));
        box.addView(label("Вид виджета", 20, ink, true));
        String[] names = { "Цвета телефона", "Стекло", "Без прозрачности" };
        box.addView(group(names, index(LOOKS, look), ink, i -> {
            look = LOOKS[i];
            sync();
        }, WidgetStyle.hasPalette() ? -1 : 0));

        LinearLayout tb = new LinearLayout(this);
        tb.setOrientation(LinearLayout.VERTICAL);
        tb.addView(label("Цвет текста", 15, soft, true));
        tb.addView(group(new String[] { "По обоям", "Светлый", "Тёмный" }, index(TEXTS, text), ink, i -> {
            text = TEXTS[i];
            sync();
        }, -1));
        box.addView(textBox = tb);

        LinearLayout cb = new LinearLayout(this);
        cb.setOrientation(LinearLayout.VERTICAL);
        cb.addView(label("Прозрачность", 15, soft, true));
        SeekBar bar = new SeekBar(this);
        bar.setMax(100);
        bar.setProgress(clear);
        bar.setContentDescription("Прозрачность");
        bar.setMinimumHeight(dp(48));
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar s, int v, boolean user) {
                clear = v;
                sync();
            }

            @Override
            public void onStartTrackingTouch(SeekBar s) {}

            @Override
            public void onStopTrackingTouch(SeekBar s) {}
        });
        cb.addView(bar);
        box.addView(clearBox = cb);

        Button ok = new Button(this);
        ok.setText("Готово");
        ok.setAllCaps(false);
        ok.setTextSize(17);
        ok.setTypeface(getResources().getFont(R.font.nunito_800));
        ok.setTextColor(night ? 0xFF14171C : 0xFFFFFFFF);
        GradientDrawable pill = new GradientDrawable();
        pill.setCornerRadius(dp(26));
        pill.setColor(night ? 0xFFF0F2F5 : 0xFF14171C);
        ok.setBackground(pill);
        ok.setStateListAnimator(null);
        ok.setOnClickListener(v -> done());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        lp.topMargin = dp(12);
        box.addView(ok, lp);

        ScrollView sheet = new ScrollView(this);
        GradientDrawable bg = new GradientDrawable();
        float r = dp(28);
        bg.setCornerRadii(new float[] { r, r, r, r, 0, 0, 0, 0 });
        bg.setColor(night ? 0xFF16191F : 0xFFFFFFFF);
        sheet.setBackground(bg);
        sheet.addView(box);
        root.addView(sheet, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, in) -> {
            Insets s = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(s.left, s.top, s.right, 0);
            box.setPadding(dp(20), dp(20), dp(20), dp(16) + s.bottom);
            return in;
        });
        return root;
    }

    private interface Pick {
        void on(int i);
    }

    private TextView label(String s, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setTypeface(bold ? getResources().getFont(R.font.nunito_800) : Typeface.DEFAULT);
        t.setPadding(0, dp(4), 0, dp(2));
        return t;
    }

    private RadioGroup group(String[] names, int sel, int ink, Pick pick, int skip) {
        RadioGroup g = new RadioGroup(this);
        g.setPadding(0, 0, 0, dp(8));
        for (int i = 0; i < names.length; i++) {
            if (i == skip) continue;
            RadioButton b = new RadioButton(this);
            b.setId(View.generateViewId());
            b.setText(names[i]);
            b.setTextSize(16);
            b.setTextColor(ink);
            b.setTypeface(getResources().getFont(R.font.nunito_700));
            b.setMinimumHeight(dp(44));
            b.setGravity(Gravity.CENTER_VERTICAL);
            final int n = i;
            g.addView(b, new RadioGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            if (i == sel) g.check(b.getId());
            b.setOnClickListener(v -> pick.on(n));
        }
        return g;
    }

    private static int index(String[] a, String v) {
        for (int i = 0; i < a.length; i++) if (a[i].equals(v)) return i;
        return 0;
    }

    private void sync() {
        textBox.setVisibility(WidgetStyle.GLASS.equals(look) ? View.VISIBLE : View.GONE);
        clearBox.setVisibility(WidgetStyle.SOLID.equals(look) ? View.GONE : View.VISIBLE);
        Bitmap[] b = new Bitmap[1];
        WidgetStyle st = WidgetStyle.make(this, look, text, clear, WidgetStyle.isNight(this));
        int[] size = CalWidget.size(AppWidgetManager.getInstance(this), id, kind, true);
        CalWidget.paint(this, b, kind, data, st, size, getResources().getDisplayMetrics().density, LocalDateTime.now(), 0);
        sample.setImageBitmap(b[0]);
    }

    private void done() {
        WidgetStyle.save(this, id, look, text, clear);
        final Context app = getApplicationContext();
        new Thread(() -> CalWidget.refreshAll(app)).start();
        setResult(Activity.RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        finish();
    }
}
