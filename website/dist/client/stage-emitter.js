import {RectAreaLight,UniformsLib} from "./three.module.js";
import {RectAreaLightUniformsLib} from "./ltc-uniforms.js";

export function softbox(scene) {
  if (!UniformsLib.LTC_FLOAT_1) RectAreaLightUniformsLib.init();
  const panel = new RectAreaLight(0xffffff,0,1,.78);
  scene.add(panel);
  return panel;
}

export function aimSoftbox(panel,spot,target,width) {
  panel.width=width;
  panel.height=.78*width;
  panel.position.copy(spot.position);
  panel.lookAt(target);
  panel.color.copy(spot.color);
  // Conserve on-axis flux when fitting a different diffusion frame.
  panel.intensity=spot.intensity/(panel.width*panel.height);
}

// Each finite emitter is paired with a cone and a depth map. The cone shapes
// spill from the diffusion frame; the area integral supplies diffuse and specular light.
export function illuminatePanels(chunk) {
  const spotStart=chunk.indexOf("#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )");
  const spotEnd=chunk.indexOf("#if ( NUM_SUN_LIGHTS > 0 )",spotStart);
  const loop=chunk.slice(spotStart,spotEnd);
  const call="RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
  const masked=loop.replace(call,`#if NUM_RECT_AREA_LIGHTS == NUM_SPOT_LIGHTS && defined(RE_Direct_RectArea)
    {
    float lampLevel = max(max(spotLight.color.r,spotLight.color.g),spotLight.color.b);
    float received = max(max(directLight.color.r,directLight.color.g),directLight.color.b);
    panelVisibility[UNROLLED_LOOP_INDEX] = clamp(received*dot(spotLight.position-geometryPosition,spotLight.position-geometryPosition)/max(lampLevel,.00001),0.,1.);
    }
    #else
    ${call}
    #endif`);
  const before=`#if NUM_RECT_AREA_LIGHTS > 0 && NUM_SPOT_LIGHTS == NUM_RECT_AREA_LIGHTS
  float panelVisibility[NUM_RECT_AREA_LIGHTS];
  #endif
  `;
  return (chunk.slice(0,spotStart)+before+masked+chunk.slice(spotEnd))
    .replace("rectAreaLight = rectAreaLights[ i ];",`rectAreaLight = rectAreaLights[ i ];
      #if NUM_RECT_AREA_LIGHTS == NUM_SPOT_LIGHTS && defined(RE_Direct)
      rectAreaLight.color *= panelVisibility[UNROLLED_LOOP_INDEX];
      #endif`);
}
