package app.adaptive.reader.monetization;
import android.webkit.JavascriptInterface;
/** Exposed only to the app's private intercepted HTTPS origin, never ad content. */
public final class MonetizationBridge {
    private final MonetizationManager manager;
    public MonetizationBridge(MonetizationManager manager){this.manager=manager;}
    @JavascriptInterface public void context(boolean safe){manager.main.post(()->manager.setSupportContext(safe));}
    @JavascriptInterface public void placement(String surface){manager.main.post(()->manager.setPlacement(surface));}
    @JavascriptInterface public void automaticConsent(){manager.main.post(manager::automaticConsent);}
    @JavascriptInterface public void action(String action){manager.main.post(()->manager.action(action));}
    @JavascriptInterface public void status(){manager.main.post(()->manager.changed());}
}
