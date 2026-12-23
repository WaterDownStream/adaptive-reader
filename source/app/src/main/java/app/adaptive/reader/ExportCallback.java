package app.adaptive.reader;

import android.util.Base64;
import android.webkit.ValueCallback;
import android.widget.Toast;

final class ExportCallback implements ValueCallback<String> {
    private final MainActivity host;
    private final String kind;

    ExportCallback(MainActivity host, String kind) {
        this.host = host;
        this.kind = kind;
    }

    @Override public void onReceiveValue(String value) {
        try {
            if (value == null || value.equals("null")) throw new IllegalStateException("Nothing is available to export");
            String encoded = value;
            if (encoded.length() >= 2 && encoded.charAt(0) == '"') {
                encoded = encoded.substring(1, encoded.length() - 1);
            }
            host.beginExport(kind, Base64.decode(encoded, Base64.DEFAULT));
        } catch (Throwable error) {
            Toast.makeText(host, "Export failed: " + error.getMessage(), Toast.LENGTH_LONG).show();
        }
    }
}
