package ke.co.findme.couples.game

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import ke.co.findme.couples.data.CouplesGameApi
import ke.co.findme.couples.data.DeviceSecrets
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.security.SecureRandom
import android.util.Base64
import java.text.SimpleDateFormat
import java.util.Locale

class GameViewModel(app: Application) : AndroidViewModel(app) {
    private val api = CouplesGameApi()
    private val secrets = DeviceSecrets(app)
    private val random = SecureRandom()
    private val _ui = MutableStateFlow(GameUiState())
    val ui: StateFlow<GameUiState> = _ui.asStateFlow()
    private var pollingJob: Job? = null
    private var transitionKey: String? = null
    private var timeoutKey: String? = null
    private var startRequestedKey: String? = null
    private var waitingByChoice = false
    private var resultRevealCycle: Int? = null
    private var resultRevealAt: Long = 0L

    init {
        val saved = secrets.get("active_session")
        if (!saved.isNullOrBlank()) runCatching {
            val s = JSONObject(saved)
            val session = Session(
                challengeId=s.optString("challengeId").takeIf { it.isNotBlank() },
                challengeToken=s.optString("challengeToken").takeIf { it.isNotBlank() },
                ownerKey=s.optString("ownerKey").takeIf { it.isNotBlank() },
                finderAccessKey=s.optString("finderAccessKey").takeIf { it.isNotBlank() },
                initialRole=if (s.optString("initialRole")=="FINDER") LocalRole.FINDER else LocalRole.HIDER,
                role=if (s.optString("role")=="FINDER") LocalRole.FINDER else LocalRole.HIDER,
                cycle=s.optInt("cycle",1), round=s.optInt("round",1),
                phase=s.optString("phase"),
                outcomeResult=s.optString("outcomeResult").takeIf { it.isNotBlank() },
                paymentStatus=s.optString("paymentStatus","pending"),
                shareUrl=s.optString("shareUrl").takeIf { it.isNotBlank() },
                shareCode=s.optString("shareCode").takeIf { it.isNotBlank() },
                wheelOneIndex=s.optInt("wheelOneIndex",-1).takeIf { it>=0 },
                wheelTwoIndex=s.optInt("wheelTwoIndex",-1).takeIf { it>=0 }
            )
            _ui.value = _ui.value.copy(session=session,stage=GameStage.WAITING_FOR_PARTNER)
            val restoredStage = when {
                session.challengeToken != null && session.initialRole==LocalRole.HIDER -> GameStage.SHARE_LINK
                session.initialRole==LocalRole.HIDER && session.paymentStatus=="pending" -> GameStage.PAYMENT
                session.initialRole==LocalRole.HIDER && session.phase=="waiting_to_start" -> GameStage.HIDER_LIVE
                else -> GameStage.WAITING_FOR_PARTNER
            }
            _ui.value = _ui.value.copy(session=session.copy(shareUrl=session.challengeToken?.let { "https://findmefunchallenge.com/challenge?challenge="+it }),stage=restoredStage)
            if (session.challengeId != null) {
                if(session.initialRole==LocalRole.HIDER && session.challengeToken!=null && session.shareCode!=null && session.paymentStatus=="paid") {
                    viewModelScope.launch {
                        runCatching {
                            api.post("issue_native_link",mapOf(
                                "challenge_id" to session.challengeId!!,
                                "owner_key" to session.ownerKey.orEmpty(),
                                "challenge_token" to session.challengeToken!!,
                                "share_code" to session.shareCode!!
                            ))
                        }.onFailure { message(it.message ?: "Your invitation link needs to be restored.") }
                    }
                }
                startPolling()
            }
        }
        else _ui.value = _ui.value.copy(
            stage=if (secrets.getFlag("hider_intro_done")) GameStage.REGISTRATION else GameStage.HIDER_INTRO
        )
    }

    fun updateRegistration(value: Registration) { _ui.value = _ui.value.copy(registration=value,message=null) }
    fun completeHiderIntro() {
        secrets.putFlag("hider_intro_done",true)
        _ui.value = _ui.value.copy(stage=GameStage.REGISTRATION)
    }
    fun completeFinderIntro() {
        secrets.putFlag("finder_intro_done",true)
        startFirstFinderRound()
    }
    fun clearMessage() { _ui.value = _ui.value.copy(message=null) }

    fun createChallenge() {
        val r=_ui.value.registration
        if(r.name.isBlank()||r.partnerName.isBlank()) {
            message("Enter your name and your partner's name.")
            return
        }
        viewModelScope.launch {
            busy(true)
            try {
                val owner=secrets.get("owner_key") ?: secureKey().also { secrets.put("owner_key",it) }
                val result=api.post("create_native_challenge",mapOf(
                    "owner_key" to owner,"hider_name" to r.name.trim(),
                    "finder_name" to r.partnerName.trim(),"phone_number" to ""
                ))
                val s=Session(challengeId=result.getString("challenge_id"),ownerKey=owner,role=LocalRole.HIDER,initialRole=LocalRole.HIDER,paymentStatus="pending")
                saveSession(s)
                _ui.value=_ui.value.copy(session=s,stage=GameStage.PAYMENT,busy=false)
            } catch(e:Exception) { busy(false); message(e.message ?: "Could not create your challenge.") }
        }
    }

    fun verifyPurchase(productId:String,purchaseToken:String,onVerified:(Boolean)->Unit={}) {
        val s=_ui.value.session
        val id=s.challengeId ?: return message("Your challenge could not be found.")
        val owner=s.ownerKey ?: return message("Your private game identity is missing.")
        viewModelScope.launch {
            busy(true)
            try {
                val verified=api.post("verify_play_purchase",mapOf(
                    "challenge_id" to id,"owner_key" to owner,
                    "product_id" to productId,"purchase_token" to purchaseToken
                ))
                if(!verified.optBoolean("paid")) error("Google Play payment has not been confirmed.")
                val token=s.challengeToken ?: secureKey()
                val shareCode=s.shareCode ?: secureKey().filter { it.isLetterOrDigit() }.take(10).uppercase()
                val url="https://findmefunchallenge.com/challenge?challenge="+token
                val prepared=s.copy(challengeToken=token,shareUrl=url,shareCode=shareCode,paymentStatus="paid")
                saveSession(prepared)
                _ui.value=_ui.value.copy(session=prepared)
                val link=api.post("issue_native_link",mapOf(
                    "challenge_id" to id,"owner_key" to owner,
                    "challenge_token" to token,"share_code" to shareCode
                ))
                if(!link.optBoolean("ready")) error("Your invitation link could not be generated.")
                val next=prepared.copy(shareUrl=url)
                saveSession(next)
                _ui.value=_ui.value.copy(session=next,stage=GameStage.SHARE_LINK,busy=false)
                onVerified(true)
            } catch(e:Exception) { busy(false); message(e.message ?: "Purchase verification failed."); onVerified(false) }
        }
    }

    fun openChallengeInvite(token:String) {
        if(token.isBlank()) return
        val existing=_ui.value.session
        if(existing.challengeToken==token && existing.challengeId!=null) {
            if(!secrets.getFlag("finder_intro_done")) _ui.value=_ui.value.copy(stage=GameStage.FINDER_INTRO)
            else startPolling()
            return
        }
        viewModelScope.launch {
            busy(true)
            try {
                val status=api.post("public_status",mapOf("challenge_token" to token))
                if(!status.optBoolean("available")) error("This challenge is no longer available.")
                val owner=secrets.get("owner_key") ?: secureKey().also { secrets.put("owner_key",it) }
                val access=secureKey()
                val claim=api.post("claim",mapOf(
                    "challenge_token" to token,"finder_owner_key" to owner,
                    "finder_access_key" to access
                ))
                val st=claim.getJSONObject("state")
                val session=Session(
                    challengeId=st.getString("id"),challengeToken=token,
                    ownerKey=owner,finderAccessKey=access,
                    initialRole=LocalRole.FINDER,role=LocalRole.FINDER
                )
                saveSession(session)
                _ui.value=_ui.value.copy(
                    session=session,busy=false,
                    registration=Registration(name=st.optString("finder_name"),partnerName=st.optString("hider_name"))
                )
                if(!secrets.getFlag("finder_intro_done")) _ui.value=_ui.value.copy(stage=GameStage.FINDER_INTRO)
                else { startPolling(); startFirstFinderRound() }
            } catch(e:Exception) { busy(false); message(e.message ?: "Could not open this challenge.") }
        }
    }

    private fun startFirstFinderRound() {
        val s=_ui.value.session
        val id=s.challengeId ?: return
        val key=currentFinderKey(s,s.cycle)
        if(key.isBlank()) return message("Your Finder session key is missing.")
        val requestKey=s.cycle.toString()+":"+s.round
        if(startRequestedKey==requestKey) return
        startRequestedKey=requestKey
        viewModelScope.launch {
            try {
                api.post("start_round",mapOf("challenge_id" to id,"finder_access_key" to key))
                startPolling()
            } catch(e:Exception) { startRequestedKey=null; message(e.message ?: "The first round could not start."); startPolling() }
        }
    }

    fun startHiderLive() { _ui.value=_ui.value.copy(stage=GameStage.HIDER_LIVE); startPolling() }
    fun shareMessage():String {
        val s=_ui.value.session
        return "I made you a FIND ME challenge ❤️\nOpen this link and let's play:\n"+(s.shareUrl ?: "")
    }

    fun selectDoor(door:Int) {
        val s=_ui.value.session
        val key=currentFinderKey(s,s.cycle)
        val id=s.challengeId ?: return
        viewModelScope.launch {
            busy(true)
            try {
                api.post("select_door",mapOf("challenge_id" to id,"finder_access_key" to key,"door" to door))
                pollState()
                busy(false)
            } catch(e:Exception) { busy(false); message(e.message ?: "That door could not be selected."); pollState() }
        }
    }

    fun recordSpin(wheel:Int,index:Int) {
        val s=_ui.value.session
        val id=s.challengeId ?: return
        val owner=s.ownerKey ?: return message("Your player identity is missing.")
        viewModelScope.launch {
            busy(true)
            try {
                api.post("record_spin_result",mapOf(
                    "challenge_id" to id,"actor_key" to owner,
                    "wheel" to wheel.toString(),"result_index" to index.toString()
                ))
                val next=if(wheel==1) s.copy(wheelOneIndex=index) else s.copy(wheelTwoIndex=index)
                saveSession(next)
                _ui.value=_ui.value.copy(session=next,stage=if(wheel==1) GameStage.WHEEL_TWO else GameStage.SPIN_REVEAL_DELAY,busy=false)
                pollState()
            } catch(e:Exception) { busy(false); message(e.message ?: "The wheel result could not be saved.") }
        }
    }

    fun startNextCycle() {
        val s=_ui.value.session
        val id=s.challengeId ?: return
        val key=currentFinderKey(s,s.cycle)
        viewModelScope.launch {
            busy(true)
            try {
                api.post("start_next_cycle",mapOf("challenge_id" to id,"finder_access_key" to key))
                _ui.value=_ui.value.copy(busy=false)
                pollState()
            } catch(e:Exception) { busy(false); message(e.message ?: "The next cycle could not start.") }
        }
    }

    fun waitForPartner() { waitingByChoice=true; _ui.value=_ui.value.copy(stage=GameStage.WAITING_FOR_PARTNER) }

    fun cancelCurrentGame() {
        val s=_ui.value.session
        val id=s.challengeId ?: return backToRegistration()
        val owner=s.ownerKey ?: return message("Your player identity is missing.")
        val name=_ui.value.registration.name.ifBlank { if(s.initialRole==LocalRole.HIDER) "PLAYER" else "PARTNER" }
        viewModelScope.launch {
            busy(true)
            try {
                api.post("cancel_native_game",mapOf("challenge_id" to id,"actor_key" to owner,"actor_name" to name))
                clearSession()
                _ui.value=_ui.value.copy(stage=GameStage.REGISTRATION,busy=false)
            } catch(e:Exception) { busy(false); message(e.message ?: "The current game could not be cancelled.") }
        }
    }

    fun backToRegistration() { clearSession(); _ui.value=_ui.value.copy(registration=Registration(),stage=GameStage.REGISTRATION) }

    private fun startPolling() {
        if(pollingJob?.isActive==true) return
        pollingJob=viewModelScope.launch {
            while(true) {
                pollState()
                delay(850)
            }
        }
    }

    private suspend fun pollState() {
        val s=_ui.value.session
        val id=s.challengeId ?: return
        val owner=s.ownerKey ?: return
        try {
            val response=api.post("state",mapOf(
                "challenge_id" to id,"key" to owner,
                "alternate_key" to (s.finderAccessKey ?: "")
            ))
            val state=response.getJSONObject("state")
            val cycle=state.optInt("current_cycle",1)
            val round=state.optInt("current_round",1)
            val role=if(state.optString("viewer")=="finder") LocalRole.FINDER else LocalRole.HIDER
            val phase=state.optString("phase")
            val spins=state.optJSONObject("spin_results")
            val one=if(spins?.has("wheel_1")==true) spins.optInt("wheel_1") else null
            val two=if(spins?.has("wheel_2")==true) spins.optInt("wheel_2") else null
            val next=s.copy(
                role=role,cycle=cycle,round=round,phase=phase,
                roundResult=state.optString("round_result").takeIf { it.isNotBlank() && it!="null" },
                outcomeResult=state.optString("outcome_result").takeIf { it.isNotBlank() && it!="null" },
                selectedDoor=if(state.isNull("selected_door")) null else state.optInt("selected_door"),
                correctDoor=if(state.isNull("correct_door")) null else state.optInt("correct_door"),
                doorCount=state.optInt("door_count",12),
                deadline=state.optString("round_deadline_at").takeIf { it.isNotBlank() && it!="null" },
                wheelOneIndex=one,wheelTwoIndex=two,
                cancelledBy=state.optString("cancelled_by_name").takeIf { it.isNotBlank() && it!="null" }
            )
            saveSession(next)
            if(phase!="cycle_outcome") {
                waitingByChoice=false
                resultRevealCycle=null
                resultRevealAt=0L
            }
            val localNames=if(next.initialRole==LocalRole.HIDER)
                Registration(name=state.optString("hider_name"),partnerName=state.optString("finder_name"),phoneNumber=_ui.value.registration.phoneNumber)
            else Registration(name=state.optString("finder_name"),partnerName=state.optString("hider_name"),phoneNumber=_ui.value.registration.phoneNumber)
            val stage=when(phase) {
                "forfeited" -> GameStage.GAME_CANCELLED
                "completed" -> GameStage.GAME_COMPLETE
                "cycle_outcome" -> {
                    val result=state.optString("outcome_result")
                    val loser=if(cycle % 2 == 1) {
                        if(result=="FOUND") LocalRole.HIDER else LocalRole.FINDER
                    } else {
                        if(result=="FOUND") LocalRole.FINDER else LocalRole.HIDER
                    }
                    when {
                        one==null -> if(role==loser) GameStage.WHEEL_ONE else GameStage.WAITING_FOR_PARTNER
                        two==null -> if(role==loser) GameStage.WHEEL_TWO else GameStage.WAITING_FOR_PARTNER
                        waitingByChoice -> GameStage.WAITING_FOR_PARTNER
                        else -> {
                            if(resultRevealCycle!=cycle) {
                                resultRevealCycle=cycle
                                resultRevealAt=System.currentTimeMillis()+900L
                                viewModelScope.launch { delay(900); pollState() }
                            }
                            if(System.currentTimeMillis()>=resultRevealAt) GameStage.SPIN_RESULTS else GameStage.SPIN_REVEAL_DELAY
                        }
                    }
                }
                "resolving" -> GameStage.ROUND_REVEAL
                "round_active" -> if(role==LocalRole.FINDER) GameStage.FINDER_ROUNDS else GameStage.HIDER_LIVE
                "waiting_to_start" -> if(role==LocalRole.FINDER) {
                    if(!secrets.getFlag("finder_intro_done")) GameStage.FINDER_INTRO else GameStage.FINDER_ROUNDS
                } else GameStage.HIDER_LIVE
                else -> _ui.value.stage
            }
            val seconds=state.optString("round_deadline_at").let {
                if(it.isBlank()||it=="null") 0 else runCatching {
                    val normalized=it.replace(Regex("\\.(\\d{1,3})\\d*(?=[+Z-])")) { match -> "." + match.groupValues[1].padEnd(3, '0') }
                    val parsed=runCatching {
                        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSXXX",Locale.US).apply { isLenient=false }.parse(normalized)
                    }.getOrNull() ?: SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX",Locale.US).apply { isLenient=false }.parse(normalized)
                    (((parsed.time-System.currentTimeMillis()).coerceAtLeast(0)/1000).toInt()+1)
                }.getOrDefault(0)
            }
            _ui.value=_ui.value.copy(session=next,stage=stage,secondsLeft=seconds.coerceIn(0,8),registration=localNames)
            if(phase=="waiting_to_start" && role==LocalRole.FINDER && secrets.getFlag("finder_intro_done")) {
                startFirstFinderRound()
            }
            if(phase=="round_active" && role==LocalRole.FINDER && seconds<=0) {
                val key=cycle.toString()+":"+round
                if(timeoutKey!=key) {
                    timeoutKey=key
                    runCatching { api.post("timeout_round",mapOf("challenge_id" to id,"finder_access_key" to currentFinderKey(next,cycle))) }
                        .onFailure { timeoutKey=null }
                }
            }
            if(phase=="resolving" && role==LocalRole.FINDER) {
                val key=cycle.toString()+":"+round
                if(transitionKey!=key) {
                    transitionKey=key
                    viewModelScope.launch {
                        delay(2200)
                        runCatching { api.post("advance",mapOf("challenge_id" to id,"finder_access_key" to currentFinderKey(next,cycle))) }
                        transitionKey=null
                        pollState()
                    }
                }
            }
        } catch(e:Exception) {
            // Keep the last rendered screen during short network interruptions.
        }
    }

    private fun currentFinderKey(s:Session,cycle:Int):String {
        // The invitation claim creates a separate Finder access key for cycle 1.
        // Every later cycle uses the current Finder's persistent owner key.
        return if(cycle==1 && s.initialRole==LocalRole.FINDER) s.finderAccessKey.orEmpty()
        else s.ownerKey.orEmpty()
    }

    private fun saveSession(s:Session) {
        val json=JSONObject()
            .put("challengeId",s.challengeId).put("challengeToken",s.challengeToken)
            .put("ownerKey",s.ownerKey).put("finderAccessKey",s.finderAccessKey)
            .put("initialRole",s.initialRole.name).put("role",s.role.name)
            .put("cycle",s.cycle).put("round",s.round).put("phase",s.phase)
            .put("shareUrl",s.shareUrl).put("shareCode",s.shareCode).put("paymentStatus",s.paymentStatus)
            .put("outcomeResult",s.outcomeResult)
            .put("wheelOneIndex",s.wheelOneIndex ?: -1).put("wheelTwoIndex",s.wheelTwoIndex ?: -1)
        secrets.put("active_session",json.toString())
    }
    private fun clearSession() {
        pollingJob?.cancel(); pollingJob=null
        secrets.clear("active_session")
        waitingByChoice=false
        _ui.value=_ui.value.copy(session=Session(),stage=GameStage.REGISTRATION)
    }
    private fun secureKey():String {
        val bytes=ByteArray(32).also(random::nextBytes)
        return Base64.encodeToString(bytes,Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }
    private fun busy(value:Boolean) { _ui.value=_ui.value.copy(busy=value) }
    private fun message(value:String) { _ui.value=_ui.value.copy(message=value) }

    override fun onCleared() { pollingJob?.cancel(); super.onCleared() }
}
