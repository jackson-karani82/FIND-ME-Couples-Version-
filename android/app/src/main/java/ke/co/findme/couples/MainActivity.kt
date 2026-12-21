package ke.co.findme.couples

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.viewmodel.compose.viewModel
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
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        inviteToken = intent.data?.getQueryParameter("challenge")
    }
}
