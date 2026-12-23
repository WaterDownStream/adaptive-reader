package app.adaptive.reader.monetization;
import android.app.Activity;
import com.google.android.ump.*;
import java.util.ArrayList;
/** Refresh silently at startup; any required form waits for an explicit Support action. */
final class ConsentController {
    private final ConsentInformation info;
    private boolean refreshed,refreshing;
    private final ArrayList<Runnable> waiting=new ArrayList<>();
    ConsentController(android.content.Context context){info=UserMessagingPlatform.getConsentInformation(context);}
    boolean canRequest(){return info.canRequestAds();}
    boolean privacyRequired(){return info.getPrivacyOptionsRequirementStatus()==ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;}
    void refresh(Activity activity,Runnable done){
        waiting.add(done);if(refreshing)return;refreshing=true;
        try{info.requestConsentInfoUpdate(activity,new ConsentRequestParameters.Builder().build(),()->finish(true),error->finish(false));}
        catch(RuntimeException error){finish(false);}
    }
    private void finish(boolean success){
        refreshing=false;refreshed=success;ArrayList<Runnable> callbacks=new ArrayList<>(waiting);waiting.clear();
        for(Runnable callback:callbacks)callback.run();
    }
    void gather(Activity activity,java.util.function.BooleanSupplier mayShow,Runnable done){
        Runnable form=()->{
            if(!mayShow.getAsBoolean()||activity.isFinishing()||activity.isDestroyed()||info.getConsentStatus()!=ConsentInformation.ConsentStatus.REQUIRED){done.run();return;}
            // A slow form load must not follow the user into Reader.
            try{UserMessagingPlatform.loadConsentForm(activity,loaded->{
                if(!mayShow.getAsBoolean()||activity.isFinishing()||activity.isDestroyed()){done.run();return;}
                try{loaded.show(activity,error->done.run());}catch(RuntimeException e){done.run();}
            },error->done.run());}catch(RuntimeException e){done.run();}
        };
        if(!refreshed||refreshing)refresh(activity,form);else form.run();
    }
    void privacy(Activity activity,Runnable done){
        try{UserMessagingPlatform.showPrivacyOptionsForm(activity,error->done.run());}catch(RuntimeException e){done.run();}
    }
}
