/* Original scene integration. Three.js (MIT) is vendored and version-pinned. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('#exchange-scene');
const art = document.querySelector('.exchange-artwork');
const control = document.querySelector('#motion-toggle');
const controlsList = [...document.querySelectorAll('#motion-toggle, #scene-motion-toggle')];
const chapter = document.querySelector('.exchange-scroll');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const animationCopy = window.SkillSwapLandingContent || { play: 'Play animation', pause: 'Pause animation' };
const sourceNames = [
  'profile_arsen', 'profile_aida', 'laptop', 'message_tile', 'code_tile',
  'design_folder', 'figma_tile', 'image_tile', 'typography_tile', 'palette_tile',
  'exchange_arrows',
];
const state = window.skillSwap3D = {
  ready: false, time: 0, paused: reduced.matches, roots: [], droplets: 0,
  progress: 0, targetProgress: 0, poses: {}, chapter,
  renderer: null, scene: null, camera: null, model: null, triangles: 0,
};
const water = window.skillSwapWater;
let renderer, scene, camera, pivot, model, environment, arrowPivot;
let initializing = false;
let visible = false, lost = false;
let motionAllowed = !reduced.matches, scrollFrame = 0, modelSize;
const clusters = [];
let width = 1, height = 1;
const wetUniform = { value: 0 };

function controls() {
  for (const button of controlsList) {
    button.hidden = button !== control && !state.ready;
    button.setAttribute('aria-pressed', String(state.paused));
    button.setAttribute('aria-label', state.paused ? animationCopy.play : animationCopy.pause);
    button.firstElementChild.textContent = state.paused ? '▷' : 'Ⅱ';
  }
  water?.setPaused?.(state.paused);
  window.skillSwapKoi?.setPaused?.(state.paused);
}
function scrollProgress() {
  const bounds = chapter.getBoundingClientRect();
  const travel = Math.max(1, bounds.height - innerHeight);
  state.targetProgress = motionAllowed && chapter.classList.contains('chapter-ready')
    ? THREE.MathUtils.clamp(-bounds.top / travel, 0, 1) : 0;
}
function applyPose(progress) {
  if (progress !== state.progress) renderer.shadowMap.needsUpdate = true;
  state.progress = progress;
  state.time = progress * 6;
  const arc = Math.sin(progress * Math.PI);
  if (arrowPivot) {
    arrowPivot.rotation.z = Math.PI * progress;
    state.arrowPose = { position: arrowPivot.position.toArray(), rotationZ: arrowPivot.rotation.z };
  }
  for (let i = 0; i < clusters.length; i++) {
    const item = clusters[i], other = clusters[1 - i];
    item.group.position.lerpVectors(item.position, other.position, progress);
    item.group.position.z += arc * (i === 0 ? 1.65 : -1.65);
    item.group.position.y += arc * (i === 0 ? .25 : -.25);
    item.group.rotation.y = (i === 0 ? 1 : -1) * Math.PI * 2 * progress;
    state.poses[item.group.name] = {
      position: item.group.position.toArray(), rotationY: item.group.rotation.y,
    };
  }
}
function queueScroll() {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    scrollProgress();
    if (state.ready && !state.paused && visible && !document.hidden && state.progress !== state.targetProgress) {
      applyPose(state.targetProgress);
      render();
    }
  });
}
function setPaused(value) {
  state.paused = Boolean(value);
  if (!state.paused && reduced.matches) motionAllowed = true;
  chapter.classList.toggle('chapter-ready', state.ready && motionAllowed);
  controls();
  scrollProgress();
  if (state.ready) {
    if (!state.paused) applyPose(state.targetProgress);
    render();
  }
}
state.setPaused = setPaused;
state.capturePoster = () => {
  if (!state.ready || lost) return null;
  render();
  return canvas.toDataURL('image/png');
};

function fallback(reason) {
  art.classList.remove('scene-ready');
  art.dataset.state = reason;
  chapter.classList.remove('chapter-ready');
  state.ready = false;
  state.error = reason;
  canvas.dataset.rendered = 'false';
  controls();
}

function makeWetMaterial(material) {
  if (!material || !material.isMeshStandardMaterial) return;
  // Keep printing/people matte. Small bevels cannot resolve a mirror-sharp coat
  // at landing-page scale; a broader lobe retains depth without speckled rims.
  if (/lettering|skin|hair|eyes|smile|hoodie/i.test(material.name)) {
    material.roughness = Math.max(material.roughness, .65);
    material.metalness = 0;
    if (material.isMeshPhysicalMaterial) material.clearcoat = 0;
    if (/lettering/i.test(material.name)) material.envMapIntensity = .2;
    return;
  }
  material.roughness = Math.max(.48, Math.min(material.roughness, .65));
  if (material.isMeshPhysicalMaterial) {
    material.clearcoat = .42;
    material.clearcoatRoughness = .30;
  }
  const luminance = material.color.r * .2126 + material.color.g * .7152 + material.color.b * .0722;
  if (luminance < .13) return;
  const originalCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, activeRenderer) => {
    originalCompile.call(material, shader, activeRenderer);
    shader.uniforms.exchangeTime = wetUniform;
    shader.vertexShader = 'varying vec3 exchangePosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nexchangePosition = (modelMatrix * vec4(position, 1.0)).xyz;',
    );
    shader.fragmentShader = 'uniform float exchangeTime;\nvarying vec3 exchangePosition;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float waterA = sin(exchangePosition.x * 4.2 + exchangePosition.y * 3.1 + exchangeTime * .32);
      float waterB = sin(exchangePosition.y * 5.6 - exchangePosition.x * 2.3 - exchangeTime * .24);
      float wetShine = pow(clamp(.5 + .25 * waterA + .25 * waterB, 0., 1.), 18.);
      totalEmissiveRadiance += vec3(.035, .05, .065) * wetShine;`,
    );
  };
  material.customProgramCacheKey = () => 'skillswap-wet-v1';
  material.needsUpdate = true;
}

function addDroplets(root, seed) {
  if (root.name === 'exchange_arrows') return;
  const surfaceMeshes = [];
  root.traverse(object => { if (object.isMesh) surfaceMeshes.push(object); });
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.x < .1 || size.y < .1) return;
  const count = root.name.startsWith('profile_') ? 8 : root.name === 'laptop' ? 6 : 4;
  const beadMaterial = new THREE.MeshPhysicalMaterial({
    name: 'water_beads', color: 0xd9f3ff, transparent: true, opacity: .48,
    roughness: .025, metalness: .04, clearcoat: 1, clearcoatRoughness: .025,
    ior: 1.333, transmission: 0, depthWrite: false, envMapIntensity: 2.1,
    specularIntensity: 1,
  });
  const geometry = new THREE.SphereGeometry(1, 14, 10);
  const droplets = new THREE.InstancedMesh(geometry, beadMaterial, count);
  droplets.name = root.name + '_water_beads';
  droplets.renderOrder = 3;
  droplets.userData.water = true;
  const ray = new THREE.Raycaster();
  const dummy = new THREE.Object3D();
  const front = new THREE.Vector3(0, 0, 1);
  const inverseRotation = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  let added = 0;
  for (let i = 0; i < count; i++) {
    // Edge-biased placement keeps the dense reference labels and faces unobscured.
    const edge = i % 2 === 0 ? .09 + (i % 3) * .025 : .88 - (i % 3) * .03;
    const fx = i === count - 1 ? .51 : edge;
    const fy = .12 + (((i * .173 + seed * .071) % .76));
    ray.set(new THREE.Vector3(box.min.x + size.x * fx, box.min.y + size.y * fy, box.max.z + 3), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObjects(surfaceMeshes, false)[0];
    if (!hit || !hit.face) continue;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (normal.z < .25) continue;
    const radius = Math.min(size.x, size.y) * (.018 + (i % 3) * .005);
    dummy.position.copy(root.worldToLocal(hit.point.clone().addScaledVector(normal, radius * .08)));
    dummy.quaternion.setFromUnitVectors(front, normal.applyQuaternion(inverseRotation));
    dummy.scale.set(radius, radius * (1.08 + (i % 2) * .35), radius * .48);
    dummy.updateMatrix();
    droplets.setMatrixAt(added++, dummy.matrix);
  }
  droplets.count = added;
  droplets.instanceMatrix.needsUpdate = true;
  if (added) root.add(droplets);
  else { geometry.dispose(); beadMaterial.dispose(); }
  state.droplets += added;
}

function fit() {
  if (!renderer || !camera) return;
  const bounds = art.getBoundingClientRect();
  width = Math.max(1, bounds.width);
  height = Math.max(1, bounds.height);
  const mobile = innerWidth < 720;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.35 : 1.6));
  renderer.setSize(width, height, false);
  renderer.shadowMap.needsUpdate = true;
  if (model) {
    const size = modelSize;
    const aspect = width / height;
    const halfH = Math.max(size.y / 2, size.x / (2 * aspect)) * 1.14;
    camera.left = -halfH * aspect;
    camera.right = halfH * aspect;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  scrollProgress();
  if (state.ready && !state.paused) applyPose(state.targetProgress);
  render();
}

function render() {
  if (!renderer || !scene || !camera || lost) return;
  wetUniform.value = state.time;
  renderer.render(scene, camera);
  if (state.ready) canvas.dataset.rendered = 'true';
  state.triangles = renderer.info.render.triangles;
}

async function init() {
  try {
    control.hidden = false;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-7, 7, 5, -5, .1, 100);
    camera.position.set(0, 0, 30);
    camera.lookAt(0, 0, 0);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    environment = pmrem.fromScene(room, .04);
    scene.environment = environment.texture;
    scene.environmentIntensity = .40;
    room.dispose();
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xf6fbff, 1.8);
    key.position.set(-3, 7, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: .1, far: 40 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -.0007;
    key.shadow.normalBias = .04;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xd4e8ff, .45);
    fill.position.set(6, -1, 7);
    scene.add(fill);
    scene.add(new THREE.HemisphereLight(0xe8f3ff, 0x8894a0, .55));
    pivot = new THREE.Group();
    pivot.rotation.set(-.018, .035, 0);
    scene.add(pivot);
    state.renderer = renderer; state.scene = scene; state.camera = camera;
    fit();
    const gltf = await new GLTFLoader().loadAsync('./models/exchange.glb');
    model = gltf.scene;
    state.model = model;
    const materialSet = new Set();
    const silhouetteNames = new Set([
      'profile_arsen_porcelain_face', 'profile_aida_porcelain_face',
      'laptop_back_shell', 'laptop_keyboard_base', 'folder_back', 'folder_front',
      'code_tile_face', 'figma_shell', 'image_tile_glass', 'message_porcelain',
      'palette_porcelain', 'typography_porcelain',
      'arrow_blue_head', 'arrow_blue_shaft', 'arrow_yellow_head', 'arrow_yellow_shaft',
    ]);
    let shadowCasters = 0;
    model.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = silhouetteNames.has(object.name);
      // Only the rear contact plane receives. Text/lines/faces never self-shadow.
      object.receiveShadow = false;
      if (object.castShadow) shadowCasters++;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materialSet.add(material);
    });
    state.shadowCasters = shadowCasters;
    materialSet.forEach(makeWetMaterial);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    modelSize = box.getSize(new THREE.Vector3());
    pivot.add(model);
    model.updateWorldMatrix(true, true);
    const roots = sourceNames.map(name => model.getObjectByName(name)).filter(Boolean);
    state.roots = roots;
    roots.forEach((root, i) => addDroplets(root, i));
    const clusterNames = [
      ['profile_arsen', 'laptop', 'message_tile', 'code_tile'],
      ['profile_aida', 'design_folder', 'figma_tile', 'image_tile', 'typography_tile', 'palette_tile'],
    ];
    clusterNames.forEach((names, i) => {
      const members = names.map(name => model.getObjectByName(name));
      const bounds = new THREE.Box3();
      members.forEach(root => bounds.union(new THREE.Box3().setFromObject(root)));
      const group = new THREE.Group();
      group.name = i === 0 ? 'arsen_cluster' : 'aida_cluster';
      model.add(group);
      group.position.copy(model.worldToLocal(bounds.getCenter(new THREE.Vector3())));
      group.updateWorldMatrix(true, false);
      members.forEach(root => group.attach(root));
      clusters.push({ group, position: group.position.clone() });
    });
    state.clusters = clusters.map(item => item.group);
    // One stable center gives the two existing arrows a circular half-turn swap.
    // Attaching preserves their exact initial geometry and depth.
    const arrows = model.getObjectByName('exchange_arrows');
    const arrowCenter = new THREE.Box3().setFromObject(arrows).getCenter(new THREE.Vector3());
    arrowPivot = new THREE.Group();
    arrowPivot.name = 'arrow_orbit';
    model.add(arrowPivot);
    arrowPivot.position.copy(model.worldToLocal(arrowCenter));
    arrowPivot.updateWorldMatrix(true, false);
    arrowPivot.attach(arrows);
    state.arrowPivot = arrowPivot;
    applyPose(0);
    const depth = new THREE.Box3().setFromObject(model).min.z;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(22, 17), new THREE.ShadowMaterial({ color: 0x31485d, opacity: .08, depthWrite: false }));
    // Keep the receiver behind the complete depth-separated turning paths.
    shadow.position.z = depth - 5;
    shadow.receiveShadow = true;
    shadow.name = 'soft_contact_shadow';
    pivot.add(shadow);
    state.ready = true;
    state.error = null;
    art.dataset.state = 'ready';
    art.classList.add('scene-ready');
    chapter.classList.toggle('chapter-ready', motionAllowed);
    control.hidden = false;
    controls();
    fit();
  } catch (error) {
    fallback('unavailable');
    state.error = String(error);
  }
}

controlsList.forEach(button => button.addEventListener('click', () => setPaused(!state.paused)));
reduced.addEventListener('change', () => {
  motionAllowed = !reduced.matches;
  setPaused(reduced.matches);
  if (reduced.matches && state.ready) { applyPose(0); render(); }
});
addEventListener('scroll', queueScroll, { passive: true });
addEventListener('resize', queueScroll);
document.addEventListener('visibilitychange', queueScroll);
new IntersectionObserver(entries => {
  visible = entries[0].isIntersecting;
  state.visible = visible;
  if (visible) queueScroll();
}).observe(art);
new ResizeObserver(fit).observe(art);
canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; fallback('context-lost'); });
canvas.addEventListener('webglcontextrestored', () => location.reload());

// Word reveals reuse existing approved copy and remain final without JS/reduced motion.
const statement = document.querySelector('[data-words]');
if (statement && !reduced.matches) {
  const words = statement.textContent.trim().split(/\s+/);
  statement.replaceChildren(...words.flatMap((word, i) => {
    const span = document.createElement('span'); span.textContent = word;
    return i ? [document.createTextNode(' '), span] : [span];
  }));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) { entry.target.style.color = 'var(--ink)'; observer.unobserve(entry.target); }
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: .5 });
  statement.querySelectorAll('span').forEach(span => observer.observe(span));
}
controls();
// Load the three-dimensional chapter when it approaches, keeping the hero light.
const preload = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting) && !initializing) {
    initializing = true;
    state.loading = true;
    preload.disconnect();
    init().finally(() => { state.loading = false; });
  }
}, { rootMargin: '0px 0px 48px' });
preload.observe(art);
