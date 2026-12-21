import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Content-Type":"application/json"};
const ROUND_SEQUENCE=[12,11,10,9,8,7,6,5,4,3], CYCLES=6, ROUND_SECONDS=8;
const json=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
function secretKey(name:string){try{const m=Deno.env.get("SUPABASE_SECRET_KEYS");if(m)return JSON.parse(m).default||"";}catch{}return Deno.env.get(name)||""}
async function sha256(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,"0")).join("")}
function validKey(v:unknown):v is string{return typeof v==="string"&&v.length>=32&&v.length<=512}
function normalizeName(v:unknown){return typeof v==="string"?v.trim().replace(/\s+/g," ").toUpperCase():""}
function validOweCard(v:unknown){return Number.isInteger(v)&&Number(v)>=0&&Number(v)<14}
function validShareCode(v:unknown){return typeof v==="string"&&/^[A-Za-z0-9_-]{8,64}$/.test(v)}
function token(n=32){const a=new Uint8Array(n);crypto.getRandomValues(a);let s="";for(const b of a)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
function randomInt(max:number){const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%max}
function normalizePhone(v:unknown){
  const raw=typeof v==="string"?v.trim():"";
  const cleaned=raw.replace(/[^0-9]/g,"");
  const phone=cleaned.startsWith("0")?"254"+cleaned.slice(1):cleaned;
  return /^254[17][0-9]{8}$/.test(phone)?phone:"";
}
function b64url(bytes:Uint8Array){
  let s="";for(const b of bytes)s+=String.fromCharCode(b);
  return btoa(s).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
}
function enc64url(value:unknown){return b64url(new TextEncoder().encode(JSON.stringify(value)))}
function pemBytes(pem:string){
  const compact=pem.split(String.fromCharCode(10)).join("").split(String.fromCharCode(13)).join("")
    .replaceAll("-----BEGIN PRIVATE KEY-----","").replaceAll("-----END PRIVATE KEY-----","").replaceAll(" ","");
  const raw=atob(compact);return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function googleAccessToken(){
  const raw=Deno.env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON");if(!raw)throw new Error("Google Play service account is not configured.");
  const account=JSON.parse(raw),now=Math.floor(Date.now()/1000),header=enc64url({alg:"RS256",typ:"JWT"});
  const claim=enc64url({iss:account.client_email,scope:"https://www.googleapis.com/auth/androidpublisher",aud:account.token_uri||"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
  const unsigned=header+"."+claim;
  const key=await crypto.subtle.importKey("pkcs8",pemBytes(account.private_key),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const signature=new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned)));
  const assertion=unsigned+"."+b64url(signature);
  const tokenResponse=await fetch(account.token_uri||"https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion="+encodeURIComponent(assertion)});
  const tokenJson=await tokenResponse.json();if(!tokenResponse.ok||!tokenJson.access_token)throw new Error("Google Play API authentication failed.");
  return tokenJson.access_token as string;
}
async function verifyGooglePurchase(productId:string,purchaseToken:string){
  const expected=Deno.env.get("GOOGLE_PLAY_PRODUCT_ID")||"find_me_six_cycles";
  const packageName=Deno.env.get("GOOGLE_PLAY_PACKAGE_NAME")||"ke.co.findme.couples";
  if(productId!==expected)throw new Error("Unexpected Google Play product.");
  const access=await googleAccessToken();
  const endpoint="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"+encodeURIComponent(packageName)+"/purchases/products/"+encodeURIComponent(productId)+"/tokens/"+encodeURIComponent(purchaseToken);
  const response=await fetch(endpoint,{headers:{Authorization:"Bearer "+access}});
  const purchase=await response.json();
  if(!response.ok||Number(purchase.purchaseState)!==0)throw new Error("Google Play has not confirmed this purchase.");
  return purchase;
}
function makeHideSequence(){const seq:Array<number|null>=[];let previous=-1;for(let i=0;i<4;i++){const count=ROUND_SEQUENCE[i],candidates:number[]=[];for(let d=0;d<count;d++)if(d!==previous)candidates.push(d);const chosen=candidates[randomInt(candidates.length)];seq.push(chosen);previous=chosen}for(let i=4;i<ROUND_SEQUENCE.length;i++){const count=ROUND_SEQUENCE[i],c:number[]=[];for(let d=0;d<count;d++)if(d!==previous)c.push(d);let chosen=c[randomInt(c.length)];if(i>=6){const a=seq[i-2],b=seq[i-1];if(typeof a==="number"&&typeof b==="number"&&b-a===chosen-b){const alt=c.filter(x=>x!==chosen&&x-b!==b-a);if(alt.length)chosen=alt[randomInt(alt.length)]}}seq.push(chosen);previous=chosen}return seq}
function makeAllHideSequences(){return Array.from({length:CYCLES},()=>makeHideSequence())}
function publicState(row:any,viewer:"finder"|"hider"){const cycle=row.current_cycle,round=row.current_round;let correctDoor:null|number=null;if(viewer==="finder"&&row.phase==="resolving"){const h=row.hide_sequences?.[cycle-1]?.[round-1];correctDoor=typeof h==="number"?h:null}return{id:row.id,hider_name:row.hider_name,finder_name:row.finder_name,status:row.status,payment_status:row.payment_status,current_cycle:cycle,total_cycles:CYCLES,current_round:round,total_rounds:10,door_count:ROUND_SEQUENCE[round-1],round_sequence:ROUND_SEQUENCE,phase:row.phase,round_started_at:row.round_started_at,round_deadline_at:row.round_deadline_at,round_result:row.round_result,selected_door:viewer==="finder"?row.selected_door:null,correct_door:correctDoor,current_hider_name:cycle%2===1?row.hider_name:row.finder_name,current_finder_name:cycle%2===1?row.finder_name:row.hider_name,is_last_cycle:cycle===CYCLES,is_last_round:round===10,viewer,server_now:new Date().toISOString(),outcome_cycle:row.session_state?.outcome_cycle||null,outcome_hider_name:row.session_state?.outcome_hider_name||null,outcome_finder_name:row.session_state?.outcome_finder_name||null,outcome_result:row.session_state?.outcome_result||null,spin_results:(row.session_state?.spin_results?.[String(row.session_state?.outcome_cycle)]??null),cancelled_by_name:row.cancelled_by_name||row.session_state?.cancelled_by_name||null}}
Deno.serve(async(req:Request)=>{if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});if(req.method!=="POST")return json(405,{error:"Use POST."});const url=Deno.env.get("SUPABASE_URL"),service=secretKey("SUPABASE_SERVICE_ROLE_KEY");if(!url||!service)return json(500,{error:"Server configuration is incomplete."});let body:any;try{body=await req.json()}catch{return json(400,{error:"Invalid JSON."})}const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),action=String(body.action||"");try{
if(action==="create_native_challenge"){
  const owner=body.owner_key,hider=normalizeName(body.hider_name),finder=normalizeName(body.finder_name),phone=normalizePhone(body.phone_number);
  if(!validKey(owner))return json(400,{error:"A valid private owner key is required."});
  if(!hider||!finder)return json(400,{error:"Both names are required."});
  if(!phone)return json(400,{error:"Enter a valid Kenyan phone number, e.g. 0712345678."});
  const {data,error}=await db.rpc("couples_create_native_challenge",{p_hider_name:hider,p_finder_name:finder,p_hider_phone_number:phone,p_hider_owner_key_hash:await sha256(owner),p_hide_sequences:makeAllHideSequences()});
  if(error)return json(error.code==="P0003"?409:400,{error:error.message});
  const row=Array.isArray(data)?data[0]:data;
  return json(201,{challenge_id:row.id,amount_kes:20,status:"awaiting_payment"});
}
if(action==="create_challenge"){const owner=body.owner_key,hider=normalizeName(body.hider_name),finder=normalizeName(body.finder_name),oweCard=Number(body.owe_card);if(!validKey(owner))return json(400,{error:"A valid private owner key is required."});if(!hider||!finder)return json(400,{error:"Both names are required."});if(!validOweCard(oweCard))return json(400,{error:"Select a You Owe Me card."});const {data,error}=await db.rpc("couples_create_challenge",{p_hider_name:hider,p_finder_name:finder,p_hider_owner_key_hash:await sha256(owner),p_hide_sequences:makeAllHideSequences()});if(error)return json(error.code==="P0003"?409:400,{error:error.message});const row=Array.isArray(data)?data[0]:data;const {error:ue}=await db.rpc("couples_set_owe_card",{p_challenge_id:row.id,p_hider_owner_key_hash:await sha256(owner),p_owe_card:oweCard});if(ue)return json(500,{error:"Challenge was created but could not be secured. Please retry."});return json(201,{challenge_id:row.id,amount_kes:20,status:"awaiting_payment"})}
if(action==="recover_active_game"){
  const owner=body.owner_key;
  if(!validKey(owner))return json(400,{error:"A valid private owner key is required."});
  const ownerHash=await sha256(owner);
  const access=validKey(body.finder_access_key)?body.finder_access_key:null;
  const accessHash=access?await sha256(access):null;
  if(accessHash){
    const {data:recovered,error:recoveryError}=await db.rpc("couples_recover_finder_session",{p_owner_key_hash:null,p_finder_access_key_hash:accessHash}).maybeSingle();
    if(!recoveryError&&recovered){
      return json(200,{recovered:true,challenge_id:recovered.id,role:"finder",initial_role:recovered.current_cycle%2===1?"hider":"finder",finder_key_type:"finder_access",finder_access_key:recovered.finder_access_key,current_cycle:recovered.current_cycle,current_round:recovered.current_round,phase:recovered.phase,hider_name:recovered.hider_name,finder_name:recovered.finder_name});
    }
  }
  const {data:found,error}=await db.rpc("couples_find_active_game",{p_owner_key_hash:ownerHash}).maybeSingle();
  if(error)return json(500,{error:"Could not check for an active game."});
  if(!found)return json(404,{error:"NO ACTIVE GAME FOUND."});
  if(found.player_role==="finder" && found.finder_key_type==="finder_access"){
    const {data:recovered,error:recoveryError}=await db.rpc("couples_recover_finder_session",{p_owner_key_hash:ownerHash,p_finder_access_key_hash:null}).maybeSingle();
    if(recoveryError||!recovered)return json(403,{error:"YOUR ACTIVE GAME COULD NOT BE RECOVERED."});
    return json(200,{recovered:true,challenge_id:recovered.id,role:"finder",initial_role:found.initial_role,finder_key_type:"finder_access",finder_access_key:recovered.finder_access_key,current_cycle:recovered.current_cycle,current_round:recovered.current_round,phase:recovered.phase,hider_name:recovered.hider_name,finder_name:recovered.finder_name});
  }
  return json(200,{recovered:true,challenge_id:found.id,role:found.player_role,initial_role:found.initial_role,finder_key_type:found.finder_key_type,current_cycle:found.current_cycle,current_round:found.current_round,phase:found.phase,hider_name:found.hider_name,finder_name:found.finder_name});
}
if(action==="payment_status"){const owner=body.owner_key,id=body.challenge_id;if(!validKey(owner)||typeof id!=="string")return json(400,{error:"Valid challenge identity is required."});const {data:row,error}=await db.rpc("couples_payment_challenge",{p_id:id,p_hider_owner_key_hash:await sha256(owner)}).maybeSingle();if(error||!row)return json(404,{error:"Challenge not found."});return json(200,{payment_status:row.payment_status,status:row.status,paid:row.payment_status==="paid",amount_kes:20})}
if(action==="issue_link"){const owner=body.owner_key,id=body.challenge_id;if(!validKey(owner)||typeof id!=="string")return json(400,{error:"Valid challenge identity is required."});const ownerHash=await sha256(owner);const {data:row,error}=await db.rpc("couples_payment_challenge",{p_id:id,p_hider_owner_key_hash:ownerHash}).maybeSingle();if(error||!row)return json(404,{error:"Challenge not found."});if(row.payment_status!=="paid")return json(403,{error:"PAYMENT HAS NOT BEEN CONFIRMED."});if(row.status!=="awaiting_finder")return json(409,{error:"Challenge is no longer available."});if(row.challenge_token_hash){return json(200,{ready:true,challenge_token:body.existing_token||null})}const challengeToken=token(32),shareCode=token(8);const {error:ue}=await db.rpc("couples_set_link_hashes",{p_id:id,p_hider_owner_key_hash:ownerHash,p_token_hash:await sha256(challengeToken),p_share_hash:await sha256(shareCode)});if(ue)return json(500,{error:"Challenge link could not be generated. Please try again."});const {data:check}=await db.rpc("couples_payment_challenge",{p_id:id,p_hider_owner_key_hash:ownerHash}).maybeSingle();if(!check||!check.challenge_token_hash)return json(500,{error:"Challenge link could not be verified."});return json(200,{ready:true,challenge_token:challengeToken,share_code:shareCode})}
if(action==="public_status"){const challengeToken=body.challenge_token,shareCode=body.share_code;if(!validKey(challengeToken)&&!validShareCode(shareCode))return json(400,{error:"Invalid challenge link."});const linkHash=await sha256(validShareCode(shareCode)?shareCode:challengeToken);const {data:row,error}=await db.rpc(validShareCode(shareCode)?"couples_public_status":"couples_public_status",{p_token_hash:linkHash}).maybeSingle();if(error||!row)return json(404,{error:"Challenge not found."});if(row.status!=="awaiting_finder"||row.payment_status!=="paid")return json(409,{error:"SORRY, CHALLANGE ALREADY CLAIMED."});return json(200,{available:true,hider_name:row.hider_name,finder_name:row.finder_name})}
if(action==="claim"){const challengeToken=body.challenge_token,shareCode=body.share_code,finderOwner=body.finder_owner_key,access=body.finder_access_key;if((!validKey(challengeToken)&&!validShareCode(shareCode))||!validKey(finderOwner)||!validKey(access))return json(400,{error:"Valid Finder identity is required."});const linkHash=await sha256(validShareCode(shareCode)?shareCode:challengeToken);const {data,error}=await db.rpc("couples_claim_challenge",{p_challenge_token_hash:linkHash,p_finder_access_key_hash:await sha256(access),p_finder_owner_key_hash:await sha256(finderOwner)});if(error){if(error.code==="P0004")return json(409,{error:"TELL YOUR PARTNER YOU ARE READY TO PLAY, THEY LOG IN."});if(error.code==="P0003")return json(409,{error:"YOU ARE ALREADY IN AN ACTIVE GAME."});return json(error.code==="P0002"?409:400,{error:error.message})}const row=Array.isArray(data)?data[0]:data;return json(200,{claimed:true,state:publicState(row,"finder")})}
if(action==="verify_play_purchase"){
  const owner=body.owner_key,id=body.challenge_id,productId=String(body.product_id||""),purchaseToken=String(body.purchase_token||"");
  if(!validKey(owner)||typeof id!=="string"||purchaseToken.length<20)return json(400,{error:"Valid challenge and Google Play purchase details are required."});
  const ownerHash=await sha256(owner);
  const {data:challenge,error:challengeError}=await db.rpc("couples_payment_challenge",{p_id:id,p_hider_owner_key_hash:ownerHash}).maybeSingle();
  if(challengeError||!challenge)return json(404,{error:"Challenge not found."});
  if(challenge.payment_status==="paid")return json(200,{paid:true,already_verified:true,amount_kes:20});
  if(challenge.status!=="awaiting_finder"||challenge.payment_status!=="pending")return json(409,{error:"This challenge is no longer payable."});
  try{
    await verifyGooglePurchase(productId,purchaseToken);
    const tokenHash=await sha256(purchaseToken);
    const {data:saved,error:saveError}=await db.rpc("couples_record_google_play_payment",{p_id:id,p_hider_owner_key_hash:ownerHash,p_product_id:productId,p_purchase_token_hash:tokenHash});
    if(saveError||!saved)return json(409,{error:"Purchase could not be recorded. Contact support before trying to pay again."});
    return json(200,{paid:true,amount_kes:20,provider:"google_play"});
  }catch(e){return json(402,{error:e instanceof Error?e.message:"Google Play purchase verification failed."})}
}
if(action==="record_spin_result"){
  const id=body.challenge_id,actor=body.actor_key,wheel=Number(body.wheel),index=Number(body.result_index);
  if(typeof id!=="string"||!validKey(actor))return json(400,{error:"Valid game and player identity are required."});
  const {data,error}=await db.rpc("couples_record_spin_result",{p_id:id,p_actor_key_hash:await sha256(actor),p_wheel:wheel,p_result_index:index});
  if(error)return json(error.code==="42501"?403:409,{error:error.message});
  const row=Array.isArray(data)?data[0]:data;
  const viewer=row.current_cycle%2===1?"finder":"hider";
  return json(200,{recorded:true,spin_results:row.session_state?.spin_results?.[String(row.session_state?.outcome_cycle)]||null});
}
if(action==="cancel_native_game"){
  const id=body.challenge_id,actor=body.actor_key,name=normalizeName(body.actor_name);
  if(typeof id!=="string"||!validKey(actor)||!name)return json(400,{error:"Valid game, player identity and player name are required."});
  const {data,error}=await db.rpc("couples_cancel_native_game",{p_id:id,p_actor_key_hash:await sha256(actor),p_actor_name:name});
  if(error)return json(error.code==="P0002"?403:409,{error:error.message});
  const row=Array.isArray(data)?data[0]:data;
  return json(200,{cancelled:true,cancelled_by_name:row.cancelled_by_name});
}
if(action==="state"){
  const id=body.challenge_id;
  if(typeof id!=="string")return json(400,{error:"Challenge ID required."});
  const keys=[body.key,body.alternate_key].filter(validKey);
  if(!keys.length)return json(400,{error:"Valid session key required."});
  const hashes=await Promise.all(keys.map(sha256));
  const {data:row,error}=await db.rpc("couples_get_challenge",{p_id:id}).maybeSingle();
  if(error||!row)return json(403,{error:"Game state could not be verified."});
  const expectedHiderHash=row.current_cycle%2===1?row.hider_owner_key_hash:row.finder_owner_key_hash;
  let viewer=null;
  if(hashes.includes(row.finder_access_key_hash))viewer="finder";
  else if(hashes.includes(expectedHiderHash))viewer="hider";
  if(!viewer)return json(403,{error:"Game state could not be verified."});
  return json(200,{state:publicState(row,viewer)});
}
const id=body.challenge_id,access=body.finder_access_key;if(typeof id!=="string"||!validKey(access))return json(400,{error:"Valid Finder session is required."});const keyHash=await sha256(access);
if(action==="start_round"){const {data,error}=await db.rpc("couples_start_round",{p_challenge_id:id,p_finder_access_key_hash:keyHash});if(error)return json(error.code==="P0002"?403:409,{error:error.message});return json(200,{state:publicState(Array.isArray(data)?data[0]:data,"finder")})}
if(action==="select_door"){const door=Number(body.door);const {data,error}=await db.rpc("couples_select_door",{p_challenge_id:id,p_finder_access_key_hash:keyHash,p_door:door});if(error)return json(error.code==="P0005"?409:error.code==="P0002"?403:400,{error:error.message});return json(200,{state:publicState(Array.isArray(data)?data[0]:data,"finder")})}
if(action==="timeout_round"){const {data,error}=await db.rpc("couples_timeout_round",{p_challenge_id:id,p_finder_access_key_hash:keyHash});if(error)return json(error.code==="P0002"?403:409,{error:error.message});return json(200,{state:publicState(Array.isArray(data)?data[0]:data,"finder")})}
if(action==="advance"){const {data,error}=await db.rpc("couples_advance",{p_challenge_id:id,p_finder_access_key_hash:keyHash});if(error)return json(error.code==="P0002"?403:409,{error:error.message});return json(200,{state:publicState(Array.isArray(data)?data[0]:data,"finder")})}
if(action==="start_next_cycle"){
  const {data:before,error:readError}=await db.rpc("couples_get_challenge",{p_id:id}).maybeSingle();
  if(readError||!before||before.finder_access_key_hash!==keyHash)return json(403,{error:"Game not found or access denied."});
  const cycle=String(before.session_state?.outcome_cycle||before.current_cycle);
  const spins=before.session_state?.spin_results?.[cycle];
  if(!spins||typeof spins.wheel_1!=="number"||typeof spins.wheel_2!=="number")return json(409,{error:"Complete both surprise wheels before starting the next cycle."});
  const {data,error}=await db.rpc("couples_start_next_cycle",{p_challenge_id:id,p_finder_access_key_hash:keyHash});
  if(error)return json(error.code==="P0002"?403:409,{error:error.message});
  return json(200,{state:publicState(Array.isArray(data)?data[0]:data,"finder")});
}
if(action==="forfeit"){const {data,error}=await db.rpc("couples_forfeit",{p_challenge_id:id,p_finder_access_key_hash:keyHash});if(error)return json(error.code==="P0002"?403:409,{error:error.message});return json(200,{state:publicState(Array.isArray(data)?data[0]:data,"finder")})}
return json(400,{error:"Unsupported action."})}catch(e){console.error("COUPLES_GAME_ERROR",e instanceof Error?e.message:"unknown");return json(500,{error:"Something went wrong. Please try again."})}});