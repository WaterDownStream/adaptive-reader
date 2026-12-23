package app.adaptive.reader;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.webkit.*;
import android.widget.EditText;
import android.text.InputType;

/** Android dialogs are required: WebView otherwise silently cancels JS prompts. */
final class ReaderChromeClient extends WebChromeClient {
    private final MainActivity host;
    ReaderChromeClient(MainActivity host){this.host=host;}
    @Override public boolean onJsConfirm(WebView v,String u,String m,final JsResult result){
        new AlertDialog.Builder(host).setMessage(m).setPositiveButton("Continue",new DialogInterface.OnClickListener(){public void onClick(DialogInterface d,int w){result.confirm();}})
            .setNegativeButton("Cancel",new DialogInterface.OnClickListener(){public void onClick(DialogInterface d,int w){result.cancel();}}).setOnCancelListener(new DialogInterface.OnCancelListener(){public void onCancel(DialogInterface d){result.cancel();}}).show();return true;
    }
    @Override public boolean onJsPrompt(WebView v,String u,String m,String value,final JsPromptResult result){
        final EditText input=new EditText(host);input.setSingleLine(true);input.setText(value);
        if(m.toLowerCase(java.util.Locale.ROOT).contains("password"))input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        new AlertDialog.Builder(host).setMessage(m).setView(input).setPositiveButton("OK",new DialogInterface.OnClickListener(){public void onClick(DialogInterface d,int w){result.confirm(input.getText().toString());}})
            .setNegativeButton("Cancel",new DialogInterface.OnClickListener(){public void onClick(DialogInterface d,int w){result.cancel();}}).setOnCancelListener(new DialogInterface.OnCancelListener(){public void onCancel(DialogInterface d){result.cancel();}}).show();return true;
    }
}
