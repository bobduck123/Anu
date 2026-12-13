import {createRoot} from 'react-dom/client';
import {useState,useRef,useEffect,useMemo} from 'react';
import {resolvePresenceDna} from '@/lib/presence/dna/overlay';
import {deriveThemeGenome} from '@/lib/presence/theme/genome';
import {ctaLabel,selectBlueprint} from '@/lib/presence/blueprints/select';
import {fallbackBlueprint} from '@/lib/presence/blueprints/registry';
import {selectRoomWorld} from '@/lib/presence/world/select';
import Gallery from '@/components/presence/blueprints/GalleryRoom';
import Sound from '@/components/presence/blueprints/SoundRoom';
import Materials from '@/components/presence/blueprints/MaterialStudioDesk';
import Office from '@/components/presence/blueprints/EditorialIdentityRoom';
import Trust from '@/components/presence/blueprints/TrustConversionRoom';
import Care from '@/components/presence/blueprints/ProgramCareRoom';

// Same room dispatch as the Presence DNA renderer, restricted to the approved
// fixture set. No private pilot code, contact integration or remote embeds.
function Room({node}){
  const plan=useMemo(()=>{
    const dna=resolvePresenceDna(node);
    const world=selectRoomWorld(node,dna);
    const theme=deriveThemeGenome(dna,node.accent_color??null);
    const View=({gallery_room:Gallery,sound_room:Sound,material_studio:Materials})[world.world_type]
      ??({trust_conversion:Trust,program:Care,editorial_identity:Office})[fallbackBlueprint(selectBlueprint(dna))]??Office;
    return {View,world,theme,dna};
  },[node]);
  return <plan.View node={node} dna={plan.dna} theme={plan.theme} world={plan.world} ctaLabel={ctaLabel(plan.dna)}/>;
}

// Axonometric directory model derived exclusively from public room geometry.
function Landmark({venue}){
  const point=([x,z],height=0)=>[168+x*6.4-z*3.6,139+x*2.65+z*1.72-height];
  const line=(height)=>venue.footprint.map(p=>point(p,height).join(',')).join(' ');
  const seats=venue.entities.filter(row=>row.behavior==='seat');
  const tables=venue.entities.filter(row=>row.asset?.startsWith('gigos:table-round'));
  return <svg viewBox="0 0 300 250" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth=".6" opacity=".34">
      {[71,98,119].map(r=><circle key={r} cx="150" cy="125" r={r} strokeDasharray={r===98?'1 4':undefined}/>)}
      <path d="M0 125H300 M150 0V250"/>
    </g>
    <polygon points={line(-6)} fill="#192922" stroke="#9e926f"/>
    <polygon points={line(0)} fill="#304339" stroke="#ead6ad"/>
    <g stroke="#d1b582" strokeWidth=".85">{venue.footprint.map((p,i)=>{
      const [a,b]=point(p);return <path d={`M${a} ${b}v-46`} key={i}/>;
    })}</g>
    {seats.map(o=>{const [cx,cy]=point([o.position[0],o.position[2]],3);return <circle key={o.id} cx={cx} cy={cy} r=".95" fill="#d5bc8f"/>;})}
    {tables.map(o=>{const [cx,cy]=point([o.position[0],o.position[2]],6);return <ellipse key={o.id} cx={cx} cy={cy} rx="5.1" ry="2.8" fill="#fff4dd"/>;})}
    <polygon points={line(46)} fill="none" stroke="#f3d4a1" strokeWidth=".85"/>
  </svg>;
}

function Places({rooms,lots,venue,travel,leave,active}){
  const [current,choose]=useState(null);
  const stage=useRef(null);
  const previous=useRef(null);
  const header=useRef(null);
  const [detail,inspect]=useState(null);
  useEffect(()=>{
    stage.current.scrollTop=0;
    if(current)header.current.focus({preventScroll:true});
    else (stage.current.querySelector('[data-room="'+previous.current+'"]')??header.current).focus({preventScroll:true});
  },[current]);
  const index=rooms.indexOf(current);
  const select=room=>{inspect(null);choose(room);};
  function handleLink(event){
    const link=event.target.closest('a');
    if(!link)return;
    event.preventDefault();
    const href=link.getAttribute('href')??'';
    if(href.startsWith('#')){
      const section=stage.current.getRootNode().getElementById(href.slice(1));
      if(section){section.scrollIntoView({block:'start'});return;}
    }
    const work=current?.works.find(w=>href.endsWith('/works/'+w.id));
    inspect(work??{title:'Offline preview',medium:'Contact and external media are unavailable in these sample rooms.'});
  }
  return <div className="network-shell">
    <nav className="network-bar" aria-label="Presence connections">
      <button ref={header} onClick={()=>current?select(null):leave()}>← {current?'All places':'Back to Doltone'}</button>
      <span>Presence  /  Room preview</span>
      {current?<button onClick={()=>select(rooms[(index+1)%rooms.length])}>Next room →</button>:<span>{rooms.length} rooms · {lots.length} shared {lots.length===1?'lot':'lots'}</span>}
      {current&&<button onClick={leave}>Doltone ↗</button>}
    </nav>
    <section ref={stage} className="network-stage" onClickCapture={handleLink}>
    {current?<Room node={current} key={current.slug}/>:<main className="network-directory">
      <p className="network-eyebrow">Local preview · Synthetic rooms</p>
      <h1>Connected places</h1>
      <div className="network-map">
        <div className="network-anchor">
          <button onClick={()=>travel(venue.id)} className="network-lot">
            <Landmark venue={venue}/><strong>Hyde Park Ballroom</strong>
            <span>{active===venue.id?'Return to the 3D room':'Enter shared 3D room'} ↗</span>
          </button>
          {lots.filter(l=>l.id!==venue.id).map(l=><button onClick={()=>travel(l.id)} key={l.id}>{l.title} ↗</button>)}
        </div>
        {rooms.map((room,i)=><button key={room.slug} className="network-stop" data-room={room.slug}
          onClick={()=>{previous.current=room.slug;select(room);}}>
          <span className="network-number">0{i+1} / {room.kind}</span>
          <strong>{room.display_name}</strong>
          <span>{room.short_bio??room.bio}</span>
        </button>)}
      </div>
      <p className="network-foot">Only this local preview shows these connections. External media and contact are off.</p>
    </main>}
    </section>
    {detail&&<aside className="network-detail" role="status"><strong>{detail.title}</strong> {[detail.medium,detail.year].filter(Boolean).join(' · ')} <button onClick={()=>inspect(null)}>Close</button></aside>}
  </div>;
}
export function mount(target,props){
  const root=createRoot(target);root.render(<Places {...props}/>);return ()=>root.unmount();
}
