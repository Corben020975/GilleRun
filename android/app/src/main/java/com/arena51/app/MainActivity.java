package com.arena51.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin local : mise à jour du widget d'écran d'accueil
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
