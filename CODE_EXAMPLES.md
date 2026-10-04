# Representative source excerpts

These excerpts are copied from the supplied source snapshot. Full files, dependencies and tests are in the source ZIP.

## app/src/main/java/app/adaptive/reader/MainActivity.java

```java
package app.adaptive.reader;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.view.Window;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android lifecycle, Storage Access Framework and print shell.
 * Parsing and adaptive layout live in the bundled offline document surface.
 */
public final class MainActivity extends Activity implements app.adaptive.reader.monetization.MonetizationManager.Host {
    static final int REQUEST_OPEN = 100;
    static final int REQUEST_SAVE = 101;
    static final int MAX_IMPORT_BYTES = 80 * 1024 * 1024;

    private WebView reader;
    private boolean readerFullscreen;
    private volatile File pendingExport;
    private FilesBridge filesBridge;
    private volatile int importGeneration=0;
    private String pickerMode="document";
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private volatile boolean destroyed;
    private app.adaptive.reader.monetization.MonetizationManager monetization;
    private android.widget.FrameLayout readerRoot;
    private android.view.View supportBanner;
    private boolean pageReady;
    private Intent pendingIncoming;
    private Uri queuedPickerUri;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if(state==null||!state.getBoolean("incomingConsumed",false))pendingIncoming=getIntent();
        if(state!=null&&state.getString("queuedPickerUri")!=null)queuedPickerUri=Uri.parse(state.getString("queuedPickerUri"));
        if(state!=null){String path=state.getString("exportFile");if(path!=null&&path.matches("export-[a-f0-9-]+"))pendingExport=new File(getFilesDir(),path);pickerMode=state.getString("pickerMode","document");}
        File[] savedFiles=getFilesDir().listFiles();
        if(savedFiles!=null)for(File f:savedFiles)if(f.getName().startsWith("export-")&&!f.equals(pendingExport))f.delete();
        File[] cachedFiles=getCacheDir().listFiles();
        if(cachedFiles!=null)for(File f:cachedFiles)if(f.getName().matches("[a-f0-9-]{36}"))f.delete();
        try {
            Window window = getWindow();
            window.setStatusBarColor(0xFF0D0F14);
            window.setNavigationBarColor(0xFF0D0F14);

            reader = new WebView(this);
            reader.setBackgroundColor(0xFF0D0F14);
            WebSettings settings = reader.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setSafeBrowsingEnabled(true);
            WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
            android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(reader,false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setTextZoom(Math.round(getResources().getConfiguration().fontScale*100));
            settings.setDefaultTextEncodingName("UTF-8");
            reader.setWebChromeClient(new ReaderChromeClient(this));
            final android.widget.FrameLayout root=new android.widget.FrameLayout(this);
            root.setBackgroundColor(0xFF0D0F14);root.addView(reader);
            root.setOnApplyWindowInsetsListener(new android.view.View.OnApplyWindowInsetsListener(){
                public android.view.WindowInsets onApplyWindowInsets(android.view.View v,android.view.WindowInsets insets){
                    if(android.os.Build.VERSION.SDK_INT>=30){android.graphics.Insets i=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());v.setPadding(i.left,i.top,i.right,i.bottom);}
                    else v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
                    return insets.consumeSystemWindowInsets();
                }
            });
            setContentView(root);readerRoot=root;
            try{monetization=((ReaderApplication)getApplication()).monetization();monetization.attach(this);}catch(RuntimeException|LinkageError ignored){monetization=null;}
            if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,new android.window.OnBackInvokedCallback(){public void onBackInvoked(){handleReaderBack();}});
            if(!getPreferences(0).getBoolean("originMigrated",false)){
                settings.setAllowFileAccess(true);
                reader.setWebViewClient(new ReaderWebViewClient(this));
                reader.addJavascriptInterface(new MigrationBridge(),"Migration");
                reader.loadUrl("file:///android_asset/migration.html");
            }else openLocalReader();
```

## app/src/main/java/app/adaptive/reader/FilesBridge.java

```java
package app.adaptive.reader;

import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.util.UUID;

/** Trusted local page only. Bounded chunks avoid a whole-library JNI/base64 allocation. */
public final class FilesBridge {
    private final MainActivity host;
    private File file;
    private OutputStream output;
    private String token,name,mime;
    private long expected,written;
    private int sequence;
    FilesBridge(MainActivity host){this.host=host;}
    @JavascriptInterface public synchronized String begin(String name,String mime,long size) throws IOException {
        if(host.hasPendingExport())throw new IOException("Finish the current save dialog first");
        abort();
        if(size<0||size>256L*1024*1024)throw new IOException("Export exceeds the 256 MB limit");
        if(name==null||name.length()>200||name.contains("/")||name.contains("\\"))throw new IOException("Invalid export name");
        if(!("text/html".equals(mime)||"text/plain".equals(mime)||"text/csv".equals(mime)||"application/json".equals(mime)||"application/octet-stream".equals(mime)))throw new IOException("Unsupported export type");
        this.name=name;this.mime=mime;expected=size;written=0;sequence=0;
        token=UUID.randomUUID().toString();file=new File(host.getFilesDir(),"export-"+token);
        output=new FileOutputStream(file);return token;
    }
    @JavascriptInterface public synchronized void chunk(String key,int index,String base64) throws IOException {
        if(output==null||!token.equals(key)||index!=sequence||base64.length()>65536)throw new IOException("Export chunk out of order");
        byte[] bytes=Base64.decode(base64,Base64.NO_WRAP);
        if(written+bytes.length>expected)throw new IOException("Export size changed");
        output.write(bytes);written+=bytes.length;sequence++;
    }
    @JavascriptInterface public synchronized void finish(String key) throws IOException {
        if(output==null||!token.equals(key)||written!=expected)throw new IOException("Export was incomplete");
        output.close();output=null;
        final File ready=file;final String title=name,type=mime;file=null;token=null;
        host.runOnUiThread(new Runnable(){public void run(){host.chooseExport(ready,title,type);}});
    }
    @JavascriptInterface public synchronized void cancel(String key){if(token!=null&&token.equals(key))abort();}
    @JavascriptInterface public void setAppearance(final String theme){host.runOnUiThread(()->host.setReaderAppearance(theme));}
    @JavascriptInterface public void setFullscreen(final boolean enabled){host.runOnUiThread(new Runnable(){public void run(){host.setReaderFullscreen(enabled);}});}
    @JavascriptInterface public void ready(){host.runOnUiThread(new Runnable(){public void run(){host.readerReady();}});}
    @JavascriptInterface public String deviceInfo(){android.content.pm.PackageInfo info=android.webkit.WebView.getCurrentWebViewPackage();return "Adaptive Reader "+BuildConfig.VERSION_NAME+" ("+BuildConfig.VERSION_CODE+")\nAndroid "+android.os.Build.VERSION.RELEASE+" / API "+android.os.Build.VERSION.SDK_INT+"\n"+android.os.Build.MANUFACTURER+" "+android.os.Build.MODEL+"\nWebView "+(info==null?"unknown":info.packageName+" "+info.versionName);}
    @JavascriptInterface public void copyText(final String text) throws IOException {
        if(text==null||text.length()>1000000)throw new IOException("Text exceeds the clipboard limit");
        host.runOnUiThread(new Runnable(){public void run(){android.content.ClipboardManager clipboard=(android.content.ClipboardManager)host.getSystemService(android.content.Context.CLIPBOARD_SERVICE);clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Adaptive Reader",text));}});
    }
    synchronized void abort(){try{if(output!=null)output.close();}catch(IOException ignored){}output=null;if(file!=null)file.delete();file=null;token=null;}
}
```
