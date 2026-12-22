package ke.co.findme.couples.payment

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.ProductDetailsResponseListener
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams

/**
 * Google Play Billing client. A purchase is NOT treated as paid until the
 * Supabase server verifies the purchase token against the Google Play
 * Developer API. The caller must do that verification before unlocking a game.
 */
class PlayBillingController(
    context: Context,
    private val onPurchase: (Purchase) -> Unit,
    private val onMessage: (String) -> Unit
) : PurchasesUpdatedListener {
    private val productId = ke.co.findme.couples.BuildConfig.PLAY_PRODUCT_ID
    private var productDetails: ProductDetails? = null

    private val client = BillingClient.newBuilder(context.applicationContext)
        .setListener(this)
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
        )
        .enableAutoServiceReconnection()
        .build()

    fun connect(onReady: (Boolean) -> Unit = {}) {
        if (client.isReady) {
            loadProduct(onReady)
            return
        }
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    loadProduct(onReady)
                } else {
                    onMessage("Google Play Billing could not start: " + result.debugMessage)
                    onReady(false)
                }
            }
            override fun onBillingServiceDisconnected() {
                onMessage("Google Play connection interrupted. Please try again.")
            }
        })
    }

    private fun loadProduct(onReady: (Boolean) -> Unit) {
        if (productId.isBlank()) {
            onMessage("The Google Play product ID has not been configured.")
            onReady(false)
            return
        }
        val product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(BillingClient.ProductType.INAPP)
            .build()
        val params = QueryProductDetailsParams.newBuilder()
            .setProductList(listOf(product))
            .build()
        client.queryProductDetailsAsync(params, ProductDetailsResponseListener { result, detailsResult ->
            productDetails = detailsResult.productDetailsList.firstOrNull()
            if (result.responseCode != BillingClient.BillingResponseCode.OK || productDetails == null) {
                onMessage("The game purchase is not available in Google Play yet.")
                onReady(false)
            } else {
                client.queryPurchasesAsync(
                    QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
                ) { purchasesResult, purchases ->
                    if(purchasesResult.responseCode==BillingClient.BillingResponseCode.OK) purchases.forEach(onPurchase)
                }
                onReady(true)
            }
        })
    }

    fun purchase(activity: Activity) {
        val details = productDetails
        if (!client.isReady || details == null) {
            connect { ready -> if (ready) purchase(activity) }
            return
        }
        val productParams = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(details)
            .build()
        val flow = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(productParams))
            .build()
        val result = client.launchBillingFlow(activity, flow)
        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
            onMessage("Google Play could not start checkout: " + result.debugMessage)
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> purchases.orEmpty().forEach(onPurchase)
            BillingClient.BillingResponseCode.USER_CANCELED -> onMessage("Purchase cancelled. Your game has not been unlocked.")
            else -> onMessage("Google Play purchase failed: " + result.debugMessage)
        }
    }

    fun refreshPurchases() {
        if(!client.isReady) {
            connect()
            return
        }
        client.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
        ) { result, purchases ->
            if(result.responseCode==BillingClient.BillingResponseCode.OK) purchases.forEach(onPurchase)
            else onMessage("Could not refresh Google Play purchases: " + result.debugMessage)
        }
    }

    /** Call only after Supabase has verified and recorded the purchase token. */
    fun consumeVerifiedPurchase(token: String, onDone: (Boolean) -> Unit) {
        val params = com.android.billingclient.api.ConsumeParams.newBuilder()
            .setPurchaseToken(token)
            .build()
        client.consumeAsync(params) { result, _ ->
            onDone(result.responseCode == BillingClient.BillingResponseCode.OK)
        }
    }

    fun close() {
        if (client.isReady) client.endConnection()
    }
}
