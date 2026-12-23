package app.adaptive.reader.monetization;
import android.app.Activity;
import com.google.android.gms.ads.*;
import com.google.android.gms.ads.rewarded.*;
import com.google.android.gms.ads.interstitial.*;
import app.adaptive.reader.BuildConfig;
/** Rewarded ads need explicit consent. Ambient ads are gated by safe placement. */
final class AdsController {
    enum Kind {REWARDED,INTERSTITIAL,BANNER}
    private final MonetizationManager owner;
    private long generation,retryAfter;
    private boolean initialized,initializing;
    boolean loading,showing;
    private AdView ambientBanner;
    private boolean bannerReady,bannerLoading,preloading;
    private long bannerRetryAt,cacheRetryAt,cachedAt,cacheGeneration;
    private InterstitialAd cached;
    void suspendAutomatic(boolean clearCache){
        owner.banner(null,0);
        if(ambientBanner!=null)ambientBanner.pause();
        if(clearCache){cacheGeneration++;cached=null;preloading=false;bannerLoading=false;bannerReady=false;if(ambientBanner!=null)ambientBanner.destroy();ambientBanner=null;}
    }
    void syncAutomatic(){
        if(!owner.ambientSafe()||owner.entitlement.pro()||showing||loading||owner.formBusy){suspendAutomatic(false);return;}
        if(!owner.online()||!owner.consent.canRequest())return;
        if(!initialized){
            if(initializing)return;initializing=true;
            try{MobileAds.initialize(owner.context(),status->owner.main.post(()->{initializing=false;initialized=true;syncAutomatic();}));}
            catch(RuntimeException|LinkageError ignored){initializing=false;}
            return;
        }
        final long now=System.currentTimeMillis();
        if(ambientBanner!=null&&bannerReady){ambientBanner.resume();owner.banner(ambientBanner,ambientBanner.getAdSize().getHeightInPixels(owner.activity()));}
        else if(!bannerLoading&&now>=bannerRetryAt){
            final Activity activity=owner.activity();final AdView view=new AdView(activity);ambientBanner=view;bannerLoading=true;
            int width=(int)(activity.getResources().getDisplayMetrics().widthPixels/activity.getResources().getDisplayMetrics().density);
            AdSize size=AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity,width);view.setAdSize(size);view.setAdUnitId(id(Kind.BANNER));
            view.setAdListener(new AdListener(){
                public void onAdLoaded(){if(ambientBanner!=view)return;bannerLoading=false;bannerReady=true;if(owner.ambientSafe()&&!owner.entitlement.pro()&&!showing&&!loading&&!owner.formBusy)owner.banner(view,size.getHeightInPixels(activity));else view.pause();}
                public void onAdFailedToLoad(LoadAdError error){if(ambientBanner!=view)return;bannerLoading=false;bannerReady=false;bannerRetryAt=System.currentTimeMillis()+60000;owner.banner(null,0);view.destroy();ambientBanner=null;}
            });view.loadAd(new AdRequest.Builder().build());
        }
        if(cached!=null&&now-cachedAt>=3600000)cached=null;
        if(cached==null&&!preloading&&now>=cacheRetryAt){
            preloading=true;final long token=cacheGeneration;
            InterstitialAd.load(owner.context(),id(Kind.INTERSTITIAL),new AdRequest.Builder().build(),new InterstitialAdLoadCallback(){
                public void onAdLoaded(InterstitialAd ad){if(token!=cacheGeneration)return;preloading=false;if(!owner.entitlement.pro()){cached=ad;cachedAt=System.currentTimeMillis();}}
                public void onAdFailedToLoad(LoadAdError error){if(token!=cacheGeneration)return;preloading=false;cacheRetryAt=System.currentTimeMillis()+60000;}
            });
        }
    }
    void documentClosed(){
        // Never wait for a load at the transition or show a late callback over a new document.
        if(!owner.ambientSafe()||owner.entitlement.pro()||!owner.consent.canRequest()||owner.formBusy||loading||showing||cached==null)return;
        if(System.currentTimeMillis()-cachedAt>=3600000){cached=null;return;}
        final InterstitialAd ad=cached;cached=null;showing=true;suspendAutomatic(false);
        ad.setFullScreenContentCallback(new FullScreenContentCallback(){
            public void onAdDismissedFullScreenContent(){showing=false;owner.changed();owner.syncAutomatic();}
            public void onAdFailedToShowFullScreenContent(AdError error){showing=false;owner.changed();owner.syncAutomatic();}
        });
        try{ad.show(owner.activity());}catch(RuntimeException ignored){showing=false;owner.syncAutomatic();}
    }
    AdsController(MonetizationManager owner){this.owner=owner;}
    void cancel(){
        generation++;loading=false;
        owner.banner(null,0);
    }
    void request(Kind kind){
        if(kind!=Kind.REWARDED||owner.entitlement.pro()||!owner.safe()||loading||showing)return;
        if(!owner.online()){owner.adMessage="You're offline. Reading is still unlimited.";owner.changed();return;}
        if(System.currentTimeMillis()<retryAfter){owner.adMessage="No ad is available yet. Try again later.";owner.changed();return;}
        suspendAutomatic(false);cancel();final long token=generation;loading=true;owner.formBusy=true;owner.adMessage="Preparing your ad…";owner.changed();
        owner.consent.gather(owner.activity(),()->valid(token),()->{
            owner.formBusy=false;if(token!=generation)return;
            if(!owner.consent.canRequest()){fail(token,"An ad isn't available with the current privacy choices.");return;}
            awaitForeground(kind,token);
            owner.main.postDelayed(()->{if(token==generation&&loading&&!showing)fail(token,"The ad took too long to load. You can keep reading.");},45000);
        });
    }
    private void awaitForeground(Kind kind,long token){
        if(token!=generation)return;
        if(owner.safe())initialize(kind,token);else owner.main.postDelayed(()->awaitForeground(kind,token),100);
    }
    private boolean valid(long token){return token==generation&&!owner.entitlement.pro()&&owner.safe();}
    private void initialize(Kind kind,long token){
        if(!valid(token))return;if(initialized){load(kind,token);return;}
        if(initializing){owner.main.postDelayed(()->initialize(kind,token),250);return;}initializing=true;
        try{MobileAds.initialize(owner.context(),status->owner.main.post(()->{initializing=false;initialized=true;if(valid(token))load(kind,token);}));}
        catch(RuntimeException|LinkageError e){initializing=false;fail(token,"Ads are unavailable on this device. Reading is unaffected.");}
    }
    private String id(Kind kind){
        String id=kind==Kind.REWARDED?BuildConfig.REWARDED_AD_UNIT_ID:kind==Kind.INTERSTITIAL?BuildConfig.INTERSTITIAL_AD_UNIT_ID:BuildConfig.BANNER_AD_UNIT_ID;
        if(BuildConfig.DEBUG&&!id.startsWith("ca-app-pub-3940256099942544/"))throw new IllegalStateException("Development ads must use Google test units");
        return id;
    }
    private void load(Kind kind,long token){
        if(!valid(token))return;
        try{
            if(kind==Kind.REWARDED)RewardedAd.load(owner.context(),id(kind),new AdRequest.Builder().build(),new RewardedAdLoadCallback(){
                public void onAdLoaded(RewardedAd ad){
                    if(!valid(token))return;loading=false;showing=true;ad.setFullScreenContentCallback(callback(token));final boolean[] earned={false};
                    try{ad.show(owner.activity(),ignored->{if(!earned[0]){earned[0]=true;owner.rewardEarned();}});owner.changed();}
                    catch(RuntimeException error){showing=false;fail(token,"This ad could not open. Reading is unaffected.");}
                }
                public void onAdFailedToLoad(LoadAdError error){fail(token,"No ad is available right now. Nothing was restricted.");}
            });
        }catch(RuntimeException|LinkageError e){showing=false;fail(token,"This ad couldn't open. Keep reading.");}
    }
    private FullScreenContentCallback callback(long token){return new FullScreenContentCallback(){
        public void onAdDismissedFullScreenContent(){
            showing=false;
            if(token==generation){loading=false;if(owner.entitlement.rewardUntil()<=System.currentTimeMillis())owner.adMessage="No reward earned. Reading stays unlimited.";}
            owner.changed();
        }
        public void onAdFailedToShowFullScreenContent(AdError error){showing=false;fail(token,"The ad couldn't open. Nothing changed.");}
    };}
    private void fail(long token,String message){if(token!=generation)return;cancel();if(!initialized)initializing=false;retryAfter=System.currentTimeMillis()+60000;owner.adMessage=message;owner.changed();}
}
