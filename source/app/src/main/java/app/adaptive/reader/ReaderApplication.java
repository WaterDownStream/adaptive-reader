package app.adaptive.reader;
import android.app.Application;
import app.adaptive.reader.monetization.MonetizationManager;
public final class ReaderApplication extends Application {
    private MonetizationManager manager;
    public synchronized MonetizationManager monetization() {
        if (manager == null) manager = new MonetizationManager(this);
        return manager;
    }
}
