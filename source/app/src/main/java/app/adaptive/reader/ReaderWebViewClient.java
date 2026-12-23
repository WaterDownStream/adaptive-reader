package app.adaptive.reader;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

final class ReaderWebViewClient extends WebViewClient {
    private final MainActivity host;

    ReaderWebViewClient(MainActivity host) { this.host = host; }

    @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
        if (url != null && url.startsWith("adaptive:")) {
            host.handleNativeAction(url);
            return true;
        }
        return url != null && !url.startsWith("file:///android_asset/");
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri = request == null ? null : request.getUrl();
        return shouldOverrideUrlLoading(view, uri == null ? null : uri.toString());
    }
}
