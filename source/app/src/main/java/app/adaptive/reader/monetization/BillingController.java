package app.adaptive.reader.monetization;
import android.app.Activity;
import android.content.Context;
import com.android.billingclient.api.*;
import app.adaptive.reader.BuildConfig;
import java.util.*;
/** One non-consumable. Failed queries preserve cached ownership; successful queries are authoritative. */
final class BillingController implements PurchasesUpdatedListener {
    private final BillingClient client;
    private final EntitlementStore store;
    private final Runnable changed;
    private boolean connecting,querying;
    private long lastAttempt;
    private ProductDetails product;
    private String offerToken="";
    String price="",message="",state="unavailable";
    boolean pending;
    BillingController(Context context,EntitlementStore store,Runnable changed){
        this.store=store;this.changed=changed;
        client=BillingClient.newBuilder(context).setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build();
    }
    void refresh(boolean explicit){
        if(connecting||querying)return;
        if(!explicit&&System.currentTimeMillis()-lastAttempt<60000)return;
        lastAttempt=System.currentTimeMillis();
        if(client.isReady()){query();return;}
        connecting=true;state="connecting";changed.run();
        try{client.startConnection(new BillingClientStateListener(){
            public void onBillingSetupFinished(BillingResult result){
                connecting=false;
                if(result.getResponseCode()==BillingClient.BillingResponseCode.OK)query();
                else unavailable("Google Play purchases are unavailable right now.");
            }
            public void onBillingServiceDisconnected(){connecting=false;querying=false;state="unavailable";changed.run();}
        });}catch(RuntimeException e){connecting=false;unavailable("Google Play purchases are unavailable on this device.");}
    }
    private void query(){
        querying=true;
        try{client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),(result,purchases)->{
            querying=false;
            if(result.getResponseCode()==BillingClient.BillingResponseCode.OK){
                applyOwnership(purchases,true);
                message=store.pro()?"Pro restored on this Google Play account.":pending?"Purchase pending. Reading remains available.":"";
            }else message="Could not check purchases. Your saved access is unchanged.";
            queryProduct();changed.run();
        });}catch(RuntimeException error){querying=false;unavailable("Could not check purchases. Your saved access is unchanged.");}
    }
    private void queryProduct(){
        QueryProductDetailsParams.Product requested=QueryProductDetailsParams.Product.newBuilder()
            .setProductId(BuildConfig.PRO_PRODUCT_ID).setProductType(BillingClient.ProductType.INAPP).build();
        try{client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(Collections.singletonList(requested)).build(),(result,details)->{
            product=null;price="";offerToken="";
            if(result.getResponseCode()==BillingClient.BillingResponseCode.OK)
                for(ProductDetails p:details.getProductDetailsList())if(BuildConfig.PRO_PRODUCT_ID.equals(p.getProductId())){
                    ProductDetails.OneTimePurchaseOfferDetails offer=p.getOneTimePurchaseOfferDetails();
                    if(offer!=null){product=p;price=offer.getFormattedPrice();offerToken=offer.getOfferToken();break;}
                }
            state=product==null?"unavailable":"ready";
            if(product==null&&!store.pro()&&!pending)message="Pro is not available from Google Play yet. You can keep reading for free.";
            changed.run();
        });}catch(RuntimeException error){product=null;price="";unavailable("Pro is unavailable right now. Reading remains free.");}
    }
    void buy(Activity activity){
        if(store.pro()){message="Pro is already active.";changed.run();return;}
        if(pending){message="Your purchase is pending in Google Play.";changed.run();return;}
        if(!client.isReady()||product==null){refresh(true);return;}
        BillingFlowParams.ProductDetailsParams.Builder item=BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product);
        if(offerToken!=null&&!offerToken.isEmpty())item.setOfferToken(offerToken);
        try{
            BillingResult result=client.launchBillingFlow(activity,BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(item.build())).build());
            if(result.getResponseCode()==BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED)refresh(true);
            else if(result.getResponseCode()!=BillingClient.BillingResponseCode.OK)unavailable("Purchase could not start. Nothing was changed.");
        }catch(RuntimeException e){unavailable("Purchase could not start. Keep reading and try later.");}
    }
    public void onPurchasesUpdated(BillingResult result,List<Purchase> purchases){
        if(result.getResponseCode()==BillingClient.BillingResponseCode.OK&&purchases!=null){
            applyOwnership(purchases,false);message=store.pro()?"Thank you. Pro is active.":pending?"Purchase pending. Reading remains available.":"";
        }else if(result.getResponseCode()==BillingClient.BillingResponseCode.USER_CANCELED)message="Purchase cancelled. Nothing changed.";
        else if(result.getResponseCode()==BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED){refresh(true);return;}
        else message="Purchase could not be completed. Your access is unchanged.";
        changed.run();
    }
    private void applyOwnership(List<Purchase> purchases,boolean completeQuery){
        boolean owned=false,waiting=false;
        for(Purchase p:purchases)if(p.getProducts().contains(BuildConfig.PRO_PRODUCT_ID)){
            if(p.getPurchaseState()==Purchase.PurchaseState.PURCHASED){
                owned=true;
                if(!p.isAcknowledged())try{client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(),result->{
                    if(result.getResponseCode()!=BillingClient.BillingResponseCode.OK)message="Pro is active. Purchase confirmation will retry when you return.";
                    changed.run();
                });}catch(RuntimeException error){message="Pro is active. Confirmation will retry when you return.";}
            }else if(p.getPurchaseState()==Purchase.PurchaseState.PENDING)waiting=true;
        }
        if(owned||completeQuery)store.ownership(owned);
        pending=waiting;changed.run();
    }
    private void unavailable(String text){state="unavailable";message=text;changed.run();}
}
