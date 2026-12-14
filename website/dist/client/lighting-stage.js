
import * as T from "./three.module.js";
import { Reflector } from "./lighting-reflector.js";

import {actor} from "./stage-cast.js";
import {prepareHeadAssets} from "./stage-head-asset.js";
import {prepareComplexion} from "./stage-complexion.js";
import {prepareWardrobe} from "./stage-wardrobe.js";
import {prepareHairAssets} from "./stage-hair-asset.js";
import {castForShot, isScreenInsert} from "./stage-blocking.js";
import {prepareProbe,probeTexture} from "./stage-probes.js";
import {makeBouquet, enrichEnvironment, prepareSetSurfaces} from "./stage-environment.js";
import {softbox as makePanel, aimSoftbox, illuminatePanels} from "./stage-emitter.js";
import {floorLaptop} from "./stage-room-laptop.js";
import {handheld} from "./stage-phone.js";
import {createStageOptics} from "./stage-optics.js";

export function prepareStageAssets(config) {
  const cast = castForShot(config);
  return Promise.all([prepareHeadAssets(), prepareProbe(config), prepareSetSurfaces(config), prepareComplexion(), prepareWardrobe(cast.map(member=>member.character)), prepareHairAssets(cast.map(member => member.character))]);
}

const DEG = Math.PI / 180;
const UP = new T.Vector3(0, 1, 0);
const vec = (x, y, z) => new T.Vector3(x, y, z);
const polar = (origin, angle, distance, y) => vec(
  origin.x + Math.sin(angle * DEG) * distance,
  y,
  origin.z - Math.cos(angle * DEG) * distance,
);
const limit = (value, min, max, fallback) => {
  const n = Number(value ?? fallback);
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : fallback));
};
const standard = (color, roughness = .76, metalness = 0) => new T.MeshStandardMaterial({color, roughness, metalness});
const luminous = (color, glow) => new T.MeshStandardMaterial({color, emissive: color, emissiveIntensity: glow, roughness: .45});

function solid(group, geometry, material, x, y, z) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function block(group, material, x, y, z, w, h, d) {
  return solid(group, new T.BoxGeometry(w, h, d), material, x, y, z);
}
function oval(group, material, x, y, z, w, h, d) {
  const mesh = solid(group, new T.SphereGeometry(1, 18, 12), material, x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}
function limb(group, material, from, to, outer, inner = outer, sides = 12) {
  const a = vec(...from), b = vec(...to);
  const delta = b.clone().sub(a);
  const midpoint = a.clone().addScaledVector(delta, .5);
  const mesh = solid(group, new T.CylinderGeometry(inner, outer, delta.length(), sides), material, ...midpoint);
  mesh.quaternion.setFromUnitVectors(UP, delta.normalize());
  return mesh;
}
function surfaceTexture(dark, light, form) {
  const p = document.createElement("canvas");
  p.width = p.height = 128;
  const ctx = p.getContext("2d");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  let seed = 17431;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = random() > .5 ? "rgba(30,20,16,.065)" : "rgba(255,245,239,.09)";
    ctx.fillRect(random() * 128, random() * 128, form === "wood" ? random() * 17 + 2 : 1 + random() * 3, 1);
  }
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.4;
  if (form === "wood" || form === "brick") {
    const rows = form === "wood" ? 4 : 8;
    for (let n = 0; n < rows; n++) {
      const y = Math.round(n * 128 / rows);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      for (let x = n % 2 * 16; x < 128; x += form === "wood" ? 64 : 32) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 128 / rows);
      }
      ctx.stroke();
    }
  }
  const texture = new T.CanvasTexture(p);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(form === "brick" ? 3 : 2.5, form === "brick" ? 2 : 2.5);
  return texture;
}
function textured(color, dark, light, form) {
  const material = standard(color);
  material.map = surfaceTexture(dark, light, form);
  material.bumpMap = material.map.clone();
  material.bumpMap.colorSpace = T.NoColorSpace;
  material.bumpMap.needsUpdate = true;
  material.bumpScale = form === "brick" ? .028 : form === "wood" ? .012 : .015;
  return material;
}

function city(stage, materials, centerX, frontZ, bridge = false) {
  for (let i = 0; i < 15; i++) {
    const height = .48 + ((i * 19) % 11) * .14;
    const x = centerX - 7 + i * .99;
    const z = frontZ - ((i * 5) % 7) * .25;
    const skyscraper = block(stage, i % 2 ? materials.distant : materials.horizon, x, height / 2 - .32, z, .8 + (i % 3) * .14, height, .6);
    skyscraper.castShadow = false;
    if (materials.window) {
      for (let j = 1; j < height * 4; j++) {
        if ((i + j) % 3 === 1) block(stage, materials.window, x + .13 - (j % 2) * .3, j * .22 - .32, z + .309, .085, .075, .01).castShadow = false;
      }
    }
  }
  if (bridge) {
    const y = .53, x = centerX - .8;
    block(stage, materials.bridge, x, y, frontZ + 1.15, 5.55, .12, .33);
    const apex = [x - .38, 2.64, frontZ + 1.12];
    limb(stage, materials.bridge, [x - .83, y, frontZ + .98], apex, .063);
    limb(stage, materials.bridge, [x + .07, y, frontZ + 1.32], apex, .063);
    for (const dx of [-2.45, -1.96, -1.51, .42, .88, 1.36, 1.85, 2.34]) {
      limb(stage, materials.bridge, [x + dx, y + .07, frontZ + 1.14], apex, .009, .009, 6).castShadow = false;
    }
  }
}
function rail(stage, material, a, b, interval = .6, high = 1.02) {
  const from = vec(...a), to = vec(...b);
  const span = to.distanceTo(from);
  const count = Math.max(1, Math.round(span / interval));
  for (let i = 0; i <= count; i++) {
    const center = from.clone().lerp(to, i / count);
    limb(stage, material, [center.x, center.y, center.z], [center.x, center.y + high, center.z], .019, .019, 7);
  }
  for (const y of [high, high * .48]) {
    limb(stage, material, [from.x, from.y+y, from.z], [to.x, to.y+y, to.z], .028, .028, 9);
  }
}

function reflect(stage, sizeX, sizeY, x, y, z, orientation, color = 0xb3bfc1) {
  const mirror = new Reflector(new T.PlaneGeometry(sizeX, sizeY), {
    color, textureWidth: 512, textureHeight: 512, clipBias: .0015, multisample: 0,
  });
  mirror.rotation.set(...orientation);
  mirror.position.set(x, y, z);
  stage.add(mirror);
  return mirror;
}
function room(stage, materials, balconyShot, code) {
  const {floor, plaster, painted, wood, dark, fabric, balcony, steel, trim, window} = materials;
  block(stage, floor, 0, -.09, .26, 6.6, .16, 6.88);
  block(stage, balcony, -1.8, -.07, -2.61, 2.45, .14, 1.76);
  // The only open northwestern span is the balcony sightline marked by the crew.
  block(stage, plaster, 1.36, 1.34, -1.68, 3.83, 2.68, .14);
  block(stage, plaster, -3.07, 1.34, -1.01, .16, 2.68, 4.99);
  block(stage, plaster, 3.08, .59, .18, .14, 1.18, 3.72);
  block(stage, plaster, -.55, 1.3, -2.55, .12, 2.6, 1.62);
  for (const x of [-2.93, -.66]) block(stage, painted, x, 1.26, -1.7, .074, 2.52, .074);
  block(stage, painted, -1.8, 2.53, -1.7, 2.23, .075, .075);
  block(stage, painted, 2.96, 1.1, 2.24, .095, 2.2, .095);
  block(stage, painted, 2.61, -.005, 2.28, .66, .014, .06);
  if (!balconyShot) block(stage, wood, 2.8, 1.01, 2.3, .18, 2.01, .96).rotation.y = -.35;
  rail(stage, painted, [-3, .012, -3.49], [-.63, .012, -3.49], .31);
  rail(stage, steel, [-3, .012, -3.49], [-3, .012, -1.75], .34);

  block(stage, wood, -1.93, .27, 2.14, 1.7, .36, 2.18);
  block(stage, fabric, -1.93, .495, 2.14, 1.64, .18, 2.10);
  block(stage, trim, -1.93, .62, 3.06, 1.04, .19, .31);
  block(stage, wood, 2.27, .712, -.41, .93, .07, .62);
  for (const offset of [-.385, .385]) {
    block(stage, dark, 2.27 + offset, .34, -.58, .057, .69, .047);
    block(stage, dark, 2.27 + offset, .34, -.23, .057, .69, .047);
  }
  if (["08C", "10A", "10B", "10C"].includes(code)) {
    block(stage, dark, 2.18, .77, -.35, .4, .028, .29);
    block(stage, window || trim, 2.18, .91, -.52, .39, .28, .023).rotation.x = -.18;
  }
  const shade = solid(stage, new T.ConeGeometry(.12, .14, 12, 1, true), materials.fixture, 2.44, .96, -.39);
  shade.rotation.z = Math.PI;
  limb(stage, steel, [2.44,.75,-.39], [2.44,.91,-.39], .018);
  city(stage, materials, -3.5, -10.6, true);
}
function tree(stage, materials, x, z, height = 3) {
  limb(stage, materials.wood, [x, 0, z], [x + .16, height * .74, z], .13, .077, 8);
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.9;
    const bx = x + Math.sin(angle) * .43;
    const bz = z + Math.cos(angle) * .47;
    const by = height - i * .15;
    limb(stage, materials.wood, [x+.115, height*.51, z], [bx, by-.15, bz], .043, .021, 7);
    const crown = solid(stage, new T.IcosahedronGeometry(.74 - i * .07, 1), i % 2 ? materials.leaf : materials.darkLeaf, bx, by, bz);
    crown.scale.set(1.05, .64, 1.14);
  }
}
function outdoors(stage, materials, family) {
  block(stage, materials.paving, 0, -.074, 0, 7.1, .145, 14);
  if (family === "riverside" || family === "canal") {
    block(stage, materials.paving, 2, -.17, -.3, .4, .19, 13.9);
    rail(stage, materials.steel, [2.29, .005, -6.6], [2.29, .005, 6.1], .72);
    reflect(stage, 9.7, 14.4, 7.2, -.198, -.6, [-Math.PI / 2, 0, 0], 0x536f79);
    for (let n = 0; n < 28; n++) {
      const z = -6.8 + ((n * 73) % 137) / 10;
      const x = 2.7 + ((n * 39) % 88) / 10;
      const ripple = block(stage, materials.steel, x, -.192, z, .28 + (n % 3) * .18, .001, .009);
      ripple.castShadow = false;
    }
    tree(stage, materials, -2.8, -3.4, 3.05);
    tree(stage, materials, -3, 2.9, 2.8);
    city(stage, materials, 2.6, -9.3, family === "riverside");
  } else {
    for (const side of [-1, 1]) {
      block(stage, materials.darkLeaf, side * 4, -.12, 0, 4.2, .21, 15.7);
      for (let i = 0; i < 3; i++) tree(stage, materials, side * (2.5 + .39 * i), -4.5 + i * 3.5, 2.8 + (i % 2) * .65);
    }
    city(stage, materials, .1, -11.6);
  }
}
function wetPavement(stage) {
  const puddleSurface = reflect(stage, 1.36, 2, .03, -.001, -.21, [-Math.PI / 2, 0, -.16], 0x586461);
  // The flattened silhouette keeps the edge irregular without touching the floor to avoid z-fighting.
  const outline = new T.Shape();
  outline.moveTo(-.58,-.61);
  outline.bezierCurveTo(-.96,-.39,-.67,.42,-.48,.67);
  outline.bezierCurveTo(-.29,1.08,.23,.69,.52,.88);
  outline.bezierCurveTo(.9,.69,.59,.31,.64,-.2);
  outline.bezierCurveTo(.66,-.78,.22,-1.04,-.58,-.61);
  puddleSurface.geometry.dispose();
  puddleSurface.geometry = new T.ShapeGeometry(outline, 12);
}
function alley(stage, materials, mirror, puddle) {
  block(stage, materials.paving, 0, -.082, 0, 5.1, .16, 14.4);
  for (const side of [-1, 1]) {
    for (let bay = 0; bay < 4; bay++) {
      const z = -5.6 + bay * 2.98;
      const rear = side * 2.32;
      block(stage, bay % 2 ? materials.plaster : materials.brick, rear, 1.48, z, .21, 2.96, 2.94);
      block(stage, materials.trim, rear - side * .15, .08, z, .17, .16, 2.93);
      block(stage, materials.trim, rear - side * .16, 2.55, z, .15, .15, 2.93);
      block(stage, materials.wood, rear - side * .125, 1.08, z - .85, .075, 1.91, .59);
      const pane = block(stage, materials.window || materials.dark, rear - side * .132, 1.44, z + .55, .035, .91, 1.12);
      pane.castShadow = false;
      block(stage, materials.dark, rear - side * .145, 1.44, z + .55, .039, .91, .029);
    }
  }
  if (mirror) {
    const mount = new T.Group();
    stage.add(mount);
    mount.position.set(.49, 0, -1.74);
    mount.rotation.y = -.12;
    block(mount, materials.wood, 0, 1.34, 0, 2.14, 1.91, .12);
    reflect(mount, 1.99, 1.75, 0, 1.34, .066, [0, 0, 0], 0xbac3c8);
  }
  if (puddle) wetPavement(stage);
  city(stage, materials, -.1, -10.4);
}
function practicalSource(stage, name, night, family) {
  if (name === "window" && family === "room") {
    const source = new T.DirectionalLight(night ? 0x95b5f9 : 0xffe5c0, 0);
    source.position.set(-3.65, 3.9, -4.9);
    source.target.position.set(.2, .8, .5);
    source.castShadow = true;
    source.shadow.mapSize.set(512, 512);
    source.shadow.camera.left = -4;
    source.shadow.camera.right = 4;
    source.shadow.camera.top = 4;
    source.shadow.camera.bottom = -4;
    source.shadow.camera.far = 18;
    source.shadow.normalBias = .022;
    stage.add(source, source.target);
    return {light: source, scale: night ? 1.45 : 4.8};
  }
  const key = name === "none" ? "none" : name || (family === "room" ? "desk" : "street");
  const looks = {
    screen:[0xb6d8ff, .14, 1.06, .47, night ? .75 : 4], desk:[0xffb660, 2.34, 1.23, -.44, 23],
    street:[0xffc184, -1.87, 3.08, -3.21, 82], shop:[0xfac58c, -1.98, 1.7, -1.4, 54],
    water:[0x9bc7ff, 2.58, .3, -.89, 31], none:[0xffffff, 0, 1, 0, 0],
    window:[0xffe8c9, -2.1, 2.2, -3.3, 79],
  };
  const [color,x,y,z,scale] = looks[key] || looks.street;
  const source = new T.PointLight(color, 0, 0, 2);
  source.position.set(x,y,z);
  stage.add(source);
  return {light:source, scale};
}
function kelvinToColor(kelvin) {
  const t = limit(kelvin, 2600, 7800, 4900) / 100;
  const bytes = t < 66
    ? [255, 99.47 * Math.log(t) - 161.12, t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.05]
    : [329.70 * (t - 60) ** -.1332, 288.12 * (t - 60) ** -.0755, 255];
  return new T.Color().setRGB(...bytes.map(n => limit(n, 0, 255, 128) / 255), T.SRGBColorSpace);
}
function lightRig(stage, color, shadowSize) {
  const spot = new T.SpotLight(color, 0, 0, .62, .38, 2);
  spot.castShadow = true;
  spot.shadow.mapSize.set(shadowSize, shadowSize);
  spot.shadow.camera.near = spotNear;
  spot.shadow.camera.far = spotFar;
  spot.shadow.bias = -.00013;
  spot.shadow.normalBias = .007;
  spot.shadow.intensity = .93;
  spot.shadow.autoUpdate = false;
  stage.add(spot, spot.target);
  const fixture = new T.Group();
  const standMat = standard(0x28303a, .58, .21);
  const front = luminous(color, .8);
  block(fixture, standMat, 0, 0, .012, .4, .32, .17).castShadow = false;
  const softbox = block(fixture, front, 0, 0, .107, .348, .272, .019);
  softbox.castShadow = false;
  const stand = limb(stage, standMat, [0, 0, 0], [0, 1, 0], .019, .017, 9);
  stand.castShadow = false;
  stage.add(fixture);
  return {spot,fixture,stand,front,softbox,panel:makePanel(stage)};
}


const spotNear = .14, spotFar = 17;
const flagWidth = .65, flagHeight = .92;

// Three r187's basic shadow maps expose raw depth. This pass filters real
// occluders and increases the penumbra as the receiver gets farther behind them.
const studioShadow = `
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
float studioDepth( float value ) {
  return ( 0.14 * 17.0 ) / ( 17.0 - value * ( 17.0 - 0.14 ) );
}
vec2 studioDisk( int index, float count, float rotation ) {
  float phi = float( index ) * 2.39996323 + rotation;
  return sqrt( ( float( index ) + 0.5 ) / count ) * vec2( cos( phi ), sin( phi ) );
}
float getStudioSpotShadow( sampler2D shadowMap, vec2 mapSize, float strength, float bias, float sourceRadiusUV, vec4 coord ) {
  vec3 uvz = coord.xyz / coord.w;
  if ( coord.w <= 0.0 || uvz.z < 0.0 || uvz.z >= 1.0 ||
       any( lessThan( uvz.xy, vec2( 0.0 ) ) ) || any( greaterThan( uvz.xy, vec2( 1.0 ) ) ) ) return 1.0;
  float receiver = studioDepth( uvz.z + bias );
  float blockerSum = 0.0, count = 0.0;
  float texel = 1.0 / mapSize.x;
  float rotation = .71;
  float searchRadius = clamp( sourceRadiusUV * 0.38 / max( receiver, 1.0 ), 1.2 * texel, 0.065 );
  // A depth margin reduces self-shadow speckle without lifting contact edges.
  float receiverDepth = receiver - 0.005 - receiver * 0.001;
  for ( int i = 0; i < 7; i++ ) {
    vec2 offset = i == 0 ? vec2( 0.0 ) : studioDisk( i - 1, 6.0, rotation ) * searchRadius;
    float blocker = studioDepth( texture2D( shadowMap, clamp( uvz.xy + offset, 0.0, 1.0 ) ).r );
    if ( blocker < receiverDepth ) {
      blockerSum += blocker;
      count += 1.0;
    }
  }
  if ( count == 0.0 ) return 1.0;
  float blocker = blockerSum / count;
  float aperture = sourceRadiusUV * ( receiver - blocker ) / max( receiver * blocker, 0.08 );
  float filterRadius = clamp( aperture, 0.76 * texel, 0.078 );
  float lit = 0.0;
  for ( int i = 0; i < 11; i++ ) {
    vec2 offset = studioDisk( i, 11.0, rotation ) * filterRadius;
    float mapped = studioDepth( texture2D( shadowMap, clamp( uvz.xy + offset, 0.0, 1.0 ) ).r );
    lit += smoothstep( receiverDepth - 0.007, receiverDepth + 0.007, mapped );
  }
  return mix( 1.0, lit / 11.0, strength );
}
#endif

uniform vec4 studioFlag;
uniform vec3 studioFlagNormal;
float studioFlagBounce( vec3 viewPosition, vec3 viewNormal ) {
  if ( studioFlag.w < 0.5 ) return 1.0;
  vec3 offset = ( viewMatrix * vec4( studioFlag.xyz, 1.0 ) ).xyz - viewPosition;
  float d2 = max( dot( offset, offset ), 0.02 );
  vec3 toFlag = offset * inversesqrt( d2 );
  vec3 flagPlaneNormal = mat3( viewMatrix ) * studioFlagNormal;
  float alignment = max( 0.0, dot( viewNormal, toFlag ) ) * abs( dot( flagPlaneNormal, toFlag ) );
  // Approximate nearby black cloth absorbing part of the diffuse fill hemisphere.
  float solidAngleWeight = 0.60 / ( d2 + 0.50 );
  return 1.0 - min( 0.64, solidAngleWeight * alignment * 0.75 );
}
`;
const studioLightChunk = illuminatePanels(T.ShaderChunk.lights_fragment_begin)
  .replace("getShadow( spotShadowMap[ i ]", "getStudioSpotShadow( spotShadowMap[ i ]")
  .replace("#if defined( RE_IndirectSpecular )", `#if defined( RE_IndirectDiffuse )
    float localFlagFill = studioFlagBounce( geometryPosition, geometryNormal );
    irradiance *= localFlagFill;
    iblIrradiance *= localFlagFill;
  #endif
  #if defined( RE_IndirectSpecular )`);
function installStudioMaterials(node, flagUniform, flagNormalUniform) {
  const visited = new Set();
  node.traverse(object => {
    const mat = object.material;
    if (!mat?.isMeshStandardMaterial || visited.has(mat)) return;
    visited.add(mat);
    const prior = mat.onBeforeCompile;
    const materialKey = mat.customProgramCacheKey();
    mat.onBeforeCompile = function modifyStudioShader(shader, renderer) {
      prior.call(this, shader, renderer);
      shader.uniforms.studioFlag = flagUniform;
      shader.uniforms.studioFlagNormal = flagNormalUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <shadowmap_pars_fragment>", T.ShaderChunk.shadowmap_pars_fragment + studioShadow)
        .replace("#include <lights_fragment_begin>", studioLightChunk);
    };
    mat.customProgramCacheKey = () => materialKey+"|studio-softbox-2";
  });
}

function stageSky(phase) {
  const canvas = document.createElement("canvas");
  canvas.width = 384; canvas.height = 192;
  const ctx = canvas.getContext("2d");
  const values = {
    day:["#607d9c","#adbfcb","#e6d6c4","#5d504b"],
    dusk:["#35496e","#827f96","#d7af8f","#554244"],
    night:["#111c33","#2b456a","#5c686e","#221c27"],
  };
  const palette = values[phase] || values.day;
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  const stops = [0, .36, .50, 1.0];
  for (let i = 0; i < stops.length; i++) sky.addColorStop(stops[i], palette[i]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const glow = ctx.createRadialGradient(242, 78, 1, 242, 78, 68);
  glow.addColorStop(0, phase === "day" ? "rgba(255,245,211,.6)" : "rgba(255,203,137,.32)");
  glow.addColorStop(1, "rgba(255,213,150,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.mapping = T.EquirectangularReflectionMapping;
  return texture;
}

function makeFlag(stage) {
  const assembly = new T.Group();
  const black = standard(0x171a1d, .96);
  const metal = standard(0x6b7680, .68, .25);
  const panel = block(assembly, black, 0, 0, 0, flagWidth, flagHeight, .033);
  panel.receiveShadow = false;
  const handle = limb(assembly, metal, [-flagWidth * .5, 0, 0], [-flagWidth * .5 - .125, 0, 0], .016, .016, 8);
  handle.castShadow = false;
  const centerStand = -flagWidth * .5 - .125;
  const stand = limb(assembly, metal, [centerStand,-.5,0], [centerStand,.5,0], .014, .012, 8);
  stand.castShadow = false;
  const feet = new T.Group();
  for(let i=0; i<3; i++){
    const angle = i * Math.PI * 2 / 3;
    limb(feet, metal, [centerStand,.06,0], [centerStand + Math.cos(angle) * .204,-.04,Math.sin(angle) * .204], .008, .008, 6).castShadow = false;
  }
  assembly.add(feet);
  assembly.visible = false;
  stage.add(assembly);
  return {assembly,stand,feet};
}

function defaults(config) {
  const {loc = "",code = "",light = ""} = config;
  const phase = config.atmosphere || (light.includes("กลางคืน") ? "night" : light.includes("เย็น") ? "dusk" : "day");
  const balconyShot = loc === "room" && ["01B","11C"].includes(code);
  const locationScene = {room:balconyShot ? "room-balcony" : "room",canal:"canal",rama8:"riverside",park:"park",edit:"post"};
  const phoneShot = ["01C","07B","08B","10A","10B","11A","11D"].includes(code);
  const flowerShot = ["02A","02B","07A","07C"].includes(code);
  const scene = config.scene || config.setup || (phoneShot ? "phone" : flowerShot ? "flowers" :
    ["03B","04D","05B"].includes(code) ? "mirror" : code === "04E" ? "puddle" : locationScene[loc] || "alley");
  const family = ({
    "room-balcony":"room", phone:loc === "room" ? "room" : locationScene[loc] || "alley",
    flowers:locationScene[loc] || "park", mirror:"alley", puddle:loc === "canal" ? "canal" : "alley", post:"room",
  })[scene] || scene;
  const frame = config.frame || (phoneShot || flowerShot ? "detail" : "medium");
  const props = config.prop || (phoneShot ? "phone" : flowerShot ? "bouquet" : "");
  return {scene,family,phase,frame,props,balconyShot:balconyShot || scene === "room-balcony"};
}

export function mountStage(canvas, config = {}) {
  const {scene:sceneName,family,phase,frame,props,balconyShot} = defaults(config);
  const night = phase === "night";
  const twilight = phase === "dusk";
  const renderer = new T.WebGLRenderer({ canvas, antialias:true, powerPreference:"low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = T.AgXToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.BasicShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const stage = new T.Scene();
  const skyColor = night ? 0x23334b : twilight ? 0xb09680 : 0xa9b9bf;
  const skyMap = stageSky(phase);
  stage.background = skyMap;
  const reflectedSet=probeTexture(config);
  stage.environment=reflectedSet || skyMap;
  stage.environmentRotation.y=family==="room" ? -1.65 : .62;
  stage.fog = new T.FogExp2(skyColor, night ? .042 : .027);
  const camera = new T.PerspectiveCamera(47, 16 / 9, .035, 50);
  const palette = {
    floor:textured(0xffe9d2, "#756056", "#a98d7d", "wood"),
    paving:textured(0xffffff, "#756f69", "#aaa3a0", "grain"),
    plaster:textured(0xffffff, "#86736c", "#c0aead", "grain"),
    brick:textured(0xf1c6ab, "#786a64", "#aa9890", "brick"),
    painted:standard(0x2c916b), balcony:standard(0x789080),
    wood:standard(0x764f39), fabric:standard(0xe2d6bc), trim:standard(0xcbbfad),
    dark:standard(0x352f30), steel:standard(0x52636b, .46, .46),
    distant:standard(night ? 0x53627c : 0x8194a3), horizon:standard(night ? 0x3f5674 : 0xa0a6a7),
    bridge:luminous(night ? 0xe3b470 : 0xd5ac78, night ? .25 : .02),
    window:night || twilight ? luminous(0xffbe7e, .34) : standard(0x829497),
    fixture:luminous(0xffc188, night ? .72 : .075), phone:luminous(0xa3cffb, night ? .36 : .84),
    leaf:standard(0x617849), darkLeaf:standard(0x455d43),
    flowerGold:standard(0xe1b751), flowerOld:standard(0xdbb17f),
  };
  const code = String(config.code || "");
  if (family === "room") room(stage, palette, balconyShot, code);
  else if (["riverside","canal","park"].includes(family)) {
    outdoors(stage, palette, family);
    if (sceneName === "puddle") wetPavement(stage);
  }
  else alley(stage, palette, sceneName === "mirror", sceneName === "puddle" || props === "puddle");

  const laptopLevel = code === "11C" && family === "room" ? floorLaptop(stage,block) : null;
  const updateEnvironmentLights = enrichEnvironment(stage, palette, {family, phase, loc:config.loc, code});
  const cast = castForShot(config);
  const heroProp = code === "01B" ? "selfie" : code === "10C" ? "phone-tap" : ["11A","11D"].includes(code) ? "phone-landscape" : props;
  const hero = actor(stage, cast[0].scheme, cast[0].pose, heroProp);
  const second = actor(stage, cast[1].scheme, cast[1].pose);
  let third;
  const chair = hero.seated && !["06B","09B","11C"].includes(code) ? block(stage,palette.wood,0,.226,-.02,.42,.46,.39) : null;
  const chair2 = second.seated ? block(stage,palette.wood,0,.226,-.02,.42,.46,.39) : null;
  const flowers = props === "bouquet" || sceneName === "flowers" ? makeBouquet(stage, palette, code.startsWith("07"), code==="02A", code==="07C") : null;
  const phone = props === "phone" || sceneName === "phone" || code === "01B" ? handheld(stage, palette, hero, code, night) : null;
  const smallProp = props === "hand" || props === "door" ? new T.Group() : null;
  if (smallProp) {
    hero.body.add(smallProp);
    smallProp.position.copy(hero.hand);
    if (props === "hand") {
      limb(smallProp, palette.fabric, [.003,.01,.005], [.018,.019,.083], .0058,.0054,8);
      limb(smallProp, palette.wood, [.002,.009,0], [.007,.013,.027], .006,.006,8);
    } else {
      solid(smallProp,new T.TorusGeometry(.022,.004,6,16),palette.trim,.012,-.015,.010);
      block(smallProp,palette.steel,.016,-.050,.011,.012,.057,.006).rotation.z=-.18;
      block(smallProp,palette.steel,.024,-.069,.013,.020,.008,.005);
    }
  }
  const practical = practicalSource(stage, config.practical || (balconyShot ? "window" : sceneName === "phone" ? "screen" : ""), night, family);
  const sky = new T.HemisphereLight(night ? 0xb6d4ff : 0xe1ecfc, night ? 0x785f54 : 0xc9aa91, .75);
  stage.add(sky);
  const lamps = {
    key:lightRig(stage, 0xffe9c3, 1024),
    fill:lightRig(stage, 0xc8ddff, 512),
    rim:lightRig(stage, 0xffd7ab, 512),
  };
  const flag = makeFlag(stage);
  const flagUniform = {value:new T.Vector4(0,0,0,0)};
  const flagNormalUniform = {value:new T.Vector3(0,0,1)};
  installStudioMaterials(stage, flagUniform, flagNormalUniform);
  const beamDefaults = night ? {key:50,fill:75,rim:34} : twilight ? {key:62,fill:82,rim:39} : {key:74,fill:92,rim:48};
  const sizeDefaults = night ? {key:.45,fill:.75,rim:.22} : twilight ? {key:.65,fill:.85,rim:.30} : {key:.90,fill:1,rim:.35};
  const values = {
    flagEnabled:0, flagAngle:260, flagDistance:1,
    key:74, fill:24, rim:18, keyAngle:43, fillAngle:315, rimAngle:168,
    temperature:4900, keyDistance:2.3, fillDistance:2, rimDistance:2.2,
    keyHeight:2.45, fillHeight:1.85, rimHeight:2.42, ambient:night ? 15 : twilight ? 31 : 48,
    softness:44, exposure:0, practicalIntensity:night ? 55 : 62,
    subjectX:0, subjectZ:0, actor2X:.8, actor2Z:-.45, actor2Visible:config.subjectCount >= 2 ? 1 : 0,
    actor3X:-1.2, actor3Z:-.75, actor3Visible:config.subjectCount >= 3 ? 1 : 0, subjectVisible:1,
    cameraHeight:frame === "detail" ? .83 : 1.56, cameraDistance:frame === "wide" ? 4.9 : frame === "detail" ? 1.42 : 2.64,
    cameraAngle:balconyShot ? 149 : 192, focalLength:frame === "wide" ? 28 : frame === "detail" ? 66 : 39,
    ...config,
  };
  canvas.style.touchAction = "pan-y";
  let view = "camera";
  let disposed = false, framePending = 0;
  let azimuth = .54, elevation = .49, radius = 6;
  let drag = null;
  let viewportW = 0, viewportH = 0;
  const optics = createStageOptics(renderer);
  const focusTarget = new T.Vector3();
  const focusDepth = new T.Vector3();
  const raycaster = new T.Raycaster();
  const target = vec(0, 1.13, 0);
  const lensTarget = vec(0, 1.13, 0);
  const rigCenter = vec(0, 0, 0);
  const fixedOrigin = vec(0, 0, 0);
  const fixedAim = vec(0, 1.13, 0);
  let hasFramed = false;

  function draw() {
    framePending = 0;
    if (disposed || !canvas.isConnected) return;
    const width = Math.max(2, Math.round(canvas.clientWidth || canvas.parentElement?.clientWidth || 560));
    const height = Math.max(2, Math.round(canvas.clientHeight || width * 9 / 16));
    if (viewportW !== width || viewportH !== height) {
      viewportW = width;
      viewportH = height;
      renderer.setSize(width, height, false);
    }
    camera.aspect = width / height;
    camera.up.set(0, 1, 0);
    for (const rig of Object.values(lamps)) rig.fixture.visible = rig.stand.visible = view !== "camera";
    if (view === "top") {
      camera.fov = 41;
      camera.position.copy(rigCenter).add(vec(0, 10.5, .004));
      camera.lookAt(rigCenter);
    } else if (view === "orbit") {
      camera.fov = 53;
      camera.position.copy(target).add(vec(
        Math.sin(azimuth) * Math.cos(elevation) * radius,
        Math.sin(elevation) * radius,
        Math.cos(azimuth) * Math.cos(elevation) * radius,
      ));
      camera.lookAt(target);
    } else {
      const focal = limit(values.focalLength, 14, 120, 42);
      camera.fov = 2 * Math.atan((36 / camera.aspect) / (2 * focal)) / DEG;
      camera.position.copy(polar(rigCenter, limit(values.cameraAngle, 0, 359, 192), limit(values.cameraDistance, .65, 10, 2.6), limit(values.cameraHeight, .18, 4, 1.57)));
      camera.lookAt(lensTarget);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (view === "camera") {
      phone?.aimReflection(camera);
      const depth = Number(values.manualFocus) ? limit(values.focusDistance, .15, 30, 2)
        : Math.max(.15, -focusDepth.copy(focusTarget).applyMatrix4(camera.matrixWorldInverse).z);
      optics.render(stage, camera, {focalLength:values.focalLength, aperture:limit(values.aperture,1.4,16,4), focusDistance:depth});
      canvas.dataset.focusMetres = depth.toFixed(2);
    } else renderer.render(stage, camera);
  }
  function invalidate() {
    if (!framePending && !disposed) framePending = requestAnimationFrame(draw);
  }
  function update(next = {}) {
    if (disposed) return;
    Object.assign(values, next);
    const subjectX = limit(values.subjectX, -4, 4, 0);
    const subjectZ = limit(values.subjectZ, -4, 4, 0);
    const angle = limit(values.cameraAngle, 0, 359, 192);
    hero.body.position.set(subjectX, 0, subjectZ);
    const baseHeading = 180 - limit(config.cameraAngle,0,359,192);
    hero.body.rotation.y = (baseHeading + cast[0].yaw + limit(values.subjectRotation,-180,180,0)) * DEG;
    hero.body.visible = Boolean(Number(values.subjectVisible));
    if (balconyShot && code !== "11C") hero.body.rotation.y += .32;
    second.body.position.set(limit(values.actor2X, -4, 4, .8), 0, limit(values.actor2Z, -4, 4, -.45));
    second.body.rotation.y = (baseHeading + cast[1].yaw - 8) * DEG;
    second.body.visible = Boolean(Number(values.actor2Visible));
    const showThird = Boolean(Number(values.actor3Visible));
    if (showThird && !third) {
      third = actor(stage, cast[2].scheme, cast[2].pose);
      installStudioMaterials(third.body, flagUniform, flagNormalUniform);
    }
    if (third) {
      third.body.position.set(limit(values.actor3X, -4, 4, -1.2), 0, limit(values.actor3Z, -4, 4, -.75));
      third.body.rotation.y = (baseHeading + cast[2].yaw + 8) * DEG;
      third.body.visible = showThird;
    }
    if (chair) {
      chair.position.set(subjectX,.226,subjectZ-.03);
      chair.visible = hero.body.visible;
    }
    if (chair2) {
      chair2.position.set(second.body.position.x,.226,second.body.position.z-.03);
      chair2.visible = second.body.visible;
    }
    rigCenter.set(subjectX, 0, subjectZ);
    if (flowers || code === "04E") rigCenter.set(0, 0, 0);
    lensTarget.copy(rigCenter).add(vec(0, frame === "wide" ? .97 : frame === "close" ? hero.headY - .018 : hero.anchor.y, 0));
    hero.body.updateMatrixWorld(true);
    if (code === "02A" && flowers) {
      // Keep the stems in the hand even when the crew moves the actor's mark.
      const pinch=hero.body.localToWorld(hero.hand.clone());
      flowers.rotation.set(.13,-.04,-.30);
      flowers.position.copy(pinch).sub(vec(0,.115,0).applyQuaternion(flowers.quaternion));
      lensTarget.copy(pinch).add(vec(.035,.073,0));
      rigCenter.set(pinch.x,0,pinch.z);
    }
    if (phone && config.practical === "screen") {
      phone.group.getWorldPosition(practical.light.position);
      practical.light.position.addScaledVector(phone.group.getWorldDirection(new T.Vector3()),.032);
    }
    if (phone && isScreenInsert(code)) {
      phone.group.getWorldPosition(lensTarget);
      rigCenter.x = lensTarget.x;
      rigCenter.z = lensTarget.z;

    } else if (code === "10C" || code === "01B") {
      hero.body.localToWorld(lensTarget.set(0,hero.headY - (code === "01B" ? .14 : .01),.075));
    } else if (smallProp) {
      hero.body.updateMatrixWorld(true);
      smallProp.getWorldPosition(lensTarget);
      rigCenter.x=lensTarget.x;
      rigCenter.z=lensTarget.z;
    } else if (sceneName === "mirror") {
      lensTarget.x = rigCenter.x + .48;
      lensTarget.z = rigCenter.z - .71;
    } else if (sceneName === "puddle" && frame === "detail") {
      lensTarget.set(.03, .019, -.21);
    } else if (code !== "02A" && (props === "bouquet" || sceneName === "flowers")) {
      lensTarget.y = code === "07C" ? .36 : code.startsWith("07") ? .135 : .36;
      if (code === "07C") lensTarget.x = -.15;
    }

    if (code === "06B" || code === "09B") {
      lensTarget.x -= .34;
      lensTarget.y = 1.02;
    } else if (code === "10C") {
      hero.eyeMark.getWorldPosition(lensTarget);
      lensTarget.x -= .025;
      lensTarget.y -= .029;
    }
    focusTarget.copy(lensTarget);
    if (!isScreenInsert(code) && !smallProp && !["mirror","puddle","flowers"].includes(sceneName) && props !== "bouquet") {
      if (hero.eyeMark) hero.eyeMark.getWorldPosition(focusTarget);
      else hero.body.localToWorld(focusTarget.set(0,hero.headY+.015,.08));
    }
    if (!hasFramed) {
      fixedOrigin.copy(rigCenter);
      fixedAim.copy(lensTarget);
      hasFramed = true;
    }
    rigCenter.copy(fixedOrigin);
    lensTarget.copy(fixedAim);
    target.copy(fixedOrigin).add(vec(0, .93, 0));

    const ambient = limit(values.ambient, 0, 100, 40) / 100;
    const soft = limit(values.softness, 0, 100, 45) / 100;
    const lightTemperature = kelvinToColor(values.temperature);
    sky.intensity = ambient * (reflectedSet ? .53 : 1.20);
    stage.environmentIntensity = ambient * (reflectedSet ? (night ? .38 : .50) : (night ? .20 : .36));
    const flagY = Math.max(.54, Math.min(1.56, lensTarget.y));
    const flagPos = polar(rigCenter, limit(values.flagAngle,0,359,260), limit(values.flagDistance,.4,4,1), flagY);
    flag.assembly.visible = Boolean(Number(values.flagEnabled));
    flag.assembly.position.copy(flagPos);
    flag.assembly.lookAt(rigCenter.x, flagY, rigCenter.z);
    flag.stand.position.y = -.5 * flagY;
    flag.stand.scale.y = flagY;
    flag.feet.position.y = -.99 * flagY;
    flagUniform.value.set(flagPos.x, flagPos.y, flagPos.z, flag.assembly.visible ? 1 : 0);
    flagNormalUniform.value.set(rigCenter.x - flagPos.x, 0, rigCenter.z - flagPos.z).normalize();
    const practicalLevel = limit(values.practicalIntensity,0,100,62)/100;
    updateEnvironmentLights(practicalLevel);
    laptopLevel?.(practicalLevel);
    practical.light.intensity = (code === "11D" ? 0 : practical.scale) * limit(values.practicalIntensity, 0, 100, 62) / 100;
    renderer.toneMappingExposure = 2 ** limit(values.exposure, -3, 3, 0);
    for (const name of ["key","fill","rim"]) {
      const rig = lamps[name];
      const power = limit(values[name], 0, 100, 10) / 100;
      const lightingTarget = vec(rigCenter.x, Math.min(1.6, Math.max(.25, lensTarget.y)), rigCenter.z);
      if (code === "04E" && name !== "fill") hero.eyeMark.getWorldPosition(lightingTarget);
      rig.spot.position.copy(polar(lightingTarget, limit(values[name+"Angle"],0,359,45), limit(values[name+"Distance"],.5,8,2.3), limit(values[name+"Height"],.3,4,2.35)));
      rig.spot.target.position.copy(lightingTarget);
      if (name === "key") {
        rig.spot.color.copy(lightTemperature);
        rig.front.color.copy(lightTemperature);
        rig.front.emissive.copy(lightTemperature);
      }
      rig.spot.intensity = power * (name === "key" ? 98 : name === "fill" ? 44 : 75);
      const beam = limit(values[name+"Beam"], 12,110, beamDefaults[name]);
      const emitterSize = limit(values[name+"Size"], .05,2.4, sizeDefaults[name] * (.32 + 1.53 * soft));
      rig.spot.angle = beam * .5 * DEG;
      rig.spot.penumbra = name === "fill" ? .56 : .34;
      // Project a half-width at unit distance so the shader can estimate its penumbra.
      rig.spot.shadow.radius = emitterSize / (4 * Math.tan(rig.spot.angle));
      rig.softbox.scale.set(emitterSize / .348, emitterSize * .78 / .272, 1);
      aimSoftbox(rig.panel,rig.spot,lightingTarget,emitterSize);
      // Stable lamp order pairs each area emitter with its own shadow even when dimmed to zero.
      rig.spot.castShadow = true;
      rig.spot.shadow.needsUpdate = power > .0001;
      rig.fixture.position.copy(rig.spot.position);
      rig.fixture.lookAt(lightingTarget);
      rig.front.emissiveIntensity = .15 + power * 2.3;
      rig.stand.position.copy(rig.spot.position);
      rig.stand.position.y *= .5;
      rig.stand.scale.y = rig.spot.position.y;
    }
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }
  function focusAt(clientX,clientY) {
    if (view !== "camera") return null;
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2((clientX-rect.left)/rect.width*2-1, 1-(clientY-rect.top)/rect.height*2), camera);
    const visible = hit => {
      for (let obj = hit.object; obj; obj = obj.parent) if (!obj.visible) return false;
      return Boolean(hit.object.isMesh);
    };
    const hit = raycaster.intersectObjects(stage.children,true).find(visible);
    if (!hit) return null;
    return limit(-focusDepth.copy(hit.point).applyMatrix4(camera.matrixWorldInverse).z,.15,30,2);
  }
  function setView(mode) {
    view = ["orbit","top"].includes(mode) ? mode : "camera";
    canvas.style.touchAction = view === "orbit" ? "none" : "pan-y";
    invalidate();
  }
  function onPointerDown(event) {
    if (view !== "orbit" || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag = {x:event.clientX,y:event.clientY,id:event.pointerId};
    canvas.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event) {
    if (!drag || drag.id !== event.pointerId) return;
    azimuth -= (event.clientX - drag.x) * .009;
    elevation = limit(elevation + (event.clientY - drag.y) * .008, .14, 1.34, .49);
    drag.x = event.clientX;
    drag.y = event.clientY;
    invalidate();
  }
  function onPointerUp(event) {
    if (drag?.id === event.pointerId) drag = null;
  }
  function onWheel(event) {
    if (view !== "orbit") return;
    event.preventDefault();
    radius = limit(radius + event.deltaY * .008, 2.3, 11, 6);
    invalidate();
  }
  function onKey(event) {
    if (view !== "orbit") return;
    const directions = {ArrowLeft:[.13,0],ArrowRight:[-.13,0],ArrowUp:[0,-.08],ArrowDown:[0,.08]};
    const dir = directions[event.key];
    if (!dir && !["+","=","-"].includes(event.key)) return;
    event.preventDefault();
    if (dir) {
      azimuth += dir[0];
      elevation = limit(elevation + dir[1], .14, 1.34, .49);
    } else radius = limit(radius + (event.key === "-" ? .5 : -.5), 2.3, 11, 6);
    invalidate();
  }
  const listeners = [["pointerdown",onPointerDown],["pointermove",onPointerMove],["pointerup",onPointerUp],
    ["pointercancel",onPointerUp],["lostpointercapture",onPointerUp],["wheel",onWheel,{passive:false}],["keydown",onKey]];
  for (const [type, handler, opts] of listeners) canvas.addEventListener(type,handler,opts);
  if (!canvas.hasAttribute("tabindex")) canvas.tabIndex = 0;
  const sizeWatch = new ResizeObserver(invalidate);
  sizeWatch.observe(canvas);
  update();
  phone?.ready?.then(invalidate);

  return {
    update,
    setView,
    focusAt,
    async exportModels() {
      const {exportShotObjects}=await import("./stage-obj.js");
      const roots=[[cast[0].character,hero.body],[cast[1].character,second.body],[cast[2].character,third?.body],["bouquet",flowers]];
      return exportShotObjects(roots,code||String(config.id));
    },
    resize:invalidate,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (framePending) cancelAnimationFrame(framePending);
      sizeWatch.disconnect();
      for (const [type,handler,opts] of listeners) canvas.removeEventListener(type,handler,opts);
      const geometry = new Set(), materials = new Set(), textures = new Set();
      stage.traverse(object => {
        if (object.isReflector) object.dispose();
        if (object.geometry) geometry.add(object.geometry);
        if (object.material) for (const mat of [].concat(object.material)) materials.add(mat);
        if (object.shadow) object.shadow.dispose();
      });
      for (const material of materials) {
        for (const property of Object.values(material)) if (property?.isTexture) textures.add(property);
        material.dispose();
      }
      optics.dispose();
      skyMap.dispose();
      reflectedSet?.dispose();
      for (const item of geometry) item.dispose();
      for (const texture of textures) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

