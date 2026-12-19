import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
const origin='https://agsh12p34.github.io';
const TYPES=['iPhone','iPad','Android','Computer'];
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
export function sdpOK(s){
 if(typeof s!=='string'||s.length>16384||!/^v=0\r?\n/.test(s)||(s.match(/^m=/gm)||[]).length!==1||
 !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(s)||
 !/^a=fingerprint:sha-256 (?:[0-9A-F]{2}:){31}[0-9A-F]{2}\r?$/im.test(s)||
 !/^a=ice-ufrag:/m.test(s)||!/^a=ice-pwd:/m.test(s))return false;
 const candidates=s.split(/\r?\n/).filter(l=>l.startsWith('a=candidate:'));
 return candidates.length>0&&candidates.length<=32&&candidates.every(l=>/ typ host(?: |$)/.test(l));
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
 const {action,key,to}=msg;
 const own=()=>Object.values(pairs).find(p=>(p.a===id||p.b===id)&&!finished(p));
 const peerBusy=target=>Object.values(pairs).some(p=>(p.a===target||p.b===target)&&!finished(p));
 let d=devices[id];
 if(action==='join'){
  if(!TYPES.includes(msg.device))return {status:400};
  if(!d){
   if(Object.keys(devices).length>=20)return {status:429};
   d=devices[id]={id,name:msg.device+' '+id.slice(-4).toUpperCase(),seen:now,window:now,count:0,lastInvite:0};
  }
 }else if(!d)return {status:410};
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
  if(!validKey(key)||!validId(to)||to===id||!devices[to]||own()||peerBusy(to)||pairs[key]||now-d.lastInvite<2500)
   return {status:409};
  // Drop old terminal pairs for these users (bounded state).
  for(const [k,p] of Object.entries(pairs))if(finished(p)&&[p.a,p.b].some(x=>x===id||x===to))delete pairs[k];
  d.lastInvite=now;
  pairs[key]={key,a:id,b:to,aName:d.name,bName:devices[to].name,phase:'invited',until:now+105000};
 }else if(!['join','poll'].includes(action)){
  if(!validKey(key))return {status:400};
  const p=pairs[key];
  if(!p||![p.a,p.b].includes(id))return {status:409};
  if(action==='cancel'&&!finished(p))cleanPair(p,'cancelled');
  else if(action==='decline'&&p.phase==='invited'&&id===p.b)cleanPair(p,'declined');
  else if(action==='accept'&&p.phase==='invited'&&id===p.b){p.phase='accepted';p.until=now+90000;}
  else if(action==='offer'&&id===p.a&&p.phase==='accepted'&&sdpOK(msg.sdp)){p.phase='offered';p.offer=msg.sdp;p.until=now+90000;}
  else if(action==='answer'&&id===p.b&&p.phase==='offered'&&sdpOK(msg.sdp)){p.phase='answered';p.answer=msg.sdp;delete p.offer;p.until=now+90000;}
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
 return {name:d.name,id,devices:Object.values(devices).filter(x=>x.id!==id&&!peerBusy(x.id)).map(({id,name})=>({id,name})),pair};
}
const make=(req,status,data)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,
 'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'
}});
export function handler(store){
 return async(req,ctx)=>{
  if(req.headers.get('origin')!==origin)return make(req,403,{error:'Origin not allowed'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{
   'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'
  }});
  if(req.method!=='POST')return make(req,405,{error:'POST only'});
  const group=network(ctx.ip);
  if(!group)return make(req,403,{error:'Network unavailable'});
  let msg;try{const raw=await req.text();if(raw.length>18000)return make(req,413,{error:'Too large'});msg=JSON.parse(raw)}catch{return make(req,400,{error:'Invalid request'})}
  if(!msg||!validId(msg.token)||!['join','poll','invite','accept','decline','offer','answer','leave','cancel'].includes(msg.action))return make(req,400,{error:'Invalid request'});
  const allowed=['token','action','device','key','to','sdp'];if(Object.keys(msg).some(k=>!allowed.includes(k)))return make(req,400,{error:'Invalid field'});
  if('sdp'in msg&&(!['offer','answer'].includes(msg.action)||!sdpOK(msg.sdp)))return make(req,400,{error:'Invalid description'});
  const id=hash(msg.token).slice(0,32),date=new Date().toISOString().slice(0,10);
  const roomKey=date+'/'+hash('flickdrop-room:'+group);
  for(let n=0;n<8;n++){
   const old=await store.getWithMetadata(roomKey,{type:'json',consistency:'strong'});
   const room=old?.data||{devices:{},pairs:{}};
   const result=transact(room,msg,id,Date.now());
   if(result.status)return make(req,result.status,{error:'Not available'});
   const write=await store.setJSON(roomKey,room,old?{onlyIfMatch:old.etag}:{onlyIfNew:true});
   if(write.modified)return make(req,200,result);
   await new Promise(r=>setTimeout(r,15+Math.random()*60));
  }
  return make(req,503,{error:'Discovery busy'});
 }
}
export default async(req,context)=>{
 try{return await handler(getStore({name:'flickdrop-discovery-v5',consistency:'strong'}))(req,context)}
 catch{return make(req,503,{error:'Discovery temporarily unavailable'})}
};
