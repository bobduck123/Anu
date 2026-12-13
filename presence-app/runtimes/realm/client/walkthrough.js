import {byId,api} from './ui.js';

export function bindWalkthrough(app){
  const dialog=byId('request'),form=dialog.querySelector('form'),submit=form.querySelector('button');
  const open=byId('walkthrough'),close=byId('dismiss'),status=byId('receipt');
  let started,pending=false,final=false;
  open.onclick=()=>{
    if(pending)return;
    app.place?.keys.clear();app.closePanel();
    started=Date.now();dialog.showModal();
    if(final)status.focus();else form.elements.namedItem('name').focus();
  };
  dialog.oncancel=event=>{if(pending)event.preventDefault();};
  close.onclick=()=>{if(!pending)dialog.close();};
  dialog.onclose=()=>{form.reset();if(!final)status.textContent='';open.focus({preventScroll:true});};
  function finish(message){
    final=true;form.reset();form.hidden=true;status.textContent=message;
    close.textContent='Close';open.textContent='Request status';status.focus();
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    if(pending||final||!form.reportValidity())return;
    const data=Object.fromEntries(new FormData(form));
    if(!data.name.trim()||!data.message.trim()){status.textContent='Enter a name and a message.';return;}
    if(Date.now()-started<1800){status.textContent='Take a moment to check your details, then send again.';return;}
    pending=true;close.disabled=submit.disabled=true;status.textContent='Sending your request…';
    for(const input of form.querySelectorAll('input,textarea'))input.disabled=true;
    try{
      const result=await api('/api/walkthrough',{...data,consent:form.elements.consent.checked,form_started_at:started},
        {signal:AbortSignal.timeout(12500)});
      const delivery={logged_fallback:'Saved in the pilot inbox. No email was sent.',
        unrouted:'Saved in the inbox, but there is no email route. Follow-up is uncertain.',
        sent:'The email service accepted the notification.'};
      if(result.captured!==true||!Object.hasOwn(delivery,result.delivery))throw Error();
      finish('Request received. '+delivery[result.delivery]+' No booking has been made.');
    }catch(error){
      if(error.status===404)status.textContent='This pilot isn’t accepting requests. Nothing was sent.';
      else if(error.status===422)status.textContent='Check your name, email and message, then try again.';
      else if(error.status===429)status.textContent='Too many requests. Please try again later.';
      else if([401,403].includes(error.status))status.textContent='Your session ended. Reload the page before trying again.';
      else finish('Receipt unconfirmed. Your request may have arrived. Please check with the venue before resubmitting.');
    }finally{
      pending=false;close.disabled=submit.disabled=false;
      for(const input of form.querySelectorAll('input,textarea'))input.disabled=false;
    }
  };
}
