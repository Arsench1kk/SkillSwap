import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const canvas = document.querySelector("canvas");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
if (!motion.matches) void install();

async function install() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-2.2, 2.2, 2.2, -2.2, 0.1, 30);
    camera.position.set(0, 1.1, 7.4);
    camera.lookAt(0, 0, 0);
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const light = pmrem.fromScene(room, 0.06);
    scene.environment = light.texture;
    room.dispose();
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(-3, 4, 5);
    scene.add(key);
    const { scene: model } = await new GLTFLoader().loadAsync(
      "/landing/models/skillcoin.glb",
    );
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const scale = 3.25 / Math.max(size.x, size.y, size.z);
    const pivot = new THREE.Group();
    pivot.add(model);
    model.position.copy(center).multiplyScalar(-1);
    pivot.scale.setScalar(scale);
    scene.add(pivot);
    const flat = size.y < size.z;
    const baseX = flat ? Math.PI / 2 : 0.04;
    const baseY = -0.19;
    const draw = (x = 0, y = 0) => {
      pivot.rotation.set(baseX + y, baseY + x, -0.09);
      renderer.render(scene, camera);
    };
    const resize = () => {
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      const ratio = width / height;
      camera.left = -2.2 * ratio;
      camera.right = 2.2 * ratio;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    canvas.dataset.ready = "";
    window.parent.postMessage(
      { type: "skillswap-wallet-coin-ready" },
      location.origin,
    );
    let frame;
    canvas.addEventListener("pointermove", (event) => {
      if (motion.matches) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        draw(
          0.55 * (event.clientX / canvas.clientWidth - 0.5),
          0.32 * (event.clientY / canvas.clientHeight - 0.5),
        ),
      );
    });
    const clearTilt = () => {
      cancelAnimationFrame(frame);
      draw();
    };
    canvas.addEventListener("pointerleave", clearTilt);
    canvas.addEventListener("pointercancel", clearTilt);
    canvas.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") clearTilt();
    });
    canvas.addEventListener("webglcontextlost", () => {
      canvas.removeAttribute("data-ready");
      window.parent.postMessage(
        { type: "skillswap-wallet-coin-fallback" },
        location.origin,
      );
    });
    window.addEventListener(
      "pagehide",
      () => {
        observer.disconnect();
        light.dispose();
        renderer.dispose();
      },
      { once: true },
    );
  } catch {
    renderer?.dispose();
  }
}
