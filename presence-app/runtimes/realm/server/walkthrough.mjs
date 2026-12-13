import {keysOnly,requireCondition,RealmError} from './operations.mjs';

// Deliberately limited to the disposable local pilot. No caller-supplied
// destination, authorization, attribution, query string or redirect.
export function localWalkthrough({port,nodeId,slug}){
  if(!Number.isInteger(port)||port<1024||port>65535||!Number.isSafeInteger(nodeId)||nodeId<1||slug!=='hyde-park-proof'){
    throw Error('Invalid local walkthrough pilot.');
  }
  const endpoint='http://127.0.0.1:'+port+'/api/presence/public/'+slug+'/enquiries';
  return async data=>{
    keysOnly(data,['name','email','message','website','consent','form_started_at']);
    for(const [key,max] of Object.entries({name:160,email:180,message:3000,website:120})){
      const value=data[key];
      requireCondition(typeof value==='string'&&value.length<=max&&(key==='website'||value.trim()),'Check the request fields.');
    }
    requireCondition(data.consent===true&&Number.isSafeInteger(data.form_started_at)&&data.form_started_at>0,'Check your consent and try again.');
    const payload={...data,enquiry_type:'viewing',preferred_contact_method:'email',source_type:'realm_doltone'};
    const uncertain=()=>new RealmError(504,'UNCERTAIN','Receipt could not be confirmed.');
    let response;
    try{
      response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{'content-type':'application/json','x-pilot-node':String(nodeId)},body:JSON.stringify(payload)});
    }catch{throw uncertain();}
    if(response.status===404)throw new RealmError(404,'UNAVAILABLE','Walkthrough requests are unavailable.');
    if(response.status===429)throw new RealmError(429,'RATE_LIMIT','Please try later.');
    if([400,422].includes(response.status))throw new RealmError(422,'INVALID','Check the request fields.');
    const body=await response.json().catch(()=>null);
    if(response.status!==201||body?.ok!==true||!Number.isSafeInteger(body.data?.id)||body.data.id<1||
       !['sent','unrouted','logged_fallback'].includes(body.data.delivery_status))throw uncertain();
    return {captured:true,delivery:body.data.delivery_status};
  };
}
