package ke.co.findme.couples

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.viewmodel.compose.viewModel
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import ke.co.findme.couples.game.GameViewModel
import ke.co.findme.couples.ui.FindMeApp

class MainActivity : ComponentActivity() {
    private var inviteToken by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        inviteToken = intent?.data?.getQueryParameter("challenge")
        setContent {
            val vm: GameViewModel = viewModel()
            FindMeApp(viewModel = vm, incomingChallengeToken = inviteToken)
        }
        if (inviteToken.isNullOrBlank()) readInstallReferrer()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        inviteToken = intent.data?.getQueryParameter("challenge")
    }

    private fun readInstallReferrer() {
        val client=InstallReferrerClient.newBuilder(this).build()
        client.startConnection(object:InstallReferrerStateListener {
            override fun onInstallReferrerSetupFinished(responseCode:Int) {
                if(responseCode==InstallReferrerClient.InstallReferrerResponse.OK) {
                    runCatching {
                        val referrer=client.installReferrer.installReferrer
                        val token=Uri.parse("https://referrer.invalid/?"+referrer).getQueryParameter("challenge")
                        if(!token.isNullOrBlank()) inviteToken=token
                    }
                    client.endConnection()
                }
            }
            override fun onInstallReferrerServiceDisconnected() { }
        })
    }
}
