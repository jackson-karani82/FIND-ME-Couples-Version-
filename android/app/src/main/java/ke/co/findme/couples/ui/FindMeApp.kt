package ke.co.findme.couples.ui

import android.app.Activity
import android.media.MediaPlayer
import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.android.billingclient.api.Purchase
import ke.co.findme.couples.BuildConfig
import ke.co.findme.couples.game.*
import ke.co.findme.couples.payment.PlayBillingController
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.floor
import kotlin.random.Random

private val Blue=Color(0xFF0755C8)
private val Yellow=Color(0xFFFFD600)
private val Purple=Color(0xFF6817A8)
private val Navy=Color(0xFF101B45)
private val WheelColors=listOf(Yellow,Color.White,Purple,Color(0xFF1976D2))

private fun spinCaption(ui:GameUiState):String = when {
    ui.session.role==LocalRole.HIDER && ui.session.outcomeResult=="FOUND" -> "YOUR PARTNER FOUND YOU — SPIN THE SURPRISE WHEELS."
    ui.session.role==LocalRole.FINDER && ui.session.outcomeResult=="NOT FOUND" -> "YOU DIDN'T FIND YOUR PARTNER — SPIN THE SURPRISE WHEELS."
    else -> "NOW CREATE YOUR SURPRISE MESSAGE."
}

@Composable
fun FindMeApp(
    viewModel: GameViewModel = viewModel(),
    incomingChallengeToken: String? = null
) {
    val ui by viewModel.ui.collectAsState()
    GameMusic(ui.stage,ui.session.phase)
    val context= LocalContext.current
    val activity=context as? Activity
    var showNewGameDialog by remember { mutableStateOf(false) }
    var billingReady by remember { mutableStateOf(false) }
    var billingMessage by remember { mutableStateOf<String?>(null) }
    val billingRef = remember { arrayOfNulls<PlayBillingController>(1) }
    val billing= remember(viewModel) {
        PlayBillingController(context,
            onPurchase={ purchase ->
                if(purchase.purchaseState==Purchase.PurchaseState.PURCHASED) {
                    val product=purchase.products.firstOrNull() ?: BuildConfig.PLAY_PRODUCT_ID
                    viewModel.verifyPurchase(product,purchase.purchaseToken) { ok ->
                        if(ok) billingRef[0]?.consumeVerifiedPurchase(purchase.purchaseToken) { consumed ->
                            if(!consumed) billingMessage="Payment was verified. Please reopen the game if it does not unlock."
                        }
                    }
                } else billingMessage="Your Google Play payment is still pending."
            },
            onMessage={ billingMessage=it }
        ).also { billingRef[0]=it }
    }
    LaunchedEffect(incomingChallengeToken) {
        if(!incomingChallengeToken.isNullOrBlank()) viewModel.openChallengeInvite(incomingChallengeToken)
    }
    LaunchedEffect(ui.stage) {
        if(ui.stage==GameStage.PAYMENT) billing.connect { billingReady=it }
    }
    DisposableEffect(billing) { onDispose { billing.close() } }

    MaterialTheme(colorScheme=lightColorScheme(primary=Blue,secondary=Yellow,background=Color.White)) {
        Box(Modifier.fillMaxSize()) {
            when(ui.stage) {
                GameStage.HIDER_INTRO -> InstructionScreen(listOf("find-me-have-you-heard.webp","find-me-rules.webp","find-me-how-to-play.webp"),listOf("CLICK NEXT","CLICK NEXT","YES! BEGIN GAME")) { viewModel.completeHiderIntro() }
                GameStage.FINDER_INTRO -> InstructionScreen(listOf("find-me-finder-how-to-play.webp"),listOf("START GAME")) { viewModel.completeFinderIntro() }
                GameStage.REGISTRATION -> RegistrationScreen(ui,viewModel,onNewGame={ showNewGameDialog=true })
                GameStage.PAYMENT -> PaymentScreen(ui,viewModel,billingReady,billingMessage,{
                    if(ui.session.paymentStatus=="paid") billing.refreshPurchases() else activity?.let(billing::purchase)
                },onNewGame={showNewGameDialog=true})
                GameStage.SHARE_LINK -> ShareLinkScreen(ui,viewModel,onNewGame={showNewGameDialog=true})
                GameStage.HIDER_LIVE -> HiderLiveScreen(ui,viewModel,onNewGame={showNewGameDialog=true})
                GameStage.FINDER_ROUNDS -> FinderRoundScreen(ui,viewModel,onNewGame={showNewGameDialog=true})
                GameStage.ROUND_REVEAL -> RoundRevealScreen(ui,onNewGame={showNewGameDialog=true})
                GameStage.WHEEL_ONE -> WheelScreen("I LOVE YOU LIKE…",spinCaption(ui)+" SPIN WHEEL 1",GameRules.wheelOne,ui.busy) { viewModel.recordSpin(1,it) }
                GameStage.WHEEL_TWO -> WheelScreen("AND I LOVE YOU LIKE…",spinCaption(ui)+" NOW SPIN WHEEL 2",GameRules.wheelTwo,ui.busy) { viewModel.recordSpin(2,it) }
                GameStage.SPIN_REVEAL_DELAY -> SpinRevealDelayScreen(onNewGame={showNewGameDialog=true})
                GameStage.SPIN_RESULTS -> SpinResultsScreen(ui,viewModel,onNewGame={showNewGameDialog=true})
                GameStage.WAITING_FOR_PARTNER -> WaitingScreen(ui,viewModel,onNewGame={showNewGameDialog=true})
                GameStage.GAME_COMPLETE -> MessageScreen("GAME COMPLETE","You have completed all six cycles.", "START A NEW GAME") { viewModel.backToRegistration() }
                GameStage.GAME_CANCELLED -> MessageScreen(
                    "THIS GAME HAS ENDED",
                    "The current game has been ended by " + (ui.session.cancelledBy ?: "your partner") + ". Check your WhatsApp if they have started a new game, or you can create a new game.",
                    "CLOSE"
                ) { viewModel.backToRegistration() }
            }
            ui.message?.let { msg ->
                AlertDialog(onDismissRequest=viewModel::clearMessage,title={Text("FIND ME")},text={Text(msg)},confirmButton={TextButton(onClick=viewModel::clearMessage){Text("OK")}})
            }
            billingMessage?.let { msg ->
                AlertDialog(onDismissRequest={billingMessage=null},title={Text("GOOGLE PLAY")},text={Text(msg)},confirmButton={TextButton(onClick={billingMessage=null}){Text("OK")}})
            }
            if(showNewGameDialog) {
                AlertDialog(
                    onDismissRequest={showNewGameDialog=false},
                    title={Text("START NEW GAME?")},
                    text={Text("Do you want to start a new different game? Please note this will stop the current one.")},
                    confirmButton={Button(onClick={showNewGameDialog=false;viewModel.cancelCurrentGame()},colors=ButtonDefaults.buttonColors(containerColor=Blue)){Text("YES, CREATE NEW GAME")}},
                    dismissButton={TextButton(onClick={showNewGameDialog=false}){Text("NO")}}
                )
            }
        }
    }
}

@Composable
private fun GameMusic(stage:GameStage,phase:String) {
    val context=LocalContext.current
    val player= remember {
        runCatching {
            MediaPlayer().apply {
                val descriptor=context.assets.openFd("music.mp3")
                setDataSource(descriptor.fileDescriptor,descriptor.startOffset,descriptor.length)
                descriptor.close()
                isLooping=true
                setVolume(.48f,.48f)
                prepare()
            }
        }.getOrNull()
    }
    LaunchedEffect(stage,phase,player) {
        val shouldPlay=(stage==GameStage.FINDER_ROUNDS && phase=="round_active") ||
            (stage==GameStage.HIDER_LIVE && phase=="round_active") ||
            (stage==GameStage.ROUND_REVEAL && phase=="resolving")
        if(shouldPlay) {
            if(player!=null && !player.isPlaying) runCatching { player.start() }
        } else {
            if(player!=null && player.isPlaying) runCatching { player.pause(); player.seekTo(0) }
        }
    }
    DisposableEffect(player) { onDispose { runCatching { player?.release() } } }
}

@Composable
private fun InstructionScreen(images:List<String>,buttons:List<String>,done:()->Unit) {
    var index by remember { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().background(Color.White).padding(horizontal=10.dp, vertical=12.dp),horizontalAlignment=Alignment.CenterHorizontally) {
        AssetImage(images[index],Modifier.weight(1f).fillMaxWidth())
        GameButton(buttons[index], onClick = {
            if(index<images.lastIndex) index++ else done()
        })
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun RegistrationScreen(ui:GameUiState,vm:GameViewModel,onNewGame:()->Unit) {
    val r=ui.registration
    Box(Modifier.fillMaxSize()) {
        AssetImage("home-screen-background.webp",Modifier.fillMaxSize())
        Column(Modifier.fillMaxSize(),horizontalAlignment=Alignment.CenterHorizontally) {
            AssetImage("opener-image.webp",Modifier.fillMaxWidth().height(255.dp))
            Column(
                Modifier.fillMaxWidth().weight(1f).padding(horizontal=22.dp, vertical=20.dp),
                horizontalAlignment=Alignment.CenterHorizontally,
                verticalArrangement=Arrangement.Center
            ) {
                OutlinedTextField(
                    value=r.name,onValueChange={vm.updateRegistration(r.copy(name=it))},
                    placeholder={Text("WRITE YOUR NAME")},singleLine=true,
                    modifier=Modifier.fillMaxWidth(),
                    shape=RoundedCornerShape(18.dp)
                )
                Spacer(Modifier.height(16.dp))
                OutlinedTextField(
                    value=r.partnerName,onValueChange={vm.updateRegistration(r.copy(partnerName=it))},
                    placeholder={Text("WRITE YOUR PARTNER'S NAME")},singleLine=true,
                    modifier=Modifier.fillMaxWidth(),
                    shape=RoundedCornerShape(18.dp)
                )
                Spacer(Modifier.height(22.dp))
                GameButton(if(ui.busy)"PLEASE WAIT..." else "READY TO HIDE? YES",enabled=!ui.busy,onClick=vm::createChallenge)
                Text("KSh 20 only • 6 FULL GAME CYCLES",color=Navy,fontWeight=FontWeight.Black,modifier=Modifier.padding(top=16.dp))
            }
            AssetImage("mascot.webp",Modifier.fillMaxWidth(.72f).height(145.dp))
        }
    }
}

@Composable
private fun PaymentScreen(ui:GameUiState,vm:GameViewModel,ready:Boolean,message:String?,pay:()->Unit,onNewGame:()->Unit) {
    StageBackground {
        Column(Modifier.fillMaxWidth().padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            AssetImage("mascot-door.webp",Modifier.size(190.dp))
            Text("UNLOCK YOUR GAME",fontSize=25.sp,color=Blue,fontWeight=FontWeight.Black)
            Text("KSh 20 unlocks 6 FULL GAME CYCLES.",color=Navy,modifier=Modifier.padding(vertical=16.dp))
            GameButton(if(ui.busy)"VERIFYING PAYMENT..." else if(ui.session.paymentStatus=="paid") "FINISH GAME SETUP" else "PAY WITH GOOGLE PLAY",enabled=ready&&!ui.busy,onClick=pay)
            if(!ready) Text(message ?: "Connecting to Google Play...",color=Navy,modifier=Modifier.padding(top=10.dp))
            SmallNewGameButton(onNewGame)
        }
    }
}

@Composable
private fun ShareLinkScreen(ui:GameUiState,vm:GameViewModel,onNewGame:()->Unit) {
    val context=LocalContext.current
    Box(Modifier.fillMaxSize()) {
        AssetImage("home-screen-background.webp",Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha=.58f)))
        Column(
            Modifier.fillMaxWidth(.92f).align(Alignment.Center).clip(RoundedCornerShape(28.dp))
                .background(Color(0xFF0755C8)).padding(18.dp),
            horizontalAlignment=Alignment.CenterHorizontally
        ) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){SmallNewGameButton(onNewGame)}
            Row(verticalAlignment=Alignment.CenterVertically) {
                AssetImage("mascot-door.webp",Modifier.weight(1f).height(150.dp))
                Text("YOUR CHALLENGE\nIS READY",color=Color.White,fontSize=24.sp,fontWeight=FontWeight.Black,modifier=Modifier.weight(1f))
            }
            Text("SEND IT TO YOUR PARTNER",color=Color.White,fontWeight=FontWeight.Black,fontSize=20.sp)
            Text(ui.session.shareUrl ?: "",color=Blue,fontWeight=FontWeight.Bold,fontSize=12.sp,
                modifier=Modifier.fillMaxWidth().padding(vertical=14.dp).background(Color.White,RoundedCornerShape(12.dp)).padding(12.dp))
            Button(onClick={
                val send=android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                    type="text/plain";putExtra(android.content.Intent.EXTRA_TEXT,vm.shareMessage())
                }
                context.startActivity(android.content.Intent.createChooser(send,"Share your FIND ME challenge"))
            },modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Color(0xFF19B83A)),shape=RoundedCornerShape(14.dp)) {
                AssetImage("whatsapp-logo.webp",Modifier.size(42.dp))
                Spacer(Modifier.width(8.dp))
                Text("CLICK HERE TO SHARE WITH YOUR PARTNER ON WHATSAPP",color=Color.White,fontWeight=FontWeight.Black)
            }
            Text("THEN COME BACK AND CLICK DONE TO WATCH YOUR PARTNER PLAY",color=Yellow,fontWeight=FontWeight.Black,fontSize=13.sp,modifier=Modifier.padding(top=16.dp))
            TextButton(onClick={vm.startHiderLive()}) { Text("DONE",color=Color.White,fontWeight=FontWeight.Black,fontSize=20.sp) }
        }
    }
}

@Composable
private fun HiderLiveScreen(ui:GameUiState,vm:GameViewModel,onNewGame:()->Unit) {
    StageBackground {
        Column(Modifier.fillMaxSize().padding(14.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){SmallNewGameButton(onNewGame)}
            Text("CYCLE " + ui.session.cycle + " OF 6",color=Blue,fontWeight=FontWeight.Black)
            Text(if(ui.session.phase=="waiting_to_start" || ui.session.phase=="awaiting_finder") "WAITING FOR YOUR PARTNER TO START" else "WATCH YOUR PARTNER PLAY LIVE",color=Navy,fontWeight=FontWeight.Black,fontSize=19.sp)
            Text("ROUND " + ui.session.round + " / 10",color=Blue,fontWeight=FontWeight.Bold)
            Row(Modifier.fillMaxSize(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.Center) {
                Box(Modifier.weight(1f),contentAlignment=Alignment.Center) {
                    AssetImage("mascot-door.webp",Modifier.fillMaxWidth().heightIn(max=380.dp))
                }
                Box(Modifier.width(15.dp).height(220.dp).clip(RoundedCornerShape(12.dp)).background(Color.White)) {
                    Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().fillMaxHeight(ui.secondsLeft/8f).background(Yellow))
                }
            }
        }
    }
}

@Composable
private fun FinderRoundScreen(ui:GameUiState,vm:GameViewModel,onNewGame:()->Unit) {
    StageBackground {
        Column(Modifier.fillMaxSize().padding(horizontal=12.dp,vertical=10.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween,verticalAlignment=Alignment.CenterVertically) {
                Text("CYCLE " + ui.session.cycle + " OF 6",color=Blue,fontWeight=FontWeight.Black)
                SmallNewGameButton(onNewGame)
            }
            Text("WHERE IS YOUR PARTNER?",fontSize=22.sp,color=Navy,fontWeight=FontWeight.Black)
            Text("ROUND " + ui.session.round + " / 10",color=Blue,fontWeight=FontWeight.Bold)
            Text(ui.secondsLeft.toString(),fontSize=42.sp,color=Blue,fontWeight=FontWeight.Black)
            AnimatedVisibility(visible=true,enter=scaleIn(),modifier=Modifier.weight(1f)) {
                LazyVerticalGrid(columns=GridCells.Fixed(3),modifier=Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp),verticalArrangement=Arrangement.spacedBy(8.dp),userScrollEnabled=true) {
                    items((0 until ui.session.doorCount).toList()) { door ->
                        AssetImage("door.webp",Modifier.fillMaxWidth().height(105.dp).clickable(enabled=!ui.busy) { vm.selectDoor(door) })
                    }
                }
            }
        }
    }
}

@Composable
private fun RoundRevealScreen(ui:GameUiState,onNewGame:()->Unit) {
    StageBackground {
        Column(Modifier.fillMaxSize().padding(12.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){SmallNewGameButton(onNewGame)}
            Text("ROUND " + ui.session.round + " RESULT",color=Blue,fontWeight=FontWeight.Black,fontSize=22.sp)
            if(ui.session.role==LocalRole.HIDER) {
                var visible by remember(ui.session.cycle,ui.session.round) { mutableStateOf(true) }
                LaunchedEffect(ui.session.cycle,ui.session.round) { delay(1150); visible=false }
                AnimatedVisibility(visible,enter=scaleIn(),exit=scaleOut(),modifier=Modifier.weight(1f).fillMaxWidth()) {
                    Box(Modifier.fillMaxSize(),contentAlignment=Alignment.Center) {
                        AssetImage("mascot-door.webp",Modifier.fillMaxWidth().heightIn(max=380.dp))
                        AssetImage(if(ui.session.roundResult=="FOUND") "found.webp" else "lost.webp",Modifier.fillMaxWidth(.66f).height(150.dp))
                    }
                }
            } else {
                var visible by remember(ui.session.cycle,ui.session.round) { mutableStateOf(true) }
                LaunchedEffect(ui.session.cycle,ui.session.round) { delay(1050); visible=false }
                AnimatedVisibility(visible,enter=scaleIn(),exit=scaleOut(),modifier=Modifier.weight(1f)) {
                    LazyVerticalGrid(columns=GridCells.Fixed(3),modifier=Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(5.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                        items((0 until ui.session.doorCount).toList()) { door -> RevealDoor(door,ui) }
                    }
                }
            }
            Text(if(ui.session.roundResult=="FOUND") "FOUND!" else "NOT FOUND!",color=if(ui.session.roundResult=="FOUND") Color(0xFF1A9D42) else Color.Red,fontWeight=FontWeight.Black,fontSize=25.sp)
        }
    }
}

@Composable
private fun RevealDoor(index:Int,ui:GameUiState) {
    Box(Modifier.size(width=95.dp,height=135.dp),contentAlignment=Alignment.Center) {
        AssetImage("door.webp",Modifier.fillMaxSize())
        if(ui.session.correctDoor==index) AssetImage("mascot.webp",Modifier.size(72.dp))
        if(ui.session.selectedDoor==index && ui.session.roundResult=="NOT FOUND") AssetImage("wrong.webp",Modifier.size(48.dp))
        if(ui.session.selectedDoor==index && ui.session.roundResult=="FOUND") AssetImage("found.webp",Modifier.size(62.dp))
    }
}

@Composable
private fun WheelScreen(title:String,subtitle:String,foods:List<Food>,saving:Boolean,onStop:(Int)->Unit) {
    val rotation=remember { Animatable(Random.nextFloat()*360f) }
    val scope=rememberCoroutineScope()
    var spinning by remember { mutableStateOf(false) }
    var spinStarted by remember { mutableLongStateOf(0L) }
    var stopped by remember { mutableStateOf(false) }
    var secondsLeft by remember { mutableIntStateOf(8) }

    suspend fun stopWheel() {
        if(stopped) return
        stopped=true
        spinning=false
        secondsLeft=0
        rotation.animateTo(rotation.value+Random.nextInt(65,220),tween(650))
        val normalized=((360f-(rotation.value%360f))%360f+360f)%360f
        val chosen=kotlin.math.floor(normalized/(360f/foods.size)).toInt().coerceIn(0,foods.lastIndex)
        onStop(chosen)
    }
    LaunchedEffect(spinning,spinStarted) {
        if(spinning) while(spinning) rotation.animateTo(rotation.value+360f,tween(1050,easing=LinearEasing))
    }
    LaunchedEffect(spinStarted) {
        if(spinStarted>0L) {
            for(second in 8 downTo 1) {
                delay(1000)
                if(!spinning) return@LaunchedEffect
                secondsLeft=second-1
            }
            if(spinning) stopWheel()
        }
    }

    StageBackground {
        Column(Modifier.fillMaxSize().padding(14.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center) {
            Text(title,color=Purple,fontSize=25.sp,fontWeight=FontWeight.Black)
            Text(subtitle,color=Blue,fontWeight=FontWeight.Bold)
            Spacer(Modifier.height(12.dp))
            Box(Modifier.size(330.dp),contentAlignment=Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) {
                    val sweep=360f/foods.size
                    for(i in foods.indices) drawArc(WheelColors[i%WheelColors.size],rotation.value+i*sweep-90f,sweep,true)
                    val native=drawContext.canvas.nativeCanvas
                    val labelPaint=Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color=android.graphics.Color.BLACK
                        textAlign=Paint.Align.CENTER
                        typeface=Typeface.create("sans-serif-condensed",Typeface.BOLD)
                        textSize=if(foods.size>16) 8.5f else 12f
                    }
                    val cx=size.width/2f
                    val cy=size.height/2f
                    val labelRadius=size.minDimension*(if(foods.size>16) .335f else .34f)
                    foods.forEachIndexed { i, food ->
                        val middle=rotation.value+i*sweep+sweep/2f-90f
                        val radians=Math.toRadians(middle.toDouble())
                        val x=cx+(kotlin.math.cos(radians)*labelRadius).toFloat()
                        val y=cy+(kotlin.math.sin(radians)*labelRadius).toFloat()
                        native.save()
                        native.rotate(middle+90f,x,y)
                        val words=food.name.split(" ")
                        val lines=if(foods.size>16) words.chunked(2).map { it.joinToString(" ") }.take(3) else listOf(food.name)
                        val lineHeight=labelPaint.textSize*1.05f
                        lines.forEachIndexed { line, value ->
                            native.drawText(value,x,y+(line-(lines.size-1)/2f)*lineHeight,labelPaint)
                        }
                        native.restore()
                    }
                    drawCircle(Color(0xFFD89B13),style=androidx.compose.ui.graphics.drawscope.Stroke(13.dp.toPx()))
                    for(bulb in 0 until 32) {
                        val angle=Math.toRadians((bulb*360.0/32.0)-90.0)
                        val center=androidx.compose.ui.geometry.Offset(
                            size.width/2+(kotlin.math.cos(angle)*(size.minDimension*.485f)).toFloat(),
                            size.height/2+(kotlin.math.sin(angle)*(size.minDimension*.485f)).toFloat()
                        )
                        drawCircle(Color(0xFFFFF0B8),radius=3.1.dp.toPx(),center=center)
                        drawCircle(Color(0xFFFFD45A),radius=1.5.dp.toPx(),center=center)
                    }
                    drawCircle(Color(0xFF174EA6),radius=size.minDimension*.12f)
                    drawCircle(Color(0xFFD89B13),radius=size.minDimension*.12f,style=androidx.compose.ui.graphics.drawscope.Stroke(4.dp.toPx()))
                    drawCircle(Yellow,radius=size.minDimension*.078f)
                }
                foods.forEachIndexed { i, food ->
                    val sweep=360f/foods.size
                    val angle=Math.toRadians((rotation.value+i*sweep+sweep/2f-90f).toDouble())
                    val radius=if(foods.size>16) 112f else 108f
                    val iconSize=if(foods.size>16) 25.dp else 38.dp
                    Box(Modifier.offset(x=(kotlin.math.cos(angle)*radius).dp,y=(kotlin.math.sin(angle)*radius).dp).size(iconSize),contentAlignment=Alignment.Center) {
                        AssetImage(food.asset,Modifier.fillMaxSize())
                    }
                }
                AssetImage("website/find-me-logo-mascot.webp",Modifier.size(64.dp))
                Canvas(Modifier.fillMaxSize()) {
                    val x=size.width/2
                    val path=androidx.compose.ui.graphics.Path().apply {
                        moveTo(x,0f);lineTo(x-18.dp.toPx(),34.dp.toPx());lineTo(x+18.dp.toPx(),34.dp.toPx());close()
                    }
                    drawPath(path,Color(0xFF00B85A))
                }
            }
            Text(secondsLeft.toString(),fontSize=26.sp,color=Blue,fontWeight=FontWeight.Black,modifier=Modifier.padding(top=10.dp))
            GameButton(
                if(saving) "SAVING RESULT..." else if(spinning) "STOP SPIN" else if(stopped) "SPIN AGAIN" else "SPIN WHEEL",
                enabled=!saving,
                onClick={
                    if(spinning) scope.launch { stopWheel() }
                    else if(!saving) { stopped=false;secondsLeft=8;spinStarted=System.currentTimeMillis();spinning=true }
                }
            )
            Text("If the 8-second timer runs out, the wheel stops automatically.",color=Navy,modifier=Modifier.padding(top=10.dp))
        }
    }
}

@Composable
private fun SpinRevealDelayScreen(onNewGame:()->Unit) {
    StageBackground {
        Column(Modifier.fillMaxSize().padding(18.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){SmallNewGameButton(onNewGame)}
            AssetImage("mascot-door.webp",Modifier.size(190.dp))
            Text("GETTING YOUR I LOVE YOU LIKE… RESULT READY.",color=Blue,fontSize=22.sp,fontWeight=FontWeight.Black)
        }
    }
}

@Composable
private fun SpinResultsScreen(ui:GameUiState,vm:GameViewModel,onNewGame:()->Unit) {
    val one=GameRules.wheelOne.getOrNull(ui.session.wheelOneIndex ?: -1)
    val two=GameRules.wheelTwo.getOrNull(ui.session.wheelTwoIndex ?: -1)
    Box(Modifier.fillMaxSize()) {
        AssetImage("background.webp",Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha=.62f)))
        Column(Modifier.fillMaxWidth(.94f).align(Alignment.Center).padding(8.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){SmallNewGameButton(onNewGame)}
            Box(Modifier.fillMaxWidth(),contentAlignment=Alignment.Center) {
                AssetImage("spin-results-popup-card.webp",Modifier.fillMaxWidth().height(430.dp))
                Column(Modifier.fillMaxWidth(.88f),horizontalAlignment=Alignment.CenterHorizontally) {
                    Text("I LOVE YOU LIKE…",color=Blue,fontWeight=FontWeight.Black,fontSize=21.sp)
                    Row(horizontalArrangement=Arrangement.SpaceEvenly,verticalAlignment=Alignment.CenterVertically) {
                        FoodResult(one?.asset,one?.name,Modifier.weight(1f))
                        Text("+",fontSize=30.sp,color=Purple,fontWeight=FontWeight.Black)
                        FoodResult(two?.asset,two?.name,Modifier.weight(1f))
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            if(ui.session.role==LocalRole.FINDER) GameButton(if(ui.session.cycle>=6) "FINISH GAME" else "YOUR TURN TO HIDE",onClick={vm.startNextCycle()})
            else GameButton("CLICK HERE TO WAIT YOUR TURN TO FIND",onClick={vm.waitForPartner()})
        }
    }
}

@Composable
private fun FoodResult(asset:String?,name:String?,modifier:Modifier) {
    Column(modifier.padding(6.dp),horizontalAlignment=Alignment.CenterHorizontally) {
        if(asset!=null) AssetImage(asset,Modifier.fillMaxWidth().height(115.dp))
        Text(name ?: "",color=Navy,fontWeight=FontWeight.Black,fontSize=13.sp)
    }
}

@Composable
private fun WaitingScreen(ui:GameUiState,vm:GameViewModel,onNewGame:()->Unit) {
    StageBackground {
        Column(Modifier.fillMaxSize().padding(18.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){SmallNewGameButton(onNewGame)}
            Spacer(Modifier.weight(1f))
            AssetImage("mascot-door.webp",Modifier.fillMaxWidth().height(250.dp))
            Text("WAITING FOR YOUR PARTNER",fontSize=24.sp,color=Blue,fontWeight=FontWeight.Black)
            Text("When your partner presses YOUR TURN TO HIDE, your screen will automatically become the Finder screen.",color=Navy)
            Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
private fun MessageScreen(title:String,body:String,button:String,action:()->Unit) {
    StageBackground { Column(Modifier.align(Alignment.Center).padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally) {
        Text(title,color=Blue,fontSize=25.sp,fontWeight=FontWeight.Black)
        Text(body,color=Navy,modifier=Modifier.padding(vertical=20.dp))
        GameButton(button,onClick=action)
    } }
}

@Composable
private fun StageBackground(content:@Composable BoxScope.()->Unit) {
    Box(Modifier.fillMaxSize()) {
        AssetImage("background.webp",Modifier.fillMaxSize())
        content()
    }
}

@Composable
private fun SmallNewGameButton(onClick:()->Unit) {
    TextButton(onClick=onClick,contentPadding=PaddingValues(horizontal=9.dp,vertical=2.dp)) {
        Text("START NEW GAME?",fontSize=11.sp,color=Blue,fontWeight=FontWeight.Bold)
    }
}

@Composable
private fun GameButton(text:String,enabled:Boolean=true,onClick:()->Unit) {
    Button(onClick=onClick,enabled=enabled,modifier=Modifier.fillMaxWidth(),shape=RoundedCornerShape(14.dp),colors=ButtonDefaults.buttonColors(containerColor=Blue)) {
        Text(text,color=Color.White,fontWeight=FontWeight.Black,modifier=Modifier.padding(vertical=5.dp))
    }
}

@Composable
private fun AssetImage(path:String,modifier:Modifier=Modifier) {
    val context= LocalContext.current
    val bitmap= remember(path) { runCatching { context.assets.open(path).use(BitmapFactory::decodeStream) }.getOrNull() }
    if(bitmap!=null) Image(bitmap.asImageBitmap(),contentDescription=null,modifier=modifier)
    else Box(modifier.background(Color(0xFFE9EFFA)),contentAlignment=Alignment.Center){Text("Missing asset: "+path,color=Navy)}
}
