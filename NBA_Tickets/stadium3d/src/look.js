// Photographic look: surface wear, shadows, and the camera's post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { N8AOPass } from 'n8ao';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** Mottle a material in world space, like poured concrete or asphalt. */
export function weather(material, amount = 0.3, scale = 1) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wear = { value: new THREE.Vector2(amount, scale) };
    shader.vertexShader = 'varying vec3 vWear;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vWear = (modelMatrix * wp).xyz;`);
    shader.fragmentShader = `varying vec3 vWear;
      uniform vec2 wear;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q = vWear * wear.y;
      float n = 0.5 * noise(q * 0.35) + 0.3 * noise(q * 2.3) + 0.2 * noise(q * 11.0);
      diffuseColor.rgb *= 1.0 + (n - 0.5) * 2.0 * wear.x;`);
  };
  material.customProgramCacheKey = () => 'weather';
  return material;
}

export function enableShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = [o.material].flat()[0];
    if (m.transparent || m.isMeshBasicMaterial) return;
    o.castShadow = o.receiveShadow = true;
  });
}

const Grade = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      // slight lens fringing, vignette, contrast and sensor grain
      vec2 c = vUv - 0.5;
      vec2 shift = c * dot(c, c) * 0.002;
      vec3 col = vec3(texture2D(tDiffuse, vUv + shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - shift).b);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
      col *= 1.0 - 0.45 * dot(c, c);
      col += (fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createCamera(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  // renders the scene and adds contact shading where surfaces meet
  const ao = new N8AOPass(scene, camera, size.x, size.y);
  Object.assign(ao.configuration, {
    aoRadius: 1.6, distanceFalloff: 1.0, intensity: 2.6, gammaCorrection: false,
  });
  ao.setQualityMode('High');
  composer.addPass(ao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.4, 0.92));
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
  composer.addPass(new ShaderPass(Grade));
  return composer;
}
