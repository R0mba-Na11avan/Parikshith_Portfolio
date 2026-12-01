// Interactive GLB viewer. three.js loads only when a viewer scrolls into view.
// Without a model file (dev only), it shows a procedural placeholder board so the viewer can be
// developed before real exports exist.
import type * as THREE_NS from "three";

type Three = typeof THREE_NS;

async function loadThree() {
  const [THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }, { MeshoptDecoder }] = await Promise.all([
    import("three"),
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/controls/OrbitControls.js"),
    import("three/examples/jsm/environments/RoomEnvironment.js"),
    import("three/examples/jsm/libs/meshopt_decoder.module.js"),
  ]);
  return { THREE, GLTFLoader, OrbitControls, RoomEnvironment, MeshoptDecoder };
}

// A stand-in board in KiCad-ish proportions (mm): black soldermask, copper pads, an RF-shielded
// module, a few ICs and headers. Only used in dev when the real GLB slot is empty.
function placeholderBoard(THREE: Three) {
  const g = new THREE.Group();
  const mask = new THREE.MeshStandardMaterial({ color: 0x0b0c0b, roughness: 0.45, metalness: 0.1 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc87533, roughness: 0.35, metalness: 1 });
  const ic = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 });
  const shield = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 1 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a640, roughness: 0.25, metalness: 1 });
  const box = (w: number, h: number, d: number, m: THREE_NS.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  box(54, 1.6, 44, mask, 0, 0, 0);
  box(18, 3.1, 25.5, shield, 12, 2.35, -4); // ESP32 module
  box(4, 1, 4, ic, -8, 1.3, -8); // transceiver
  box(3, 1.2, 3, ic, -14, 1.4, 6); // buck
  box(3, 1, 1.6, ic, -6, 1.3, 10); // LDO
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 2; j++) {
      box(0.64, 6, 0.64, gold, -20 + i * 2.54, 3.8, 18 - j * 2.54);
      box(2, 0.1, 2, copper, -20 + i * 2.54, 0.85, 18 - j * 2.54);
    }
  }
  box(8, 5, 10, ic, -22, 3.3, -12); // XT30
  box(9, 3.2, 7.5, shield, 23, 2.4, 16); // USB-C
  return g;
}

export async function mountViewer(el: HTMLElement) {
  const { THREE, GLTFLoader, OrbitControls, RoomEnvironment, MeshoptDecoder } = await loadThree();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const accent = getComputedStyle(el).getPropertyValue("--accent").trim() || "#d9824b";

  const canvas = el.querySelector("canvas")!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(1, 2, 1.2);
  const rim = new THREE.DirectionalLight(new THREE.Color(accent), 1.1);
  rim.position.set(-1.5, 0.6, -1.4);
  scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0x101010, 0.4));

  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 5000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enableZoom = false; // never capture the page's scroll wheel
  controls.enablePan = false;
  controls.autoRotate = !reduced;
  controls.autoRotateSpeed = 0.8;
  controls.addEventListener("start", () => (controls.autoRotate = false));

  let object: THREE_NS.Object3D;
  const src = el.dataset.model;
  if (src) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    try {
      object = (await loader.loadAsync(src)).scene;
    } catch (e) {
      console.warn("Model failed to load", src, e);
      el.classList.add("failed");
      return;
    }
  } else {
    object = placeholderBoard(THREE);
  }

  // Lay boards flat: whichever axis is thinnest becomes vertical.
  let bb = new THREE.Box3().setFromObject(object);
  const size = bb.getSize(new THREE.Vector3());
  if (size.z < size.y && size.z < size.x) object.rotation.x = -Math.PI / 2;
  else if (size.x < size.y && size.x < size.z) object.rotation.z = Math.PI / 2;
  bb = new THREE.Box3().setFromObject(object);
  const center = bb.getCenter(new THREE.Vector3());
  object.position.sub(center);
  scene.add(object);

  const radius = bb.getBoundingSphere(new THREE.Sphere()).radius;
  const fit = () => {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const fov = (camera.fov * Math.PI) / 180;
    const dist = (radius / Math.sin(fov / 2)) * (camera.aspect < 1 ? 0.95 / camera.aspect : 0.78);
    camera.position.set(dist * 0.55, dist * 0.62, dist * 0.58);
    camera.near = dist / 100;
    camera.far = dist * 10;
    camera.updateProjectionMatrix();
    controls.update();
  };
  fit();
  new ResizeObserver(fit).observe(el);

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(el);
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    controls.update();
    renderer.render(scene, camera);
  });
  el.classList.add("ready");
}

// While a world reveal is playing (e.g. the hardware laser cut), loading three.js, decoding the
// model and compiling shaders would steal frames from it. Wait until the page's data-revealing
// flag clears (watched directly, so no event can be missed), and never longer than 2.5 s.
function afterReveal(run: () => void) {
  const root = document.documentElement;
  if (!root.hasAttribute("data-revealing")) return run();
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    mo.disconnect();
    run();
  };
  const mo = new MutationObserver(() => {
    if (!root.hasAttribute("data-revealing")) go();
  });
  mo.observe(root, { attributes: true, attributeFilter: ["data-revealing"] });
  setTimeout(go, 2500);
}

export function mountViewers() {
  afterReveal(startViewers);
}

function startViewers() {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        mountViewer(e.target as HTMLElement);
      }
    },
    { rootMargin: "200px" },
  );
  for (const el of document.querySelectorAll<HTMLElement>("[data-viewer]")) io.observe(el);
}
