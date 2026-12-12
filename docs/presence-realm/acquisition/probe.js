import * as THREE from "three";
import { WebGLPathTracer, GradientEquirectTexture } from "three-gpu-pathtracer";

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 4 / 3, .1, 30);
camera.position.set(3, 2, 4);
camera.lookAt(0, .4, 0);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(320, 240);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const env = new GradientEquirectTexture(64);
env.topColor.set(0xffe5bd);
env.bottomColor.set(0x473b35);
env.update();
scene.environment = scene.background = env;
const ground = new THREE.Mesh(new THREE.BoxGeometry(5,.1,5),new THREE.MeshStandardMaterial({color:0x736459}));
const object = new THREE.Mesh(new THREE.SphereGeometry(.7,24,16),new THREE.MeshStandardMaterial({color:0xa8783f,roughness:.15,metalness:.75}));
object.position.y=.75;
scene.add(object,ground);
const tracer = new WebGLPathTracer(renderer);
tracer.renderDelay = tracer.fadeDuration = 0;
tracer.minSamples = 1;
tracer.setScene(scene,camera);
function draw() {
  tracer.renderSample();
  window.sampleCount=tracer.samples;
  if (tracer.samples < 4) requestAnimationFrame(draw);
}
draw();
