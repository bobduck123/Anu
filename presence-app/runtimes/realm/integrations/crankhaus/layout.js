// Crankhaus layout shared by the runtime and the Blender light bake. Metres.
// x: left to right from the street, y: up from the workshop floor, z: 0 at the facade, street positive.
// Positions come from the rectified photographs (see docs/measurements.json). Bicycles are stand-ins of the
// right type in the right places: they are generic builds, not copies of photographed bicycles or stock.

export const platform={x0:2.5,x1:5.32,z0:-6.25,z1:-4.05,y:.30};

/** Generic display builds. The build names are used only in code. */
export const fleetBuilds={
  mint:{frame:'track',paint:'mint',tape:'tan',wheels:'white',saddle:'tan'},
  blackRoad:{frame:'road',paint:'black',tyres:'slick25',wheels:'dark'},
  blueRoad:{frame:'road',paint:'cobalt',tyres:'slick25',wheels:'deep'},
  creamRoad:{frame:'road',paint:'cream',tape:'white',tyres:'tan28'},
  redFlat:{frame:'commuter',paint:'red',bars:'riser',tyres:'city35',saddle:'slim',fittings:'none'},
  ochreTrack:{frame:'track',paint:'ochre',bars:'flat',wheels:'classic',saddle:'slim',drivetrain:'single'},
  rawCity:{frame:'commuter',paint:'raw',bars:'riser',tyres:'city35',fittings:'none',wheels:'classic'},
  greenTour:{frame:'commuter',paint:'heritage',fittings:'tour'},
};
// [build, x, z, heading (degrees, 0 faces +x, 90 faces the street... counter-clockwise from above), lean (degrees), floor]
const P=platform.y;
export const fleet=[
  // Raised display, from CH-11 and CH-19: close-packed, front wheels toward the workshop.
  ...[['ochreTrack',2.72],['blueRoad',2.90],['creamRoad',3.07],['blackRoad',3.24],['redFlat',3.42],['rawCity',3.60],['blackRoad',3.78],['redFlat',3.95]].map(([b,x],i)=>[b,x+.02,-5.18+(i%2)*.09,-73-(i%3)*2.5,9,P]),
  ['mint',4.30,-5.02,-58,8,P],
  // Workshop floor in front of the bench, from CH-05, CH-07 and CH-22.
  ['blueRoad',3.02,-3.42,-32,9,0],['blackRoad',3.52,-3.02,-30,9,0],['rawCity',3.86,-2.62,-27,9,0],['blackRoad',4.00,-2.16,-24,9,0],['creamRoad',3.86,-1.36,-9,8,0],
  // Beside the cream wall, from CH-03.
  ['rawCity',1.52,-5.55,-74,8,0],['redFlat',1.78,-5.45,-70,8,0],['greenTour',2.04,-5.30,-67,8,0],
  // Inside and outside the entrance.
  ['rawCity',-1.98,.62,22,10,0],['creamRoad',-2.62,.86,14,10,0],
  // Forecourt racks around the bench, from CH-47, CH-49 and CH-52.
  ...[['blackRoad',-4.55],['redFlat',-4.05],['rawCity',-3.55],['greenTour',-3.02],['blackRoad',-2.52],['mint',-2.02],['rawCity',-1.50],['blueRoad',-.98],['ochreTrack',-.46]].map(([b,x],i)=>[b,x,5.55+(i%2)*.16,82-(i%3)*5,8,0]),
  ['redFlat',-.20,3.55,-58,9,0],['blackRoad',5.35,5.35,96,8,0],
].map(([build,x,z,heading,lean,y])=>({build,position:[x,y,z],heading,lean}));

/** The blue road bicycle held in the repair stand: the inspection centrepiece (CH-05 and CH-07). */
export const hero={position:[1.785,.55,-1.135],heading:-112,build:{frame:'road',paint:'cobalt',tape:'tan',wheels:'classic',tyres:'tan28'}};
export const stand={position:[2.34,0,-1.32]};

/** Solid floor areas for collision: [name, x0, x1, z0, z1, height]. */
export const solids=[
  ['counter',-5.15,-2.28,-3.22,-.55,1.0],['back bench',-5.15,-2.95,-6.45,-5.80,.9],['side bench',-5.15,-4.45,-5.80,-4.65,.9],
  ['pillar',1.98,2.52,-4.35,-3.95,3],['pillar return',1.98,2.50,-6.45,-4.35,3],
  ['work bench',4.62,5.32,-3.95,-.45,.8],['bicycles by the wall',1.22,2.0,-6.4,-4.85,1],['workshop bicycles',2.98,4.62,-3.55,-.85,1],
  ['display bicycles',2.55,4.95,-6.25,-4.62,1.4],['repair stand',1.40,2.95,-1.95,-.45,1.8],['forecourt bench',-4.9,-1.05,2.35,4.0,.5],['forecourt bicycles',-5.1,-.1,4.75,6.5,1],
  ['post',-.95,-.65,4.20,4.50,3],['left post',-5.65,-5.35,5.0,5.3,3],['barbecue table',4.35,5.95,.9,3.0,.9],['entrance planter',-3.05,-2.35,.30,.95,.8],['window planter',3.15,5.2,.30,.80,.8],
  ['party wall',5.85,6.4,.3,6.4,3],['milk crates',-1.05,.55,-5.55,-4.55,.45],
];
