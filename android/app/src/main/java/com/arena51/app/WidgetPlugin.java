package com.arena51.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Reçoit les textes du widget depuis l'app web et redessine les widgets posés sur l'écran d'accueil. */
@CapacitorPlugin(name = "HomeWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        ctx.getSharedPreferences(HomeWidget.PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("kicker", call.getString("kicker", ""))
            .putString("title", call.getString("title", ""))
            .putString("line", call.getString("line", ""))
            .putInt("progress", call.getInt("progress", -1))
            .apply();
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, HomeWidget.class));
        Intent intent = new Intent(ctx, HomeWidget.class);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        ctx.sendBroadcast(intent);
        call.resolve();
    }
}
