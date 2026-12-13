export const byId=id=>document.getElementById(id);
export function el(tag,text,attributes={}){
  const node=document.createElement(tag);
  if(['button','summary','select'].includes(tag))node.tabIndex=0;
  if(text!==undefined&&text!==null)node.textContent=text;
  for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
  return node;
}
export function button(text,run){const b=el('button',text,{type:'button'});b.addEventListener('click',run);return b;}
export function field(title,node){const l=el('label',title);node.setAttribute('aria-label',title);l.append(node);return l;}
export function select(items,value,change){
  const s=el('select');for(const item of items){const [id,label]=Array.isArray(item)?item:[item,item];const option=el('option',label,{value:id});s.append(option);}
  s.value=value??'';if(change)s.addEventListener('change',()=>change(s.value));return s;
}
export function number(value,step=.05){const n=el('input',null,{type:'number',step});n.value=Number(value.toFixed(3));return n;}
export function triple(values,labels,step=.05){
  const box=el('div',null,{class:'fieldrow'}),inputs=values.map(v=>number(v,step));inputs.forEach((node,i)=>box.append(field(labels[i],node)));
  return [box,()=>inputs.map(i=>i.valueAsNumber)];
}
export function group(...children){const box=el('div',null,{class:'actions'});box.append(...children);return box;}
export async function api(path,data,options){
  const response=await fetch(path,{...options,credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'content-type':'application/json',...options?.headers},body:JSON.stringify(data)})});
  if(response.status===204)return;
  const body=await response.json();
  if(!response.ok)throw Object.assign(new Error(body.message??body.error??'Request failed'),{code:body.error,status:response.status});
  return body;
}
