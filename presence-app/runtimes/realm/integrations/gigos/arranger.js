import {button,el,field,group,select} from '../../client/ui.js';
import {lightControls} from '../../client/light-controls.js';
import {moveSet,snapChanged} from '../../client/build-mode.js';

export function available(world,permissions){
  return world?.capability==='gigos.venue' && (permissions?.edit && world.visibility==='private' || Boolean(permissions?.designLot));
}

function tableSets(world){
  const groups=new Map();
  for(const entity of world.entities){
    if(!entity.group)continue;
    if(!groups.has(entity.group))groups.set(entity.group,[]);
    groups.get(entity.group).push(entity);
  }
  const sets=[];
  for(const members of groups.values()){
    const tables=members.filter(e=>e.kind==='table'),seats=members.filter(e=>e.kind==='chair').length;
    if(!tables.length||!seats||members.some(e=>!e.editable))continue;
    const table=tables[0];
    const label=tables.length>1&&table.asset==='gigos:table-bridal-module'?'Bridal table':table.label.replace(/^Table (\d+)$/i,'Guest table $1');
    sets.push({table,label,seats});
  }
  return sets.sort((a,b)=>a.label.startsWith('Guest table')!==b.label.startsWith('Guest table')
    ? Number(b.label.startsWith('Guest table'))-Number(a.label.startsWith('Guest table'))
    : a.label.localeCompare(b.label,undefined,{numeric:true}));
}

export function selectedTable(world,id){
  const member=world.entities.find(e=>e.id===id);
  return member?.group ? tableSets(world).find(set=>set.table.group===member.group)?.table : undefined;
}

function frame(app,table){
  const [x,y,z]=table.position;
  if(app.place.third)app.place.toggleThird();
  app.place.pose({position:[x,y+3.5,z+3.4],target:[x,y+.7,z]});
}

export async function openArranger(app){
  if(!available(app.world,app.permissions))return;
  if(!app.permissions.edit)await app.openLot(app.permissions.designLot);
  if(!app.place||!app.permissions.edit||app.world.visibility!=='private'||app.world.capability!=='gigos.venue')return;
  const table=selectedTable(app.world,app.selected)??tableSets(app.world)[0]?.table;
  app.show('arrange');
  if(table){app.select(table.id);frame(app,table);}
}

export function moveTable(app,table,target,revision){
  const set=tableSets(app.world).find(s=>s.table.id===table.id);
  if(!set)return;
  const position=snapChanged(target,table.position,.25);
  if(position.every((n,i)=>n===table.position[i]))return;
  return app.commit(moveSet(app.world,table,position,true),revision,set.label+' and chairs moved.');
}

export function renderArranger(app,panel){
  const sets=tableSets(app.world),current=sets.find(s=>s.table.id===app.selected);
  panel.append(el('h2','Arrange tables'),el('p','Private design · Revision '+app.revision,{'data-arranger-revision':''}));
  if(sets.length){
    const chosen=select([['','Choose a table'],...sets.map(s=>[s.table.id,s.label])],current?.table.id,id=>{
      const set=sets.find(s=>s.table.id===id);
      if(set){app.select(set.table.id);frame(app,set.table);}
    });
    panel.append(field('Table',chosen));
  }
  if(current){
    const style=select([['draped','Draped linen'],['ringed','Napkin rings'],['cleared','Clear covers']],current.table.variant??'draped',variant=>
      app.commit([{type:'style',id:current.table.id,variant}],app.revision,'Place settings updated.'));
    panel.append(field('Place settings',style));
    panel.append(el('p',current.seats+' chairs · Drag the table or a chair to move the setting.'));
    const steps=group();
    for(const [glyph,label,dx,dz] of [['←','west',-.25,0],['↑','north',0,-.25],['↓','south',0,.25],['→','east',.25,0]]){
      const step=button(glyph,()=>{
        const table=selectedTable(app.world,app.selected);
        if(table)void moveTable(app,table,[table.position[0]+dx,table.position[1],table.position[2]+dz],app.revision);
      });
      step.setAttribute('aria-label','Move table 25 cm '+label);step.title=step.getAttribute('aria-label');steps.append(step);
    }
    panel.append(steps);
    const prior=app.savedTable;
    if(prior?.id===current.table.id){
      const [x,,z]=current.table.position;
      const cm=Math.round(100*Math.hypot(x-prior.x,z-prior.z));
      const currentStyle=style.selectedOptions[0].textContent;
      const difference=[];
      if(cm)difference.push(cm+' cm from saved position');
      if(prior.style!==currentStyle)difference.push(prior.style+' to '+currentStyle);
      const comparison=el('p',prior.name+' · '+(difference.join(' · ')||'Same position and style'));
      comparison.dataset.comparison='';panel.append(comparison);
    }
  }else panel.append(el('p',sets.length?'Select a table or chair in the room.':'This design has no grouped tables and chairs.'));
  panel.append(group(button('Undo',()=>app.commit([{type:'undo'}],app.revision,'Change undone.')),
    button('Open private seating desk',app.openEventDesk)));
  const name=el('input',null,{maxlength:'64',placeholder:'e.g. Evening reception',autocomplete:'off',required:''});
  name.value=app.arrangeName??'';
  name.oninput=()=>{app.arrangeName=name.value;};
  const form=el('form'),save=el('button','Save layout',{type:'submit'});
  form.append(field('Layout name',name),save);
  form.onsubmit=async event=>{
    event.preventDefault();const layout=name.value.trim();
    if(!layout){name.focus();return;}
    const table=current?.table,prior=table&&{name:layout,id:table.id,x:table.position[0],z:table.position[2],
      style:panel.querySelector('[aria-label="Place settings"]').selectedOptions[0].textContent};
    const epoch=app.epoch;
    if(await app.commit([{type:'snapshot',name:layout}],revision,'Saved layout · '+layout)&&app.epoch===epoch){
      app.savedTable=prior;
      if(app.activePanel==='arrange')app.renderPanel();
    }
  };
  const revision=app.revision;
  const versions=el('div');
  const load=button('Saved layouts',async()=>{
    load.disabled=true;
    try{
      const {snapshots}=await app.api('snapshots');
      if(!versions.isConnected)return;
      if(!snapshots.length)return app.notice('No layouts saved yet.');
      const list=select(snapshots.map(s=>[s.name,s.name+' · Revision '+s.revision]),snapshots[0].name);
      versions.replaceChildren(field('Select a layout',list),button('Restore layout',()=>
        app.commit([{type:'restore',name:list.value}],revision,'Layout restored.')));
      list.focus();
    }catch(error){app.notice(error.message);}
    finally{load.disabled=false;}
  });
  versions.append(load);panel.append(form,versions);

  const lights=app.world.entities.filter(e=>e.behavior==='switch');
  if(!lights.length)return;
  const details=el('div');
  const pick=select([['','Choose a fixture'],...lights.map((e,i)=>[e.id,e.label+' '+(i+1)])],'',id=>{
    const item=lights.find(e=>e.id===id);
    details.replaceChildren();
    if(!item)return;
    const controls=lightControls(item,light=>app.commit([{type:'lighting',id,light}],revision,'Fixture settings saved.'));
    controls.open=true;details.append(controls);
    controls.querySelector('input')?.focus({preventScroll:true});
  });
  panel.append(field('Room lighting',pick),details);
}
