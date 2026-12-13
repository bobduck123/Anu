// Parametric bicycle. solve() works out the geometry, then each builder returns {component:{materialKey:[geometry]}}.
import * as T from 'three';
import {v,lerp,sweep,tube,curve,lathe,disc,plate,block,aimed,merge,pitch,pitchRadius,sprocketOutline,belt} from './shapes.js';
import {frames,partOption} from './spec.js';
const rad=d=>d*Math.PI/180;
const Z=v(0,0,1);

export function solve(build){
  const f=frames[build.frame],tyre=partOption('tyres',build.tyres),R=.311+tyre.width/1000,bb=v(0,R-f.drop);
  const ha=rad(f.headAngle),down=v(Math.cos(ha),-Math.sin(ha)),ahead=v(Math.sin(ha),Math.cos(ha));
  const headTop=bb.clone().add(v(f.reach,f.stack)),headBottom=headTop.clone().addScaledVector(down,f.headTube);
  const run=(headTop.y+ahead.y*f.rake-R)/Math.sin(ha),front=headTop.clone().addScaledVector(down,run).addScaledVector(ahead,f.rake);
  const rear=v(-Math.sqrt(f.chainstay**2-f.drop**2),R),sa=rad(f.seatAngle),seatUp=v(-Math.cos(sa),Math.sin(sa)),seatTop=bb.clone().addScaledVector(seatUp,f.seatTube);
  return {f,tyre,R,bb,down,ahead,headTop,headBottom,front,rear,seatUp,seatTop,old:Number(f.gives.rear)/1000,tyreR:tyre.width/2000,wheelbase:front.x-rear.x,
    saddleTop:bb.clone().addScaledVector(seatUp,.735),chainline:f.gives.rear==='120'?.042:.0435};
}

function frame(g,q){
  const {f,bb,headTop,headBottom,down,seatTop,seatUp,rear,old}=g,[rt,rd,rs]=f.tube,seg=q?20:8,paint=[],alloy=[];
  const along=d=>headTop.clone().addScaledVector(down,d),seat=seatTop.clone().addScaledVector(seatUp,-.028),tt=along(.028),dt=along(f.headTube-.03);
  paint.push(tube(headTop,headBottom,.0182,.0182,{radial:seg}),tube(bb,seatTop,rs,rs,{radial:seg}),tube(seat,tt,rt,rt,{radial:seg}),tube(bb,dt,rd,rd,{radial:seg}),disc(.0205,-.034,.034,bb,q?28:12));
  for(const p of [headTop,headBottom])paint.push(tube(p.clone().addScaledVector(down,-.003),p.clone().addScaledVector(down,.003),.0202,.0202,{radial:seg}));
  // Joints: lug sleeves on the lugged frame, short fillets on the others.
  const towards=(a,b)=>b.clone().sub(a).normalize(),l=f.lugs?.044:.026;
  const sleeve=(p,dir,r,len)=>paint.push(sweep([0,.75,1].map(t=>p.clone().addScaledVector(dir,len*t)),t=>r+(f.lugs?(t>.99?.0006:.0021):.0026*(1-t)),{radial:seg}));
  sleeve(tt,towards(tt,seat),rt,l);sleeve(dt,towards(dt,bb),rd,l);sleeve(seat,towards(seat,tt),rt,l);sleeve(bb,towards(bb,dt),rd,l*1.1);sleeve(bb,towards(bb,seatTop),rs,l*1.1);
  paint.push(tube(seatTop.clone().addScaledVector(seatUp,-.05),seatTop,rs+.0017,rs+.0017,{radial:seg}));
  // Stays, dropouts and bridges.
  const drop=old/2+.0035,cs=rear.clone().lerp(bb,.055),ss=rear.clone().lerp(seat,.055),onStay=(t,z)=>rear.clone().lerp(seat,t).setZ(z);
  for(const s of [1,-1]){
    paint.push(sweep(curve([v(bb.x-.012,bb.y,s*.021),v(bb.x-.07,lerp(bb.y,rear.y,.17),s*.030),v(bb.x-.15,lerp(bb.y,rear.y,.36),s*.042),v(cs.x,cs.y,s*drop)],q?16:6),t=>[lerp(.0112,.0062,t),lerp(.0092,.0062,t)],{radial:seg}));
    paint.push(sweep(curve([v(ss.x,ss.y,s*drop),onStay(.5,s*.044),onStay(.86,s*.030),v(seat.x-.011,seat.y-.012,s*.0145)],q?14:5),t=>lerp(.0058,.0074,t),{radial:seg}));
    const end=f.trackEnds?
      [[-.020,-.012],[-.020,-.0052],[.010,-.0052],[.013,0],[.010,.0052],[-.020,.0052],[-.020,.014],[.012,.026],[.026,.008],[.026,-.008],[.016,-.014]]:
      [[-.013,-.020],[-.0052,-.020],[-.0052,-.001],[0,.005],[.0052,-.001],[.0052,-.018],[.020,-.012],[.028,-.002],[.018,.012],[0,.028],[-.011,.020]];
    paint.push(plate(end,s*drop-.0026,s*drop+.0026).translate(rear.x,rear.y,0));
    if(f.gives.hanger&&s===1)alloy.push(plate([[-.013,-.020],[-.006,-.040],[.004,-.043],[.010,-.034],[-.004,-.018]],drop-.003,drop+.003).translate(rear.x,rear.y,0));
  }
  const csb=bb.clone().lerp(rear,(bb.x-rear.x-g.R-.012)/(bb.x-rear.x)),sb=rear.clone().lerp(seat,Math.min(.95,(g.R+.016)/rear.distanceTo(seat)));
  if(csb.x<bb.x-.02)paint.push(tube(v(csb.x,csb.y,-.034),v(csb.x,csb.y,.034),.0052,.0052,{radial:8}));
  paint.push(tube(v(sb.x,sb.y,-.034),v(sb.x,sb.y,.034),.0055,.0055,{radial:8}));
  g.rearBridge=sb;
  if(q)for(const t of [.42,.54]){
    const p=dt.clone().lerp(bb,t),out=v(-.62,.78);
    alloy.push(aimed(disc(.0046,0,.004,v(0,0),10).rotateX(-Math.PI/2),p.clone().addScaledVector(out,rd-.001),p.clone().addScaledVector(out,1)));
  }
  return {frame:{paint,alloy}};
}

function steering(g,build,q){
  const {f,headTop,headBottom,down,ahead,front,tyreR}=g,seg=q?18:8,ring=q?26:12;
  const up=down.clone().negate(),crown=headBottom.clone().addScaledVector(down,.016),legs=[],ends=[],reach=front.distanceTo(crown),w=Math.max(.034,tyreR+.018);
  for(const s of [1,-1]){
    const pts=[0,.14,.45,.68,.84,.94,1].map(t=>{
      const p=crown.clone().addScaledVector(down,reach*.998*t).addScaledVector(ahead,f.rake*Math.max(0,(t-.38)/.62)**2.1);
      return p.setZ(s*lerp(w,.0525,Math.min(1,t*1.1)));
    });
    pts[6]=v(front.x,front.y+.006,s*.0525);
    legs.push(sweep(curve(pts,q?26:9),t=>[lerp(.0135,.0062,t),lerp(.0088,.0062,t)],{radial:seg}));
    ends.push(plate([[-.009,-.012],[-.005,-.012],[-.005,0],[0,.005],[.005,0],[.005,-.012],[.010,-.011],[.011,.004],[.004,.017],[-.006,.017],[-.011,.004]],s*.0525-.0026,s*.0525+.0026).translate(front.x,front.y,0));
  }
  legs.push(sweep(curve([v(crown.x,crown.y-.012,-w),v(crown.x,crown.y+.004,-w*.6),v(crown.x,crown.y+.008,0),v(crown.x,crown.y+.004,w*.6),v(crown.x,crown.y-.012,w)],q?16:7),()=>[.0165,.0135],{radial:seg,hint:ahead}));
  const plated=build.frame==='road',fork=plated?{chrome:[...legs,...ends]}:{paint:legs,chrome:ends};

  const cup=(p,dir)=>sweep([0,.2,.8,1].map(t=>p.clone().addScaledVector(dir,.0125*t)),t=>t<.5?.0205:.0222,{radial:ring});
  const spacer=build.frame==='commuter'?.030:.015,stemAt=headTop.clone().addScaledVector(up,.0125+spacer+.020);
  const headset={black:[cup(headTop,up),cup(headBottom,down)],alloy:[tube(headTop.clone().addScaledVector(up,.0125),headTop.clone().addScaledVector(up,.0125+spacer),.0170,.0170,{radial:seg}),tube(stemAt.clone().addScaledVector(up,.021),stemAt.clone().addScaledVector(up,.025),.0165,.0150,{radial:seg})]};
  const drop=build.bars==='drop',rise=rad(drop?-3:7),length=drop?.105:.085,clamp=stemAt.clone().add(v(Math.cos(rise)*length,Math.sin(rise)*length));
  const stem=[tube(stemAt.clone().addScaledVector(down,.020),stemAt.clone().addScaledVector(up,.020),.0195,.0195,{radial:seg}),tube(stemAt,clamp.clone().add(v(-.012,0)),[.0165,.0145],[.0150,.0165],{radial:seg}),disc(.0212,-.021,.021,clamp,ring)];
  if(q)for(const y of [.011,-.011])for(const z of [.013,-.013])stem.push(disc(.0034,0,.003,v(0,0),6,.0004).rotateY(Math.PI/2).translate(clamp.x+.0185,clamp.y+y,z));
  g.clamp=clamp;g.leverExit=[];
  const classic=build.frame!=='commuter',bar=[],wrap=[],plug=[],lever=[],hood=[],c=clamp;
  for(const s of [1,-1]){
    const P=(x,y,z)=>v(c.x+x,c.y+y,s*z);
    if(drop){
      const path=curve([P(0,0,0),P(0,0,.045),P(.002,0,.14),P(.012,0,.182),P(.045,-.001,.201),P(.077,-.018,.205),P(.086,-.055,.207),P(.070,-.098,.211),P(.030,-.122,.215),P(-.015,-.128,.217),P(-.052,-.129,.218)],q?64:24);
      bar.push(sweep(path,t=>t<.12?.0155:.0119,{radial:seg}));
      wrap.push(sweep(path.slice(path.findIndex(p=>Math.abs(p.z)>.062)),.0150,{radial:seg}));
      const end=path.at(-1);plug.push(disc(.0155,-.002,.002,v(0,0),ring).rotateY(Math.PI/2).translate(end.x-.001,end.y,end.z));
      hood.push(sweep(curve([P(.060,-.006,.2035),P(.086,.004,.204),P(.112,.012,.2045),P(.133,.026,.205),P(.141,.044,.205)],q?18:7),t=>[lerp(.0185,t>.85?.0085:.0125,t),lerp(.0150,.0120,t)],{radial:seg}));
      lever.push(sweep(curve([P(.128,.018,.205),P(.143,-.010,.2045),P(.136,-.052,.204),P(.124,-.092,.206),P(.127,-.112,.207)],q?20:7),t=>[lerp(.0040,.0026,t),lerp(.0062,.0088,t)],{radial:q?10:5}));
      g.leverExit.push(P(.030,.006,.186));
    }else{
      const riser=build.bars==='riser',h=riser?.045:0,half=riser?.330:.300,back=riser?-.045:-.022;
      const path=curve(riser?[P(0,0,0),P(0,0,.055),P(0,h*.5,.10),P(-.004,h,.145),P(back*.5,h+.004,.24),P(back,h+.004,half)]:[P(0,0,0),P(0,0,.10),P(back*.5,0,.20),P(back,0,half)],q?40:14);
      bar.push(sweep(path,t=>t<.1?.0157:.0112,{radial:seg}));wrap.push(sweep(path.slice(Math.floor(path.length*.60)),.0160,{radial:seg}));
      const m=path[Math.floor(path.length*.55)],at=(x,y,z)=>m.clone().add(v(x,y,s*z));
      lever.push(disc(.0155,-.006,.006,m,ring),sweep(curve([at(.030,-.010,0),at(.040,-.014,.030),at(.030,-.016,.080),at(.028,-.018,.108)],q?16:6),t=>[.0035,lerp(.0055,.0075,t)],{radial:8}),tube(m,at(.030,-.010,0),.0085,.0070,{radial:8}));
      g.leverExit.push(at(.026,-.008,-.012));
    }
  }
  const bolt=crown.clone().addScaledVector(ahead,.018);g.frontBrake=bolt;
  return {fork,headset,stem:{[build.frame==='track'?'alloy':'black']:stem},handlebar:{[classic?'chrome':'black']:bar},grips:{tape:wrap,black:plug},levers:drop?{rubber:hood,alloy:lever}:{black:lever},
    frontbrake:calliper(bolt,front.clone().sub(crown).normalize(),ahead,g.front,g,q)};
}

/** Dual-pivot rim calliper hung from `bolt`, reaching along `dir` to the rim on both sides. */
function calliper(bolt,dir,out,axle,g,q){
  const alloy=[],rubber=[],black=[],reach=Math.max(.03,bolt.distanceTo(axle)-.307),seg=q?10:5;
  const at=(d,o,z)=>bolt.clone().addScaledVector(dir,d).addScaledVector(out,o).setZ(z),side=v(dir.y,-dir.x);
  for(const s of [1,-1]){
    alloy.push(sweep(curve([at(-.022,.012,-s*.012),at(-.020,.012,s*.014),at(-.004,.012,s*(g.tyreR+.019)),at(reach*.55,.010,s*(g.tyreR+.021)),at(reach,.006,s*.022)],q?20:8),t=>[lerp(.0055,.0046,t),lerp(.0090,.0060,t)],{radial:seg}));
    const pad=at(reach,0,s*.0155);rubber.push(tube(pad.clone().addScaledVector(side,-.025),pad.clone().addScaledVector(side,.025),[.0055,.0032],[.0055,.0032],{radial:8}));
  }
  alloy.push(tube(at(0,-.014,0),at(0,.022,0),.0035,.0035,{radial:8}),tube(at(0,.016,0),at(0,.021,0),.0075,.0075,{radial:6}));
  black.push(tube(at(-.024,.012,.020),at(-.036,.012,.022),.0032,.0032,{radial:8}));
  return {alloy,rubber,black};
}

function seating(g,build,q){
  const {seatTop,seatUp,saddleTop,f}=g,seg=q?18:8,s=partOption('saddle',build.saddle),head=saddleTop.clone().addScaledVector(seatUp,-.052);
  const post=[tube(seatTop.clone().addScaledVector(seatUp,-.07),head,.0136,.0136,{radial:seg}),tube(head.clone().add(v(-.022,.004)),head.clone().add(v(.022,.004)),[.008,.014],[.008,.014],{radial:seg}),tube(head.clone().setZ(-.026),head.clone().setZ(.026),.0065,.0065,{radial:8})];
  const collar=tube(seatTop.clone().addScaledVector(seatUp,-.011),seatTop.clone().addScaledVector(seatUp,.003),f.tube[2]+.0046,f.tube[2]+.0046,{radial:seg});
  // Saddle shell: a closed loft from tail (t=0) to nose (t=1).
  const N=q?30:12,M=q?20:10,L=s.length,pos=[],idx=[],uv=[];
  for(let i=0;i<=N;i++){
    const t=i/N,x=saddleTop.x-.135+L*t,wide=t<.22?Math.sin((t+.06)/.28*Math.PI/2)**.6:lerp(1,.235,((t-.22)/.5)**.85>1?1:((t-.22)/.5)**.85);
    const w=Math.max(.004,s.width/2*wide*(t>.95?Math.sqrt(Math.max(.02,(1-t)/.05)):1)),y=saddleTop.y+.010*(1-t)**3+.004*t*t-.009*Math.sin(t*Math.PI)-(t>.93?(t-.93)*.12:0);
    const d=(s.thick??.036)*(t<.12?.55+t*3.7:1)*(t>.9?1-(t-.9)*4:1);
    for(let j=0;j<=M;j++){
      const a=lerp(-Math.PI/2-.95,Math.PI/2+.95,j/M),k=Math.sin(a),top=Math.cos(a);
      pos.push(x,y-(top>0?(1-top**.42)*d*.62:d*(.62-.38*top)),w*(Math.abs(a)>Math.PI/2?Math.sign(k)*(.8+.2*Math.abs(k)):k));uv.push(j/M,t*L);
      if(i<N&&j<M){const p=i*(M+1)+j,n=p+M+1;idx.push(p,p+1,n,p+1,n+1,n);}
    }
  }
  const shell=new T.BufferGeometry();shell.setAttribute('position',new T.Float32BufferAttribute(pos,3));shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shell.setIndex(idx);shell.computeVertexNormals();
  const S=(x,y,z)=>saddleTop.clone().add(v(x,y,z)),rails=[1,-1].map(z=>sweep(curve([S(-.105,-.022,z*.034),S(-.062,-.044,z*.023),S(.035,-.044,z*.022),S(.108,-.022,z*.010)],q?18:6),.0036,{radial:q?10:5}));
  const brass=s.rivets&&q?[[-.112,.050],[-.119,.025],[-.112,-.050],[-.119,-.025]].map(([x,z])=>disc(.0048,0,.0018,v(0,0),12).rotateX(-Math.PI/2).translate(saddleTop.x+x,saddleTop.y+.0055-Math.abs(z)*.11,z)):[];
  return {seatpost:{[build.frame==='commuter'?'black':'alloy']:post,steel:[collar]},saddle:{[s.cover]:[shell],steel:rails,brass}};
}

export function wheel(g,build,rear,q){
  const spec=partOption('wheels',build.wheels),tyre=g.tyre,r=g.tyreR,seg=q?96:36,inner=.3045,w=spec.width/2,d=spec.depth,geared=partOption('drivetrain',build.drivetrain).derailleur,rimR=.3165;
  const rim=lathe([[rimR,w],[rimR+.0004,w-.0016],[inner,w-.0022],[inner-.002,0],[inner,-w+.0022],[rimR+.0004,-w+.0016],[rimR,-w],[inner+.001,-w-.0002],[inner-d*.35,-w*.96],[inner-d,-w*.34],[inner-d-.0012,0],[inner-d,w*.34],[inner-d*.35,w*.96],[inner+.001,w+.0002],[rimR,w]].reverse(),seg);
  const tr=.311+r*.92,arc=(from,to,n)=>Array.from({length:n+1},(_,i)=>{const a=lerp(from,to,i/n);return [tr+Math.cos(a)*r*1.02,Math.sin(a)*r];});
  const split=tyre.tan?.78:1.02,tread=lathe(arc(-split,split,q?14:7),seg),walls=[lathe(arc(split,2.62,q?9:4),seg),lathe(arc(-2.62,-split,q?9:4),seg)],knobs=[];
  if(q&&tyre.tread)for(let i=0;i<110;i++)for(const z of [-.55,0,.55]){const a=(i+(z?0:.5))/110*Math.PI*2;knobs.push(block(.0020,.0080,.0075,v(tr+Math.cos(z*.9)*r*1.02,0,Math.sin(z)*r*.96)).rotateZ(a));}
  // Hub flanges are offset for the dished rear wheel. Spokes leave at a tangent and cross as laced.
  const half=(rear?g.old:.100)/2,flange=rear?.0225:.0195,right=rear?(geared?.0185:.030):.0345,left=rear?.036:.0345;
  const hub=lathe([[.0052,-half],[.0092,-half],[.0092,-left-.006],[.012,-left-.004],[flange,-left-.0015],[flange,-left+.0015],[.0135,-left+.005],[rear?.0135:.0105,0],[.0135,right-.005],[flange,right-.0015],[flange,right+.0015],[.012,right+.004],[.0092,right+.006],[.0092,half],[.0052,half]],q?28:10);
  const steel=[disc(.0048,-half-.013,half+.013,v(0,0),q?12:6)];
  if(build.frame==='track')steel.push(disc(.0088,half+.004,half+.012,v(0,0),6,.0006),disc(.0088,-half-.012,-half-.004,v(0,0),6,.0006));
  else steel.push(disc(.0085,half+.007,half+.018,v(0,0),q?14:6),disc(.0085,-half-.020,-half-.007,v(0,0),q?14:6),sweep(curve([v(0,0,-half-.014),v(-.014,.010,-half-.021),v(-.042,.030,-half-.019)],8),t=>[lerp(.0055,.0070,t),.0028],{radial:6}));
  const n=spec.spokes,hole=inner-d+.001,shift=spec.cross*Math.PI*4/n*.97;
  for(let i=0;i<n;i++){
    const s=i%2?1:-1,lead=(i>>1)%2?1:-1,rimA=i/n*Math.PI*2,hubA=rimA+lead*shift,fl=s>0?right:left,fr=flange-.0032;
    const a=v(Math.cos(hubA)*fr,Math.sin(hubA)*fr,s*(fl+lead*.0013)),b=v(Math.cos(rimA)*hole,Math.sin(rimA)*hole,s*.0022);
    steel.push(tube(a,b,.0010,.0010,{radial:q?6:3,caps:false}));
    if(q)steel.push(tube(b.clone().lerp(a,.045),b,.0017,.0019,{radial:6}),disc(.0021,s>0?fl+.0018:-fl-.0030,s>0?fl+.0030:-fl-.0018,a.clone().setZ(0),8));
  }
  const valve=q?[tube(v(0,hole+.001).applyAxisAngle(Z,Math.PI/n),v(0,hole-.036).applyAxisAngle(Z,Math.PI/n),.0030,.0022,{radial:8})]:[];
  return {[spec.finish]:[rim],rubber:[tread,...knobs,...(tyre.tan?[]:walls)],tan:tyre.tan?walls:[],alloy:[hub,...valve],steel};
}

function drivetrain(g,build,q){
  const d=partOption('drivetrain',build.drivetrain),{bb,rear,old}=g,line=g.chainline,crank=.170,out={};
  const double=d.ring.length>1,bigZ=line+(double?.0037:0),cogZ=i=>d.derailleur?old/2-.0065-i*.0040:line,use=d.derailleur?4:0,teeth=d.ring.at(-1),ringR=pitchRadius(teeth);
  const guide=v(rear.x+.010,rear.y-.062),tension=v(rear.x+.030,rear.y-.112),pr=pitchRadius(11),circles=[{x:bb.x,y:bb.y,r:ringR,cw:true}];
  if(d.derailleur)circles.push({x:tension.x,y:tension.y,r:pr,cw:true},{x:guide.x,y:guide.y,r:pr,cw:false});
  circles.push({x:rear.x,y:rear.y,r:pitchRadius(d.cogs[use]),cw:true});
  const path=belt(circles),links=Math.round(path.length/pitch/2)*2,step=path.length/links;
  const zAt=x=>lerp(cogZ(use),bigZ,Math.max(0,Math.min(1,(x-rear.x)/(bb.x-rear.x))));
  g.chain={path,links,step,ring:teeth,cog:d.cogs[use],zAt};
  const seat=(c,s)=>{const p=path.at(s);return Math.atan2(p[1]-c.y,p[0]-c.x);},ringPhase=seat(bb,0);
  const rings=d.ring.map((n,i)=>{const z=i===d.ring.length-1?bigZ:bigZ-.0075;return plate(sprocketOutline(n,ringPhase),z-.0015,z+.0015,[{x:0,y:0,r:Math.min(pitchRadius(n)-.018,.072)}]).translate(bb.x,bb.y,0);});
  const inner=Math.min(pitchRadius(d.ring[0])-.015,.072),arms=[],steel=[];
  for(let i=0;i<5;i++){
    const a=i/5*Math.PI*2+ringPhase;
    arms.push(plate([[.012,-.011],[inner+.006,-.0075],[inner+.010,0],[inner+.006,.0075],[.012,.011]],bigZ-.0065,bigZ-.0018,[],q?.0006:0).rotateZ(a).translate(bb.x,bb.y,0));
    steel.push(disc(.0048,bigZ-.008,bigZ+.0035,v(bb.x+Math.cos(a)*(inner+.004),bb.y+Math.sin(a)*(inner+.004)),q?12:5));
  }
  const K=q?12:5,outline=[],armMat=build.frame==='commuter'?'black':'alloy';
  for(let i=0;i<=K;i++){const t=Math.PI/2+i/K*Math.PI;outline.push([Math.cos(t)*.0175,Math.sin(t)*.0175]);}
  for(let i=0;i<=K;i++){const t=-Math.PI/2+i/K*Math.PI;outline.push([crank+Math.cos(t)*.0125,Math.sin(t)*.0125]);}
  for(const s of [1,-1]){
    const z=s>0?bigZ+.006:.050,lo=s>0?z:-z-.0125,px=bb.x+s*crank,ps=s>0?z+.0125:-z-.0125,zc=ps+s*.052,span=(a,b)=>[Math.min(ps+s*a,ps+s*b),Math.max(ps+s*a,ps+s*b)];
    const arm=plate(outline,lo,lo+.0125,[],q?.0025:0).rotateZ(s>0?0:Math.PI).translate(bb.x,bb.y,0),capped=s>0?steel:[];
    if(s>0)arms.push(arm);else out['crankset:L']={[armMat]:[arm],steel:capped};
    capped.push(disc(.0095,...(s>0?[z+.0122,z+.0142]:[-z-.0142,-z-.0122]),bb,q?20:8));
    const P=out[s>0?'pedals':'pedals:L']={black:[],steel:[]};P.steel.push(disc(.0046,...span(0,.094),v(px,bb.y),8),disc(.0115,...span(.016,.088),v(px,bb.y),q?18:6));
    for(const x of [-.034,.034]){
      P.black.push(block(.0035,.017,.080,v(px+x,bb.y,zc)));
      if(q)for(let t=0;t<9;t++)for(const y of [.0100,-.0100])P.black.push(block(.0032,.0034,.0036,v(px+x,bb.y+y,zc-.034+t*.0085)));
    }
    for(const dz of [-.036,0,.036])for(const y of [.0055,-.0055])P.black.push(block(.068,.0035,.0040,v(px,bb.y+y,zc+dz)));
  }
  out.crankset={[armMat]:arms,sprocket:rings,steel};
  out.bottombracket={black:[disc(.0215,.034,.0395,bb,q?24:10),disc(.0215,-.0395,-.034,bb,q?24:10)],steel:[disc(.0085,-.052,bigZ+.004,bb,q?16:6)]};
  const cogPhase=seat(rear,path.length*.999-.02);
  out.cogs={sprocket:[...d.cogs.map((n,i)=>plate(sprocketOutline(n,cogPhase),cogZ(i)-.0009,cogZ(i)+.0009,[{x:0,y:0,r:Math.max(.012,Math.min(.018,pitchRadius(n)-.010))}]).translate(rear.x,rear.y,0)),disc(.0170,cogZ(d.cogs.length-1)-.002,cogZ(0)+.002,rear,q?24:10)]};
  if(!q){ // display bicycles carry the chain as one ribbon
    const pts=Array.from({length:Math.ceil(links/2)+1},(_,i)=>{const p=path.at(Math.min(i*2,links)*step);return v(p[0],p[1],zAt(p[0]));});
    out.chain={chain:[sweep(pts,()=>[.0042,.0030],{radial:4,caps:false})]};
  }
  if(d.derailleur){
    const hang=v(rear.x+.002,rear.y-.036),z=cogZ(use),alloy=[],black=[],m=q?18:8;
    alloy.push(disc(.0115,old/2+.004,old/2+.024,hang,m),sweep(curve([hang.clone().setZ(old/2+.016),v(hang.x+.012,hang.y-.004,old/2+.020),v(guide.x+.004,guide.y+.012,z+.026)],8),()=>[.0125,.0060],{radial:8}),disc(.0130,z+.010,z+.034,guide,m));
    for(const s of [-1,1])alloy.push(plate([[guide.x-.012,guide.y+.010],[guide.x-.010,guide.y-.006],[tension.x-.010,tension.y-.006],[tension.x+.004,tension.y-.013],[tension.x+.012,tension.y-.004],[guide.x+.013,guide.y+.008]],z+s*.0052-.0008,z+s*.0052+.0008));
    for(const p of [guide,tension])black.push(plate(sprocketOutline(11,.3),z-.0022,z+.0022).translate(p.x,p.y,0));
    out.rearmech={alloy,black};
    const fy=bb.clone().addScaledVector(g.seatUp,ringR+.030),cage=(z0,z1,r0,r1)=>{const o=[];for(let i=0;i<=10;i++){const a=lerp(1.15,2.15,i/10);o.push([Math.cos(a)*r1,Math.sin(a)*r1]);}for(let i=10;i>=0;i--){const a=lerp(1.15,2.15,i/10);o.push([Math.cos(a)*r0,Math.sin(a)*r0]);}return plate(o,z0,z1).translate(bb.x,bb.y,0);};
    out.frontmech={alloy:[cage(bigZ+.0065,bigZ+.0080,ringR+.002,ringR+.024),cage(bigZ-.0165,bigZ-.0150,ringR-.010,ringR+.022),tube(v(fy.x-.010,fy.y,.018),v(fy.x-.016,fy.y-.004,bigZ-.014),.0075,.0065,{radial:8}),tube(fy.clone().addScaledVector(g.seatUp,-.006),fy.clone().addScaledVector(g.seatUp,.006),g.f.tube[2]+.0032,g.f.tube[2]+.0032,{radial:m})]};
  }
  return out;
}

function cables(g,build,q){
  const d=partOption('drivetrain',build.drivetrain),{headTop,bb,down,seatTop,rear,f}=g,n=q?26:9,[R,L]=g.leverExit,housing=[],steel=[];
  const hose=(...p)=>housing.push(sweep(curve(p,n),.0024,{radial:q?8:3})),wire=(a,b)=>steel.push(tube(a,b,.0008,.0008,{radial:3,caps:false}));
  const brake=g.frontBrake.clone().add(v(.018,.052,.022)),ttA=headTop.clone().addScaledVector(down,.028),ttB=seatTop.clone().addScaledVector(g.seatUp,-.028),under=v(0,-f.tube[0]-.003,-.006);
  hose(R,R.clone().add(v(.035,.012,-.055)),v(brake.x+.030,lerp(brake.y,R.y,.55),.048),brake);
  const a=ttA.clone().lerp(ttB,.14).add(under),b=ttA.clone().lerp(ttB,.86).add(under),rb=g.rearBridge.clone().add(v(-.016,.034,.022));
  hose(L,L.clone().add(v(.038,.004,.060)),v(a.x+.060,lerp(a.y,L.y,.45),-.040),a);hose(b,v(b.x-.040,b.y-.004,-.012),v(rb.x-.004,rb.y+.020,.010),rb);wire(a,b);
  if(d.derailleur){
    for(const [s,e] of [[1,R],[-1,L]]){
      const p=headTop.clone().addScaledVector(down,f.headTube-.03).lerp(bb,.16).add(v(.006,.006,s*(f.tube[1]+.002)));
      hose(e.clone().add(v(0,-.006,0)),e.clone().add(v(.045,-.030,-s*.055)),v(p.x+.055,p.y+.060,s*.045),p);wire(p,bb.clone().add(v(.012,-.022,s*.008)));
    }
    const stay=v(lerp(bb.x,rear.x,.80),lerp(bb.y,rear.y,.80)-.008,.052);wire(bb.clone().add(v(-.012,-.022,.008)),stay);
    hose(stay,v(rear.x-.018,rear.y-.004,g.old/2+.020),v(rear.x-.050,rear.y-.030,g.old/2+.026),v(rear.x-.010,rear.y-.050,g.old/2+.022));
  }
  return {cables:{housing,steel}};
}

function fittings(g,build,q){
  const o=partOption('fittings',build.fittings),black=[],steel=[];if(!o.guards)return {};
  const guard=(c,from,to)=>{
    const R=g.R+.014,at=deg=>v(c.x+Math.cos(rad(deg))*R,c.y+Math.sin(rad(deg))*R),n=q?36:14;
    black.push(sweep(Array.from({length:n+1},(_,i)=>at(lerp(from,to,i/n))),()=>[.0060,g.tyreR+.009],{radial:q?12:6}));
    const p=at(to-14);for(const s of [1,-1])steel.push(tube(v(c.x,c.y+.012,s*.058),p.clone().setZ(s*(g.tyreR+.008)),.0018,.0018,{radial:5}));
  };
  guard(g.rear,28,196);guard(g.front,62,205);
  if(o.rack){
    const y=g.rear.y+g.R+.055,x0=g.rear.x-.19,x1=g.rear.x+.17;
    for(const s of [1,-1]){
      black.push(sweep([v(x1,y,s*.030),v(x1-.02,y,s*.058),v(x0+.02,y,s*.058),v(x0,y,s*.030)],.0050,{radial:8}),tube(v(x1,y,s*.030),v(g.rearBridge.x,g.rearBridge.y+.06,s*.016),.0035,.0035,{radial:6}));
      for(const x of [x0+.07,(x0+x1)/2,x1-.07])black.push(tube(v(g.rear.x-.004,g.rear.y+.022,s*.066),v(x,y,s*.058),.0045,.0045,{radial:8}));
    }
    for(let i=0;i<5;i++)black.push(tube(v(lerp(x0,x1,i/4),y,-.05),v(lerp(x0,x1,i/4),y,.05),.0042,.0042,{radial:8}));
  }
  return {fittings:{black,steel}};
}

/** Every component of one build: {geometry, parts:{component:{material:BufferGeometry}}}. quality 1 is for inspection, 0 for display.
 * A name ending in :L is the non-drive half of that component, so it can leave the frame on its own side. */
export function buildParts(build,quality=1){
  const q=quality>0,g=solve(build),raw={...frame(g,q),...steering(g,build,q),...seating(g,build,q),...drivetrain(g,build,q),...cables(g,build,q),...fittings(g,build,q)};
  raw.rearbrake=calliper(g.rearBridge,g.rear.clone().sub(g.rearBridge).normalize(),v(-g.seatUp.y,g.seatUp.x).normalize(),g.rear,g,q);
  for(const [name,isRear] of [['frontwheel',false],['rearwheel',true]]){
    raw[name]=wheel(g,build,isRear,q);const c=isRear?g.rear:g.front;
    for(const list of Object.values(raw[name]))for(const geometry of list)geometry.translate(c.x,c.y,0);
  }
  const parts={};
  for(const [name,mats] of Object.entries(raw)){parts[name]={};for(const [key,list] of Object.entries(mats))if(list.length)parts[name][key]=merge(list);}
  return {geometry:g,parts};
}
