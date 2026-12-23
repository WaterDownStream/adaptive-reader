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
