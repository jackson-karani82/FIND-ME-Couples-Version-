package ke.co.findme.couples.game

enum class LocalRole { HIDER, FINDER }
enum class GameStage {
    HIDER_INTRO, REGISTRATION, PAYMENT, SHARE_LINK, HIDER_LIVE,
    FINDER_INTRO, FINDER_ROUNDS, ROUND_REVEAL, WHEEL_ONE, WHEEL_TWO, SPIN_REVEAL_DELAY,
    SPIN_RESULTS, WAITING_FOR_PARTNER, GAME_COMPLETE, GAME_CANCELLED
}
data class Registration(val name:String="",val partnerName:String="",val phoneNumber:String="")
data class Session(
    val challengeId:String?=null,
    val challengeToken:String?=null,
    val ownerKey:String?=null,
    val finderAccessKey:String?=null,
    val initialRole:LocalRole=LocalRole.HIDER,
    val role:LocalRole=LocalRole.HIDER,
    val cycle:Int=1,
    val round:Int=1,
    val phase:String="",
    val roundResult:String?=null,
    val outcomeResult:String?=null,
    val selectedDoor:Int?=null,
    val correctDoor:Int?=null,
    val doorCount:Int=12,
    val deadline:String?=null,
    val wheelOneIndex:Int?=null,
    val wheelTwoIndex:Int?=null,
    val cancelledBy:String?=null,
    val shareUrl:String?=null,
    val shareCode:String?=null,
    val paymentStatus:String="pending"
)
data class GameUiState(
    val registration:Registration=Registration(),
    val session:Session=Session(),
    val stage:GameStage=GameStage.HIDER_INTRO,
    val busy:Boolean=false,
    val secondsLeft:Int=8,
    val message:String?=null
)
