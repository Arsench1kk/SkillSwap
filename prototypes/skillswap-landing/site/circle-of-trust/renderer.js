/* Circle of Trust uses the standalone landing's Three.js and original Satin Pearl GLB. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const modelUrl = new URL('../models/skillcoin.glb', import.meta.url);

function makeSurface(world, reflection) {
  const uniforms = {
    ground: { value: new THREE.Color(world.baseColor) },
    accent: { value: new THREE.Color(world.accentColor) },
    lightPool: { value: 1 },
    coinLeft: { value: new THREE.Vector3() },
    coinRight: { value: new THREE.Vector3() },
    scales: { value: new THREE.Vector2(1, 1) },
    waves: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
    progress: { value: 0 },
    eye: { value: new THREE.Vector3() },
    mirror: { value: reflection.texture },
    mirrorProjection: { value: new THREE.Matrix4() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 worldPoint;
      varying vec4 clipPoint;
      void main() {
        worldPoint = (modelMatrix * vec4(position, 1.0)).xyz;
        clipPoint = projectionMatrix * viewMatrix * vec4(worldPoint, 1.0);
        gl_Position = clipPoint;
      }
    `,
    fragmentShader: `
      varying vec3 worldPoint;
      varying vec4 clipPoint;
      uniform vec3 ground, accent, coinLeft, coinRight;
      uniform vec2 scales;
      uniform vec4 waves[3];
      uniform vec3 eye;
      uniform float progress, lightPool;
      uniform sampler2D mirror;
      uniform mat4 mirrorProjection;

      float contact(vec2 p, vec3 coin, float scale) {
        float gap = max(0.0, coin.y - worldPoint.y - 1.45 * scale);
        vec2 delta = p - coin.xz + vec2(-0.22, 0.18) * (gap + 0.1);
        vec2 rad = vec2(1.28 * scale + gap * .29, .39 * scale + gap * .18);
        vec2 q = delta / max(rad, vec2(.025));
        return exp(-dot(q, q) * 1.28) / (1.0 + gap * 1.6);
      }

      // Height and its radial derivative come from the same damped wave packet.
      // A crest brightens the surface while its slope bends the mirror lookup.
      vec3 waterField(vec2 p) {
        float t = 9.0 * progress;
        float swell = dot(p, vec2(.76, 2.55)) + t + .66 * sin(p.x * 1.13 - t * .42);
        float crossSwell = dot(p, vec2(1.64, -1.53)) - t * .68;
        vec2 slope = .041 * cos(swell) * vec2(.76 + .746 * cos(p.x * 1.13 - t * .42), 2.55)
                   + .028 * cos(crossSwell) * vec2(1.64, -1.53);
        float height = .042 * sin(swell) + .025 * sin(crossSwell);

        for (int i = 0; i < 3; i++) {
          vec4 wave = waves[i];
          vec2 delta = p - wave.xy;
          float distanceToImpact = length(delta);
          float radius = wave.z;
          float width = .36 + radius * .18;
          float band = distanceToImpact - radius;
          float profile = band / width;
          float envelope = exp(-profile * profile) * wave.w;
          float phase = band * (i == 2 ? 10.8 : 8.0);
          float ridge = cos(phase);
          height += envelope * ridge;
          float derivative = envelope * (-sin(phase) * (i == 2 ? 10.8 : 8.0)
                            - 2.0 * ridge * band / (width * width));
          slope += derivative * delta / max(distanceToImpact, .13) * .53;
        }
        return vec3(slope, height);
      }

      vec2 reflectionUV(vec3 point) {
        vec4 projection = mirrorProjection * vec4(point, 1.0);
        return projection.xy / projection.w * .5 + .5;
      }

      void main() {
        vec2 p = worldPoint.xz;
        vec2 screen = clipPoint.xy / clipPoint.w;
        float edge = (1.0 - smoothstep(.78, 1.0, abs(screen.x)))
                   * (1.0 - smoothstep(.80, 1.0, abs(screen.y)));

        vec2 drift = vec2(.48 * sin(p.y * .54 + .6), .32 * sin(p.x * .64));
        vec2 basin = (p + drift + vec2(0.0, -.38)) / vec2(7.85, 5.65);
        vec2 shallows = (p + drift * .62 + vec2(.05, -.34)) / vec2(9.6, 7.65);
        float depths = exp(-dot(basin, basin) * 1.38);
        float reach = 1.0 - smoothstep(.34, 1.17, length(shallows));

        vec3 water = waterField(p);
        vec3 normal = normalize(vec3(-water.x, 1.0, -water.y));
        vec3 view = normalize(eye - worldPoint);
        float grazing = pow(1.0 - clamp(dot(normal, view), 0.0, 1.0), 2.5);
        float shade = max(contact(p, coinLeft, scales.x), contact(p, coinRight, scales.y));
        float causticA = sin(p.x * 1.53 + p.y * 2.38 + water.x * 1.45 + sin(p.y * .83));
        float causticB = sin(p.x * 2.09 - p.y * 1.16 + water.y * 1.9);
        float silver = pow(clamp(.53 + .29 * causticA + .18 * causticB, 0.0, 1.0), 6.0);
        vec3 color = mix(ground, accent, (.20 + depths * .65) * lightPool);
        color = mix(color, accent * .48, shade * .18);
        float waterAlpha = (.15 + depths * .39 + shade * .04) * reach;

        // Reflect the live meshes independently. Sample a narrow lobe in the
        // clear center, widening only as the reflection recedes from the coins.
        float nearCoin = min(length((p - coinLeft.xz) * vec2(.72, .85)),
                             length((p - coinRight.xz) * vec2(.72, .85)));
        float distanceFade = exp(-max(0.0, nearCoin - .45) * .165);
        vec2 bend = water.xy / (1.0 + .62 * length(water.xy));
        vec2 uv = reflectionUV(worldPoint + vec3(bend.x, 0.0, bend.y) * .49);
        float blur = mix(.0011, .0038, smoothstep(.45, 5.0, nearCoin));
        vec2 kernel = vec2(blur, blur * .68);
        vec4 echo = texture2D(mirror, uv) * .64
                  + texture2D(mirror, uv - kernel) * .18
                  + texture2D(mirror, uv + kernel) * .18;
        float mirrorEdge = min(min(uv.x, uv.y), 1.0 - max(uv.x, uv.y));
        float reflectionAlpha = echo.a * smoothstep(.005, .10, mirrorEdge) * distanceFade
                              * reach * (.51 + grazing * .22);
        vec3 reflectionColor = echo.rgb / max(echo.a, .001);
        reflectionColor = mix(reflectionColor * vec3(.69, .81, .91), ground * .70, .17);

        // Signed troughs and a lit ridge sit over the reflection as well as the
        // basin. The normal above distorts both on the same wave, as in the pond.
        float crest = max(water.z - .046, 0.0);
        float trough = max(-water.z - .052, 0.0);
        float litSlope = max(dot(normal, normalize(vec3(-.65, .82, .38))) - .73, 0.0);
        float surfaceLight = silver * .095 + crest * (.48 + litSlope * 1.45);
        float surfaceShade = trough * .42 + max(-water.z, 0.0) * .11;
        float alpha = reflectionAlpha + waterAlpha * (1.0 - reflectionAlpha);
        color = (reflectionColor * reflectionAlpha + color * waterAlpha * (1.0 - reflectionAlpha))
              / max(alpha, .001);
        color = mix(color, vec3(.82, .93, 1.0), min(surfaceLight, .36));
        color = mix(color, accent * .41, min(surfaceShade, .28));
        alpha += (crest * .10 + trough * .05) * reach;
        gl_FragColor = vec4(color, clamp(alpha * edge, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(55, 42), material);
  floor.name = 'Circle of Trust water';
  floor.position.y = world.floorY ?? -2;
  floor.rotation.x = -Math.PI / 2;
  return floor;
}

export async function createCoinRenderer(canvas, art, world) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = world.exposure ?? 1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  const mirrorCamera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  const reflection = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, .078);
  scene.environment = environment.texture;
  scene.environmentIntensity = world.environmentIntensity ?? 1.08;
  room.dispose();
  pmrem.dispose();

  const key = new THREE.DirectionalLight(world.keyColor ?? 0xfff1df, 2);
  key.position.set(-5.5, 7.5, 9.5);
  const fill = new THREE.DirectionalLight(world.fillColor ?? 0xc7e4ff, 1);
  fill.position.set(7.3, 2.7, 2.6);
  const outline = new THREE.DirectionalLight(0xe9f4ff, 1.12);
  outline.position.set(2.5, 5, -6);
  scene.add(key, fill, outline);
  scene.add(new THREE.HemisphereLight(0xf1f8fc, 0x7f9aba, .60));

  let prototype;
  try {
    ({ scene: prototype } = await new GLTFLoader().loadAsync(modelUrl.href));
  } catch (error) {
    reflection.dispose();
    environment.dispose();
    renderer.dispose();
    throw error;
  }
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
    material.envMapIntensity = scene.environmentIntensity * .66;
    material.roughness = Math.max(material.roughness, .43);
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
  const floor = makeSurface(world, reflection);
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
    const mirrorScale = Math.min(1, 960 / width, 600 / height);
    reflection.setSize(Math.max(1, Math.round(width * mirrorScale)), Math.max(1, Math.round(height * mirrorScale)));
  }

  function render(pose) {
    coins.forEach((coin, i) => {
      const transform = pose.coins[i];
      coin.position.fromArray(transform.position);
      coin.rotation.set(...transform.rotation);
      coin.scale.setScalar(transform.scale ?? 1);
    });
    camera.aspect = canvasWidth / canvasHeight;
    const lens = pose.camera.fov ?? 34;
    const portraitFit = Math.max(1, (pose.camera.minAspect ?? 1) / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(lens) / 2) * portraitFit),
    );
    camera.position.fromArray(pose.camera.position);
    camera.lookAt(...pose.camera.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    key.intensity = 2 * (pose.key ?? 1);
    fill.intensity = .85 * (pose.fill ?? 1);
    uniforms.lightPool.value = .65 + key.intensity * .12;
    uniforms.coinLeft.value.copy(coins[0].getWorldPosition(left));
    uniforms.coinRight.value.copy(coins[1].getWorldPosition(right));
    uniforms.scales.value.set(coins[0].scale.x, coins[1].scale.x);
    uniforms.progress.value = pose.water.progress;
    uniforms.eye.value.copy(camera.position);
    pose.water.waves.forEach(([x, z, radius, strength], index) => {
      uniforms.waves.value[index].set(x, z, radius, strength);
    });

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
    renderer.render(scene, camera);
  }

  resize();
  return {
    resize,
    render,
    info: () => ({ triangles: renderer.info.render.triangles, objects: coins.length, diameter: bounds.getSize(new THREE.Vector3()).x,
      reflection: true, width: canvasWidth, height: canvasHeight }),
  };
}
