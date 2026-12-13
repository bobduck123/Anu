// Bicycle configuration data. Nothing here names a manufacturer or claims a verified specification:
// every record is a generic demonstration template until a Crankhaus mechanic confirms it.
// `fits` keys are the interface each part needs; `gives` keys are what a frame provides.

export const PROVISIONAL='Generic demonstration part. The workshop confirms fit, sizing and specification.';

export const frames={
  road:{label:'Steel road frame',note:'Lugged steel with a derailleur hanger.',stack:.565,reach:.383,headAngle:73,seatAngle:73,headTube:.145,seatTube:.54,drop:.070,chainstay:.412,rake:.045,tube:[.0143,.0159,.0143],lugs:true,
    gives:{rear:'130',hanger:true,clearance:28}},
  track:{label:'Fixed and single-speed frame',note:'Short rear end with horizontal track ends.',stack:.555,reach:.388,headAngle:74,seatAngle:74,headTube:.135,seatTube:.54,drop:.058,chainstay:.400,rake:.038,tube:[.0143,.0159,.0143],trackEnds:true,
    gives:{rear:'120',hanger:false,clearance:28}},
  commuter:{label:'Commuter frame',note:'Longer and more upright, with room for wide tyres and mudguards.',stack:.615,reach:.375,headAngle:71,seatAngle:72.5,headTube:.175,seatTube:.52,drop:.065,chainstay:.440,rake:.052,tube:[.0159,.0175,.0143],
    gives:{rear:'130',hanger:true,clearance:38}},
};

export const options={
  bars:[
    {id:'drop',label:'Drop bar',note:'Several hand positions for longer rides.'},
    {id:'flat',label:'Flat bar',note:'Direct steering and easy reach to the brakes.'},
    {id:'riser',label:'Riser bar',note:'Higher and wider for a relaxed position.'},
  ],
  wheels:[
    {id:'classic',label:'Box-section rim, 36 spokes',note:'A shallow rim laced three-cross.',depth:.014,width:.021,spokes:36,cross:3,finish:'rim'},
    {id:'dark',label:'Dark rim, 32 spokes',note:'The same hand-built pattern with a black rim.',depth:.017,width:.023,spokes:32,cross:3,finish:'rimblack'},
    {id:'deep',label:'Deep rim, 24 spokes',note:'A deeper section with fewer, shorter spokes.',depth:.042,width:.024,spokes:24,cross:2,finish:'rimblack'},
    {id:'white',label:'White rim, 32 spokes',note:'A painted rim for single-speed builds.',depth:.030,width:.023,spokes:32,cross:3,finish:'rimwhite'},
  ],
  tyres:[
    {id:'slick25',label:'25 mm road, black',width:25,fits:{clearance:25}},
    {id:'tan28',label:'28 mm road, tan wall',width:28,tan:true,fits:{clearance:28}},
    {id:'all35',label:'35 mm all-road, tan wall',width:35,tan:true,tread:true,fits:{clearance:35}},
    {id:'city35',label:'35 mm city, black',width:35,tread:true,fits:{clearance:35}},
  ],
  drivetrain:[
    {id:'fixed',label:'Fixed gear',note:'The cranks always turn with the wheel, so there is no coasting.',ring:[46],cogs:[16],fits:{rear:'120'}},
    {id:'single',label:'Single-speed freewheel',note:'One gear that lets you coast.',ring:[44],cogs:[17],freewheel:true,fits:{rear:'120'}},
    {id:'geared',label:'Double chainset, 10-speed',note:'Two chainrings and a ten-cog cassette.',ring:[34,50],cogs:[11,12,13,14,15,17,19,21,24,27],derailleur:true,freewheel:true,fits:{rear:'130',hanger:true}},
  ],
  saddle:[
    {id:'slim',label:'Slim road saddle',width:.134,length:.275,cover:'saddle'},
    {id:'tan',label:'Tan leather-look saddle',width:.155,length:.278,cover:'leather',rivets:true},
    {id:'comfort',label:'Wide comfort saddle',width:.185,length:.262,cover:'saddle',thick:.05},
  ],
  fittings:[
    {id:'none',label:'None'},
    {id:'guards',label:'Mudguards',guards:true,frames:['commuter']},
    {id:'tour',label:'Mudguards and rear rack',guards:true,rack:true,frames:['commuter']},
  ],
};

// Illustrative colours only. They are not paint codes and are not matched to a supplier chart.
export const paints=[
  {id:'cobalt',label:'Cobalt',color:'#16308f',metal:.35},{id:'mint',label:'Workshop mint',color:'#86c39c',metal:.05},
  {id:'heritage',label:'Heritage green',color:'#1d5a41',metal:.2},{id:'ochre',label:'Sunburst ochre',color:'#d99b4a',metal:.1},
  {id:'red',label:'Signal red',color:'#a81d1a',metal:.15},{id:'cream',label:'Façade cream',color:'#e6dcc0',metal:0},
  {id:'raw',label:'Clear over steel',color:'#8b8d8c',metal:.9},{id:'black',label:'Gloss black',color:'#101214',metal:.1},
];
export const tapes=[{id:'black',label:'Black',color:'#1a1b1d'},{id:'tan',label:'Tan',color:'#94623f'},{id:'white',label:'White',color:'#dedcd3'}];

export const standard={
  road:{frame:'road',bars:'drop',wheels:'classic',tyres:'tan28',drivetrain:'geared',saddle:'slim',fittings:'none',paint:'cobalt',tape:'black'},
  track:{frame:'track',bars:'drop',wheels:'white',tyres:'slick25',drivetrain:'fixed',saddle:'tan',fittings:'none',paint:'mint',tape:'tan'},
  commuter:{frame:'commuter',bars:'riser',wheels:'dark',tyres:'all35',drivetrain:'geared',saddle:'comfort',fittings:'guards',paint:'heritage',tape:'black'},
};
export const partOption=(slot,id)=>options[slot].find(o=>o.id===id)??options[slot][0];

/** Reason a part cannot go on a frame, or null. Uses only the interface data declared above. */
export function conflict(frameId,slot,id){
  const option=partOption(slot,id),gives=frames[frameId].gives;
  if(option.frames&&!option.frames.includes(frameId))return 'This frame template has no mounts for it.';
  for(const [key,needed] of Object.entries(option.fits??{})){
    if(key==='clearance'&&needed>gives.clearance)return `Needs ${needed} mm of tyre clearance. This frame template allows ${gives.clearance} mm.`;
    if(key==='rear'&&needed!==gives.rear)return `Needs a ${needed} mm rear hub space. This frame template has ${gives.rear} mm.`;
    if(key==='hanger'&&!gives.hanger)return 'Needs a derailleur hanger, which this frame template does not have.';
  }
  return null;
}
/**
 * A complete, internally consistent build. Any part the frame cannot take is replaced and reported.
 * @param {Record<string,string|undefined>} input
 * @returns {{build:Record<string,string>,changed:{slot:string,from:string,to:string}[]}}
 */
export function resolveBuild(input={}){
  const frame=Object.hasOwn(frames,input?.frame??'')?String(input.frame):'road',base=standard[frame],changed=[];
  /** @type {Record<string,string>} */const build={};
  build.frame=frame;
  for(const slot of Object.keys(options)){
    build[slot]=partOption(slot,input?.[slot]??base[slot]).id;
    if(conflict(frame,slot,build[slot])){changed.push({slot,from:build[slot],to:base[slot]});build[slot]=base[slot];}
  }
  build.paint=paints.some(p=>p.id===input?.paint)?input.paint:base.paint;
  build.tape=tapes.some(p=>p.id===input?.tape)?input.tape:base.tape;
  return {build,changed};
}
export const describeBuild=build=>[
  ['Frame',frames[build.frame].label],['Paint (illustrative)',paints.find(p=>p.id===build.paint).label],
  ['Handlebar',partOption('bars',build.bars).label],['Wheels',partOption('wheels',build.wheels).label],['Tyres',partOption('tyres',build.tyres).label],
  ['Drivetrain',partOption('drivetrain',build.drivetrain).label],['Saddle',partOption('saddle',build.saddle).label],['Fittings',partOption('fittings',build.fittings).label],
];

// Plain-language component notes. Deliberately descriptive: no torque values, adjustment or repair steps.
export const components={
  frame:{label:'Frame',group:'Frameset',text:'The front triangle and rear stays. Its angles and lengths decide how the bicycle fits and steers.'},
  fork:{label:'Fork',group:'Frameset',text:'Holds the front wheel. The forward bend is called rake, and it changes how quickly the steering reacts.'},
  headset:{label:'Headset',group:'Frameset',text:'Two bearings, at the top and bottom of the head tube, that let the fork turn.'},
  stem:{label:'Stem',group:'Cockpit',text:'Joins the handlebar to the fork. Length and angle set how far the rider reaches.'},
  handlebar:{label:'Handlebar',group:'Cockpit',slot:'bars',text:'Steering and the rider’s hand positions. Width usually follows shoulder width.'},
  grips:{label:'Tape and grips',group:'Cockpit',text:'Cushioning and grip. They wear, and are often refreshed during a service.'},
  levers:{label:'Brake levers',group:'Cockpit',text:'Pull the brake cables. On a geared drop bar, the levers also move the derailleurs.'},
  saddle:{label:'Saddle',group:'Seating',slot:'saddle',text:'Supports the sit bones. Width matters more than softness for most riders.'},
  seatpost:{label:'Seatpost and collar',group:'Seating',text:'Sets saddle height. The collar clamps it in the seat tube.'},
  bottombracket:{label:'Bottom bracket',group:'Drivetrain',text:'The bearing the cranks turn on, fitted into the frame.'},
  crankset:{label:'Cranks and chainring',group:'Drivetrain',slot:'drivetrain',text:'Turns leg movement into rotation. More chainring teeth make a harder, faster gear.'},
  pedals:{label:'Pedals',group:'Drivetrain',text:'The left pedal has a reversed thread so that it stays tight while riding.'},
  chain:{label:'Chain',group:'Drivetrain',text:'Rollers on a half-inch pitch. A worn chain also wears the sprockets.'},
  cogs:{label:'Rear sprockets',group:'Drivetrain',slot:'drivetrain',text:'A single cog, or a cassette of several. Fewer teeth make a harder gear.'},
  rearmech:{label:'Rear derailleur',group:'Drivetrain',text:'Moves the chain across the cassette and takes up slack with two small pulleys.'},
  frontmech:{label:'Front derailleur',group:'Drivetrain',text:'A cage that moves the chain between the two chainrings.'},
  frontbrake:{label:'Front brake',group:'Brakes',text:'Presses two pads on the rim. Most stopping power comes from the front.'},
  rearbrake:{label:'Rear brake',group:'Brakes',text:'Presses two pads on the rear rim and steadies the bicycle while slowing.'},
  cables:{label:'Cables and housing',group:'Brakes',text:'Steel inner cables in flexible housing. Fresh cables often restore a light lever feel.'},
  frontwheel:{label:'Front wheel',group:'Wheels',slot:'wheels',text:'Hub, spokes, rim and tyre. Even spoke tension keeps the rim straight.'},
  rearwheel:{label:'Rear wheel',group:'Wheels',slot:'wheels',text:'Carries more load than the front, and passes drive to the rim through crossed spokes.'},
  fittings:{label:'Mudguards and rack',group:'Fittings',slot:'fittings',text:'Keep water off the rider and carry luggage. They need frame mounts and tyre clearance.'},
};
