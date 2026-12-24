import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { GraphicsSettings, WeatherMode } from "./types";

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform int uWeather; // 0 = sunny (GTA 6 golden hour), 1 = rainy, 2 = snowy
  uniform vec3 uSunDir;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShade;
  uniform float uCloudDensity;
  uniform float uSunIntensity;
  uniform float uLightning;
  uniform float uHighQuality;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    // 4 octaves on medium/high, lighter on low
    int octaves = uHighQuality > 0.5 ? 5 : 3;
    for (int i = 0; i < 5; i++) {
      if (i >= octaves) break;
      val += amp * noise(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);
    float h = clamp(dir.y, -0.25, 1.0);
    float up = max(h, 0.0);

    // Multi-stop vertical sky gradient (rich Vice City golden-hour -> coral -> violet -> twilight teal)
    vec3 col;
    if (up < 0.28) {
      float t = smoothstep(0.0, 0.28, up);
      col = mix(uHorizonColor, uMidColor, pow(t, 0.82));
    } else {
      float t = smoothstep(0.28, 0.88, up);
      col = mix(uMidColor, uTopColor, pow(t, 0.9));
    }

    // Subtle dusty violet-magenta belt in Sunny mode for authentic GTA 6 sunset vibe
    if (uWeather == 0) {
      float belt = exp(-pow((up - 0.34) / 0.19, 2.0));
      col = mix(col, vec3(0.46, 0.26, 0.50), belt * 0.32);
    }

    // Below-horizon soft dark bounce matching atmospheric haze
    if (h < 0.0) {
      float below = smoothstep(0.0, -0.25, h);
      col = mix(uHorizonColor * 0.85, uTopColor * 0.28, below);
    }

    // Mie forward scattering halo & glowing sun disc
    float sunDot = max(dot(dir, sunDir), 0.0);
    float mieWide = pow(sunDot, 4.0) * 0.42 * uSunIntensity;
    float mieTight = pow(sunDot, 36.0) * 0.85 * uSunIntensity;
    float sunCore = smoothstep(0.9968, 0.9990, dot(dir, sunDir)) * uSunIntensity;
    float sunHalo = pow(sunDot, 180.0) * 1.45 * uSunIntensity;

    vec3 sunGlowColor = uWeather == 0
      ? vec3(1.0, 0.62, 0.32)
      : (uWeather == 2 ? vec3(0.92, 0.90, 1.0) : vec3(0.68, 0.78, 0.94));
    vec3 sunCoreColor = uWeather == 0
      ? vec3(1.0, 0.92, 0.74)
      : (uWeather == 2 ? vec3(0.98, 0.97, 1.0) : vec3(0.82, 0.88, 0.98));

    col += sunGlowColor * (mieWide + mieTight) * smoothstep(-0.08, 0.15, h);
    if (uWeather == 0) {
      col += sunCoreColor * (sunCore * 3.2 + sunHalo);
    } else if (uWeather == 2) {
      col += sunCoreColor * (sunCore * 1.0 + sunHalo * 0.4);
    }

    // Animated multi-layer volumetric-style FBM clouds rim-lit warmly by the sun
    if (up > 0.015) {
      float projY = max(up, 0.08);
      vec2 cloudUv = dir.xz / (projY + 0.14);
      vec2 wind1 = vec2(uTime * 0.014, uTime * 0.008);
      vec2 wind2 = vec2(uTime * 0.022, -uTime * 0.006);

      float c1 = fbm(cloudUv * 0.82 + wind1);
      float c2 = fbm(cloudUv * 1.45 + wind2 + vec2(4.2, 1.7));
      float density = smoothstep(uCloudDensity, uCloudDensity + 0.30, c1 * 0.68 + c2 * 0.32);

      // Fade clouds gently into horizon haze so horizon never looks harsh
      float horizonFade = smoothstep(0.015, 0.22, up);
      density *= horizonFade;

      if (density > 0.001) {
        // Fake volumetric top/sun rim lighting by sampling slightly toward sun direction
        vec2 sunStep = sunDir.xz * 0.09;
        float cLit = fbm((cloudUv + sunStep) * 0.82 + wind1);
        float litAmount = clamp((c1 - cLit) * 2.8 + 0.55, 0.0, 1.0);
        float silverLining = pow(sunDot, 8.0) * (1.0 - density * 0.5) * 0.9;

        vec3 cloudCol = mix(uCloudShade, uCloudLit, litAmount);
        if (uWeather == 0) {
          cloudCol += vec3(1.0, 0.64, 0.36) * silverLining * 0.85;
          // Deep sunset underbelly contrast
          cloudCol = mix(cloudCol, vec3(0.42, 0.22, 0.38), (1.0 - litAmount) * 0.45);
        } else if (uWeather == 1) {
          // Subtle moody distant sky lightning flash inside storm clouds
          cloudCol += vec3(0.75, 0.86, 1.0) * uLightning * (0.4 + c2 * 0.9);
        }
        col = mix(col, cloudCol, density * (uWeather == 1 ? 0.88 : 0.72));
      }
    }

    // Distant storm sky flash across horizon in Rainy mode
    if (uWeather == 1 && uLightning > 0.001) {
      col += vec3(0.55, 0.68, 0.95) * uLightning * 0.38 * smoothstep(-0.05, 0.45, up);
    }

    // Soft atmospheric horizon mist glow
    float mist = exp(-pow(up / 0.11, 2.0));
    col = mix(col, uHorizonColor * (uWeather == 0 ? 1.08 : 0.95), mist * 0.32);

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

export interface SkySystem {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  sunShaftGroup: THREE.Group;
  update: (
    time: number,
    cameraPos: THREE.Vector3,
    weather: WeatherMode,
    lightning: number,
    showSunShafts: boolean,
    highQuality: boolean
  ) => void;
  setWeather: (weather: WeatherMode) => void;
  dispose: () => void;
}

export function getWeatherSunDirection(weather: WeatherMode): THREE.Vector3 {
  if (weather === "rainy") return new THREE.Vector3(-0.35, 0.46, -0.82).normalize();
  if (weather === "snowy") return new THREE.Vector3(0.32, 0.42, -0.85).normalize();
  // GTA 6 Golden Hour: dramatic low sun ahead-right down the highway
  return new THREE.Vector3(0.28, 0.155, -0.947).normalize();
}

export function createProceduralSkySystem(): SkySystem {
  const skyGeo = new THREE.SphereGeometry(470, 32, 20);
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uWeather: { value: 0 },
      uSunDir: { value: getWeatherSunDirection("sunny") },
      uTopColor: { value: new THREE.Color(0x132b4f) },
      uMidColor: { value: new THREE.Color(0xe66f7d) },
      uHorizonColor: { value: new THREE.Color(0xffa652) },
      uCloudLit: { value: new THREE.Color(0xffd29a) },
      uCloudShade: { value: new THREE.Color(0x52315a) },
      uCloudDensity: { value: 0.44 },
      uSunIntensity: { value: 1.15 },
      uLightning: { value: 0 },
      uHighQuality: { value: 1.0 },
    },
  });

  const mesh = new THREE.Mesh(skyGeo, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  // Soft additive God Rays / Sun Shafts anchored cleanly to the sun direction near horizon
  const sunShaftGroup = new THREE.Group();
  sunShaftGroup.renderOrder = -5;
  const shaftCanvas = document.createElement("canvas");
  shaftCanvas.width = 128;
  shaftCanvas.height = 256;
  const sCtx = shaftCanvas.getContext("2d")!;
  const sGrad = sCtx.createRadialGradient(64, 18, 2, 64, 96, 128);
  sGrad.addColorStop(0.0, "rgba(255, 226, 168, 0.55)");
  sGrad.addColorStop(0.25, "rgba(255, 168, 92, 0.24)");
  sGrad.addColorStop(0.65, "rgba(255, 118, 76, 0.08)");
  sGrad.addColorStop(1.0, "rgba(255, 96, 64, 0.0)");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 256);
  const shaftTex = new THREE.CanvasTexture(shaftCanvas);
  shaftTex.colorSpace = THREE.SRGBColorSpace;

  const shaftMat = new THREE.MeshBasicMaterial({
    map: shaftTex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
    side: THREE.DoubleSide,
  });

  const shaftGeos: THREE.PlaneGeometry[] = [];
  const beamConfigs = [
    { w: 46, h: 190, rotZ: -0.46, ox: -22, oy: -48, oz: 0 },
    { w: 58, h: 215, rotZ: -0.22, ox: -6, oy: -56, oz: -2 },
    { w: 66, h: 220, rotZ: 0.05, ox: 12, oy: -58, oz: -4 },
    { w: 52, h: 195, rotZ: 0.34, ox: 30, oy: -50, oz: -2 },
    { w: 42, h: 170, rotZ: 0.58, ox: 44, oy: -42, oz: 0 },
  ];
  for (const cfg of beamConfigs) {
    const geo = new THREE.PlaneGeometry(cfg.w, cfg.h);
    shaftGeos.push(geo);
    const beam = new THREE.Mesh(geo, shaftMat);
    beam.position.set(cfg.ox, cfg.oy, cfg.oz);
    beam.rotation.z = cfg.rotZ;
    sunShaftGroup.add(beam);
  }

  // Anchor sun shafts at sky distance along sun vector
  const sunDir = getWeatherSunDirection("sunny");
  sunShaftGroup.position.copy(sunDir).multiplyScalar(320);
  sunShaftGroup.lookAt(0, 0, 0);

  const setWeather = (weather: WeatherMode) => {
    const u = material.uniforms;
    const dir = getWeatherSunDirection(weather);
    u.uSunDir.value.copy(dir);

    if (weather === "sunny") {
      u.uWeather.value = 0;
      u.uTopColor.value.setHex(0x132b4f);
      u.uMidColor.value.setHex(0xe66f7d);
      u.uHorizonColor.value.setHex(0xffa652);
      u.uCloudLit.value.setHex(0xffd29a);
      u.uCloudShade.value.setHex(0x52315a);
      u.uCloudDensity.value = 0.44;
      u.uSunIntensity.value = 1.15;
    } else if (weather === "rainy") {
      u.uWeather.value = 1;
      u.uTopColor.value.setHex(0x0b1021);
      u.uMidColor.value.setHex(0x1f2b42);
      u.uHorizonColor.value.setHex(0x3d4d66);
      u.uCloudLit.value.setHex(0x5c6e8c);
      u.uCloudShade.value.setHex(0x141c2e);
      u.uCloudDensity.value = 0.28;
      u.uSunIntensity.value = 0.25;
    } else {
      u.uWeather.value = 2;
      u.uTopColor.value.setHex(0x62739c);
      u.uMidColor.value.setHex(0x9ea8cc);
      u.uHorizonColor.value.setHex(0xdce2f2);
      u.uCloudLit.value.setHex(0xf4f3ff);
      u.uCloudShade.value.setHex(0x8e99bf);
      u.uCloudDensity.value = 0.36;
      u.uSunIntensity.value = 0.52;
    }
  };

  setWeather("sunny");

  const update = (
    time: number,
    cameraPos: THREE.Vector3,
    weather: WeatherMode,
    lightning: number,
    showSunShafts: boolean,
    highQuality: boolean
  ) => {
    mesh.position.set(cameraPos.x, 0, cameraPos.z);
    material.uniforms.uTime.value = time;
    material.uniforms.uLightning.value = lightning;
    material.uniforms.uHighQuality.value = highQuality ? 1.0 : 0.0;

    const visibleShafts = showSunShafts && weather === "sunny";
    sunShaftGroup.visible = visibleShafts;
    if (visibleShafts) {
      const dir = getWeatherSunDirection("sunny");
      sunShaftGroup.position.set(
        cameraPos.x + dir.x * 320,
        dir.y * 320,
        cameraPos.z + dir.z * 320
      );
      sunShaftGroup.lookAt(cameraPos.x, cameraPos.y, cameraPos.z);
      shaftMat.opacity = 0.30 + Math.sin(time * 0.65) * 0.05;
    }
  };

  const dispose = () => {
    skyGeo.dispose();
    material.dispose();
    shaftTex.dispose();
    shaftMat.dispose();
    shaftGeos.forEach((g) => g.dispose());
  };

  return {
    mesh,
    material,
    sunShaftGroup,
    update,
    setWeather,
    dispose,
  };
}

/**
 * Bake a live PMREM cubemap directly from the procedural sky dome shader scene
 * so all 3 player cars & traffic display crisp sunset/sky/cloud reflections.
 * Caller is responsible for disposing the returned WebGLRenderTarget!
 */
export function bakeSkyEnvironmentPMREM(
  renderer: THREE.WebGLRenderer,
  weather: WeatherMode
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();

  const envScene = new THREE.Scene();
  const envSkyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyClone = createProceduralSkySystem();
  skyClone.setWeather(weather);
  skyClone.material.uniforms.uTime.value = 12.0;
  skyClone.material.uniforms.uHighQuality.value = 0.0;

  const envDome = new THREE.Mesh(envSkyGeo, skyClone.material);
  envScene.add(envDome);

  // Subtle dark ground plane so lower car body panels reflect asphalt instead of blinding sky
  const groundColor =
    weather === "sunny" ? 0x261a24 : weather === "rainy" ? 0x111824 : 0x5d687d;
  const groundGeo = new THREE.CircleGeometry(38, 24);
  const groundMat = new THREE.MeshBasicMaterial({
    color: groundColor,
    side: THREE.DoubleSide,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -3.0;
  envScene.add(ground);

  // Sleek overhead specular rim band for dramatic glossy supercar bodywork highlights
  const rimIntensity = weather === "sunny" ? 1.55 : weather === "rainy" ? 1.35 : 1.1;
  const rimColor =
    weather === "sunny"
      ? new THREE.Color(0xffd7a3).multiplyScalar(rimIntensity)
      : weather === "rainy"
      ? new THREE.Color(0xc2dcff).multiplyScalar(rimIntensity)
      : new THREE.Color(0xf2f4ff).multiplyScalar(rimIntensity);
  const rimGeo = new THREE.PlaneGeometry(18, 42);
  const rimMat = new THREE.MeshBasicMaterial({ color: rimColor, side: THREE.DoubleSide });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.set(0, 14, 0);
  rim.rotation.x = Math.PI / 2;
  envScene.add(rim);

  const rt = pmrem.fromScene(envScene, 0.035);

  pmrem.dispose();
  envSkyGeo.dispose();
  groundGeo.dispose();
  groundMat.dispose();
  rimGeo.dispose();
  rimMat.dispose();
  skyClone.dispose();

  return rt;
}

// Custom lightweight GTA 6 Color Grading + Vignette + Subtle Speed Edge/Chromatic Pull Shader
const COLOR_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uEnabled: { value: 1.0 },
    uSpeedPull: { value: 0.0 },
    uWeather: { value: 0 }, // 0 sunny, 1 rainy, 2 snowy
    uVignetteStrength: { value: 0.34 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uEnabled;
    uniform float uSpeedPull;
    uniform int uWeather;
    uniform float uVignetteStrength;

    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle radial edge chromatic pull only at very high speed / nitro
      float chroma = uSpeedPull * dist * 0.0065;
      vec3 col;
      if (chroma > 0.00015 && uEnabled > 0.5) {
        vec2 offset = centered * chroma;
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      if (uEnabled > 0.5) {
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float shadowMask = 1.0 - smoothstep(0.05, 0.45, lum);
        float highlightMask = smoothstep(0.35, 1.05, lum);

        if (uWeather == 0) {
          // Cinematic GTA 6 golden-amber highlights + cool teal/violet shadow balance
          vec3 shadowTint = vec3(0.92, 0.90, 1.08);
          vec3 highlightTint = vec3(1.09, 1.01, 0.90);
          col = mix(col, col * shadowTint, shadowMask * 0.45);
          col = mix(col, col * highlightTint, highlightMask * 0.55);
          // Tasteful vibrance boost
          col = mix(vec3(lum), col, 1.12);
        } else if (uWeather == 1) {
          // Moody cool slate-cyan rain contrast + crisp neon taillights
          vec3 shadowTint = vec3(0.86, 0.94, 1.08);
          col = mix(col, col * shadowTint, shadowMask * 0.5);
          col = mix(vec3(lum), col, 1.08);
        } else {
          // Crisp pale lavender-icy snowy grading
          vec3 shadowTint = vec3(0.94, 0.95, 1.05);
          vec3 highlightTint = vec3(1.03, 1.02, 1.05);
          col = mix(col, col * shadowTint, shadowMask * 0.35);
          col = mix(col, col * highlightTint, highlightMask * 0.35);
        }

        // Gentle dark cinematic vignette (slightly tighter at extreme speed)
        float vig = smoothstep(0.36, 0.98, dist * (1.18 + uSpeedPull * 0.22));
        col *= 1.0 - vig * uVignetteStrength;
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

export interface PostProcessingRig {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  gradePass: ShaderPass;
  outputPass: OutputPass;
  shouldUseComposer: (settings: GraphicsSettings) => boolean;
  applySettings: (settings: GraphicsSettings, weather: WeatherMode) => void;
  setSpeedPull: (pull: number) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  render: () => void;
  dispose: () => void;
}

export function createPostProcessingRig(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): PostProcessingRig {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    0.34, // strength
    0.42, // radius
    0.88 // threshold (only sun halo, headlights, brake lights, streetlamps, road studs glow!)
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(COLOR_GRADING_SHADER);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const shouldUseComposer = (settings: GraphicsSettings): boolean => {
    if (settings.preset === "low") return false;
    return settings.bloomAndRays || settings.colorGrading;
  };

  const applySettings = (settings: GraphicsSettings, weather: WeatherMode) => {
    const isHigh = settings.preset === "high";
    bloomPass.enabled = settings.bloomAndRays && settings.preset !== "low";
    if (bloomPass.enabled) {
      if (weather === "sunny") {
        bloomPass.threshold = isHigh ? 0.87 : 0.9;
        bloomPass.strength = isHigh ? 0.36 : 0.24;
        bloomPass.radius = isHigh ? 0.48 : 0.35;
      } else if (weather === "rainy") {
        bloomPass.threshold = isHigh ? 0.86 : 0.89;
        bloomPass.strength = isHigh ? 0.4 : 0.26;
        bloomPass.radius = isHigh ? 0.52 : 0.38;
      } else {
        bloomPass.threshold = 0.92;
        bloomPass.strength = isHigh ? 0.26 : 0.18;
        bloomPass.radius = 0.36;
      }
    }

    gradePass.enabled = settings.colorGrading && settings.preset !== "low";
    gradePass.uniforms.uEnabled.value = gradePass.enabled ? 1.0 : 0.0;
    gradePass.uniforms.uWeather.value = weather === "sunny" ? 0 : weather === "rainy" ? 1 : 2;
    gradePass.uniforms.uVignetteStrength.value = isHigh ? 0.36 : 0.26;
  };

  const setSpeedPull = (pull: number) => {
    gradePass.uniforms.uSpeedPull.value = Math.max(0, Math.min(1, pull));
  };

  const resize = (w: number, h: number, pixelRatio: number) => {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(Math.max(1, w), Math.max(1, h));
    bloomPass.resolution.set(Math.max(1, w), Math.max(1, h));
  };

  const render = () => {
    composer.render();
  };

  const dispose = () => {
    bloomPass.dispose();
    composer.dispose();
  };

  return {
    composer,
    bloomPass,
    gradePass,
    outputPass,
    shouldUseComposer,
    applySettings,
    setSpeedPull,
    resize,
    render,
    dispose,
  };
}

/**
 * Create a lightweight stylized coastal palm tree group (curved trunk + arching fronds)
 * positioned behind the pedestrian lane so it never clips pedestrians or the road.
 */
export function createPalmTreeMaterials(): {
  trunkMat: THREE.MeshStandardMaterial;
  leafMat: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b5344,
    roughness: 0.92,
    metalness: 0.02,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2f6b3c,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  return {
    trunkMat,
    leafMat,
    dispose: () => {
      trunkMat.dispose();
      leafMat.dispose();
    },
  };
}

export function createPalmTreeGeometryCache(): {
  trunkGeo: THREE.BufferGeometry;
  frondGeo: THREE.BufferGeometry;
  dispose: () => void;
} {
  // Subtle gracefully curved palm trunk using TubeGeometry
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 3.0, 0.1),
    new THREE.Vector3(0.75, 6.2, -0.1),
    new THREE.Vector3(0.95, 9.2, -0.2),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 8, 0.24, 6, false);

  // Tapered arching palm frond plane
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.42, 1.4, 0.14, 3.1);
  shape.lineTo(0, 3.65);
  shape.lineTo(-0.14, 3.1);
  shape.quadraticCurveTo(-0.42, 1.4, 0, 0);

  const frondGeo = new THREE.ShapeGeometry(shape, 4);
  // Bend frond downward into a lush arching silhouette
  const pos = frondGeo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / 3.65;
    const archZ = y * 0.92;
    const archY = Math.sin(t * Math.PI * 0.72) * 0.88 - t * t * 1.45;
    pos.setXYZ(i, pos.getX(i), archY, archZ);
  }
  frondGeo.computeVertexNormals();

  return {
    trunkGeo,
    frondGeo,
    dispose: () => {
      trunkGeo.dispose();
      frondGeo.dispose();
    },
  };
}

export function buildPalmTree(
  geos: { trunkGeo: THREE.BufferGeometry; frondGeo: THREE.BufferGeometry },
  mats: { trunkMat: THREE.MeshStandardMaterial; leafMat: THREE.MeshStandardMaterial },
  leanAngle: number
): THREE.Group {
  const root = new THREE.Group();
  const trunk = new THREE.Mesh(geos.trunkGeo, mats.trunkMat);
  trunk.castShadow = false;
  trunk.receiveShadow = true;
  root.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(0.95, 9.15, -0.2);
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.18;
    const frond = new THREE.Mesh(geos.frondGeo, mats.leafMat);
    frond.rotation.y = angle;
    frond.rotation.x = i % 2 === 0 ? -0.18 : 0.14;
    const s = 0.88 + (i % 3) * 0.12;
    frond.scale.set(s, s, s);
    crown.add(frond);
  }
  root.add(crown);
  root.rotation.y = leanAngle;
  return root;
}
