import * as T from "./three.module.js";
import {Reflector} from "./lighting-reflector.js";

// Shallow water fills irregular low points in the worn surface. Low-angle shots
// catch the real actor, the far rail and windows at the same perspective as the camera.
export function wetGround(stage) {
  const water=stage.children.find(mesh=>mesh.isReflector && mesh.position.x>5);
  const sheet=new Reflector(new T.PlaneGeometry(4.58,12.9),{
    textureWidth:384,textureHeight:216,clipBias:.0004,multisample:0,color:0xffffff,
  });
  sheet.position.set(-.11,.0008,-.80);
  sheet.rotation.x=-Math.PI/2;
  sheet.renderOrder=2;
  stage.add(sheet);

  const mat=sheet.material;
  mat.transparent=true; mat.depthWrite=false;
  mat.vertexShader=mat.vertexShader.replace("varying vec4 vUv;","varying vec4 vUv; varying vec3 patchPosition;")
    .replace("vUv = textureMatrix","patchPosition=(modelMatrix*vec4(position,1.0)).xyz; vUv = textureMatrix");
  mat.fragmentShader=mat.fragmentShader.replace("varying vec4 vUv;","varying vec4 vUv; varying vec3 patchPosition;")
    .replace("vec4 base = texture2DProj( tDiffuse, vUv );",`
      vec2 p=patchPosition.xz;
      vec2 a=6.2831853*vec2(p.x,-p.y)/1.8;
      // The macro distribution follows the wetness in the pavement's roughness scan.
      float low=.44*sin(a.x+1.4*cos(2.*a.y))+.23*sin(2.*a.x-a.y+3.1)+
            .13*sin(4.*a.y-3.*a.x+1.5)+.10*sin(5.*a.x+3.*a.y)+.10*cos(9.*a.x-7.*a.y-.4);
      float speckle=.075*sin(p.y*41.+2.*sin(p.x*13.))+.025*sin(p.x*67.-6.*a.y);
      float wetness=smoothstep(-.06,.33,low+speckle);
      vec2 local=abs(p-vec2(-.11,-.80));
      float edge=(1.-smoothstep(2.0,2.28,local.x))*(1.-smoothstep(5.8,6.44,local.y));
      vec3 toEye=normalize(cameraPosition-patchPosition);
      float fresnel=.022+.978*pow(1.-clamp(toEye.y,0.,1.),5.);
      float alpha=wetness*edge*clamp(.07+.72*fresnel,.04,.67);
      if(alpha<.008) discard;
      vec2 screen=vUv.xy/vUv.w;
      float micro=sin(p.x*43.+p.y*29.)*sin(p.y*39.-p.x*12.);
      screen+=vec2(.0007*sin(p.x*21.+4.*p.y),.0016*micro)*(1.-wetness*.58);
      vec4 base=texture2D(tDiffuse,clamp(screen,.001,.999));
    `).replace("blendOverlay( base.rgb, color ), 1.0","base.rgb, alpha");
  // The two almost parallel surfaces have negligible mutual reflections. Avoid
  // spending a second camera pass within either one's offscreen render.
  if(water) {
    for(const [current,other] of [[sheet,water],[water,sheet]]) {
      const render=current.onBeforeRender;
      current.onBeforeRender=function(...args) {
        const prior=other.visible;
        other.visible=false;
        try{return render.apply(this,args);}
        finally{other.visible=prior;}
      };
    }
  }
  mat.needsUpdate=true;
}
