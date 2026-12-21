package ke.co.findme.couples.ui

import android.graphics.BitmapFactory
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import ke.co.findme.couples.game.GameRules
import kotlin.random.Random

private val Blue = Color(0xFF0755C8)
private val Yellow = Color(0xFFFFD600)
private val Purple = Color(0xFF6817A8)
private val Navy = Color(0xFF101B45)

@Composable
fun FindMeApp() {
    var page by remember { mutableStateOf("intro") }
    var name by remember { mutableStateOf("") }
    var partner by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var round by remember { mutableIntStateOf(1) }
    var firstFood by remember { mutableIntStateOf(-1) }
    var secondFood by remember { mutableIntStateOf(-1) }

    MaterialTheme(colorScheme = lightColorScheme(primary = Blue, secondary = Yellow)) {
        when (page) {
            "intro" -> ImageInstruction("find-me-have-you-heard.webp", "CLICK NEXT") { page = "rules" }
            "rules" -> ImageInstruction("find-me-rules.webp", "CLICK NEXT") { page = "howto" }
            "howto" -> ImageInstruction("find-me-how-to-play.webp", "YES! BEGIN GAME") { page = "register" }
            "register" -> Registration(name, { name = it }, partner, { partner = it }, phone, { phone = it }) { if (name.isNotBlank() && partner.isNotBlank() && phone.isNotBlank()) page = "payment" }
            "payment" -> BasicStage("UNLOCK YOUR GAME", "KSh 20 • SIX FULL BACK-TO-BACK ROUNDS", "PAY WITH GOOGLE PLAY") { page = "share" }
            "share" -> BasicStage("YOUR CHALLENGE IS READY", "Share your private challenge link with your partner on WhatsApp. Return and press DONE to watch LIVE.") { page = "hider-live" }
            "hider-live" -> BasicStage("WATCH LIVE", "Your partner's doors and side timer will appear here while they play.") { }
            "finder-intro" -> ImageInstruction("find-me-finder-how-to-play.webp", "START GAME") { page = "finder" }
            "finder" -> BasicStage("ROUND " + round + " / 10", GameRules.doorCounts[round - 1].toString() + " doors • 8 seconds") { if (round < 10) { round++; page = "round-reveal" } else page = "wheel-one" }
            "round-reveal" -> BasicStage("CORRECT DOOR REVEALED", "Doors zoom away, pause briefly, then the next round zooms in.") { page = "finder" }
            "wheel-one" -> WheelScreen("I LOVE YOU LIKE…", "SPIN WHEEL 1", GameRules.wheelOne.size) { firstFood = it; page = "wheel-two" }
            "wheel-two" -> WheelScreen("AND I LOVE YOU LIKE…", "NOW SPIN WHEEL 2", GameRules.wheelTwo.size) { secondFood = it; page = "spin-results" }
            "spin-results" -> BasicStage("I LOVE YOU LIKE…", "Wheel 1: " + GameRules.wheelOne.getOrNull(firstFood)?.name + "\nWheel 2: " + GameRules.wheelTwo.getOrNull(secondFood)?.name) { page = "waiting" }
            "waiting" -> BasicStage("WAITING FOR YOUR PARTNER", "When the other player presses YOUR TURN TO HIDE, your phone changes roles automatically.") { page = "finder" }
            else -> BasicStage("GAME COMPLETE", "Six cycles completed.") { page = "register" }
        }
    }
}

@Composable
private fun ImageInstruction(asset: String, button: String, next: () -> Unit) {
    Column(Modifier.fillMaxSize().background(Color.White).padding(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        AssetImage(asset, Modifier.weight(1f).fillMaxWidth())
        GameButton(button, next); Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun Registration(name: String, onName: (String) -> Unit, partner: String, onPartner: (String) -> Unit, phone: String, onPhone: (String) -> Unit, submit: () -> Unit) {
    Box(Modifier.fillMaxSize()) {
        AssetImage("home-screen-background.webp", Modifier.fillMaxSize())
        Column(Modifier.align(Alignment.Center).padding(22.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            AssetImage("website/find-me-logo-mascot.webp", Modifier.fillMaxWidth().height(150.dp))
            OutlinedTextField(name, onName, label = { Text("WRITE YOUR NAME") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(partner, onPartner, label = { Text("WRITE YOUR PARTNER'S NAME") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(phone, onPhone, label = { Text("YOUR PHONE NUMBER") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(18.dp)); GameButton("READY TO HIDE? YES", submit)
            Text("KSh 20 • 6 FULL BACK-TO-BACK ROUNDS", color = Navy, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 14.dp))
        }
    }
}

@Composable
private fun BasicStage(title: String, body: String, button: String = "CONTINUE", action: () -> Unit) {
    Box(Modifier.fillMaxSize()) {
        AssetImage("background.webp", Modifier.fillMaxSize())
        Column(Modifier.align(Alignment.Center).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title, color = Blue, fontWeight = FontWeight.Black, fontSize = 24.sp)
            Text(body, color = Navy, modifier = Modifier.padding(vertical = 18.dp))
            GameButton(button, action)
        }
    }
}

@Composable
private fun WheelScreen(title: String, subtitle: String, count: Int, onStop: (Int) -> Unit) {
    val rotation = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    var spinning by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(Color(0xFFFFFDF7)).padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Text(title, color = Purple, fontWeight = FontWeight.Black, fontSize = 24.sp)
        Text(subtitle, color = Blue, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(16.dp))
        Canvas(Modifier.size(310.dp)) {
            val sweep = 360f / count
            val colors = listOf(Yellow, Color.White, Purple, Blue)
            for (i in 0 until count) drawArc(colors[i % colors.size], rotation.value + i * sweep, sweep, true)
            drawCircle(Color.White, style = androidx.compose.ui.graphics.drawscope.Stroke(6.dp.toPx()))
            drawCircle(Color(0xFFFFE45C), radius = size.minDimension * .10f)
        }
        Spacer(Modifier.height(20.dp))
        GameButton(if (spinning) "STOP SPIN" else "SPIN WHEEL", {
            if (!spinning) {
                spinning = true
                scope.launch {
                    val target = rotation.value + Random.nextInt(5, 9) * 360f + Random.nextFloat() * 360f
                    rotation.animateTo(target, tween(4300))
                    spinning = false
                    onStop(Random.nextInt(count))
                }
            } else {
                scope.launch { rotation.animateTo(rotation.value + 360f, tween(500)); spinning = false; onStop(Random.nextInt(count)) }
            }
        })
        Text("If the timer runs out, a random stop is selected.", color = Navy, modifier = Modifier.padding(top = 10.dp))
    }
}

@Composable
private fun GameButton(text: String, action: () -> Unit) {
    Button(onClick = action, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp), colors = ButtonDefaults.buttonColors(containerColor = Blue)) {
        Text(text, color = Color.White, fontWeight = FontWeight.Black, modifier = Modifier.padding(vertical = 5.dp))
    }
}

@Composable
private fun AssetImage(path: String, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val bitmap = remember(path) { runCatching { context.assets.open(path).use(BitmapFactory::decodeStream) }.getOrNull() }
    if (bitmap != null) Image(bitmap.asImageBitmap(), contentDescription = null, modifier = modifier)
    else Box(modifier.background(Color(0xFFE9EFFA)), contentAlignment = Alignment.Center) { Text("Missing asset: " + path) }
}
