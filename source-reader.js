// A one-shot reader. It only receives a public URL or DOI after explicit opt-in.
self.onmessage=async({data})=>{
 try{
  let u=new URL(data.url);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/(\.local|\.internal|\.localhost|\.home|\.\d+)$/.test(u.hostname)||u.hostname.includes(':'))throw Error();
  const res=await fetch(u.href,{credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'});
  if(!res.ok||!res.body)throw Error();
  let reader=res.body.getReader(),decoder=new TextDecoder(),text='',size=0;
  while(true){
   let {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>2e6)throw Error();
   text+=decoder.decode(value,{stream:true});if(!data.doi&&/<\/head\s*>/i.test(text)){reader.cancel();break}
  }
  self.postMessage(text+decoder.decode())
 }catch{self.postMessage(null)}
}
