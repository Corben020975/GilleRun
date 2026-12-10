package com.arena51.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

/** Widget d'écran d'accueil : un sur-titre, une valeur, une ligne et une barre de progression. */
public class HomeWidget extends AppWidgetProvider {
    static final String PREFS = "home_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Intent open = new Intent(context, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(
            context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.home_widget);
            v.setTextViewText(R.id.widget_kicker, p.getString("kicker", "Arena 51"));
            v.setTextViewText(R.id.widget_title, p.getString("title", "Arena 51"));
            v.setTextViewText(R.id.widget_line, p.getString("line", "Ouvre l’app pour commencer"));
            int progress = p.getInt("progress", -1);
            if (progress >= 0) {
                v.setViewVisibility(R.id.widget_progress, View.VISIBLE);
                v.setProgressBar(R.id.widget_progress, 100, Math.min(100, progress), false);
            } else {
                v.setViewVisibility(R.id.widget_progress, View.GONE);
            }
            v.setOnClickPendingIntent(R.id.widget_root, pending);
            manager.updateAppWidget(id, v);
        }
    }
}
