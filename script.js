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
  challengeId:null, challengeToken:null, shareCode:null, role:null, initialRole:null,
  ownerKey:null, finderAccessKey:null, currentFinderKey:null,
  selectedOwe:null, cycle:1, round:1, lastState:null,
  transitionTimer:null, countdownTimer:null, pollTimer:null,
  polling:false, roundRunning:false, offsetMs:0, musicStarted:false, resolvingKey:null, outcomeKey:null, finalKey:null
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
    challengeToken:state.challengeToken,shareCode:state.shareCode,finderAccessKey:state.finderAccessKey,
    currentFinderKey:state.currentFinderKey
  }));
}
function clearActiveSession(){
  localStorage.removeItem('fmc_active_challenge');
  state.challengeId=null;state.role=null;state.challengeToken=null;state.shareCode=null;
  state.finderAccessKey=null;state.currentFinderKey=null;state.lastState=null;
  stopPolling();stopMusic();
}
function loadActiveSession(){try{return JSON.parse(localStorage.getItem('fmc_active_challenge')||'null')}catch{return null}}
function roleForCycle(cycle){
  const initial=state.initialRole||'hider';
  return cycle%2===1?initial:(initial==='hider'?'finder':'hider');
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

function buildDoors(count,correctDoor=null,selectedDoor=null){
  const grid=$('door-grid');grid.innerHTML='';grid.classList.remove('transition-away');
  for(let i=0;i<count;i++){
    const b=document.createElement('button');b.type='button';b.className='door';b.dataset.door=i;
    b.innerHTML=`<img class="door-art" src="./assets/door.webp" alt="Door ${i+1}"><img class="wrong-mark" src="./assets/wrong.webp" alt="Wrong door"><img class="mascot-mini" src="./assets/mascot.webp" alt="">`;
    if(selectedDoor===i)b.classList.add('selected');
    if(correctDoor===i)b.classList.add('correct');
    if(correctDoor!==null && i!==correctDoor)b.querySelector('.wrong-mark').style.display='block';
    b.addEventListener('click',()=>selectDoor(i));
    grid.appendChild(b);
  }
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
  if(!state.challengeId||!state.role||state.polling)return;
  state.polling=true;
  try{
    const key=state.role==='hider'?state.ownerKey:state.currentFinderKey;
    if(!key)return;
    const result=await api(GAME_URL,{action:'state',challenge_id:state.challengeId,viewer:state.role,key});
    const s=result.state;state.lastState=s;state.cycle=s.current_cycle;state.round=s.current_round;setServerOffset(s.server_now);
    await renderState(s);
  }catch(e){console.warn(e.message)}finally{state.polling=false}
}
function startPolling(){stopPolling();state.pollTimer=setInterval(syncState,900);syncState();}
function stopPolling(){clearInterval(state.pollTimer);state.pollTimer=null;clearInterval(state._hiderBar);clearTimeout(state.transitionTimer);clearCountdown();}

async function renderState(s){
  const localRole=roleForCycle(s.current_cycle);
  if(localRole!==state.role && s.current_cycle>1 && s.phase!=='cycle_outcome'){
    state.role=localRole;
    state.currentFinderKey=localRole==='finder'?state.ownerKey:state.finderAccessKey;
    activeChallengeSave();
  }
  if(s.phase==='completed'){clearCountdown();stopHiderBar();stopMusic();stopPolling();showFinal(s);return;}
  if(s.phase==='forfeited'){clearCountdown();stopHiderBar();stopMusic();show('home');return;}
  if(s.phase==='cycle_outcome'){clearCountdown();stopHiderBar();stopMusic();showCycleOutcome(s);return;}
  if(s.phase==='waiting_to_start'){
    clearCountdown();stopHiderBar();
    if(localRole==='hider'){
      if(Number(s.current_cycle||1)===1)showWaiting(s);
      return;
    }
    showFinderReady(s);
    return;
  }
  if(s.phase==='round_active'){
    if(state.role!==localRole){state.role=localRole;state.currentFinderKey=localRole==='finder'?state.ownerKey:state.finderAccessKey;activeChallengeSave();}
    if(localRole==='hider')showHiderLive(s);else showFinderLive(s);
    return;
  }
  if(s.phase==='resolving'){
    clearCountdown();
    if(localRole==='hider')showHiderResolving(s);else showFinderResolving(s);
    if(localRole==='finder')scheduleAdvance(s);
  }
}

function showWaiting(s){
  $('waiting-cycle').textContent=s.current_cycle||1;
  show('waiting-hider');
  $('hider-timer-fill').style.height='0%';
  const stage=$('waiting-hider').querySelector('.hider-stage');stage.classList.remove('zoom-away');
}
function showFinderReady(s){
  $('finder-cycle').textContent=s.current_cycle;$('finder-round').textContent=s.current_round;$('finder-target').textContent=s.current_hider_name;
  buildDoors(s.door_count,null,null);$('finder-timer').textContent='8';$('finder-new-challenge').classList.remove('hidden');
  const button=$('continue-game');button.classList.remove('hidden');button.textContent=s.current_cycle>1?'START':'CONTINUE GAME';
  button.classList.toggle('start-top',s.current_cycle>1);show('finder');
}
function showFinderLive(s){
  $('finder-cycle').textContent=s.current_cycle;$('finder-round').textContent=s.current_round;$('finder-target').textContent=s.current_hider_name;
  $('continue-game').classList.add('hidden');$('continue-game').classList.remove('start-top');$('finder-new-challenge').classList.add('hidden');
  buildDoors(s.door_count,null,null);show('finder');startCountdown(Date.parse(s.round_deadline_at));
}
function showFinderResolving(s){
  const key=`${s.current_cycle}:${s.current_round}:${s.round_result}:${s.correct_door}:${s.selected_door}`;
  if(state.resolvingKey===`f:${key}`)return;
  state.resolvingKey=`f:${key}`;
  $('finder-cycle').textContent=s.current_cycle;$('finder-round').textContent=s.current_round;$('finder-target').textContent=s.current_hider_name;
  $('continue-game').classList.add('hidden');$('finder-new-challenge').classList.add('hidden');buildDoors(s.door_count,s.correct_door,s.selected_door);
  const buttons=[...document.querySelectorAll('.door')];buttons.forEach((b,i)=>b.disabled=true);
  if(s.round_result==='NOT FOUND'){$('finder-panel')?.classList.add('not-found');}
  show('finder');$('finder-timer').textContent='0';
  setTimeout(animateDoorsAway,1800);
}
function showHiderLive(s){
  $('hider-live-cycle').textContent=s.current_cycle;$('hider-live-round').textContent=s.current_round;$('hider-live-finder').textContent=s.current_finder_name;
  $('hider-live-result').textContent='';
  const stage=$('hider-live-stage');stage.classList.remove('zoom-away','stamp-away');
  const stamp=$('hider-live-stamp');stamp.src='';stamp.classList.add('hidden');
  show('hider-live');
  startHiderBar(Date.parse(s.round_deadline_at));
}
function showHiderResolving(s){
  const key=`${s.current_cycle}:${s.current_round}:${s.round_result}`;
  if(state.resolvingKey===`h:${key}`)return;
  state.resolvingKey=`h:${key}`;
  $('hider-live-cycle').textContent=s.current_cycle;$('hider-live-round').textContent=s.current_round;$('hider-live-finder').textContent=s.current_finder_name;
  stopHiderBar();$('hider-live-result').textContent='';
  const stage=$('hider-live-stage');stage.classList.remove('zoom-away','stamp-away');
  const stamp=$('hider-live-stamp');stamp.src=`./assets/${s.round_result==='FOUND'?'found.webp':'lost.webp'}`;stamp.classList.remove('hidden');
  show('hider-live');
  setTimeout(()=>{
    stage.classList.add('stamp-away');
    setTimeout(()=>stage.classList.add('zoom-away'),650);
  },1800);
}
function scheduleAdvance(){
  if(state.transitionTimer)return;
  state.transitionTimer=setTimeout(async()=>{
    state.transitionTimer=null;
    try{
      const result=await api(GAME_URL,{action:'advance',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});
      const s=result.state;state.lastState=s;setServerOffset(s.server_now);await sleep(850);
      if(s.phase==='waiting_to_start' && s.current_round>1){
        await api(GAME_URL,{action:'start_round',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});
      }
      await syncState();
    }catch(e){console.warn(e.message)}
  },2400);
}
async function timeoutRound(){
  try{await api(GAME_URL,{action:'timeout_round',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});await syncState();}
  catch(e){if(!/time has ended/i.test(e.message))toast(e.message)}
}
async function selectDoor(i){
  if(!state.roundRunning)return;
  clearCountdown();
  try{await api(GAME_URL,{action:'select_door',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey,door:i});await syncState();}
  catch(e){toast(e.message);await syncState();}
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
  const key=`${outcomeCycle}:${outcomeResult}:${owe}:${viewerRole}`;
  if(state.outcomeKey===key)return;
  state.outcomeKey=key;state.resolvingKey=null;
  const finderView=$('finder-cycle-outcome-view'),hiderView=$('hider-cycle-outcome-view');
  const yourTurn=$('your-turn-button'),newChallenge=$('new-challenge-button');
  const finderWon=outcomeResult==='FOUND';
  if(viewerRole==='hider'){
    finderView.classList.add('hidden');hiderView.classList.remove('hidden');
    const stage=hiderView.querySelector('.hider-outcome-stage');stage.classList.remove('zoom-away','stamp-away');
    const stamp=$('hider-outcome-stamp');stamp.src=`./assets/${finderWon?'found.webp':'lost.webp'}`;stamp.classList.remove('hidden');
    $('hider-outcome-ready').classList.add('hidden');yourTurn.classList.add('hidden');newChallenge.classList.add('hidden');show('cycle-outcome');
    setTimeout(()=>{stage.classList.add('stamp-away');setTimeout(()=>{stage.classList.add('zoom-away');$('hider-outcome-ready').classList.remove('hidden');},650);},1800);
    return;
  }
  hiderView.classList.add('hidden');finderView.classList.remove('hidden');
  $('outcome-badge').innerHTML=`<img src="./assets/${finderWon?'found.webp':'lost.webp'}" alt="${outcomeResult}">`;
  $('outcome-card-wrap').innerHTML=owe===null?'':`<img src="./assets/${OWE_CARDS[owe]}" alt="You Owe Me">`;
  $('outcome-title').textContent=finderWon?`${outcomeHider} OWES YOU...`:`YOU OWE ${outcomeHider}`;
  yourTurn.classList.toggle('hidden',outcomeCycle>=TOTAL_CYCLES);newChallenge.classList.remove('hidden');show('cycle-outcome');
  if(finderWon)dropConfetti();
}
function showFinal(s){
  const outcomeCycle=Number(s.outcome_cycle||TOTAL_CYCLES),result=s.outcome_result||s.round_result;
  const hider=s.outcome_hider_name||s.hider_name,finder=s.outcome_finder_name||s.finder_name;
  const viewerRole=roleForCycle(outcomeCycle),finderWon=result==='FOUND',owe=outcomeOweIndex(s);
  const key=`${outcomeCycle}:${result}:${owe}:${viewerRole}`;
  if(state.finalKey===key)return;
  state.finalKey=key;state.resolvingKey=null;
  if(viewerRole==='hider'){
    $('final-finder-view').classList.add('hidden');$('final-hider-view').classList.remove('hidden');
    const stamp=$('final-hider-stamp');stamp.src=`./assets/${finderWon?'found.webp':'lost.webp'}`;stamp.classList.remove('hidden');
    const stage=$('final-hider-view').querySelector('.hider-outcome-stage');stage.classList.remove('zoom-away','stamp-away');show('final-outcome');
    setTimeout(()=>{stage.classList.add('stamp-away');setTimeout(()=>stage.classList.add('zoom-away'),650);},1800);return;
  }
  $('final-hider-view').classList.add('hidden');$('final-finder-view').classList.remove('hidden');
  $('final-badge').innerHTML=`<img src="./assets/${finderWon?'found.webp':'lost.webp'}" alt="${result}">`;
  $('final-title').textContent=finderWon?`${hider} OWES YOU...`:`YOU OWE ${hider}`;
  $('final-card-wrap')?.replaceChildren();const wrap=$('final-card-wrap');if(wrap&&owe!==null)wrap.innerHTML=`<img src="./assets/${OWE_CARDS[owe]}" alt="You Owe Me">`;
  show('final-outcome');if(finderWon)dropConfetti();
}
function dropConfetti(){
  const layer=document.createElement('div');layer.className='confetti-layer';
  for(let i=0;i<24;i++){const s=document.createElement('span');s.style.left=(5+Math.random()*90)+'%';s.style.animationDelay=(Math.random()*.35)+'s';layer.appendChild(s);}
  document.body.appendChild(layer);setTimeout(()=>layer.remove(),2600);
}

$('finder-new-challenge').addEventListener('click',forfeitAndNew);
$('continue-game').addEventListener('click',async()=>{
  $('continue-game').disabled=true;playMusic();
  try{await api(GAME_URL,{action:'start_round',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey});await syncState();}
  catch(e){toast(e.message);$('continue-game').disabled=false;}
});

function renderRevenge(){
  renderOweGrid('revenge-owe-grid',state.selectedOwe,index=>{state.selectedOwe=index;renderRevenge();$('start-revenge').disabled=false;});
}
$('your-turn-button').addEventListener('click',()=>{stopPolling();state.selectedOwe=null;renderRevenge();$('start-revenge').disabled=true;show('owe-select');});
$('start-revenge').addEventListener('click',async()=>{
  if(state.selectedOwe===null)return;
  $('start-revenge').disabled=true;
  try{
    await api(GAME_URL,{action:'start_next_cycle',challenge_id:state.challengeId,finder_access_key:state.currentFinderKey,owe_card:state.selectedOwe});
    const nextCycle=(state.lastState?.current_cycle||state.cycle)+1;
    state.role=roleForCycle(nextCycle);state.currentFinderKey=state.role==='finder'?state.ownerKey:state.finderAccessKey;activeChallengeSave();
    await syncState();
    startPolling();
  }catch(e){toast(e.message);$('start-revenge').disabled=false;startPolling();}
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
  }catch(e){toast(e.message);$('ready-button').disabled=false;}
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
        state.shareCode=link.share_code;
        activeChallengeSave();
        const share=location.origin+'/c/'+encodeURIComponent(state.shareCode);
        $('challenge-link').value=share;$('payment-modal').classList.add('hidden');$('link-modal').classList.remove('hidden');return;
      }
    }
    $('payment-status').textContent='PAYMENT IS STILL PENDING. CHECK YOUR M-PESA AND TRY AGAIN.';
  }catch(e){$('payment-status').textContent=e.message}finally{$('pay-button').disabled=false;}
});
$('whatsapp-button').addEventListener('click',()=>{
  const link=$('challenge-link').value;
  const text=`LOVE STAYS CONNECTED. LOVE STAYS FUN! ❤️\n12 doors. 8 seconds. Can you FIND ME dear? Come let’s play.\n${link}`;
  window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener');
});
$('done-link').addEventListener('click',()=>{$('link-modal').classList.add('hidden');showWaiting({current_cycle:1});startPolling();});

for(const el of document.querySelectorAll('[data-close-payment]'))el.addEventListener('click',()=>$('payment-modal').classList.add('hidden'));
for(const el of document.querySelectorAll('[data-close-claimed]'))el.addEventListener('click',()=>{$('claimed-modal').classList.add('hidden');show('home')});
for(const el of document.querySelectorAll('[data-close-busy]'))el.addEventListener('click',()=>{$('busy-modal').classList.add('hidden');show('home')});

document.querySelectorAll('[data-info]').forEach(b=>b.addEventListener('click',()=>openInfo(b.dataset.info)));
$('info-screen').addEventListener('click',e=>{if(e.target.matches('[data-close-info]'))show('home')});
function openInfo(which){
  const data={
    howto:['HOW TO PLAY',`<ol><li>Enter your name and your partner’s name.</li><li>Choose the You Owe Me card you want to play for.</li><li>Pay Ksh20 using the M-PESA prompt.</li><li>Send the challenge link to your partner.</li><li>Your partner presses CONTINUE GAME. The first round begins.</li><li>Each cycle has 10 CALM rounds: 12 doors down to 3 doors. You get 8 seconds per round.</li><li>The first four rounds contain no real Hider. You are not told which ones.</li><li>After a cycle ends, the Finder can press YOUR TURN TO HIDE and select a You Owe Me card.</li><li>The six cycles alternate until the paid game is complete.</li></ol>`],
    info:['INFO',`<p>FIND ME — Love Stays Connected is a two-player lovers’ game. Ksh20 unlocks six cycles. Each cycle contains ten CALM rounds.</p><p>No profiles, ratings, Game Power or historical game results are used in this version.</p>`],
    faq:['FAQ',`<p><b>How many cycles do I get?</b><br>Six.</p><p><b>How many rounds per cycle?</b><br>Ten.</p><p><b>How long is each round?</b><br>Eight seconds.</p><p><b>Can I create two live games?</b><br>No. One active game per player.</p><p><b>Can an unclaimed challenge expire?</b><br>No.</p><p><b>Can the same played link be reused?</b><br>No.</p>`]
  }[which];
  $('info-heading').textContent=data[0];$('info-body').innerHTML=data[1];show('info-screen');
}

async function handleChallengeLink(){
  const params=new URLSearchParams(location.search);
  const queryToken=params.get('challenge');
  const pathMatch=location.pathname.match(/^\/c\/([A-Za-z0-9_-]{8,64})\/?$/);
  const shortCode=pathMatch?pathMatch[1]:null;
  const token=queryToken||shortCode;
  const isShort=!!shortCode&&!queryToken;
  if(!token)return false;
  const existing=loadActiveSession();
  if(existing?.challengeId&&((isShort&&existing.shareCode===token)||(!isShort&&existing.challengeToken===token))){
    state.challengeId=existing.challengeId;state.role=existing.role;state.challengeToken=existing.challengeToken;state.shareCode=existing.shareCode|| (isShort?token:null);
    state.finderAccessKey=existing.finderAccessKey;state.currentFinderKey=existing.currentFinderKey;state.ownerKey=ownerKey();state.initialRole=(existing.role==='finder'&&(!existing.initialRole||existing.initialRole==='hider'))?'finder':(existing.initialRole||'hider');startPolling();return true;
  }
  try{
    const publicPayload=isShort?{action:'public_status',share_code:token}:{action:'public_status',challenge_token:token};
    const publicState=await api(GAME_URL,publicPayload);
    if(!publicState.available)return false;
    state.challengeToken=isShort?null:token;state.shareCode=isShort?token:null;state.ownerKey=ownerKey();state.finderAccessKey=finderAccessKey();
    const claimPayload=isShort?{action:'claim',share_code:token,finder_owner_key:state.ownerKey,finder_access_key:state.finderAccessKey}:{action:'claim',challenge_token:token,finder_owner_key:state.ownerKey,finder_access_key:state.finderAccessKey};
    const claimed=await api(GAME_URL,claimPayload);
    state.challengeId=claimed.state.id;state.role='finder';state.initialRole='finder';state.currentFinderKey=state.finderAccessKey;activeChallengeSave();startPolling();return true;
  }catch(e){
    if(e.message.includes('CHALLANGE ALREADY CLAIMED')){$('claimed-modal').classList.remove('hidden');return true;}
    if(e.message.includes('TELL YOUR PARTNER')){$('busy-modal').classList.remove('hidden');return true;}
    if(e.message.includes('already has an active game')){$('busy-modal').classList.remove('hidden');return true;}
    toast(e.message);return false;
  }
}
async function restore(){
  state.ownerKey=ownerKey();

  // A challenge URL always takes priority over any saved session.
  // This prevents an old Hider session from hijacking a newly opened Finder link.
  const hasChallengeLink=!!new URLSearchParams(location.search).get('challenge');
  if(hasChallengeLink){
    if(await handleChallengeLink())return;
  }

  const active=loadActiveSession();
  if(active?.challengeId){
    state.challengeId=active.challengeId;state.role=active.role;state.initialRole=(active.role==='finder'&&(!active.initialRole||active.initialRole==='hider'))?'finder':(active.initialRole||'hider');state.challengeToken=active.challengeToken;
    state.finderAccessKey=active.finderAccessKey||null;state.currentFinderKey=active.currentFinderKey||active.finderAccessKey||null;startPolling();return;
  }

  show('home');
}
window.addEventListener('beforeunload',()=>stopPolling());
setTimeout(()=>{$('opener').classList.add('hide');setTimeout(()=>{$('opener').remove();restore();},380);},2000);


document.addEventListener('pointerdown',()=>{if(state.role==='hider')playMusic();},{passive:true});
