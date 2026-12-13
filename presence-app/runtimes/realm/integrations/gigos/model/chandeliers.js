// Custom crystal chandelier approximations (original procedural models). House chandeliers are
// switched on/off only, matching the documented historical capability (R11). Positions/count provisional.
import * as THREE from "three";



const tmp = new THREE.Object3D();

function coneLayout(cx, cz, ceilingY) {
  // Bell-shaped strand cone: narrow crown, flaring skirt, beaded strands.
  const beads = [], rings = [], wires = [];
  const top = ceilingY - .85, bottom = top - 1.15, strands = 30, perStrand = 15;
  for (let s = 0; s < strands; s++) {
    const a = s / strands * Math.PI * 2 + (s % 2) * .04;
    let lastPoint;
    for (let k = 0; k < perStrand; k++) {
      const t = k / (perStrand - 1);
      const r = .1 + Math.pow(t, 1.35) * .38;
      const y = top - t * (top - bottom) - (s % 3) * .012;
      beads.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, a, t]);
      const point=[cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
      if (lastPoint && (k % 3 === 0 || k === perStrand - 1)) { wires.push([...lastPoint,...point]); lastPoint=point; }
      if (!lastPoint) lastPoint=point;
    }
  }
  for (let s = 0; s < 34; s++) { const a = s / 34 * Math.PI * 2; rings.push([cx + Math.cos(a) * .5, bottom - .03, cz + Math.sin(a) * .5, .032]); }
  for (let s = 0; s < 22; s++) { const a = s / 22 * Math.PI * 2 + .1; rings.push([cx + Math.cos(a) * .4, bottom + .05, cz + Math.sin(a) * .4, .024]); }
  for (let s = 0; s < 4; s++) { const a = s / 4 * Math.PI * 2; wires.push([cx, ceilingY, cz, cx + Math.cos(a) * .09, top + .02, cz + Math.sin(a) * .09]); }
  // Lamps hidden inside the crown light the strands from within.
  const lamps = []; for (let s = 0; s < 6; s++) { const a = s / 6 * Math.PI * 2; lamps.push([cx + Math.cos(a) * .12, top - .45, cz + Math.sin(a) * .12]); } lamps.push([cx, bottom + .25, cz]);
  return {beads, rings, wires, lamps, glow: [cx, (top + bottom) / 2 - .1, cz, 1.0], canopy: [cx, ceilingY - .02, cz, .16]};
}

function bowlLayout(cx, cz, ceilingY) {
  // Wide shallow bowl of crystal spheres suspended by a cone of wires.
  const spheres = [], wires = [];
  const rimY = ceilingY - 1.15, R = .86, depth = .62;
  for (let ring = 0; ring <= 11; ring++) {
    const t = ring / 11, r = R * (1 - t * t * .96), y = rimY - Math.sin(t * Math.PI / 2) * depth;
    const n = Math.max(1, Math.round(2 * Math.PI * r / .085));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ring * .27; spheres.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, .043 - t * .006]); }
  }
  for (let ring = 0; ring < 3; ring++) {
    const r = R + .02 - ring * .02, n = Math.round(2 * Math.PI * r / .08);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ring * .5; spheres.push([cx + Math.cos(a) * r, rimY + .05 + ring * .075, cz + Math.sin(a) * r, .04]); }
  }
  for (let s = 0; s < 18; s++) { const a = s / 18 * Math.PI * 2; wires.push([cx, ceilingY, cz, cx + Math.cos(a) * R, rimY + .2, cz + Math.sin(a) * R]); }
  const lamps = []; for (let s = 0; s < 8; s++) { const a = s / 8 * Math.PI * 2; lamps.push([cx + Math.cos(a) * .42, rimY - .2, cz + Math.sin(a) * .42]); }
  return {spheres, wires, lamps, glow: [cx, rimY - .25, cz, 1.6], canopy: [cx, ceilingY - .02, cz, .22]};
}

export function buildHouseChandeliers(venue, {quality="high", material, glowTexture}) {
  const group = new THREE.Group(); group.name = "house-chandeliers";
  const H = venue.params.ceilingHeight;
  const beads = [], spheres = [], wires = [], glows = [], canopies = [], lamps = [];
  const inCoffer = (x, z) => venue.coffers.some(c => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1);
  for (const c of venue.chandeliers) {
    const ceilingY = inCoffer(c.x, c.z) ? H + .3 : H;
    if (c.type === "cone") {
      const l = coneLayout(c.x, c.z, ceilingY);
      beads.push(...l.beads); spheres.push(...l.rings); wires.push(...l.wires); glows.push(l.glow); canopies.push(l.canopy); lamps.push(...l.lamps);
    } else {
      const l = bowlLayout(c.x, c.z, ceilingY);
      spheres.push(...l.spheres); wires.push(...l.wires); glows.push(l.glow); canopies.push(l.canopy); lamps.push(...l.lamps);
    }
  }
  // Rolled metal rails join the wire ends and carry the two ranks of drops.
  const hoops = [];
  for (const c of venue.chandeliers) {
    const y=H+(inCoffer(c.x,c.z)?.3:0);
    const rows=c.type==="cone" ? [[.1,.85],[.49,2.02],[.4,1.95]] : [[.84,.95],[.86,1.15]];
    for (const [radius,drop] of rows) hoops.push([c.x,y-drop,c.z,radius]);
  }
  const rail = new THREE.InstancedMesh(new THREE.TorusGeometry(1,.016,6,64),material("champagneGold"),hoops.length);
  hoops.forEach(([x,y,z,r],i)=>{
    tmp.position.set(x,y,z);tmp.rotation.set(Math.PI/2,0,0);tmp.scale.set(r,r,.55);
    tmp.updateMatrix();rail.setMatrixAt(i,tmp.matrix);
  });
  rail.name="chandelier-supports";group.add(rail);
  const crystal = material("crystal").clone();
  crystal.flatShading=true;
  // The standard cut preserves each strand. Its eight-facet drops occupy
  // only a few screen pixels outside the close-up.
  const beadGeo = quality === "high"
    ? new THREE.LatheGeometry([[0,-.037],[.017,-.006],[.015,.009],[.005,.023],[0,.026]].map(([r,y])=>new THREE.Vector2(r,y)),6)
    : new THREE.OctahedronGeometry(1,0).scale(.014,.030,.014);
  const beadList = beads;
  const beadMesh = new THREE.InstancedMesh(beadGeo, crystal, beadList.length);
  beadList.forEach(([x, y, z, a], i) => { tmp.position.set(x, y, z); tmp.rotation.set(0, a+i*.48, 0); tmp.scale.setScalar(1+.09*Math.sin(i*5)); tmp.updateMatrix(); beadMesh.setMatrixAt(i, tmp.matrix); });
  beadMesh.name = "chandelier-beads"; beadMesh.frustumCulled = false;
  const sphereGeo = quality === "high" ? new THREE.IcosahedronGeometry(1,0) : new THREE.OctahedronGeometry(1,0);
  const sphereMesh = new THREE.InstancedMesh(sphereGeo, crystal, spheres.length);
  spheres.forEach(([x, y, z, r], i) => { tmp.position.set(x, y, z); tmp.rotation.set(i*.83, i * .7, i*.11); tmp.scale.setScalar(r); tmp.updateMatrix(); sphereMesh.setMatrixAt(i, tmp.matrix); });
  sphereMesh.name = "chandelier-crystal-spheres"; sphereMesh.frustumCulled = false;
  const wirePos = new Float32Array(wires.length * 6); wires.forEach((w, i) => wirePos.set(w, i * 6));
  const wireGeo = new THREE.BufferGeometry(); wireGeo.setAttribute("position", new THREE.BufferAttribute(wirePos, 3));
  const wireMesh = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({color: 0xa69067, transparent: true, opacity: .78}));
  const canopyGeo = new THREE.CylinderGeometry(1, 1, .05, 24);
  const canopyMesh = new THREE.InstancedMesh(canopyGeo, material("champagneGold"), canopies.length);
  canopies.forEach(([x, y, z, r], i) => { tmp.position.set(x, y, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(r, 1, r); tmp.updateMatrix(); canopyMesh.setMatrixAt(i, tmp.matrix); });
  // Inner glow sprites give the lit chandelier its luminous core (additive; bloom picks them up).
  const glowMat = new THREE.SpriteMaterial({map: glowTexture("pool"), color: 0xffcf8f, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .0, toneMapped: false});
  const glowSprites = glows.map(([x, y, z, s]) => { const sp = new THREE.Sprite(glowMat); sp.position.set(x, y, z); sp.scale.setScalar(s); sp.renderOrder = 3; sp.visible = false; group.add(sp); return sp; });
  group.add(beadMesh, sphereMesh, wireMesh, canopyMesh);
  // Lamp cores: small warm bulbs, unlit material above 1.0 so only they (not the room) feed the bloom.
  const lampMat = new THREE.MeshBasicMaterial({color: 0xffd7a0, toneMapped: false});
  const lampMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 10, 8), lampMat, lamps.length);
  lamps.forEach(([x, y, z], i) => { tmp.position.set(x, y, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1.5, 1); tmp.updateMatrix(); lampMesh.setMatrixAt(i, tmp.matrix); });
  lampMesh.name = "chandelier-lamps"; lampMesh.frustumCulled = false; group.add(lampMesh);
  // View-dependent sparkle: each crystal has a random facet normal; a glint appears only when the
  // reflected view ray lines up with the lamp, so it shimmers as the camera moves (static when still).
  const sparkSrc = [...beadList.map(([x, y, z]) => [x, y, z]), ...spheres.filter((_, i) => i % 2 === 0).map(([x, y, z]) => [x, y, z])];
  const sp = new Float32Array(sparkSrc.length * 3), sn = new Float32Array(sparkSrc.length * 3);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  sparkSrc.forEach(([x, y, z], i) => { sp.set([x, y, z], i * 3); const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(); sn.set([v.x, v.y, v.z], i * 3); });
  const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sparkGeo.setAttribute("facet", new THREE.BufferAttribute(sn, 3));
  const sparkMat = new THREE.ShaderMaterial({
    uniforms: {uOn: {value: 1}, uScale: {value: 600}, uMap: {value: glowTexture("pool")}},
    vertexShader: `attribute vec3 facet; uniform float uOn; uniform float uScale; varying float vI;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 V = normalize(-mv.xyz); vec3 N = normalize(mat3(viewMatrix) * facet);
        vec3 R = reflect(-V, N); float g = pow(max(dot(R, normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))), 0.0), 24.0);
        vI = sqrt(g) * uOn; gl_PointSize = min(16., (1. + 4.0 * g) * uScale / -mv.z * .016); gl_Position = projectionMatrix * mv; if (vI < .02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; varying float vI; void main() { float a = texture2D(uMap, gl_PointCoord).a; gl_FragColor = vec4(vec3(1.0, .93, .82) * vI * 3.3 * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending});
  const sparkle = new THREE.Points(sparkGeo, sparkMat); sparkle.name = "chandelier-sparkle"; sparkle.frustumCulled = false; sparkle.renderOrder = 4;
  sparkle.visible = quality !== "low"; group.add(sparkle);
  // Each visual contribution is calibrated independently (pass-3 correction of the luminous,
  // frosted look): crystal emission, environment reflection, additive glow, lamp cores and sparkle.
  // The chandelier's effect on the ROOM comes from separate analytic sources in the light rig, so
  // the fixture can stay elegant while contributing very little light itself.
  // Venue chandeliers are switched (R11). Luminosity/sparkle are rendering choices, not dimming.
  let lastKey = null;
  const look = {visible: true};
  function setLook({on = true, visible = true, luminosity = .45, sparkle = .45, tint = [1, 1, 1]} = {}) {
    const key = [on, visible, luminosity.toFixed(3), sparkle.toFixed(3), tint.map(v => v.toFixed(3)).join()].join("|");
    if (key === lastKey) return;
    lastKey = key; look.visible = visible;
    const lum = on ? luminosity : 0;
    crystal.emissiveIntensity = .15 * lum;
    crystal.emissive.setRGB(1, .89, .72).multiply(new THREE.Color(...tint));
    crystal.envMapIntensity = 1.56 + .80 * lum;
    glowMat.opacity = .29 * lum;
    glowMat.color.setRGB(1, .81, .56).multiply(new THREE.Color(...tint));
    lampMat.color.setRGB(1, .84, .62).multiply(new THREE.Color(...tint)).multiplyScalar(on ? .55 + 2.2 * luminosity : .2);
    sparkMat.uniforms.uOn.value = sparkle * (on ? 1 : .3);
  }
  const setOn = (value, {intensity = 1} = {}) => setLook({on: value, luminosity: .45 * intensity});
  setLook({on: true});
  return {group, setOn, setLook, look, get fixtureVisible() { return look.visible; }, glowSprites, crystal, counts: {beads: beadList.length, spheres: spheres.length, chandeliers: venue.chandeliers.length}};
}

