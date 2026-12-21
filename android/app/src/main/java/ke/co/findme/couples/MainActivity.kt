package ke.co.findme.couples

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import ke.co.findme.couples.ui.FindMeApp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { FindMeApp() }
    }
}
