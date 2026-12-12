import {el,button,field,select,group,triple,number} from './ui.js';
import {lightControls} from './light-controls.js';
import {newEntity,newId,catalogue,materials,snapped,snapChanged,moveSet,roomKit,designChanges} from './build-mode.js';

export function renderEditor(app,panel){
  const {world,revision}=app;
  const run=(ops,message)=>app.commit(ops,revision,message);
  panel.append(el('h2','Build'),el('p','Changes are saved to this lot. Revision '+revision+'.'));
  const choice=select([['','Select an object'],...world.entities.filter(e=>e.editable).map(e=>[e.id,e.label+' · '+e.id.slice(-6)])],app.selected,id=>app.select(id));
  panel.append(field('Object',choice));
  const e=world.entities.find(i=>i.id===app.selected);
  if(e && e.editable){
    panel.append(el('h3',e.label));
    if(e.behavior==='switch')panel.append(lightControls(e,light=>run([{type:'lighting',id:e.id,light}],'Fixture settings saved.')));
    const [location,position]=triple(e.position,['X (m)','Y (m)','Z (m)']);
    const follow=el('input',null,{type:'checkbox'});follow.checked=!!e.group;
    panel.append(location);
    if(e.group)panel.append(field('Move the group together',follow));
    follow.onchange=()=>{app.followGroup=follow.checked;};app.followGroup=follow.checked;
    panel.append(group(button('Move',()=>run(moveSet(world,e,snapChanged(position(),e.position,app.grid),follow.checked),'Position saved.')),
      button('Place on floor',()=>app.beginPlacement(point=>run(moveSet(world,e,snapped(point,app.grid),follow.checked),'Position saved.')))));
    const angle=number(e.rotation*180/Math.PI,15);
    panel.append(field('Rotation (degrees)',angle),button('Rotate',()=>run([{type:'rotate',id:e.id,rotation:angle.valueAsNumber*Math.PI/180}],'Rotation saved.')));
    const [dimensions,size]=triple(e.size,['Width (m)','Height (m)','Depth (m)']);
    panel.append(dimensions,button('Resize',()=>run([{type:'resize',id:e.id,size:size()}],'Size saved.')));
    const mat=select(materials,e.material,m=>run([{type:'material',id:e.id,material:m}],'Finish saved.'));
    panel.append(field('Finish',mat));
    const surfaces=world.entities.filter(s=>s.id!==e.id&&['table','stage','cabinet','floor'].includes(s.kind));
    if(surfaces.length)panel.append(field('Align to a surface',select([['','Choose surface'],...surfaces.map(s=>[s.id,s.label+' · '+s.id.slice(-6)])],'',id=>{
      const s=surfaces.find(x=>x.id===id);if(s)void run(moveSet(world,e,[s.position[0],s.position[1]+s.size[1],s.position[2]],false),'Surface aligned.');
    })));
    const groupId=el('input',null,{placeholder:'Group name',maxlength:'60'});groupId.value=e.group??'';
    panel.append(field('Object group',groupId),group(button('Set group',()=>run([{type:'group',id:e.id,group:groupId.value.trim()||null}],'Group saved.')),
      button('Duplicate',()=>app.beginPlacement(point=>{
        const copy={id:newId(),label:e.label,kind:e.kind,size:e.size,position:snapped(point,app.grid),rotation:e.rotation,material:e.material,editable:true,solid:e.solid,behavior:e.behavior,active:e.active};
        if(e.asset)copy.asset=e.asset;
        if(e.light)copy.light=e.light;
        if(e.variant)copy.variant=e.variant;
        return run([{type:'add',entity:copy}],'Object duplicated.');
      })),button('Remove…',()=>{if(window.confirm('Remove '+e.label+' from this lot? You can undo this edit.'))void run([{type:'remove',id:e.id}],'Object removed.');})));
  }
  const details=el('details');details.open=!e;details.append(el('summary','Construction'));
  const pick=select([...Object.keys(catalogue),['room','Room with doorway']],'chair');
  details.append(field('Place',pick),field('Grid',select([['0','Free'],['0.1','10 cm'],['0.25','25 cm'],['1','1 metre']],String(app.grid),v=>{app.grid=Number(v);})));
  details.append(button('Choose floor position',()=>app.beginPlacement(point=>{
    const p=snapped(point,app.grid);let operations;
    if(pick.value==='room')operations=roomKit(p);
    else{if(pick.value==='ceiling')p[1]=2.65;if(pick.value==='window')p[1]=.9;operations=[{type:'add',entity:newEntity(pick.value,p)}];}
    return run(operations,'Placed in the world.');
  })));
  panel.append(details,group(button('Undo',()=>run([{type:'undo'}],'Change undone.')),button('Redo',()=>run([{type:'redo'}],'Change restored.'))));
  const versions=el('details');versions.append(el('summary','Versions and interchange'));
  const name=el('input',null,{placeholder:'Event or design name',maxlength:'64'});
  versions.append(field('Configuration name',name),button('Save configuration',()=>run([{type:'snapshot',name:name.value.trim()}],'Configuration saved.')));
  versions.append(button('Load a saved configuration',async()=>{
    try{const {snapshots}=await app.api('snapshots');if(!snapshots.length)return app.notice('No saved configurations yet.');
      const list=select(snapshots.map(s=>[s.name,s.name+' · r'+s.revision]),snapshots[0].name);
      versions.append(field('Saved configurations',list),button('Restore selected',()=>run([{type:'restore',name:list.value}],'Configuration restored.')));
    }catch(error){app.notice(error.message);}
  }));
  const upload=el('input',null,{type:'file',accept:'.json,application/json'});
  upload.onchange=async()=>{try{
    const file=upload.files[0];if(!file)return;if(file.size>2_000_000)throw Error('File exceeds 2 MB.');
    const changes=designChanges(world,JSON.parse(await file.text()));
    if(!changes.length)return app.notice('This configuration already matches.');
    if(changes.length>64)throw Error('Import exceeds the atomic edit limit.');
    await run(changes,'Configuration imported.');
  }catch(err){app.notice(err.message);}};
  versions.append(group(button('Export world',()=>{
    const a=el('a');const url=URL.createObjectURL(new Blob([JSON.stringify(world,null,2)],{type:'application/json'}));
    a.href=url;a.download=world.id+'-r'+revision+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  })),field('Import a world revision',upload));panel.append(versions);
}
