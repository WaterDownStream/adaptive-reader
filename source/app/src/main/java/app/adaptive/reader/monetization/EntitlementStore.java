package app.adaptive.reader.monetization;
import android.content.Context;
import android.content.SharedPreferences;
import app.adaptive.reader.BuildConfig;
/** Purchase cache is native-only and isolated between test and production builds. */
final class EntitlementStore {
    private final SharedPreferences prefs;
    EntitlementStore(Context context) {
        prefs=context.getSharedPreferences("monetization-"+(BuildConfig.DEBUG?"test":"production"),Context.MODE_PRIVATE);
    }
    boolean pro(){return prefs.getBoolean("pro",false);}
    long rewardUntil(){return prefs.getLong("rewardUntil",0);}
    void ownership(boolean owned){prefs.edit().putBoolean("pro",owned).putLong("ownershipCheckedAt",System.currentTimeMillis()).commit();}
    boolean earnedReward(){return prefs.edit().putLong("rewardUntil",System.currentTimeMillis()+30L*24*60*60*1000).commit();}
}
