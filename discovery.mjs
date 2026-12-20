import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
const githubOrigin='https://agsh12p34.github.io';
// Permit the existing GitHub app and this deployment's own Netlify origin.
// Never trust arbitrary *.netlify.app origins from another project.
function ownNetlifyOrigin(value){
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&/^[-a-z0-9]+\.netlify\.app$/.test(url.hostname)&&!url.port&&!url.username&&!url.password?url.origin:null;
 }catch{return null}
}
function permittedOrigin(req,ctx){
 const requested=req.headers.get('origin');
 if(requested===githubOrigin)return requested;
 if(requested&&(requested===ownNetlifyOrigin(req.url)||requested===ownNetlifyOrigin(ctx?.site?.url)))return requested;
 return null;
}
const TYPES=['iPhone','iPad','Android','Computer','Chromebook'];
const validId=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const validKey=s=>typeof s==='string'&&/^[a-f0-9]{16}$/.test(s);
const hash=s=>createHash('sha256').update(s).digest('hex');
const finished=p=>['declined','cancelled','expired','unavailable'].includes(p?.phase);
function network(ip){
 if(!ip||ip.length>64)return null;
 if(ip.toLowerCase().startsWith('::ffff:')&&ip.includes('.'))return network(ip.slice(7));
 if(/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)&&ip.split('.').every(x=>Number(x)<=255))return ip;
 if(!/^[0-9a-f:]+$/i.test(ip)||!ip.includes(':'))return null;
 try{
  const canonical=new URL('http://['+ip+']/').hostname.slice(1,-1);
  const [left,right]=canonical.split('::'),a=left?left.split(':'):[],b=right?right.split(':'):[];
  const groups=right===undefined?a:[...a,...Array(8-a.length-b.length).fill('0'),...b];
  return groups.length===8?groups.slice(0,4).map(n=>parseInt(n,16).toString(16)).join(':')+'/64':null;
 }catch{return null}
}
export function sdpOK(s,remote=false){
 if(typeof s!=='string'||s.length>16384||!/^v=0\r?\n/.test(s)||(s.match(/^m=/gm)||[]).length!==1||
 !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(s)||
 !/^a=fingerprint:sha-256 (?:[0-9A-F]{2}:){31}[0-9A-F]{2}\r?$/im.test(s)||
 !/^a=ice-ufrag:/m.test(s)||!/^a=ice-pwd:/m.test(s))return false;
 const candidates=s.split(/\r?\n/).filter(l=>l.startsWith('a=candidate:'));
 return candidates.length>0&&candidates.length<=32&&candidates.every(l=>(remote?/ typ (?:host|srflx)(?: |$)/:/ typ host(?: |$)/).test(l));
}
const cleanPair=(p,phase)=>{p.phase=phase;delete p.offer;delete p.answer;};
export function transact(room,msg,id,now){
 const devices=room.devices,pairs=room.pairs;
 // Expire devices and remove SDP on expiry. No presence remains visible after 25s.
 for(const [key,d] of Object.entries(devices))if(d.seen<now-25000)delete devices[key];
 for(const [key,p] of Object.entries(pairs)){
  if(p.until<now||(!devices[p.a]&&!devices[p.b])){delete pairs[key];continue;}
  if((!devices[p.a]||!devices[p.b])&&p.phase!=='answered'&&!finished(p))cleanPair(p,'expired');
 }
 const {action,key}=msg;let to=msg.to;
 const across=msg.mode==='any';
 // A short, opt-in directory for this deployment. Hide expired entries even
 // when a browser was suspended. Keep an accepted handshake alive separately.
 if(across)for(const [k,x] of Object.entries(devices)){
  if(x.until<=now&&!Object.values(pairs).some(p=>(p.a===k||p.b===k)&&!finished(p)))delete devices[k];
 }
 const own=()=>Object.values(pairs).find(p=>(p.a===id||p.b===id)&&!finished(p));
 const peerBusy=target=>Object.values(pairs).some(p=>(p.a===target||p.b===target)&&!finished(p));
 let d=devices[id];
 if(action==='join'){
  if(!TYPES.includes(msg.device))return {status:400};
  if(!d){
   if(msg.room){
    for(const [otherId,other] of Object.entries(devices)){
     if(other.side===msg.side){
      delete devices[otherId];
      for(const [k,p] of Object.entries(pairs))if(p.a===otherId||p.b===otherId)delete pairs[k];
     }
    }
   }
   if(Object.keys(devices).length>=20)return {status:429};
   d=devices[id]={id,...(msg.room?{side:msg.side}:{}),...(across?{until:now+120000}:{}),name:msg.device+' '+id.slice(across?-6:-4).toUpperCase(),seen:now,window:now,count:0,lastInvite:0};
  }
 }else if(!d)return {status:410};
 if(msg.room&&d.side!==msg.side)return {status:403};
 if(now-d.window>=60000){d.window=now;d.count=0;}
 if(++d.count>50)return {status:429};
 d.seen=now;
 if(action==='leave'){
  for(const p of Object.values(pairs))if((p.a===id||p.b===id)&&!finished(p)&&p.phase!=='answered')cleanPair(p,'cancelled');
  delete devices[id];
  for(const [key,p] of Object.entries(pairs))if(!devices[p.a]&&!devices[p.b])delete pairs[key];
  return {ok:true};
 }
 if(action==='invite'){
  // A saved peer may have reloaded between the last presence check and this tap.
  // Address the opposite member of this two-device room, never a different room.
  if(msg.room&&validId(to)&&to!==id)to=Object.values(devices).find(x=>x.side!==d.side)?.id;
  if(!validKey(key)||!validId(to)||to===id||!devices[to]||own()||peerBusy(to)||pairs[key]||now-d.lastInvite<2500)
   return {status:409};
  // Drop old terminal pairs for these users (bounded state).
  for(const [k,p] of Object.entries(pairs))if(finished(p)&&[p.a,p.b].some(x=>x===id||x===to))delete pairs[k];
  if(across&&(devices[to].until<=now||d.until<=now||(d.blockedBy||[]).includes(to)||
    (d.sent||0)>=6))return {status:409};
  if(across)d.sent=(d.sent||0)+1;
  d.lastInvite=now;
  pairs[key]={key,a:id,b:to,aName:d.name,bName:devices[to].name,phase:'invited',until:now+105000};
 }else if(!['join','poll'].includes(action)){
  if(!validKey(key))return {status:400};
  const p=pairs[key];
  if(!p||![p.a,p.b].includes(id))return {status:409};
  if(action==='cancel'&&!finished(p))cleanPair(p,'cancelled');
  else if(action==='decline'&&p.phase==='invited'&&id===p.b){
   if(across&&devices[p.a])devices[p.a].blockedBy=[...(devices[p.a].blockedBy||[]),id].slice(-20);
   cleanPair(p,'declined');
  }
  else if(action==='accept'&&p.phase==='invited'&&id===p.b){p.phase='accepted';p.until=now+90000;}
  else if(action==='offer'&&id===p.a&&p.phase==='accepted'&&sdpOK(msg.sdp,!!msg.room||msg.mode==='any')){p.phase='offered';p.offer=msg.sdp;p.until=now+90000;}
  else if(action==='answer'&&id===p.b&&p.phase==='offered'&&sdpOK(msg.sdp,!!msg.room||msg.mode==='any')){p.phase='answered';p.answer=msg.sdp;delete p.offer;p.until=now+90000;}
  else return {status:409};
 }
 // A recipient only receives the SDP intended for its agreed session.
 const p=own()||Object.values(pairs).filter(p=>p.a===id||p.b===id).at(-1);
 let pair=null;
 if(p){
  const first=p.a===id;
  pair={key:p.key,first,phase:p.phase,name:first?p.bName:p.aName,peer:first?p.b:p.a};
  if(!first&&p.phase==='offered')pair.sdp=p.offer;
  if(first&&p.phase==='answered')pair.sdp=p.answer;
 }
 return {...(msg.room?{privateRoom:true}:{}),...(across?{mode:'any'}:{}),name:d.name,id,
  devices:Object.values(devices).filter(x=>x.id!==id&&!peerBusy(x.id)&&
    (!across||(x.until>now&&!(d.blockedBy||[]).includes(x.id)&&!(x.blockedBy||[]).includes(id))))
    .map(({id,name})=>({id,name})),pair};
}
const make=(req,status,data,ctx)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json','Cache-Control':'no-store',
 ...(permittedOrigin(req,ctx)?{'Access-Control-Allow-Origin':permittedOrigin(req,ctx)}:{}),
 'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'
}});
async function exchange(store,msg,group,passive=false){
  const id=hash(msg.token).slice(0,32),date=new Date().toISOString().slice(0,10);
  const roomKey=date+'/'+hash(msg.mode==='any'?'flickdrop-opt-in-v61':msg.room?'fd6-pair:'+msg.room:'flickdrop-room:'+group);
  for(let n=0;n<8;n++){
   const old=await store.getWithMetadata(roomKey,{type:'json',consistency:'strong'});
   const room=old?.data||{devices:{},pairs:{}};
   const lastSeen=room.devices[id]?.seen||0;
   const result=transact(room,msg,id,Date.now());
   if(result.status)return result;
   // Passive presence reads may reuse a recent heartbeat. A fresh visit, invite,
   // consent, description or departure always uses the conditional write below.
   if((passive||msg.mode==='any'&&!result.pair)&&msg.action==='poll'&&Date.now()-lastSeen<9000)return result;
   const write=await store.setJSON(roomKey,room,old?{onlyIfMatch:old.etag}:{onlyIfNew:true});
   if(write.modified)return result;
   await new Promise(r=>setTimeout(r,15+Math.random()*60));
  }
  return {status:503};
}
// A batch saves HTTP round trips. Rooms still have independent tokens, records
// and conditional writes. No offer, answer or device secret belongs in a batch.
function validBatch(msg){
 if(!Array.isArray(msg.items)||!msg.items.length||msg.items.length>6||
    Object.keys(msg).some(k=>!['action','items','device'].includes(k))||
    (msg.action==='watch'?!TYPES.includes(msg.device):'device' in msg))return false;
 return msg.items.every(x=>x&&typeof x==='object'&&validId(x.token)&&
    typeof x.room==='string'&&/^[a-f0-9]{64}$/.test(x.room)&&[0,1].includes(x.side)&&
    typeof x.joined==='boolean'&&Object.keys(x).length===4)&&
    new Set(msg.items.map(x=>x.room)).size===msg.items.length;
}
export function handler(store){
 return async(req,ctx)=>{
  const origin=permittedOrigin(req,ctx);
  const respond=(status,data)=>make(req,status,data,ctx);
  if(!origin)return respond(403,{error:'Origin not allowed'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{
   'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'
  }});
  if(req.method!=='POST')return respond(405,{error:'POST only'});
  const group=network(ctx.ip);
  if(!group)return respond(403,{error:'Network unavailable'});
  let msg;try{const raw=await req.text();if(raw.length>18000)return respond(413,{error:'Too large'});msg=JSON.parse(raw)}catch{return respond(400,{error:'Invalid request'})}
  if(msg?.action==='watch'||msg?.action==='unwatch'){
   if(!validBatch(msg))return respond(400,{error:'Invalid batch'});
   const items=await Promise.all(msg.items.map(async ({room,side,token,joined})=>{
    const action=msg.action==='unwatch'?'leave':joined?'poll':'join';
    try{
     const result=await exchange(store,{room,side,token,action,device:msg.device},group,true);
     if(result.status||action==='leave')return result;
     const {id,name,devices,pair}=result;
     return {id,name,devices,privateRoom:true,pair:pair?.phase==='invited'&&!pair.first?pair:null};
    }catch{return {status:503}}
   }));
   return respond(200,{items});
  }
  if(!msg||!validId(msg.token)||!['join','poll','invite','accept','decline','offer','answer','leave','cancel'].includes(msg.action))return respond(400,{error:'Invalid request'});
  const allowed=['token','action','device','key','to','sdp','room','side','mode'];
  if('mode' in msg&&(msg.mode!=='any'||'room' in msg||'side' in msg))return respond(400,{error:'Invalid discovery mode'});
  if('room'in msg&&(typeof msg.room!=='string'||!/^[a-f0-9]{64}$/.test(msg.room)||![0,1].includes(msg.side)))return respond(400,{error:'Invalid room'});
  if(!msg.room&&'side'in msg)return respond(400,{error:'Invalid side'});if(Object.keys(msg).some(k=>!allowed.includes(k)))return respond(400,{error:'Invalid field'});
  if('sdp'in msg&&(!['offer','answer'].includes(msg.action)||!sdpOK(msg.sdp,!!msg.room||msg.mode==='any')))return respond(400,{error:'Invalid description'});
  const result=await exchange(store,msg,group);
  return result.status?respond(result.status,{error:'Not available'}):respond(200,result);
 }
}
export default async(req,context)=>{
 try{return await handler(getStore({name:'flickdrop-discovery-v5',consistency:'strong'}))(req,context)}
 catch{return make(req,503,{error:'Discovery temporarily unavailable'},context)}
};
