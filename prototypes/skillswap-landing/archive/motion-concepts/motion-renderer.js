/* Uses the isolated landing's pinned Three.js, environment and original Satin Pearl GLB. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const modelUrl = new URL('../../site/models/skillcoin.glb', import.meta.url);

function makeSurface(world, wet, reflection) {
  const uniforms = {
    ground: { value: new THREE.Color(world.baseColor ?? (wet ? 0x122735 : 0xe8e4dd)) },
    accent: { value: new THREE.Color(world.accentColor ?? (wet ? 0x7fa6b4 : 0xc6d2dd)) },
    wet: { value: Number(wet) },
    lightPool: { value: 1 },
    coinLeft: { value: new THREE.Vector3() },
    coinRight: { value: new THREE.Vector3() },
    scales: { value: new THREE.Vector2(1, 1) },
    ripple: { value: new THREE.Vector4() },
    mirror: { value: reflection?.texture ?? null },
    mirrorProjection: { value: new THREE.Matrix4() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 worldPoint;
      void main() {
        worldPoint = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 worldPoint;
      uniform vec3 ground, accent, coinLeft, coinRight;
      uniform vec2 scales;
      uniform vec4 ripple;
      uniform float wet, lightPool;
      uniform sampler2D mirror;
      uniform mat4 mirrorProjection;

      float contact(vec2 p, vec3 coin, float scale) {
        float gap = max(0.0, coin.y - worldPoint.y - 1.45 * scale);
        vec2 delta = p - coin.xz + vec2(-0.22, 0.18) * (gap + 0.1);
        vec2 rad = vec2(1.28 * scale + gap * .29, .39 * scale + gap * .18);
        vec2 q = delta / max(rad, vec2(.025));
        return exp(-dot(q, q) * 1.28) / (1.0 + gap * 1.6);
      }

      void main() {
        vec2 p = worldPoint.xz;
        vec2 pool = vec2(p.x / 8.5, (p.y + 1.1) / 5.0);
        vec2 sideWash = vec2(p.x / 10.5, p.y / 7.0);
        float field = exp(-dot(sideWash, sideWash) * 0.80);
        float glow = exp(-dot(pool, pool) * 1.75);
        float shade = max(contact(p, coinLeft, scales.x), contact(p, coinRight, scales.y));
        float distanceFromRipple = distance(p, ripple.xy);
        float band = distanceFromRipple - ripple.z;
        float pulse = ripple.w * exp(-band * band / .49);
        float ink = pulse * (.5 + .5 * cos(band * 11.0));
        vec3 color = mix(ground, accent, (.21 + .12 * wet) * glow * lightPool);
        float alpha = field * (.44 + wet * .11);
        if (wet > 0.5) {
          vec4 where = mirrorProjection * vec4(worldPoint, 1.0);
          vec2 uv = where.xy / where.w * 0.5 + 0.5;
          float wave = .7 * sin(p.x * 2.5 + p.y * 5.0) + .3 * sin(p.x * 4.1 - p.y * 4.0);
          vec2 drift = vec2(wave * .0019 + pulse * .007, wave * .0011);
          vec4 echo = (texture2D(mirror, uv + drift) * .50 +
                       texture2D(mirror, uv + drift - vec2(.0028, .0035)) * .25 +
                       texture2D(mirror, uv + drift + vec2(.0035, .0040)) * .25);
          float feather = min(min(uv.x, uv.y), 1.0 - max(uv.x, uv.y));
          float reflection = .24 * smoothstep(0.0, .10, feather) * echo.a * field;
          color = mix(color, echo.rgb, reflection);
          color += accent * ink * .20;
          alpha += reflection * .20 + ink * .12;
        }
        color = mix(color, wet > .5 ? vec3(.003, .010, .018) : vec3(.085, .104, .129), shade * .49);
        alpha = min(1.0, alpha + shade * .21);
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(55, 42), material);
  floor.name = wet ? 'Quiet water' : 'Pearl display surface';
  floor.position.y = world.floorY ?? -2;
  floor.rotation.x = -Math.PI / 2;
  return floor;
}

export async function createCoinRenderer(canvas, art, world) {
  const wet = world.atmosphere === 'water';
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = world.exposure ?? 1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  const mirrorCamera = wet ? new THREE.PerspectiveCamera(34, 1, .1, 100) : null;
  const reflection = wet ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null;
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, .055);
  scene.environment = environment.texture;
  scene.environmentIntensity = world.environmentIntensity ?? 1.08;
  room.dispose();
  pmrem.dispose();

  const key = new THREE.DirectionalLight(world.keyColor ?? 0xfff1df, 2);
  key.position.set(-5.5, 7.5, 9.5);
  const fill = new THREE.DirectionalLight(world.fillColor ?? 0xc7e4ff, 1);
  fill.position.set(7.3, 2.7, 2.6);
  const outline = new THREE.DirectionalLight(0xe9f4ff, wet ? 1.25 : .74);
  outline.position.set(2.5, 5, -6);
  scene.add(key, fill, outline);
  scene.add(new THREE.HemisphereLight(0xeaf5ff, 0x516a81, .55));

  let prototype;
  try {
    ({ scene: prototype } = await new GLTFLoader().loadAsync(modelUrl.href));
  } catch (error) {
    reflection?.dispose();
    environment.dispose();
    renderer.dispose();
    throw error;
  }
  if (wet) {
    // The broad studio strip still reads in the metal. Lower it only in the
    // enamel, where a nearly face-on glint would otherwise obscure the koi.
    const enamel = new Set();
    prototype.traverse(object => {
      if (!object.isMesh) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (/\/ (Blue|Warm)$/.test(material.name)) enamel.add(material);
      }
    });
    for (const material of enamel) {
      material.envMap = environment.texture;
      material.envMapIntensity = scene.environmentIntensity * .68;
      material.roughness = Math.max(material.roughness, .39);
    }
  }
  const bounds = new THREE.Box3().setFromObject(prototype);
  prototype.position.sub(bounds.getCenter(new THREE.Vector3()));
  const coins = ['Arsen', 'Aisha'].map(name => {
    const group = new THREE.Group();
    group.name = name + ' guarantee';
    group.add(prototype.clone(true));
    scene.add(group);
    return group;
  });
  const floor = makeSurface(world, wet, reflection);
  const { uniforms } = floor.material;
  scene.add(floor);
  const mirrorTarget = new THREE.Vector3();
  const left = new THREE.Vector3();
  const right = new THREE.Vector3();
  let canvasWidth = 0;
  let canvasHeight = 0;

  function resize() {
    const width = Math.max(1, Math.round(art.clientWidth));
    const height = Math.max(1, Math.round(art.clientHeight));
    if (width === canvasWidth && height === canvasHeight) return;
    canvasWidth = width;
    canvasHeight = height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
    renderer.setSize(width, height, false);
    reflection?.setSize(Math.min(880, Math.round(width * .82)), Math.min(560, Math.round(height * .82)));
  }

  function render(pose) {
    coins.forEach((coin, i) => {
      const transform = pose.coins[i];
      coin.position.fromArray(transform.position);
      coin.rotation.set(...transform.rotation);
      coin.scale.setScalar(transform.scale ?? 1);
    });
    camera.aspect = canvasWidth / canvasHeight;
    camera.fov = pose.camera.fov ?? 34;
    camera.position.fromArray(pose.camera.position);
    camera.lookAt(...pose.camera.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    key.intensity = 2 * (pose.key ?? 1);
    fill.intensity = .85 * (pose.fill ?? 1);
    uniforms.lightPool.value = .78 + key.intensity * .13;
    uniforms.coinLeft.value.copy(coins[0].getWorldPosition(left));
    uniforms.coinRight.value.copy(coins[1].getWorldPosition(right));
    uniforms.scales.value.set(coins[0].scale.x, coins[1].scale.x);
    const ripple = pose.ripple;
    uniforms.ripple.value.set(ripple?.x ?? 0, ripple?.z ?? -.2, ripple?.radius ?? 0, ripple?.strength ?? 0);

    if (reflection) {
      const level = floor.position.y;
      mirrorCamera.copy(camera, false);
      mirrorCamera.position.y = 2 * level - camera.position.y;
      mirrorCamera.up.set(0, -1, 0);
      mirrorTarget.fromArray(pose.camera.target);
      mirrorTarget.y = 2 * level - mirrorTarget.y;
      mirrorCamera.lookAt(mirrorTarget);
      mirrorCamera.updateMatrixWorld();
      uniforms.mirrorProjection.value.multiplyMatrices(mirrorCamera.projectionMatrix, mirrorCamera.matrixWorldInverse);
      floor.visible = false;
      renderer.setRenderTarget(reflection);
      renderer.clear();
      renderer.render(scene, mirrorCamera);
      renderer.setRenderTarget(null);
      floor.visible = true;
    }
    renderer.render(scene, camera);
  }

  resize();
  return {
    resize,
    render,
    info: () => ({ triangles: renderer.info.render.triangles, objects: coins.length, diameter: bounds.getSize(new THREE.Vector3()).x,
      reflection: wet, width: canvasWidth, height: canvasHeight }),
  };
}
