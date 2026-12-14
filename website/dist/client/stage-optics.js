import * as T from "./three.module.js";

// Fixed aperture samples keep focus pulls stable between frames.
const tapCount = 28;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const apertureDisk = Array.from({length:tapCount}, (_, index) => {
  const radius = Math.sqrt((index + .5) / tapCount);
  return new T.Vector2(Math.cos(index * goldenAngle), Math.sin(index * goldenAngle)).multiplyScalar(radius);
});

const vertexShader = `
  varying vec2 imageUV;
  void main() {
    imageUV = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;
const fragmentShader = `
  varying vec2 imageUV;
  uniform sampler2D film;
  uniform sampler2D depthMap;
  uniform vec2 texel, clipRange;
  uniform vec2 disk[${tapCount}];
  uniform float focus, blurScale, maxBlur;

  // Perspective hardware depth is affine in inverse camera-space distance.
  float inverseDepth(vec2 uv){return mix(1. / clipRange.x, 1. / clipRange.y, texture2D(depthMap,uv).x);}
  float coc(vec2 uv) {
    float d = texture2D(depthMap, uv).x;
    float inverseDistance = mix(1. / clipRange.x, 1. / clipRange.y, d);
    return clamp(blurScale * (1. - focus * inverseDistance), -maxBlur, maxBlur);
  }

  vec3 exposeFilm() {
    vec3 center = texture2D(film, imageUV).rgb;
    float centerCoC = coc(imageUV);
    float centerInverse = inverseDepth(imageUV);
    // Find nearby defocused foreground edges that can spill onto a sharp background.
    vec2 probe = texel * maxBlur * .45;
    float nearExtent = min(min(coc(imageUV + probe), coc(imageUV - probe)),
                           min(coc(imageUV + vec2(probe.x, -probe.y)), coc(imageUV + vec2(-probe.x, probe.y))));
    float radius = max(abs(centerCoC), -nearExtent);
    if (radius < .55) return center;

    float farWeight = float(centerCoC >= -.55);
    vec3 farColor = center * farWeight;
    float nearWeight = 0.;
    vec3 nearColor = vec3(0.);
    for (int i = 0; i < ${tapCount}; ++i) {
      vec2 offset = radius * disk[i];
      float dist = length(offset);
      vec2 uv = (floor((imageUV + texel * offset)/texel)+.5)*texel;
      float sampleCoC = coc(uv);
      vec3 radiance = texture2D(film, uv).rgb;

      // Gather the back layer without smearing in a sharply focused silhouette.
      float farTap = 1. - smoothstep(abs(centerCoC) - .5, abs(centerCoC) + .5, dist);
      farTap *= smoothstep(-.6, .05, sampleCoC);
      if (centerCoC > .55) farTap *= smoothstep(dist - .6, dist + .4, sampleCoC + .5);
      if(centerCoC > .55 && farTap > 0.) {
        // Resolved colour at a silhouette can contain a foreground MSAA subsample
        // even when the resolved depth belongs to the back wall. Reject that footprint.
        vec2 e=texel*.85;
        float nearest=max(inverseDepth(uv),max(max(inverseDepth(uv+vec2(e.x,0.)),inverseDepth(uv-vec2(e.x,0.))),
          max(inverseDepth(uv+vec2(0.,e.y)),inverseDepth(uv-vec2(0.,e.y)))));
        farTap *= 1.-smoothstep(.09,.25,(nearest-centerInverse)/max(centerInverse,.05));
      }
      farColor += radiance * farTap;
      farWeight += farTap;

      // Front-of-focus objects spread by their own aperture image.
      float nearTap = smoothstep(dist - .55, dist + .45, -sampleCoC);
      nearColor += radiance * nearTap;
      nearWeight += nearTap;
    }
    vec3 back = farWeight > .001 ? farColor / farWeight : center;
    vec3 front = nearWeight > .001 ? nearColor / nearWeight : center;
    vec3 gathered = mix(back, front, clamp(nearWeight / float(${tapCount}), 0., 1.));
    return mix(center, gathered, smoothstep(.55, 1.2, radius));
  }
  void main() {
    gl_FragColor = vec4(exposeFilm(), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createStageOptics(renderer) {
  const direct = (scene, camera) => renderer.render(scene, camera);
  // The offscreen image must hold bright practicals in linear HDR until the final AgX pass.
  if (!renderer.extensions.has("EXT_color_buffer_float")) return {render:direct, dispose(){}};

  const gl = renderer.getContext();
  const hdrSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const depthSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
  const canMultisample = hdrSamples && depthSamples && Array.from(hdrSamples).some(n => n >= 2 && depthSamples.includes(n));
  const target = new T.WebGLRenderTarget(1, 1, {
    type:T.HalfFloatType, colorSpace:T.LinearSRGBColorSpace,
    depthTexture:new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples:canMultisample ? 2 : 0, resolveStencilBuffer:false,
  });
  const uniforms = {
    film:{value:target.texture}, depthMap:{value:target.depthTexture},
    clipRange:{value:new T.Vector2()}, texel:{value:new T.Vector2()}, disk:{value:apertureDisk},
    focus:{value:1}, blurScale:{value:0}, maxBlur:{value:12},
  };
  const material = new T.ShaderMaterial({name:"CineLensDepth", uniforms, vertexShader, fragmentShader, depthWrite:false, depthTest:false});
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const triangle = new T.Mesh(geometry, material);
  triangle.frustumCulled = false;
  const pass = new T.Scene();
  pass.add(triangle);
  const plateCamera = new T.Camera();
  const bufferSize = new T.Vector2();
  let complete = true;

  function render(scene, camera, {focalLength, aperture, focusDistance}) {
    if (!complete || !Number.isFinite(focusDistance) || !(aperture > 0) || !(focalLength > 0)) {
      direct(scene, camera);
      return;
    }
    const previousTarget = renderer.getRenderTarget();
    renderer.getDrawingBufferSize(bufferSize);
    const resized = target.width !== bufferSize.x || target.height !== bufferSize.y;
    if (resized) target.setSize(bufferSize.x, bufferSize.y);
    renderer.setRenderTarget(target);
    if (resized && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      renderer.setRenderTarget(previousTarget);
      target.dispose();
      complete = false;
      direct(scene, camera);
      return;
    }
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
    const focalMetres = focalLength / 1000;
    const focus = Math.max(focalMetres + .005, focusDistance);
    // Thin-lens circle of confusion: diameter on a 36 mm wide sensor, converted to pixel radius.
    uniforms.blurScale.value = bufferSize.x * focalMetres * focalMetres / (.072 * aperture * (focus - focalMetres));
    uniforms.maxBlur.value = Math.min(20, Math.max(6, bufferSize.x / 50));
    uniforms.focus.value = focus;
    uniforms.clipRange.value.set(camera.near, camera.far);
    uniforms.texel.value.set(1 / bufferSize.x, 1 / bufferSize.y);
    renderer.render(pass, plateCamera);
  }
  return {render, dispose() {
    target.dispose();
    geometry.dispose();
    material.dispose();
  }};
}
