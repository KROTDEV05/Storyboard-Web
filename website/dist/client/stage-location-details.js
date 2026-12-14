import * as T from "./three.module.js";
import {fitSurface,metricUV,muralTexture,geographicPlate} from "./stage-surface-scans.js";

function surface(color,roughness=.86) {
  return new T.MeshStandardMaterial({color,roughness});
}

function box(parent,mat,x,y,z,w,h,d) {
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
  mesh.position.set(x,y,z);
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);metricUV(mesh,mat);return mesh;
}

export function fitPracticalSteps(stage) {
  const root=new T.Group();
  root.position.set(-.75,0,-.45);
  root.rotation.y=-.70;
  stage.add(root);
  const concrete=surface(0x827e72),wet=surface(0x8a8479),wall=surface(0x777565),steel=surface(0x444842,.52);
  fitSurface(concrete,"paving",{tint:0x9d9b92,strength:.56});
  fitSurface(wet,"paving",{wet:true,tint:0xa39e90,strength:.48});
  fitSurface(wall,"weather",{tint:0xa4ad9d,strength:1.15});
  // The person sits on the outer edge of the landing. The flight descends to
  // the side, keeping all three risers out of the feet and the through-route.
  box(root,concrete,.02,.225,-.38,1.08,.45,.98);
  for(let i=0;i<3;i++){
    const height=.455-i*.152,x=i===0?.02:-.52-(i-.5)*.30,w=i===0?1.08:.30;
    if(i)box(root,concrete,x,height*.5,-.38,w,height,.98);
    box(root,wet,x,height+.007,-.37,w+.015,.014,.98);
    box(root,concrete,x,height-.012,.12,w+.017,.023,.027);
  }
  // The upper flight rises behind the landing, as seen in the storyboard.
  for(let i=0;i<5;i++) {
    const h=.455+(i+1)*.16;
    box(root,concrete,.04,h*.5,-1.02-i*.29,1.29,h,.29);
    box(root,wet,.04,h+.007,-1.015-i*.29,1.29,.014,.30);
  }
  box(root,wall,.78,1.53,-1.08,.20,3.06,2.81);
  box(root,wall,-.97,1.70,-2.58,4.35,3.40,.17);
  const v=a=>new T.Vector3(...a);
  const rod=(a,b,d)=>{
    const va=v(a),vb=v(b),diff=vb.clone().sub(va);
    const mesh=new T.Mesh(new T.CylinderGeometry(d/2,d/2,diff.length(),8),steel);
    mesh.position.copy(va.add(vb).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(v([0,1,0]),diff.normalize());
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  };
  rod([.616,.91,-.08],[.616,2.18,-2.42],.045);
  for(const [z,h] of [[-.16,.96],[-1.22,1.53],[-2.32,2.12]])rod([.62,h-.05,z],[.705,h-.13,z],.025);
  const housing=surface(0x686d65,.62);
  const glass=new T.MeshStandardMaterial({color:0xd7e4df,emissive:0xe0f0e9,roughness:.35});
  const fixture=new T.Group();fixture.position.set(.25,1.83,-.88);fixture.rotation.z=.02;root.add(fixture);
  box(fixture,housing,-.27,0,0,.81,.083,.094); 
  box(fixture,glass,-.27,-.026,.058,.72,.034,.035);
  for(const x of [-.65,.11])box(fixture,steel,x,-.003,.04,.030,.069,.078);
  const source=new T.PointLight(0xdce8dc,0,4,2);
  source.position.set(-.02,1.78,-.81);root.add(source);
  return level=>{glass.emissiveIntensity=level*3.0;source.intensity=level*3.7;};
}

export function shophouseForeground(stage,kit,talat,phase) {
  const map=talat?muralTexture():null;
  if(map) {
    const mat=new T.MeshStandardMaterial({map,roughness:.93,alphaTest:.12,color:0xe1dcd2});
    const panel=new T.Mesh(new T.PlaneGeometry(1.92,1.93),mat);
    panel.position.set(-2.034,1.27,-2.69);
    panel.rotation.y=Math.PI/2;panel.receiveShadow=true;stage.add(panel);
    kit.box(0x8a897a,-2.11,.20,-2.69,.19,.40,2.09);
  }
  const glowing=phase!=="day", lights=[];
  // Practical lights occupy the shop depth; no light hangs across the actors' path.
  for(const [x,y,z,rad] of [[1.76,2.29,-1.6,.115],[-1.70,2.45,-5.12,.105],[1.64,2.34,-8.06,.092],[-1.73,2.48,-10.28,.074]]) {
    const c=talat?0xb74b32:0xddba83;
    const shell=new T.MeshStandardMaterial({color:c,emissive:talat?0xff5829:0xffc78f,emissiveIntensity:.14,roughness:.86});
    const shape=new T.SphereGeometry(1,22,18);
    const v=shape.attributes.position;
    for(let i=0;i<v.count;i++){
      const y=v.getY(i),reed=1-.035*Math.pow(Math.cos(y*27),7);
      v.setXYZ(i,v.getX(i)*reed,y,v.getZ(i)*reed);
    }
    shape.computeVertexNormals();
    const shade=new T.Mesh(shape,shell);
    shade.scale.set(rad,rad*.94,rad);shade.position.set(x,y,z);
    shade.castShadow=false;shade.receiveShadow=true;stage.add(shade);
    kit.rod(0x574b39,[x,y+rad*.91,z],[x,y+.35,z],.012);
    kit.rod(0x574b39,[x,y+.35,z],[Math.sign(x)*2.15,y+.40,z],.018);
    kit.piece("pipe",0x6c5240,[x,y+rad*.88,z],[rad*.70,.017,rad*.70]);
    kit.piece("pipe",0x99663d,[x,y-rad*.91,z],[rad*.63,.015,rad*.63]);
    if(talat)kit.rod(0x87452c,[x,y-rad*.94,z],[x+.015,y-rad*1.55,z],.012);
    lights.push(shell);
  }
  return level=>{for(const lamp of lights)lamp.emissiveIntensity=.045+(glowing?1.8:.42)*level;};
}

export function dressBridge(stage,kit,palette,room,phase) {
  // For distant scenery geometry is kept to the apparent scale of the view
  // through the actual balcony opening, referenced to the Rama VIII bank photo.
  const old=stage.children.filter(m=>m.material===palette.bridge);
  if(!old.length)return;
  for(const mesh of old)mesh.visible=false;
  const center=room?-4.30:1.8, z=room?-9.47:-8.18, deck=.54, x=center-.38;
  const concrete=phase==="night"?0xc3b99f:0xa7a39a;
  kit.box(0x777c79,center,deck,z,6.26,.092,.31);
  kit.box(0xb0aba0,center,deck+.062,z+.142,6.25,.045,.035);
  for(const dx of [-2.94,2.66])kit.box(concrete,center+dx,.14,z,.085,.72,.17);
  kit.box(concrete,x,1.53,z,.123,2.11,.14,[0,0,-.040]);
  kit.box(0xb6986f,x+.024,1.38,z+.001,.132,.080,.151,[0,0,-.040]);
  kit.piece("pebble",0x957549,[x+.045,2.668,z],[.083,.154,.073]);
  const night=phase==="night";
  const pin=new T.MeshStandardMaterial({color:0xe8c294,emissive:0xffba70,emissiveIntensity:night?1.3:.12,roughness:.48});
  for(const dir of [-1,1]){
    const reach=dir<0?2.15:3.36;
    for(let i=0;i<13;i++){
      const u=i/12, anchor=[x+dir*(.38+u*reach),deck+.085,z+.076], top=[x+.02+u*.028,1.37+u*1.19,z+.029];
      kit.rod(night?0xb3a38c:0x797d7b,anchor,top,.0095);
    }
  }
  for(let i=0;i<14;i++){
    const xx=center-2.95+i*.448;
    kit.rod(0x60645c,[xx,deck+.075,z-.12],[xx,deck+.19,z-.12],.0110);
    kit.piece("pebble",0xffffff,[xx,deck+.19,z-.103],[.031,.022,.021],undefined,pin);
  }
}

export function photographicRiverfront(stage,kit,palette,room,night) {
  const bank=geographicPlate("riverfront"),towers=night?geographicPlate("night-towers"):null;
  if(!bank) return false;
  // The strip is the far bank from the project's own location photo. The near
  // river, rooftops, rail and bridge stay as distinct objects for camera parallax.
  for(const m of stage.children) {
    if(m.position.z< -7.5 && [palette.distant,palette.horizon,palette.window].includes(m.material))m.visible=false;
  }
  const center=room?-4.3:1.8,z=room?-13.7:-12.8;
  const dayTint=new T.Color(night?0x676878:0xf0e8d3);
  const bankMat=new T.MeshBasicMaterial({map:bank,color:dayTint,alphaTest:.14,side:T.DoubleSide,depthWrite:true});
  const water=new T.MeshStandardMaterial({color:night?0x202b32:0x737f78,roughness:.29,metalness:.38});
  box(stage,water,center,-.663,z+2.28,38,.08,8.6);
  for(let i=-2;i<=2;i++) {
    const mesh=new T.Mesh(new T.PlaneGeometry(8.6,1.63),bankMat);
    mesh.position.set(center+i*8.52,.17, z-(i%2===0?.24:0));
    if(i%2) mesh.scale.x=-1;
    stage.add(mesh);
  }
  if(towers) {
    const mat=new T.MeshBasicMaterial({map:towers,color:0xfff3e3,alphaTest:.18,side:T.DoubleSide});
    mat.color.multiplyScalar(1.85);
    for(const [dx,dy,w,h] of [[-2.9,1.33,5.84,2.65],[7.7,.90,4.6,2.03]]) {
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
      mesh.position.set(center+dx,dy,z-2.13);stage.add(mesh);
    }
  }
  const light=new T.MeshStandardMaterial({color:0xf2b779,emissive:0xffb369,emissiveIntensity:night?2.0:.05});
  for(let i=0;i<44;i++) {
    const x=center-12+i*.57;
    if((i*13)%7<4)kit.piece("pebble",0xffe8ba,[x,-.09+.083*(i%3),z+.03],[.037+.008*(i%4),.028,.024],undefined,light);
  }
  if(room){
    // Neighbouring zinc and clay roofs sit below the balcony line rather than
    // ending the world in a grey void between its balusters.
    for(let i=0;i<8;i++){
      const cx=center-6.24+i*1.73,cz=-6.88-(i%3)*.36,top=-.12+.068*(i%3);
      kit.box(i%2===0?0x96948a:0x91897d,cx,top-.53,cz,1.58,1.0,1.1);
      for(const side of [-1,1]){
        const roof=i%3?0x8d7365:0x857c6b;
        kit.box(roof,cx,top+.078,cz+side*.338,1.75,.047,.728,[side*.19,0,0]);
        for(let j=0;j<9;j++)kit.rod(i%3?0x988273:0x8b877a,[cx-.72+j*.18,top+.145,cz],[cx-.72+j*.18,top+.012,cz+side*.69],.013);
      }
    }
  }
  return true;
}

export function canalPassageEnd(stage,kit,palette) {
  for(const m of stage.children) {
    if(m.position.z < -7.2 && [palette.distant,palette.horizon,palette.window].includes(m.material))m.visible=false;
  }
  // At the bend the waterside walk passes low shopfronts and a narrow cross
  // bridge. This closes the visual horizon without blocking the actor's path.
  const endWall=surface(0xaaa28f);fitSurface(endWall,"weather",{tint:0xb4b7a8,strength:.70});
  const frontage=[[-4.20,3.34,3.14],[-1.19,3.64,2.74],[1.48,3.05,2.52]];
  const lamp=new T.MeshStandardMaterial({color:0xc6b5a0,emissive:0xffbd7f,emissiveIntensity:1.2,roughness:.65});
  for(let i=0;i<frontage.length;i++) {
    const [x,h,w]=frontage[i],z=-13.18-i*.085;
    box(stage,endWall,x,h/2,z,w,h,.48);
    kit.box(0x60564b,x,h+.055,z,w+.18,.120,.63);
    kit.box(0x514e45,x,.94,z+.265,w*.61,1.88,.065);
    for(let k=0;k<13;k++)kit.box(i===0?0x69665a:0x53615a,x,.14+.132*k,z+.301,w*.59,.045,.032);
    kit.box(i===1?0x887157:0x62736a,x,2.09,z+.51,w*.87,.072,.64,[-.15,0,0]);
    for(const d of [-.27,.27]){
      kit.box(0x474e46,x+w*d,2.69,z+.265,w*.24,.68,.062);
      kit.box(i===1?0xc4a584:0x62716b,x+w*d,2.69,z+.302,w*.208,.62,.015,undefined,i===1?lamp:kit.glass);
      kit.box(0x6b6a60,x+w*d,2.66,z+.321,.023,.65,.023);
      kit.box(0x66665c,x+w*d,2.66,z+.328,w*.22,.029,.023);
    }
    if(i%2===0) {
      kit.rod(0x554e44,[x+.28,2.08,z+.42],[x+.28,1.86,z+.42],.017);
      kit.piece("pebble",0xffffff,[x+.28,1.83,z+.42],[.085,.12,.085],undefined,lamp);
    }
  }
  kit.box(0x8a8a79,5.82,.20,-10.39,7.45,.25,1.15);
  for(const z of [-10.95,-9.85]){
    kit.rod(0x6e746e,[2.15,.98,z],[9.54,.98,z],.045);
    for(let i=0;i<10;i++)kit.rod(0x6f756e,[2.18+i*.814,.29,z],[2.18+i*.814,.97,z],.029);
  }
}
