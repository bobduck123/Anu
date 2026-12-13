import {button,el,field} from '../../client/ui.js';

async function mount({scene}){
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const T=await import('three');
  const {scene:model}=await new GLTFLoader().loadAsync('/ballroom/rooms/kitchen.glb');
  const materials=new Map();
  model.traverse(o=>{
    if(!o.isMesh)return;
    const source=o.material;
    if(!materials.has(source))materials.set(source,new T.MeshBasicMaterial({map:source.map,side:T.DoubleSide}));
    o.material=materials.get(source);
  });
  scene.add(model,new T.HemisphereLight(0xffeed1,0x978e87,1.7));
  return {tick:()=>false,dispose(){
    model.traverse(o=>o.geometry?.dispose());
    for(const [source,mat] of materials){source.map?.dispose();mat.dispose();source.dispose();}
  }};
}

export function kitchen(app,state){
  state.items??=[{name:'Fresh mint'},{name:'Oat milk'}];
  state.notes??=['Soup on the second shelf.'];
  return {label:'Kitchen',mount,render(panel){
    const stations=app.world.entities.filter(e=>e.behavior==='inventory');
    const selected=stations.find(e=>e.id===app.selected)?.id??'foryou';
    const refresh=()=>{
      app.renderPanel();
      panel.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    };
    const go=id=>{
      app.select(id);
      const camera=app.world.cameras.find(c=>c.id===(id==='foryou'?'calendar':id));
      if(camera)app.place?.pose(camera);
      refresh();
    };
    panel.append(el('h2','Around the kitchen'),el('p','Sample household · changes last for this visit.'));
    for(const e of stations){
      const b=button(e.label,()=>go(e.id));b.setAttribute('aria-pressed',String(selected===e.id));panel.append(b);
    }
    function add(label,action,save){
      const input=el('input',null,{maxlength:'80',autocomplete:'off',required:''});
      const form=el('form');
      form.append(field(label,input),el('button',action,{type:'submit'}));
      form.onsubmit=event=>{
        event.preventDefault();
        if(!input.value.trim())return;
        save(input.value.trim());refresh();
      };
      panel.append(form);
    }
    switch(selected){
      case 'counter':
        add('Shopping item','Add item',name=>state.items.unshift({name}));
        for(const item of state.items)panel.append(button((item.done?'Put back ':'Pick up ')+item.name,()=>{item.done=!item.done;refresh();}));
        break;
      case 'fridge':
        add('New note','Pin note',text=>state.notes.unshift(text));
        for(const [i,note] of state.notes.entries()){
          panel.append(el('p',note),button('Unpin note '+(i+1),()=>{state.notes.splice(i,1);refresh();}));
        }
        break;
      case 'table':
        panel.append(el('p','Groceries · $36 between three people.'),
          button(state.review?'Hide split':'Review split',()=>{state.review=!state.review;refresh();}));
        if(state.review)panel.append(el('p','Your share is $12. This example records no payments.'));
        break;
      case 'doorway':
        panel.append(el('p','Water the herbs by the window'),
          button(state.watered?'Reopen watering':'Finish watering',()=>{state.watered=!state.watered;refresh();}));
        break;
      case 'foryou':
        panel.append(el('h3','For you'),el('p',state.items.filter(item=>!item.done).length+' items left to buy · '+state.notes.length+' fridge notes'),
          el('p',state.watered?'The herbs are watered.':'Water the herbs this afternoon.'));
    }
  }};
}
