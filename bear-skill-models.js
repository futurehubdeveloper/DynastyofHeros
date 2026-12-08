import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const clips = {
  slap: ['bro', 'slash', .17, .45],
  rush: ['bro', 'run', .08, .85],
  impact: ['bro', 'hit_to_body_01', 0, 1],
  stomp: ['bro', 'jump', .22, .40, 'sit'],
  'kan-slash': ['kan', 'slash', .18, .53],
  'kan-walk': ['kan', 'walk', 0, 1],
  'kyan-slash': ['kyan', 'slash', .18, .53],
  'kyan-chop': ['kyan', 'chop', .19, .48],
  'kyan-cheer': ['kyan', 'cheer', .05, .75],
  'htoo-stab': ['htoo', 'slash', .18, .53],
  'htoo-shot': ['htoo-bow', 'shoot', .16, .48],
  'nyo-shot': ['nyo', 'shoot', 0, 1],
  'nyo-power': ['nyo', 'charged_rocket_arrow', 0, 1],
  'nyo-rapid': ['nyo', 'rapid_shot', 0, 1],
  'nyo-rain': ['nyo', 'skyward_triple_shot_arrow_rain', 0, 1],
  'than-chop': ['than', 'chop', .19, .48],
  'than-bump': ['than-bump', 'hit_to_body_01', 0, 1],
  'pan-pray': ['pan', 'bow', 0, 1],
  'pan-patch': ['pan', 'wave_goodbye_01', .05, .65],
};
const models = new Map();
const loader = new GLTFLoader();
let renderer;

function getRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(256, 256, false);
  renderer.setClearColor(0, 0);
  return renderer;
}

function load(id) {
  if (!models.has(id)) {
    models.set(id, (async () => {
      const url = new URL('assets/game/bear-revenge/rigs/' + id + '.glb.gz', import.meta.url);
      const response = await fetch(url);
      if (!response.ok || !response.body) throw new Error('Model unavailable');
      const binary = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const { scene, animations } = await loader.parseAsync(binary, '');
      return { scene, animations };
    })().catch(() => null));
  }
  return models.get(id);
}

export function preload(clip) {
  if (clips[clip]) return load(clips[clip][0]);
}

export async function play(clip, actor, movement, duration, onStart) {
  const spec = clips[clip];
  if (!spec) return false;
  const [id, name, start, end, settle] = spec;
  const model = await Promise.race([load(id), new Promise(resolve => setTimeout(() => resolve(null), 550))]);
  if (!model || !actor.isConnected) return false;
  const primary = model.animations.find(item => item.name === name);
  const landing = model.animations.find(item => item.name === settle);
  if (!primary || (settle && !landing)) return false;

  const render = getRenderer();
  if (render.getContext().isContextLost()) return false;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffefd8, 0xb4a69c, 2.3));
  const lamp = new THREE.DirectionalLight(0xfff1dc, 2.2);
  lamp.position.set(3, 5, 4);
  scene.add(lamp, model.scene);
  const mixer = new THREE.AnimationMixer(model.scene);
  const action = mixer.clipAction(primary);
  const finalAction = landing ? mixer.clipAction(landing) : null;
  action.play();
  action.paused = true;
  action.time = primary.duration * start;
  mixer.update(0);
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.scene, true);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z);
  if (!(span > 0)) {
    mixer.stopAllAction();
    return false;
  }
  center.y += span * .08;
  const half = span * (clip === 'stomp' ? .83 : .72);
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, .001, span * 20);
  const cameraOffset = new THREE.Vector3(id === 'bro' ? -2.8 : 2.5, 1.75, 5).multiplyScalar(span);
  let hip;
  model.scene.traverse(node => {
    if (!hip && node.isBone && /hip|pelvis/i.test(node.name)) hip = node;
  });
  const origin = hip?.getWorldPosition(new THREE.Vector3());
  const travel = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const canvas = render.domElement;
  canvas.style.cssText = 'width:100%;height:100%;display:block;';
  actor.append(canvas);
  onStart();
  let settled = false;
  let motion;
  try {
    motion = actor.animate(movement, { duration, easing: 'ease-in-out' });
    await new Promise((resolve, reject) => {
      const began = performance.now();
      function draw(now) {
        try {
          if (!actor.isConnected) return resolve();
          const t = Math.min(1, (now - began) / duration);
          if (finalAction && t >= .59) {
            if (!settled) {
              action.stop();
              finalAction.play();
              finalAction.paused = true;
              settled = true;
            }
            finalAction.time = Math.min(landing.duration, (t - .59) * .6);
          } else {
            const progress = finalAction ? t / .59 : t;
            action.time = primary.duration * (start + (end - start) * progress);
          }
          mixer.update(0);
          scene.updateMatrixWorld(true);
          if (origin) {
            hip.getWorldPosition(travel).sub(origin);
            travel.y = 0;
          }
          focus.copy(center).add(travel);
          camera.position.copy(focus).add(cameraOffset);
          camera.lookAt(focus);
          render.render(scene, camera);
          if (t < 1) requestAnimationFrame(draw);
          else resolve();
        } catch (error) {
          reject(error);
        }
      }
      requestAnimationFrame(draw);
    });
    return true;
  } finally {
    motion?.cancel();
    mixer.stopAllAction();
    canvas.remove();
    scene.remove(model.scene);
  }
}
