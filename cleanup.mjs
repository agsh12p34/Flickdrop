// Delete inactive daily rooms, including any remaining temporary connection metadata.
import { getStore } from '@netlify/blobs';
export default async()=>{
 const store=getStore({name:'flickdrop-discovery-v5',consistency:'strong'});
 const today=new Date().toISOString().slice(0,10);
 for await (const page of store.list({paginate:true})){
   for(const item of page.blobs)if(item.key.slice(0,10)<today)await store.delete(item.key);
 }
 return new Response('OK');
};
export const config={schedule:'7 0 * * *'};
