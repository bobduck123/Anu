import {button,el,field,group,select} from '../../client/ui.js';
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
    await app.commit([{type:'snapshot',name:layout}],app.revision,'Saved layout · '+layout);
  };
  panel.append(form);
}
