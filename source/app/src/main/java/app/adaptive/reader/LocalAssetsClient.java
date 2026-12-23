package app.adaptive.reader;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.*;
import java.util.*;

/** A private HTTPS origin, resolved in-process. Never falls through to the network. */
final class LocalAssetsClient extends WebViewClient {
    static final String ORIGIN="https://appassets.androidplatform.net";
    private final MainActivity host;
    LocalAssetsClient(MainActivity host){this.host=host;}
    @Override public boolean onRenderProcessGone(WebView view,android.webkit.RenderProcessGoneDetail detail){host.readerFailed(view);return true;}
    @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return !request.isForMainFrame()||shouldOverrideUrlLoading(view,request.getUrl().toString());}
    @Override public boolean shouldOverrideUrlLoading(WebView view,String url){
        if(url.startsWith("adaptive:")){host.handleNativeAction(url);return true;}
        return !url.equals(ORIGIN+"/assets/index.html");
    }
    @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
        Uri uri=request.getUrl();
        try {
            if(!"https".equals(uri.getScheme())||!"appassets.androidplatform.net".equals(uri.getHost())) return missing();
            String path=uri.getPath(); InputStream stream;String mime="application/octet-stream";
            if(path==null||path.contains("..")||path.contains("\\"))return missing();
            if(path.startsWith("/assets/"))stream=host.getAssets().open(path.substring(8));
            else if(path.startsWith("/imports/")&&path.substring(9).matches("[a-f0-9-]+"))stream=new FileInputStream(new File(host.getCacheDir(),path.substring(9)));
            else if(path.equals("/migration.json"))stream=new FileInputStream(new File(host.getFilesDir(),"migration.json"));
            else return missing();
            if(path.endsWith(".html"))mime="text/html";
            else if(path.endsWith(".js")||path.endsWith(".mjs"))mime="text/javascript";
            else if(path.endsWith(".css"))mime="text/css";
            else if(path.endsWith(".wasm"))mime="application/wasm";
            else if(path.endsWith(".json"))mime="application/json";
            else if(path.endsWith(".png"))mime="image/png";
            else if(path.endsWith(".jpg")||path.endsWith(".jpeg"))mime="image/jpeg";
            Map<String,String> headers=new HashMap<>();
            headers.put("X-Content-Type-Options","nosniff");
            headers.put("Cache-Control","no-store");
            headers.put("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob:; img-src 'self' data: blob:; font-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; base-uri 'self'");
            return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,stream);
        }catch(IOException error){return missing();}
    }
    private WebResourceResponse missing(){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.<String,String>emptyMap(),new ByteArrayInputStream(new byte[0]));}
}
