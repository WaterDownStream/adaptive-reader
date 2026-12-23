package app.adaptive.reader.monetization;
import android.app.Activity;
import android.content.Context;
import android.net.*;
import android.os.*;
import android.view.View;
import app.adaptive.reader.BuildConfig;
import java.lang.ref.WeakReference;
import org.json.JSONObject;
/** Native SDK boundary. Reader, calibration, dialogs and work always hide ambient ads. */
public final class MonetizationManager {
    public interface Host {Activity activity();void monetizationChanged(String json);void showSupportBanner(View view,int height);}
    private final Context context;
    final EntitlementStore entitlement;
    final ConsentController consent;
    private BillingController billing;
    private AdsController ads;
    private WeakReference<Host> host=new WeakReference<>(null);
    final Handler main=new Handler(Looper.getMainLooper());
    private boolean resumed,support,consentRefreshed,automaticConsentAttempted;
    private String placement="";
    boolean formBusy;
    String adMessage="";
    private String initializationFailure="";
    public MonetizationManager(Context context){
        this.context=context.getApplicationContext();entitlement=new EntitlementStore(context);consent=new ConsentController(context);
        ads=new AdsController(this);
        try{billing=new BillingController(context,entitlement,()->main.post(this::changed));}
        catch(RuntimeException|LinkageError e){initializationFailure="Support services are unavailable. Reading still works.";}
    }
    public void attach(Host value){host=new WeakReference<>(value);support=false;placement="";changed();}
    public void detach(Host value){if(host.get()==value){support=false;resumed=false;if(ads!=null)ads.suspendAutomatic(false);if(ads!=null){ads.cancel();ads.suspendAutomatic(true);}placement="";host.clear();}}
    public void resume(){resumed=true;if(billing!=null&&online())billing.refresh(false);changed();syncAutomatic();}
    public void pause(){resumed=false;if(ads!=null)ads.suspendAutomatic(false);if(ads!=null&&!ads.showing&&!formBusy)ads.cancel();}
    public void configurationChanged(){if(ads!=null)ads.suspendAutomatic(true);if(ads!=null&&!ads.showing&&!formBusy)ads.cancel();changed();syncAutomatic();}
    public void readerReady(){
        Host h=host.get();
        if(h!=null&&!consentRefreshed&&online()){consentRefreshed=true;consent.refresh(h.activity(),()->{changed();syncAutomatic();});}
        changed();
    }
    public void setSupportContext(boolean enabled){if(support==enabled)return;support=enabled;if(!enabled&&ads!=null)ads.cancel();changed();}
    public void setPlacement(String value){
        String next=("home".equals(value)||"library".equals(value)||"settings".equals(value))?value:"";
        if(placement.equals(next))return;placement=next;
        if(next.isEmpty()){if(ads!=null)ads.suspendAutomatic(false);}else syncAutomatic();
    }
    boolean foreground(){Host h=host.get();return resumed&&h!=null&&!h.activity().isFinishing()&&!h.activity().isDestroyed();}
    boolean ambientSafe(){return !placement.isEmpty()&&!support&&foreground();}
    void syncAutomatic(){try{if(ads!=null)ads.syncAutomatic();}catch(RuntimeException|LinkageError ignored){if(ads!=null)ads.suspendAutomatic(true);}}
    public void automaticConsent(){
        if(automaticConsentAttempted||!ambientSafe()||formBusy||entitlement.pro()||!online())return;
        automaticConsentAttempted=true;formBusy=true;if(ads!=null)ads.suspendAutomatic(false);
        consent.gather(activity(),()->ambientSafe()&&!entitlement.pro(),()->{formBusy=false;changed();syncAutomatic();});
    }
    boolean safe(){Host h=host.get();return support&&resumed&&h!=null&&!h.activity().isFinishing()&&!h.activity().isDestroyed();}
    Activity activity(){Host h=host.get();return h==null?null:h.activity();}
    Context context(){return context;}
    boolean online(){try{
        ConnectivityManager cm=(ConnectivityManager)context.getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkCapabilities n=cm.getNetworkCapabilities(cm.getActiveNetwork());
        return n!=null&&n.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)&&n.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }catch(RuntimeException e){return false;}}
    void banner(View view,int height){Host h=host.get();if(h!=null)h.showSupportBanner(view,height);}
    public void action(String action){
        if("document-closed".equals(action)){try{if(ads!=null)ads.documentClosed();}catch(RuntimeException|LinkageError ignored){}return;}
        if(!safe())return;
        try{switch(action){
            case "rewarded":if(ads!=null)ads.request(AdsController.Kind.REWARDED);break;
            case "cancel-ad":if(ads!=null)ads.cancel();adMessage="";break;
            case "buy":if(ads!=null)ads.cancel();if(billing!=null)billing.buy(activity());break;
            case "restore":if(billing!=null)billing.refresh(true);break;
            case "policy":Uri policy=Uri.parse(BuildConfig.PRIVACY_POLICY_URL);if("https".equals(policy.getScheme())&&policy.getHost()!=null)activity().startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,policy));break;
            case "privacy":if(ads!=null)ads.cancel();if(consent.privacyRequired()){formBusy=true;consent.privacy(activity(),()->{formBusy=false;changed();});}break;
        }}catch(RuntimeException|LinkageError e){adMessage="Support is unavailable right now. Keep reading.";}
        changed();
    }
    public String snapshot(){JSONObject out=new JSONObject();try{
        out.put("pro",entitlement.pro());out.put("rewardUntil",entitlement.rewardUntil());out.put("privacyRequired",consent.privacyRequired());out.put("testAds",BuildConfig.DEBUG);
        out.put("billingState",billing==null?"unavailable":billing.state);out.put("price",billing==null?"":billing.price);out.put("pending",billing!=null&&billing.pending);
        out.put("billingMessage",billing==null?initializationFailure:billing.message);out.put("adMessage",adMessage);out.put("adLoading",ads!=null&&ads.loading);out.put("online",online());out.put("privacyUrl",BuildConfig.PRIVACY_POLICY_URL);out.put("publisher",BuildConfig.PUBLISHER_NAME);out.put("supportEmail",BuildConfig.SUPPORT_EMAIL);
    }catch(Exception ignored){}return out.toString();}
    void changed(){if(entitlement.pro()&&ads!=null){ads.cancel();ads.suspendAutomatic(true);}Host h=host.get();if(h!=null)h.monetizationChanged(snapshot());}
    void rewardEarned(){boolean saved=entitlement.earnedReward();adMessage=saved?"Reminders are paused for 30 days.":"The reminder setting could not be saved. Reading stays unlimited.";changed();}
}
