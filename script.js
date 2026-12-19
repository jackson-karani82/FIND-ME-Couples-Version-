const GAME_URL = 'https://iltfoljxwntneonaztxa.supabase.co/functions/v1/couples-game';
const MPESA_URL = 'https://iltfoljxwntneonaztxa.supabase.co/functions/v1/couples-mpesa';
const ROUND_SEQUENCE = [12,11,10,9,8,7,6,5,4,3];
const TOTAL_CYCLES = 6;
const ROUND_SECONDS = 8;

// The order below is the exact order of the supplied You Owe Me assets.
const OWE_CARDS = [
  'FIND-ME-FUN-CHALLENGE-You-Owe-Me-Card-10-I-love-you-hopping.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Calling-Me Baby.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-First-Moment-of-Love.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Forever-Love-Mascot- Sticker.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Funny-dance-style.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Prayerful-Yellow-Mascots-Sticker.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Saying-I-Miss-You-spinning.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Secret-Crush-Sticker-Challenge.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Singing-I-Love-You-Choir-Challenge.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Singing-fav-love-song.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Tell-Me-Three-Places-to-Visit.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Telling-10-gifts.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWE-ME-CARD-Why-you-love-me.webp',
  'FIND-ME-FUN-CHALLENGE-YOU-OWN-ME-CARD-10-Kisses-Arm-to-Lips.webp'
];

const state = {
  challengeId:null, challengeToken:null, role:null, initialRole:null,
  ownerKey:null, finderAccessKey:null, currentFinderKey:null,
  selectedOwe:null, cycle:1, round:1, lastState:null,
  transitionTimer:null, countdownTimer:null, pollTimer:null,
  polling:false, roundRunning:false, offsetMs:0, musicStarted:false,
  renderedStateKey:null, activeRoundKey:null, resolvingKey:null, selectionPending:false
};

const $ = id => document.getElementById(id);
const screens = [...document.querySelectorAll('.screen')];
const show = id => screens.forEach(s => s.classList.toggle('active', s.id === id));
const sleep = ms => new Promise(r => setTimeout(r, ms));

function key(name){
  let value = localStorage.getItem(name);
  if(!value){
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    value = [...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(name,value);
  }
  return value;
}
function ownerKey(){return key('fmc_owner_key');}
function finderAccessKey(){return key('fmc_finder_access_key');}
function normalizeName(v){return String(v||'').trim().replace(/\s+/g,' ').toUpperCase();}
function toast(message){
  const t=$('toast');t.textContent=message;t.classList.add('show');
  clearTimeout(t._timer);t._timer=setTimeout(()=>t.classList.remove('show'),2800);
}
async function api(url,body){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let data={};try{data=await res.json()}catch{}
  if(!res.ok)throw new Error(data.error||'Request failed.');
  return data;
}
function setServerOffset(serverNow){if(serverNow)state.offsetMs=Date.parse(serverNow)-Date.now();}
function nowServer(){return Date.now()+state.offsetMs;}
function playMusic(){
  const audio=$('bg-music');
  if(!audio)return;
  audio.loop=true;
  audio.volume=.48;
  const p=audio.play();
  if(p?.catch)p.catch(()=>{});
  state.musicStarted=true;
}
function stopMusic(){const audio=$('bg-music');if(audio){audio.pause();audio.currentTime=0;}state.musicStarted=false;}
function activeChallengeSave(){
  localStorage.setItem('fmc_active_challenge',JSON.stringify({
    challengeId:state.challengeId,role:state.role,initialRole:state.initialRole,
    challengeToken:state.challengeToken,finderAccessKey:state.finderAccessKey,
    currentFinderKey:state.currentFinderKey
  }));
}
function clearActiveSession(){
  localStorage.removeItem('fmc_active_challenge');
  state.challengeId=null;state.role=null;state.challengeToken=null;state.renderedStateKey=null;
  state.finderAccessKey=null;state.currentFinderKey=null;state.lastState=null;
  stopPolling();stopMusic();
}
function loadActiveSession(){try{return JSON.parse(localStorage.getItem('fmc_active_challenge')||'null')}catch{return null}}

async function recoverActiveGame(showModal=true){
  const saved=loadActiveSession();
  const owner=state.ownerKey||ownerKey();
  // Prefer the exact Finder access key saved with the active challenge.
  // This is critical when the standalone key in localStorage was changed or
  // regenerated after the challenge was originally claimed.
  const access=state.finderAccessKey||saved?.finderAccessKey||finderAccessKey();
  try{
    const result=await api(GAME_URL,{action:'recover_active_game',owner_key:owner,finder_access_key:access});
    state.ownerKey=owner;
    // Recovery may rotate the Finder access key server-side. Always use the
    // newly issued key returned by the secure recovery action.
    if(result.finder_access_key) state.finderAccessKey=result.finder_access_key;
    else state.finderAccessKey=access;
    state.challengeId=result.challenge_id;
    state.renderedStateKey=null;
    state.challengeToken=null;
    state.role=result.role;
    // Store this device's own cycle-one role. The backend's initial_role is
    // challenge-global (the creator is the original Hider), not viewer-local.
    state.initialRole=Number(result.current_cycle)%2===1
      ? result.role
      : (result.role==='hider'?'finder':'hider');
    state.currentFinderKey=result.role==='finder'
      ? (result.finder_key_type==='owner'?state.ownerKey:state.finderAccessKey)
      : state.finderAccessKey;
    state.playerKey=state.ownerKey;
    activeChallengeSave();
    if(showModal){
      $('recovery-title').textContent='YOU ALREADY HAVE A GAME IN PROGRESS.';
      $('recovery-copy').textContent=`CYCLE ${result.current_cycle} OF ${TOTAL_CYCLES}.`;
      $('recovery-status').textContent='';
      $('recovery-modal').classList.remove('hidden');
    }
    return true;
  }catch(e){
    // Keep the real backend error visible. This is important for recovery
    // diagnostics and prevents a failed recovery from being mistaken for a
    // missing game.
    const message=String(e?.message||'RECOVERY REQUEST FAILED.');
    if(message==='NO ACTIVE GAME FOUND.')return false;
    if(showModal && $('recovery-status')){
      $('recovery-title').textContent='WE FOUND YOUR GAME.';
      $('recovery-copy').textContent='';
      $('recovery-status').textContent=message;
      $('recovery-modal').classList.remove('hidden');
    }
    return false;
  }
}
function roleForCycle(cycle){
  const initial=state.initialRole||'hider';
  return cycle%2===1?initial:(initial==='hider'?'finder':'hider');
}

// Onboarding is device-local and deliberately separate from Supabase game state.
// A player who has already completed the Hider introduction never gets the
// Finder/revenge introduction later when the roles alternate.
const ONBOARDING_KEYS={hider:'fmc_hider_intro_done',finder:'fmc_finder_intro_done',revenge:'fmc_revenge_intro_done'};
const onboardingDone=kind=>localStorage.getItem(ONBOARDING_KEYS[kind])==='1';
const markOnboardingDone=kind=>localStorage.setItem(ONBOARDING_KEYS[kind],'1');
const HIDER_SLIDES=[
  {image:'find-me-have-you-heard.webp',label:'CLICK NEXT'},
  {image:'find-me-rules.webp',label:'CLICK NEXT'},
  {image:'find-me-how-to-play.webp',label:'YES! BEGIN GAME'}
];
function showOnboarding(image,label,action){
  $('onboarding-image').src='./assets/'+image;
  $('onboarding-image').alt='FIND ME game instructions';
  $('onboarding-next').textContent=label;
  $('onboarding-next').onclick=action;
  show('onboarding-screen');
  window.scrollTo(0,0);
}
function startHiderOnboarding(){
  let slide=0;
  const render=()=>showOnboarding(HIDER_SLIDES[slide].image,HIDER_SLIDES[slide].label,()=>{
    if(slide<HIDER_SLIDES.length-1){slide++;render();return;}
    markOnboardingDone('hider');
    $('onboarding-next').onclick=null;
    show('home');
    window.scrollTo(0,0);
  });
  render();
}
function startFinderOnboarding(){
  showOnboarding('find-me-finder-how-to-play.webp','START GAME',async()=>{
    markOnboardingDone('finder');
    $('onboarding-next').disabled=true;
    $('onboarding-next').onclick=null;
    await startRoundAutomatically();
    startPolling();
    $('onboarding-next').disabled=false;
  });
}
function startFinderRevengeOnboarding(){
  showOnboarding('find-me-finder-how-to-play.webp','CLICK HERE',()=>{
    markOnboardingDone('revenge');
    $('onboarding-next').onclick=null;
    openRevengeSelection();
  });
}
function beginFinderSession(){
  // A player who previously completed the Hider instructions is already
  // familiar with the game and must not be shown the Finder slides again.
  if(!onboardingDone('hider')&&!onboardingDone('finder')) startFinderOnboarding();
  else startPolling();
}

function renderOweGrid(targetId,selected,onSelect){
  const grid=$(targetId);grid.innerHTML='';
  OWE_CARDS.forEach((file,index)=>{
    const b=document.createElement('button');b.type='button';b.className='owe-card'+(selected===index?' selected':'');
    b.innerHTML=`<img src="./assets/${file}" alt="You Owe Me choice ${index+1}">`;
    b.addEventListener('click',()=>onSelect(index));grid.appendChild(b);
  });
}
function selectInitialOwe(index){state.selectedOwe=index;renderOweGrid('owe-grid',index,selectInitialOwe);$('ready-button').disabled=false;}
renderOweGrid('owe-grid',null,selectInitialOwe);

function buildDoors(count){
  const grid=$('door-grid');grid.innerHTML='';grid.classList.remove('transition-away');
  for(let i=0;i<count;i++){
    const b=document.createElement('button');b.type='button';b.className='door';b.dataset.door=i;
    b.innerHTML=`<img class="door-art" src="./assets/door.webp" alt="Door ${i+1}"><img class="wrong-mark" src="./assets/wrong.webp" alt="Wrong door"><img class="mascot-mini" src="./assets/mascot.webp" alt="">`;
    b.addEventListener('click',()=>selectDoor(i));
    grid.appendChild(b);
  }
}
function showDoorResult(s){
  const buttons=[...$('door-grid').querySelectorAll('.door')];
  buttons.forEach((b,i)=>{
    b.disabled=true;
    b.classList.remove('selected','correct','wrong');
    const mark=b.querySelector('.wrong-mark'),mascot=b.querySelector('.mascot-mini');
    mark.style.display='none';mascot.style.display='none';
    if(s.round_result==='FOUND' && i===s.selected_door){b.classList.add('correct');mascot.style.display='block';}
    else if(s.round_result!=='FOUND' && i===s.selected_door){b.classList.add('wrong');mark.style.display='block';}
  });
  const stamp=$('finder-result-stamp');
  if(stamp){stamp.src='./assets/found.webp';stamp.classList.toggle('hidden',s.round_result!=='FOUND');}
}
function animateDoorsAway(){
  const grid=$('door-grid');
  if(grid){requestAnimationFrame(()=>grid.classList.add('transition-away'));}
}
function clearCountdown(){clearInterval(state.countdownTimer);state.countdownTimer=null;state.roundRunning=false;}
function startCountdown(deadline){
  clearCountdown();state.roundRunning=true;playMusic();
  const tick=()=>{
    const remain=Math.max(0,deadline-nowServer());
    $('finder-timer').textContent=Math.ceil(remain/1000);
    if(remain<=0){clearCountdown();timeoutRound();}
  };
  tick();state.countdownTimer=setInterval(tick,80);
}
function startHiderBar(deadline){
  const fill=$('hider-live-timer-fill'),start=deadline-ROUND_SECONDS*1000;
  clearInterval(state._hiderBar);playMusic();
  const tick=()=>{
    const p=Math.max(0,Math.min(1,(deadline-nowServer())/(ROUND_SECONDS*1000)));
    fill.style.height=(p*100)+'%';
    if(nowServer()>=deadline)clearInterval(state._hiderBar);
  };
  tick();state._hiderBar=setInterval(tick,80);
}
function stopHiderBar(){clearInterval(state._hiderBar);$('hider-live-timer-fill').style.height='0%';}

async function syncState(){
  if(!state.challengeId||!state.role||state.polling)return false;
  state.polling=true;
  try{
    const key=state.role==='hider'?state.ownerKey:state.currentFinderKey;
    const alternate=state.role==='hider'?state.finderAccessKey:state.ownerKey;
    if(!key&&!alternate)return false;
    const result=await api(GAME_URL,{action:'state',challenge_id:state.challengeId,viewer:state.role,key,alternate_key:alternate});
    const s=result.state;
    state.lastState=s;
    state.cycle=s.current_cycle;
    state.round=s.current_round;
    setServerOffset(s.server_now);
    await renderState(s);
    return true;
  }catch(e){
    console.warn(e.message);
    return false;
  }finally{
    state.polling=false;
  }
}
function startPolling(){
  stopPolling();
  state.pollTimer=setInterval(syncState,900);
  syncState();
}
function stopPolling(){clearInterval(state.pollTimer);state.pollTimer=null;clearInterval(state._hiderBar);clearTimeout(state.transitionTimer);clearCountdown();}

async function renderState(s){
  const localRole=roleForCycle(s.current_cycle);
  const renderKey=[s.current_cycle,s.current_round,s.phase,s.round_result,s.selected_door].join(':');
  if(localRole!==state.role && s.current_cycle>1 && s.phase!=='cycle_outcome'){
    state.role=localRole;
    state.currentFinderKey=localRole==='finder'?state.ownerKey:state.finderAccessKey;
    activeChallengeSave();
  }
  if(s.phase==='completed'){
    clearCountdown();stopHiderBar();stopMusic();
    if(state.renderedStateKey!==renderKey){state.renderedStateKey=renderKey;showFinal(s);}
    return;
  }
  if(s.phase==='forfeited'){
    clearCountdown();stopHiderBar();stopMusic();
    if(state.renderedStateKey!==renderKey){state.renderedStateKey=renderKey;show('home');}
    return;
  }
  if(s.phase==='cycle_outcome'){
    clearCountdown();stopHiderBar();
    if(state.renderedStateKey!==renderKey){state.renderedStateKey=renderKey;showCycleOutcome(s);}
    return;
  }
  if(s.phase==='waiting_to_start'){
    clearCountdown();stopHiderBar();
    if(localRole==='hider'){
      if(state.renderedStateKey!==renderKey){state.renderedStateKey=renderKey;showWaiting(s);}
    }else{
      // Retry safely if a transient request failure prevented the first start.
      await startRoundAutomatically();
    }
    return;
  }
  if(s.phase==='round_active'){
    if(state.role!==localRole){state.role=localRole;state.currentFinderKey=localRole==='finder'?state.ownerKey:state.finderAccessKey;activeChallengeSave();}
    if(state.renderedStateKey!==renderKey){
      state.renderedStateKey=renderKey;
      if(localRole==='hider')showHiderLive(s);else showFinderLive(s);
    }
    return;
  }
  if(s.phase==='resolving'){
    clearCountdown();
    if(state.renderedStateKey!==renderKey){
      state.renderedStateKey=renderKey;
      if(localRole==='hider')showHiderResolving(s);else showFinderResolving(s);
    }
    if(localRole==='finder')scheduleAdvance(s);
  }
}

function showWaiting(s){
  $('waiting-cycle').textContent=s.current_cycle||1;
  show('waiting-hider');
  $('hider-timer-fill').style.height='0%';
  const stage=$('waiting-hider').querySelector('.hider-stage');stage.classList.remove('zoom-away');
}
function showFinderLive(s){
  $('finder-cycle').textContent=s.current_cycle;$('finder-round').textContent=s.current_round;$('finder-target').textContent=s.current_hider_name;
  buildDoors(s.door_count);$('finder-timer').textContent='8';show('finder');
  state.activeRoundKey=`${s.current_cycle}:${s.current_round}`;
  state.selectionPending=false;
  startCountdown(Date.parse(s.round_deadline_at));
}
function showFinderResolving(s){
  $('finder-cycle').textContent=s.current_cycle;$('finder-round').textContent=s.current_round;$('finder-target').textContent=s.current_hider_name;
  showDoorResult(s);show('finder');$('finder-timer').textContent='0';
}
function showHiderLive(s){
  $('hider-live-cycle').textContent=s.current_cycle;$('hider-live-round').textContent=s.current_round;$('hider-live-finder').textContent=s.current_finder_name;
  $('hider-live-result').textContent='';
  const stamp=$('hider-live-stamp');if(stamp){clearTimeout(state._stampTimer);stamp.classList.add('hidden');}
  const stage=$('hider-live-stage');stage.classList.remove('zoom-away','stamp-away');show('hider-live');
  startHiderBar(Date.parse(s.round_deadline_at));
}
function showHiderResolving(s){
  $('hider-live-cycle').textContent=s.current_cycle;$('hider-live-round').textContent=s.current_round;$('hider-live-finder').textContent=s.current_finder_name;
  stopHiderBar();$('hider-live-result').textContent='';
  const stage=$('hider-live-stage'),stamp=$('hider-live-stamp');
  stage.classList.remove('zoom-away','stamp-away');
  if(stamp){stamp.src='./assets/'+(s.round_result==='FOUND'?'found.webp':'lost.webp');stamp.alt=s.round_result==='FOUND'?'FOUND':'NOT FOUND';stamp.classList.remove('hidden');}
  show('hider-live');
}
function scheduleAdvance(){
  if(state.transitionTimer)return;
  state.transitionTimer=setTimeout(async()=>{
    state.transitionTimer=null;
    try{
      const result=await api(GAME_URL,{action:'advance',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});
      state.lastState=result.state;
      setServerOffset(result.state.server_now);
      await syncState();
    }catch(e){console.warn(e.message)}
  },2300);
}
async function timeoutRound(){
  try{await api(GAME_URL,{action:'timeout_round',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});await syncState();}
  catch(e){if(!/time has ended/i.test(e.message))toast(e.message)}
}
async function selectDoor(i){
  if(!state.roundRunning||state.selectionPending)return;
  state.selectionPending=true;
  clearCountdown();
  const buttons=[...$('door-grid').querySelectorAll('.door')];buttons.forEach(b=>b.disabled=true);
  try{await api(GAME_URL,{action:'select_door',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey,door:i});await syncState();}
  catch(e){
    if(!/round is not active|round time has ended/i.test(e.message))toast(e.message);
    await syncState();
  }finally{state.selectionPending=false;}
}

function outcomeOweIndex(s){
  const n=Number(s.outcome_owe_card);return Number.isInteger(n)&&n>=0&&n<OWE_CARDS.length?n:null;
}
function showCycleOutcome(s){
  const outcomeCycle=Number(s.outcome_cycle||Math.max(1,s.current_cycle-1));
  const outcomeResult=s.outcome_result||s.round_result;
  const outcomeHider=s.outcome_hider_name||s.hider_name;
  const outcomeFinder=s.outcome_finder_name||s.finder_name;
  const viewerRole=roleForCycle(outcomeCycle);
  const owe=outcomeOweIndex(s);
  const badge=$('outcome-badge');
  badge.innerHTML=`<img src="./assets/${outcomeResult==='FOUND'?'found.webp':'lost.webp'}" alt="${outcomeResult}">`;
  $('outcome-card-wrap').innerHTML=owe===null?'':`<img src="./assets/${OWE_CARDS[owe]}" alt="You Owe Me">`;
  const finderWon=outcomeResult==='FOUND';
  $('outcome-title').textContent=viewerRole==='finder'
    ?(finderWon?`${outcomeHider} OWES YOU...`:`YOU OWE ${outcomeHider}`)
    :(finderWon?`YOU OWE ${outcomeFinder}...`:`${outcomeFinder} DID NOT FIND YOU. THEY OWE YOU...`);
  $('outcome-subcopy').textContent=viewerRole==='hider'&&!finderWon?'NOW WAIT FOR YOUR PARTNER TO CHALLENGE YOU BACK.':'';
  const yourTurn=$('your-turn-button'),newChallenge=$('new-challenge-button');
  yourTurn.classList.toggle('hidden',viewerRole!=='finder'||outcomeCycle>=TOTAL_CYCLES);
  newChallenge.classList.remove('hidden');
  show('cycle-outcome');
  if(finderWon){dropConfetti();}
}
function showFinal(s){
  const outcomeCycle=Number(s.outcome_cycle||TOTAL_CYCLES),result=s.outcome_result||s.round_result;
  const hider=s.outcome_hider_name||s.hider_name,finder=s.outcome_finder_name||s.finder_name;
  const viewerRole=roleForCycle(outcomeCycle),finderWon=result==='FOUND',owe=outcomeOweIndex(s);
  $('final-badge').innerHTML=`<img src="./assets/${finderWon?'found.webp':'lost.webp'}" alt="${result}">`;
  $('final-title').textContent=viewerRole==='finder'
    ?(finderWon?`${hider} OWES YOU...`:`YOU OWE ${hider}`)
    :(finderWon?`YOU OWE ${finder}...`:`${finder} DID NOT FIND YOU. THEY OWE YOU...`);
  $('final-card-wrap')?.replaceChildren();
  const wrap=$('final-card-wrap');
  if(wrap&&owe!==null)wrap.innerHTML=`<img src="./assets/${OWE_CARDS[owe]}" alt="You Owe Me">`;
  show('final-outcome');
  if(finderWon)dropConfetti();
}
function dropConfetti(){
  const layer=document.createElement('div');layer.className='confetti-layer';
  for(let i=0;i<24;i++){const s=document.createElement('span');s.style.left=(5+Math.random()*90)+'%';s.style.animationDelay=(Math.random()*.35)+'s';layer.appendChild(s);}
  document.body.appendChild(layer);setTimeout(()=>layer.remove(),2600);
}

async function startRoundAutomatically(){
  if(state.startingRound)return;
  state.startingRound=true;playMusic();
  try{await api(GAME_URL,{action:'start_round',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});}
  catch(e){if(!/round cannot start from the current state/i.test(e.message))toast(e.message);}
  finally{state.startingRound=false;}
  await syncState();
}

function renderRevenge(){
  renderOweGrid('revenge-owe-grid',state.selectedOwe,index=>{state.selectedOwe=index;renderRevenge();$('start-revenge').disabled=false;});
}
function openRevengeSelection(){
  state.selectedOwe=null;
  renderRevenge();
  $('start-revenge').disabled=true;
  show('owe-select');
}
$('your-turn-button').addEventListener('click',()=>{
  // The original Hider has already seen the full onboarding sequence.
  // A player who first joined as Finder gets this one-time revenge setup guide.
  if(!onboardingDone('hider')&&!onboardingDone('revenge')) startFinderRevengeOnboarding();
  else openRevengeSelection();
});
$('start-revenge').addEventListener('click',async()=>{
  if(state.selectedOwe===null)return;
  $('start-revenge').disabled=true;
  try{
    // The current Finder authorizes the cycle transition. Only after the
    // backend changes cycle/roles do we switch this device's local role.
    await api(GAME_URL,{action:'start_next_cycle',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey,owe_card:state.selectedOwe});
    const nextCycle=(state.lastState?.current_cycle||state.cycle)+1;
    state.role=roleForCycle(nextCycle);
    state.currentFinderKey=state.role==='finder'?state.ownerKey:state.finderAccessKey;
    state.renderedStateKey=null;
    activeChallengeSave();
    await syncState();
  }catch(e){toast(e.message);$('start-revenge').disabled=false;}
});
$('revenge-new-challenge').addEventListener('click',forfeitAndNew);
$('new-challenge-button').addEventListener('click',forfeitAndNew);
$('final-new-challenge').addEventListener('click',()=>{clearActiveSession();show('home');window.scrollTo(0,0);});
function forfeitAndNew(){
  if(state.challengeId&&state.currentFinderKey)api(GAME_URL,{action:'forfeit',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey}).catch(()=>{});
  clearActiveSession();show('home');window.scrollTo(0,0);
}

$('challenge-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const hider=normalizeName($('hider-name').value),finder=normalizeName($('finder-name').value);
  if(!hider||!finder){toast('ENTER BOTH NAMES');return;}
  if(state.selectedOwe===null){toast('SELECT YOUR YOU OWE ME CARD');return;}
  $('ready-button').disabled=true;
  try{
    state.ownerKey=ownerKey();
    const result=await api(GAME_URL,{action:'create_challenge',hider_name:hider,finder_name:finder,owner_key:state.ownerKey,owe_card:state.selectedOwe});
    state.challengeId=result.challenge_id;state.challengeToken=null;state.role='hider';state.initialRole='hider';
    activeChallengeSave();$('payment-modal').classList.remove('hidden');
  }catch(e){
    $('ready-button').disabled=false;
    if(e.message.toLowerCase().includes('already has an active game')){
      await recoverActiveGame(true);
    }else{
      toast(e.message);
    }
  }
});

$('pay-button').addEventListener('click',async()=>{
  const phone=$('mpesa-phone').value.trim();if(!phone){$('payment-status').textContent='ENTER YOUR M-PESA NUMBER';return;}
  $('pay-button').disabled=true;$('payment-status').textContent='SENDING M-PESA PROMPT...';
  try{
    await api(MPESA_URL,{action:'initiate_stk_push',owner_key:state.ownerKey,challenge_id:state.challengeId,phone_number:phone});
    $('payment-status').textContent='CHECK YOUR PHONE AND ENTER YOUR M-PESA PIN.';
    for(let i=0;i<18;i++){
      await sleep(2500);
      const s=await api(MPESA_URL,{action:'check_payment_status',owner_key:state.ownerKey,challenge_id:state.challengeId});
      if(s.paid){
        const link=await api(GAME_URL,{action:'issue_link',owner_key:state.ownerKey,challenge_id:state.challengeId});
        state.challengeToken=link.challenge_token;
        activeChallengeSave();
        const share=location.origin+location.pathname+'?challenge='+encodeURIComponent(state.challengeToken);
        $('challenge-link').value=share;$('payment-modal').classList.add('hidden');$('link-modal').classList.remove('hidden');return;
      }
    }
    $('payment-status').textContent='PAYMENT IS STILL PENDING. CHECK YOUR M-PESA AND TRY AGAIN.';
  }catch(e){$('payment-status').textContent=e.message}finally{$('pay-button').disabled=false;}
});
$('whatsapp-button').addEventListener('click',()=>{
  const link=$('challenge-link').value;
  const text=`I made you a FIND ME challenge ❤️\nOpen this link and let’s play:\n${link}`;
  window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener');
});
$('done-link').addEventListener('click',()=>{$('link-modal').classList.add('hidden');showWaiting({current_cycle:1});startPolling();});

for(const el of document.querySelectorAll('[data-close-payment]'))el.addEventListener('click',()=>$('payment-modal').classList.add('hidden'));
for(const el of document.querySelectorAll('[data-close-claimed]'))el.addEventListener('click',()=>{$('claimed-modal').classList.add('hidden');show('home')});
for(const el of document.querySelectorAll('[data-close-busy]'))el.addEventListener('click',()=>{$('busy-modal').classList.add('hidden');show('home')});
$('continue-recovery').addEventListener('click',async()=>{
  $('continue-recovery').disabled=true;
  $('recovery-status').textContent='OPENING YOUR GAME...';
  try{
    if(!state.challengeId||!state.role){
      const ok=await recoverActiveGame(false);
      if(!ok)throw new Error('YOUR ACTIVE GAME COULD NOT BE RECOVERED.');
    }

    // Do NOT start the interval before the first recovery request finishes.
    // Otherwise the first request can still be running when the 250ms check
    // fires, causing syncState() to return early and falsely report failure.
    $('recovery-modal').classList.add('hidden');
    stopPolling();
    state.lastState=null;

    const opened=await syncState();
    if(!opened || !state.lastState){
      throw new Error('YOUR GAME COULD NOT BE OPENED. PLEASE TRY AGAIN.');
    }

    state.pollTimer=setInterval(syncState,900);
  }catch(e){
    $('recovery-status').textContent=e.message;
    $('recovery-modal').classList.remove('hidden');
  }finally{
    $('continue-recovery').disabled=false;
  }
});
$('recovery-modal').addEventListener('click',e=>{
  if(e.target.matches('[data-close-recovery]')){
    $('recovery-modal').classList.add('hidden');
    if(!state.challengeId)show('home');
  }
});

document.querySelectorAll('[data-info]').forEach(b=>b.addEventListener('click',()=>openInfo(b.dataset.info)));
$('info-screen').addEventListener('click',e=>{if(e.target.matches('[data-close-info]'))show('home')});
function openInfo(which){
  const data={
    howto:['HOW TO PLAY',`<ol><li>Enter your name and your partner’s name.</li><li>Choose the You Owe Me card you want to play for.</li><li>Pay Ksh20 using the M-PESA prompt.</li><li>Send the challenge link to your partner.</li><li>Your partner presses START GAME. The first round starts automatically.</li><li>Each cycle has 10 CALM rounds: 12 doors down to 3 doors. You get 8 seconds per round.</li><li>The first four rounds contain no real Hider. You are not told which ones.</li><li>After a cycle ends, the Finder can press YOUR TURN TO HIDE and select a You Owe Me card.</li><li>The six cycles alternate until the paid game is complete.</li></ol>`],
    info:['INFO',`<p>FIND ME — Love Stays Connected is a two-player lovers’ game. Ksh20 unlocks six cycles. Each cycle contains ten CALM rounds.</p><p>No profiles, ratings, Game Power or historical game results are used in this version.</p>`],
    faq:['FAQ',`<p><b>How many cycles do I get?</b><br>Six.</p><p><b>How many rounds per cycle?</b><br>Ten.</p><p><b>How long is each round?</b><br>Eight seconds.</p><p><b>Can I create two live games?</b><br>No. One active game per player.</p><p><b>Can an unclaimed challenge expire?</b><br>No.</p><p><b>Can the same played link be reused?</b><br>No.</p>`]
  }[which];
  $('info-heading').textContent=data[0];$('info-body').innerHTML=data[1];show('info-screen');
}

async function handleChallengeLink(){
  const token=new URLSearchParams(location.search).get('challenge');if(!token)return false;
  const existing=loadActiveSession();
  if(existing?.challengeToken===token&&existing.challengeId){
    state.challengeId=existing.challengeId;state.role=existing.role;state.challengeToken=existing.challengeToken;
    state.finderAccessKey=existing.finderAccessKey;state.currentFinderKey=existing.currentFinderKey;state.ownerKey=ownerKey();state.initialRole=existing.role==='finder'?'finder':(existing.initialRole||'hider');beginFinderSession();return true;
  }
  try{
    const publicState=await api(GAME_URL,{action:'public_status',challenge_token:token});
    if(!publicState.available)return false;
    state.challengeToken=token;state.ownerKey=ownerKey();state.finderAccessKey=finderAccessKey();
    const claimed=await api(GAME_URL,{action:'claim',challenge_token:token,finder_owner_key:state.ownerKey,finder_access_key:state.finderAccessKey});
    state.challengeId=claimed.state.id;state.role='finder';state.initialRole='finder';state.currentFinderKey=state.finderAccessKey;activeChallengeSave();beginFinderSession();return true;
  }catch(e){
    if(e.message.includes('CHALLANGE ALREADY CLAIMED')){$('claimed-modal').classList.remove('hidden');return true;}
    if(e.message.includes('TELL YOUR PARTNER')){$('busy-modal').classList.remove('hidden');return true;}
    if(e.message.toLowerCase().includes('already has an active game')){await recoverActiveGame(true);return true;}
    toast(e.message);return false;
  }
}
async function restore(){
  state.ownerKey=ownerKey();

  // A challenge URL represents a newly invited Finder. Handle it before
  // attempting generic owner recovery, which could otherwise route a browser
  // with an unrelated active game to the recovery prompt ahead of instructions.
  const challengeTokenFromUrl=new URLSearchParams(location.search).get('challenge');
  if(challengeTokenFromUrl){
    if(await handleChallengeLink())return;
  }

  // Load the saved session before generic recovery so the exact issued Finder
  // access key is retained. Recovering an active game is not onboarding.
  const active=loadActiveSession();
  if(active?.challengeId){
    state.challengeId=active.challengeId;
    state.role=active.role;
    state.initialRole=active.initialRole||'hider';
    state.challengeToken=active.challengeToken||null;
    state.finderAccessKey=active.finderAccessKey||null;
    state.currentFinderKey=active.currentFinderKey||active.finderAccessKey||null;
  }

  if(await recoverActiveGame(true)){
    // On a fresh device that is already a Finder, require the Finder guide
    // before the game state is allowed to start polling/rendering doors.
    if(state.role==='finder'&&!onboardingDone('hider')&&!onboardingDone('finder')){
      $('recovery-modal').classList.add('hidden');
      startFinderOnboarding();
    }
    return;
  }

  if(active?.challengeId) clearActiveSession();

  // No challenge link and no active session: new/returning Hider landing.
  // Hider registration remains hidden until their onboarding has completed.
  if(!onboardingDone('hider')) startHiderOnboarding();
  else show('home');
}
window.addEventListener('beforeunload',()=>stopPolling());
setTimeout(async()=>{
  // Keep the opener covering the app until restore() has selected the
  // correct first screen. This prevents registration flashing before the
  // first-time Hider/Finder instructions while the backend is checked.
  try{
    await restore();
  }catch(e){
    console.error("FIND ME startup failed:",e);
    show("home");
  }
  $('opener').classList.add('hide');
  setTimeout(()=>$('opener')?.remove(),380);
},2800);
