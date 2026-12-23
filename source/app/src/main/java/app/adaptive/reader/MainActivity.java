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
        } catch (Throwable error) {
            TextView failure = new TextView(this);
            failure.setText("Adaptive Reader could not start.\n\n" + error.getClass().getSimpleName());
            failure.setTextSize(18);
            failure.setTextColor(0xFFF3F4F7);
            failure.setBackgroundColor(0xFF0D0F14);
            failure.setPadding(48, 96, 48, 48);
            setContentView(failure);
        }
    }

    void handleNativeAction(String url) {
        if ("adaptive:open".equals(url)) {
            openDocumentPicker("document");
        } else if ("adaptive:open:backup".equals(url)) {
            openDocumentPicker("backup");
        } else if ("adaptive:open:language".equals(url)) {
            openDocumentPicker("language");
        } else if ("adaptive:cancel-import".equals(url)) {
            importGeneration++;
        } else if ("adaptive:migration-complete".equals(url)) {
            reader.getSettings().setAllowFileAccess(true);
            reader.setWebViewClient(new ReaderWebViewClient(this));
            reader.addJavascriptInterface(new MigrationBridge(),"Migration");
            reader.loadUrl("file:///android_asset/migration-cleanup.html");
        } else if (url.startsWith("adaptive:import-complete:")) {
            String id=url.substring("adaptive:import-complete:".length());
            if(id.matches("[a-f0-9-]+"))new File(getCacheDir(),id).delete();
        } else if ("adaptive:exit".equals(url)) {
            finish();
        } else if ("adaptive:print".equals(url)) {
            printAdaptiveDocument();
        } else if (url.startsWith("adaptive:export:")) {
            String kind = url.substring("adaptive:export:".length());
            String safeKind = kind.matches("html|text|csv|json") ? kind : "html";
            reader.evaluateJavascript("window.NativeExport." + safeKind + "()",
                    new ExportCallback(this, safeKind));
        }
    }

    private void openDocumentPicker(String mode) {
        pickerMode=mode;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        if("document".equals(mode))intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                "text/plain", "text/markdown", "application/pdf", "image/png", "image/jpeg", "image/webp",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        });
        try{startActivityForResult(intent, REQUEST_OPEN);}catch(RuntimeException error){notifyResult("Could not open the file picker: "+readableError(error));}
    }

    private void openLocalReader(){
        if(monetization!=null)reader.addJavascriptInterface(new app.adaptive.reader.monetization.MonetizationBridge(monetization),"AndroidMonetization");
        pageReady=false;
        reader.removeJavascriptInterface("Migration");
        if(filesBridge==null)filesBridge=new FilesBridge(this);
        reader.addJavascriptInterface(filesBridge,"AndroidFiles");
        reader.getSettings().setAllowFileAccess(false);
        reader.setWebViewClient(new LocalAssetsClient(this));
        reader.loadUrl(LocalAssetsClient.ORIGIN+"/assets/index.html");
    }
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);pendingIncoming=intent;deliverIncoming();}
    void readerReady(){pageReady=true;if(monetization!=null)monetization.readerReady();if(queuedPickerUri!=null){Uri uri=queuedPickerUri;queuedPickerUri=null;importInBackground(uri);}else deliverIncoming();}
    private void deliverIncoming(){
        if(!pageReady||reader==null||destroyed||pendingIncoming==null)return;
        final Intent incoming=pendingIncoming;pendingIncoming=null;
        try{
            String action=incoming.getAction();Uri uri=null;
            if(Intent.ACTION_VIEW.equals(action))uri=incoming.getData();
            else if(Intent.ACTION_SEND.equals(action)){
                android.os.Parcelable item=incoming.getParcelableExtra(Intent.EXTRA_STREAM);
                if(item instanceof Uri)uri=(Uri)item;
                if(uri==null&&incoming.getClipData()!=null&&incoming.getClipData().getItemCount()>0)uri=incoming.getClipData().getItemAt(0).getUri();
                if(uri==null){CharSequence text=incoming.getCharSequenceExtra(Intent.EXTRA_TEXT);if(text!=null){
                    if(text.length()>1000000)throw new IOException("Shared text exceeds one million characters. Open it as a file instead.");
                    reader.evaluateJavascript("window.NativeImport.sharedText("+JSONObject.quote(text.toString())+")",null);return;
                }}
            }else return;
            if(uri==null||!"content".equals(uri.getScheme()))throw new IOException("Share a local document or text from the sending app.");
            pickerMode="document";importInBackground(uri);
        }catch(Exception error){notifyResult("Could not open shared content: "+readableError(error));}
    }
    public final class MigrationBridge {
        @android.webkit.JavascriptInterface public void save(String json) throws Exception {
            try(FileOutputStream out=new FileOutputStream(new File(getFilesDir(),"migration.json"))){out.write(json.getBytes(java.nio.charset.StandardCharsets.UTF_8));}
        }
        @android.webkit.JavascriptInterface public void cleanupDone(){runOnUiThread(new Runnable(){public void run(){
            getPreferences(0).edit().putBoolean("originMigrated",true).apply();new File(getFilesDir(),"migration.json").delete();if(!destroyed)openLocalReader();
        }});}
        @android.webkit.JavascriptInterface public void done(){runOnUiThread(new Runnable(){public void run(){if(!destroyed)openLocalReader();}});}
    }

    private void importInBackground(final Uri uri){
        final int request=++importGeneration;final String mode=pickerMode;
        reader.evaluateJavascript("window.NativeImport.loading("+request+")",null);
        ioExecutor.execute(new Runnable(){public void run(){
            File cached=null;
            try {
                final String id=java.util.UUID.randomUUID().toString();cached=new File(getCacheDir(),id);
                try(InputStream input=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(cached)){
                    if(input==null)throw new IOException("The selected file is unavailable");
                    byte[] buffer=new byte[32768];int count,total=0;
                    while((count=input.read(buffer))!=-1){if(destroyed||request!=importGeneration||Thread.currentThread().isInterrupted())throw new IOException("Import cancelled");total+=count;if(total>(mode.equals("backup")?256*1024*1024:MAX_IMPORT_BYTES))throw new IOException("File exceeds the "+(mode.equals("backup")?256:80)+" MB import limit");out.write(buffer,0,count);}
                    if(total==0)throw new IOException("The selected file is empty");
                }
                final String name=displayName(uri),mime=getContentResolver().getType(uri);
                final String local=LocalAssetsClient.ORIGIN+"/imports/"+id;
                runOnUiThread(new Runnable(){public void run(){if(!destroyed&&request==importGeneration)reader.evaluateJavascript("window.NativeImport.fromUrl("+JSONObject.quote(name)+","+JSONObject.quote(mime==null?"application/octet-stream":mime)+","+JSONObject.quote(local)+","+request+","+JSONObject.quote(mode)+")",null);else new File(getCacheDir(),id).delete();}});
            }catch(final Throwable error){if(cached!=null)cached.delete();runOnUiThread(new Runnable(){public void run(){if(!destroyed&&request==importGeneration)reader.evaluateJavascript("window.NativeImport.failure("+JSONObject.quote(readableError(error))+","+request+")",null);}});}
        }});
    }

    boolean hasPendingExport(){return pendingExport!=null;}
    void chooseExport(File file,String name,String mime){
        if(destroyed||pendingExport!=null){file.delete();return;}
        pendingExport=file;
        Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime);intent.putExtra(Intent.EXTRA_TITLE,name);
        try{startActivityForResult(intent,REQUEST_SAVE);}catch(RuntimeException e){file.delete();pendingExport=null;notifyResult("Could not open the save dialog: "+readableError(e));}
    }
    // Kept for earlier asset compatibility. New exports use FilesBridge chunks.
    void beginExport(final String kind,final byte[] bytes){
        ioExecutor.execute(new Runnable(){public void run(){try{
            final File file=new File(getFilesDir(),"export-"+java.util.UUID.randomUUID().toString());
            try(OutputStream out=new FileOutputStream(file)){out.write(bytes);}
            runOnUiThread(new Runnable(){public void run(){chooseExport(file,"adaptive-reader-export."+(kind.equals("text")?"txt":kind),kind.equals("html")?"text/html":kind.equals("json")?"application/json":kind.equals("csv")?"text/csv":"text/plain");}});
        }catch(IOException e){notifyResult("Export failed: "+readableError(e));}}});
    }
    @Override protected void onSaveInstanceState(Bundle state){super.onSaveInstanceState(state);if(pendingExport!=null)state.putString("exportFile",pendingExport.getName());state.putString("pickerMode",pickerMode);state.putBoolean("incomingConsumed",pendingIncoming==null);if(queuedPickerUri!=null)state.putString("queuedPickerUri",queuedPickerUri.toString());}

    private void printAdaptiveDocument() {
        if (reader == null) return;
        PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
        PrintDocumentAdapter adapter = reader.createPrintDocumentAdapter("Adaptive Reader");
        manager.print("Adaptive Reader", adapter, new PrintAttributes.Builder().build());
    }

    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(resultCode!=RESULT_OK||data==null||data.getData()==null){if(requestCode==REQUEST_SAVE&&pendingExport!=null){pendingExport.delete();pendingExport=null;}return;}
        final Uri uri=data.getData();
        if(requestCode==REQUEST_OPEN){if(pageReady)importInBackground(uri);else queuedPickerUri=uri;return;}
        if(requestCode==REQUEST_SAVE&&pendingExport!=null){
            final File file=pendingExport;pendingExport=null;
            ioExecutor.execute(new Runnable(){public void run(){
                try(InputStream input=new java.io.FileInputStream(file);OutputStream output=getContentResolver().openOutputStream(uri,"wt")){
                    if(output==null)throw new IOException("The export destination is unavailable");
                    byte[] buffer=new byte[32768];int count;while((count=input.read(buffer))!=-1)output.write(buffer,0,count);output.flush();notifyResult("Export saved");
                }catch(Throwable error){notifyResult("Export failed: "+readableError(error));}finally{file.delete();}
            }});
        }
    }
    private void notifyResult(final String message){runOnUiThread(new Runnable(){public void run(){if(!destroyed)Toast.makeText(MainActivity.this,message,Toast.LENGTH_LONG).show();}});}

    private String readableError(Throwable error) {
        String message = error == null ? null : error.getMessage();
        if (message == null || message.trim().isEmpty()) message = error == null ? "Unknown error" : error.getClass().getSimpleName();
        return message;
    }

    private String displayName(Uri uri) {
        String name = null;
        try (android.database.Cursor cursor = getContentResolver().query(
                uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
        } catch (Throwable ignored) { }
        if (name == null || name.trim().isEmpty()) name = uri.getLastPathSegment();
        return name == null ? "document" : name.toLowerCase(Locale.ROOT).endsWith(".bin") ? "document" : name;
    }

    void setReaderAppearance(String theme){
        boolean light="light".equals(theme)||"sepia".equals(theme);
        int color="sepia".equals(theme)?0xFFF2E7D3:light?0xFFF6F4EF:0xFF0D0F14;
        if(readerRoot!=null)readerRoot.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);getWindow().setNavigationBarColor(color);
        if(android.os.Build.VERSION.SDK_INT>=30){
            android.view.WindowInsetsController c=getWindow().getInsetsController();
            int mask=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if(c!=null)c.setSystemBarsAppearance(light?mask:0,mask);
        }else{
            android.view.View decor=getWindow().getDecorView();
            int mask=android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility((decor.getSystemUiVisibility()&~mask)|(light?mask:0));
        }
    }
    void setReaderFullscreen(boolean enabled){
        readerFullscreen=enabled;
        if(enabled)getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if(android.os.Build.VERSION.SDK_INT>=30){
            android.view.WindowInsetsController controller=getWindow().getInsetsController();
            if(controller!=null){controller.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);if(enabled)controller.hide(android.view.WindowInsets.Type.systemBars());else controller.show(android.view.WindowInsets.Type.systemBars());}
        }else{
            int flags=enabled?android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|android.view.View.SYSTEM_UI_FLAG_FULLSCREEN|android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE:android.view.View.SYSTEM_UI_FLAG_VISIBLE;
            getWindow().getDecorView().setSystemUiVisibility(flags|(getWindow().getDecorView().getSystemUiVisibility() & (android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)));
        }
        getWindow().getDecorView().requestApplyInsets();
    }
    @Override public void onWindowFocusChanged(boolean hasFocus){super.onWindowFocusChanged(hasFocus);if(hasFocus&&readerFullscreen)setReaderFullscreen(true);}

    void readerFailed(WebView failed){
        if(failed!=reader)return;
        if(monetization!=null){monetization.setSupportContext(false);monetization.setPlacement("");}
        pageReady=false;importGeneration++;if(filesBridge!=null)filesBridge.abort();setReaderFullscreen(false);
        android.view.ViewParent parent=failed.getParent();if(parent instanceof android.view.ViewGroup)((android.view.ViewGroup)parent).removeView(failed);
        failed.destroy();reader=null;
        android.widget.LinearLayout panel=new android.widget.LinearLayout(this);panel.setOrientation(android.widget.LinearLayout.VERTICAL);panel.setPadding(32,64,32,32);
        TextView message=new TextView(this);message.setText("The reader stopped.\nYour saved library is still on this device.");message.setTextSize(18);panel.addView(message);
        android.widget.Button retry=new android.widget.Button(this);retry.setText("Reopen reader");retry.setOnClickListener(new android.view.View.OnClickListener(){public void onClick(android.view.View v){recreate();}});panel.addView(retry);setContentView(panel);
    }

    // API 33+ gestures are explicitly registered above; this override serves API 26–32.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() {handleReaderBack();}

    private void handleReaderBack() {
        if (reader != null) reader.evaluateJavascript("window.AdaptiveBack ? window.AdaptiveBack() : false",new android.webkit.ValueCallback<String>(){public void onReceiveValue(String value){if(!"true".equals(value))finish();}});
        else finish();
    }

    @Override protected void onPause(){
        if(monetization!=null)monetization.pause();
        if(reader!=null){reader.evaluateJavascript("window.AdaptivePause && window.AdaptivePause()",null);reader.onPause();}
        super.onPause();
    }
    @Override protected void onResume(){super.onResume();if(monetization!=null)monetization.resume();if(reader!=null){reader.onResume();reader.evaluateJavascript("window.AdaptiveResume && window.AdaptiveResume()",null);}}

    @Override public void onConfigurationChanged(android.content.res.Configuration config){super.onConfigurationChanged(config);if(monetization!=null)monetization.configurationChanged();}
    @Override public Activity activity(){return this;}
    @Override public void monetizationChanged(String json){if(reader!=null&&pageReady&&!destroyed)reader.evaluateJavascript("window.ReaderMonetization && window.ReaderMonetization.changed("+json+")",null);}
    @Override public void showSupportBanner(android.view.View view,int height){
        if(readerRoot==null||(view==null&&supportBanner==null)||view==supportBanner)return;
        if(supportBanner!=null)readerRoot.removeView(supportBanner);supportBanner=view;
        if(reader!=null){android.widget.FrameLayout.LayoutParams params=new android.widget.FrameLayout.LayoutParams(-1,-1);params.topMargin=view==null?0:height;reader.setLayoutParams(params);}
        if(view!=null)readerRoot.addView(view,new android.widget.FrameLayout.LayoutParams(-1,height,android.view.Gravity.TOP));
    }
    @Override public void onTrimMemory(int level){super.onTrimMemory(level);if(level>=android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW&&reader!=null)reader.evaluateJavascript("window.AdaptiveMemoryPressure && window.AdaptiveMemoryPressure()",null);}
    @Override protected void onDestroy() {
        if(monetization!=null)monetization.detach(this);
        destroyed=true;
        importGeneration++;
        if(filesBridge!=null)filesBridge.abort();
        ioExecutor.shutdown();
        if (reader != null) {
            reader.stopLoading();
            reader.destroy();
            reader = null;
        }
        super.onDestroy();
    }
}
