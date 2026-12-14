import * as T from "./three.module.js";

// MakeHuman CC0 garments use the system rig weights and are fitted to the same body shape as the head.
const url = file => new URL("./cast-wardrobe/" + file, import.meta.url);
const roleOf = character => character === "friend" ? "three" : character === "male" ? "hero" : character;
const rigs = new Map(), images = new Map();
let layoutPromise;

async function loadMeshInfo() {
  const response = await fetch(url("layout.json"));
  if (!response.ok) throw new Error("Cannot load costume measurements");
  return response.json();
}
function readMap(name) {
  if (!images.has(name)) {
    const img = new Image();
    img.src = url(name+".webp").href;
    const ready = img.decode().then(() => img).catch(error => { images.delete(name); throw error; });
    images.set(name, {img, ready});
  }
  return images.get(name).ready;
}
function texture(name, srgb=true) {
  const map=new T.Texture(images.get(name).img);
  map.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
  map.anisotropy=4;map.needsUpdate=true;
  return map;
}
async function loadRole(role) {
  layoutPromise ||= loadMeshInfo().catch(error => {layoutPromise=null;throw error;});
  const layout=(await layoutPromise)[role];
  const names=new Set(layout.meshes.flatMap(item => [item.map,item.normal].filter(Boolean)));
  const [bytes]=await Promise.all([fetch(url(role+".bin")).then(async r=>{
    if(!r.ok) throw Error("Cannot load costume mesh");
    return r.arrayBuffer();
  }),...Array.from(names,readMap)]);
  return {bytes,layout};
}

let gripLoading, fingerJoints, handLip, fingerData;
async function readGrip(){
  if(!gripLoading)gripLoading=Promise.all([fetch(url("finger-joints.json")).then(r=>{if(!r.ok)throw Error("Finger joints");return r.json();}),
    fetch(url("grip.bin")).then(r=>{if(!r.ok)throw Error("Finger weights");return r.arrayBuffer();})])
    .then(([j,b])=>{fingerJoints=j.joints;handLip=j.wrist;fingerData=new Uint8Array(b);}).catch(e=>{gripLoading=null;throw e;});
  return gripLoading;
}
export function prepareWardrobe(chars) {
  const roles=new Set(chars.map(roleOf));
  return Promise.all([readGrip(),...Array.from(roles, role=>{
    if(!rigs.has(role)) {
      const promise=loadRole(role).then(asset=> {rigs.get(role).asset=asset;})
        .catch(error=>{rigs.delete(role);throw error;});
      rigs.set(role,{promise});
    }
    return rigs.get(role).promise;
  })]);
}

const axes=v=>new T.Vector3(...v);
function jointFrame(from,to,targetFrom,targetTo) {
  const axis=to.clone().sub(from), targetAxis=targetTo.clone().sub(targetFrom);
  const along=targetAxis.length()/axis.length();
  axis.normalize();targetAxis.normalize();
  const rot=new T.Quaternion().setFromUnitVectors(axis,targetAxis);
  const m = new T.Matrix4().makeRotationFromQuaternion(rot);
  const e=m.elements, delta=along-1;
  for(let col=0;col<3;col++)for(let row=0;row<3;row++){
    e[col*4+row] += delta*targetAxis.getComponent(row)*axis.getComponent(col);
  }
  const translation=targetFrom.clone().sub(from.clone().applyMatrix4(m));
  m.setPosition(translation);
  return m;
}
function fixedFrame(source, target, rotation=new T.Quaternion()) {
  const m=new T.Matrix4().makeRotationFromQuaternion(rotation);
  return m.setPosition(target.clone().sub(source.clone().applyMatrix4(m)));
}

// Bake this frame's pose into regular geometry. The same vertices drive shadows and OBJ export.
export function dressActor(group, character, scheme, transform, limbs, skinTint) {
  const {bytes,layout}=rigs.get(roleOf(character)).asset;
  const rest=Object.fromEntries(Object.entries(layout.joints).map(([key,value])=>[key,axes(value)]));
  const matrices=[new T.Matrix4()];
  for(const [i,side] of [[0,"R"],[1,"L"]]){
    const {hip,knee,ankle,shoulder,elbow,wrist}=limbs[i];
    matrices.push(jointFrame(rest["sh"+side],rest["el"+side],shoulder,elbow),
      jointFrame(rest["el"+side],rest["wr"+side],elbow,wrist),
      jointFrame(rest["hip"+side],rest["kn"+side],hip,knee),
      jointFrame(rest["kn"+side],rest["an"+side],knee,ankle),
      fixedFrame(rest["an"+side],ankle.clone().add(new T.Vector3(0,-.025,.016))));
  }
  const forearms=[];
  let shirt, exposed;
  for(const item of layout.meshes) {
    const n=item.vertices, base=item.offset;
    const coords=new Int16Array(bytes,base,3*n);
    const tex=new Int16Array(bytes,base+6*n,2*n);
    const ids=new Uint8Array(bytes,base+10*n,4*n);
    const weights=new Uint8Array(bytes,base+14*n,4*n);
    const triangles=new Uint16Array(bytes,base+18*n,item.indices);
    const posed=new Float32Array(n*3);
    const v=new T.Vector3(), w=new T.Vector3();
    function position(i) {
      v.set(coords[i*3]*.0001,coords[i*3+1]*.0001,coords[i*3+2]*.0001);
      let x=0,y=0,z=0;
      for(let j=0;j<4;j++) {
        const idx=4*i+j,k=weights[idx]/255;
        if(!k)continue;
        const bone=ids[idx];
        if(bone===0)w.copy(transform(v.x,v.y,v.z));
        else w.copy(v).applyMatrix4(matrices[bone]);
        x+=k*w.x;y+=k*w.y;z+=k*w.z;
      }
      posed[i*3]=x;posed[i*3+1]=y;posed[i*3+2]=z;
    }
    const arms=[[],[]];
    for(let i=0;i<n;i++){
      position(i);
      for(let j=0;j<4;j++){
        if(!weights[i*4+j])continue;
        const b=ids[i*4+j];if(b===2)arms[0].push(i);else if(b===7)arms[1].push(i);
      }
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute("position",new T.BufferAttribute(posed,3));
    geom.setAttribute("uv",new T.BufferAttribute(Float32Array.from(tex,x=>x/32000),2));
    geom.setIndex(new T.BufferAttribute(triangles,1));geom.computeVertexNormals();
    const color=({shirt:scheme.shirt,jeans:scheme.pants,shoes:0xffffff,skin:skinTint})[item.part];
    const mat=new T.MeshStandardMaterial({map:texture(item.map),color,
      roughness:item.part==="shoes"?.63:item.part==="skin"?.70:.91,side:T.DoubleSide});
    if(item.normal){
      mat.normalMap=texture(item.normal,false);
      mat.normalScale.setScalar(item.part==="shirt"?.58:.53);
    }
    const mesh=new T.Mesh(geom,mat);
    mesh.name=character+"_"+item.part;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    if(item.part==="shirt")shirt=mesh;
    if(item.wristEdges)exposed={geom,edges:item.wristEdges};
    if(arms.some(list=>list.length))forearms.push({geom,position,arms});
  }
  finishShirt(group,shirt,character,transform);
  if(scheme.carryBag) shoulderBag(group,transform);
  const last=[new T.Vector3(Infinity,0,0),new T.Vector3(Infinity,0,0)], rotation=[new T.Quaternion(),new T.Quaternion()];
  return (side,wrist,hand)=>{
    const i=side<0?0:1, s=side<0?"R":"L";
    if(last[i].distanceToSquared(wrist)<1e-12 && (!hand || Math.abs(rotation[i].dot(hand.quaternion))>1-1e-10))return;
    if(hand)rotation[i].copy(hand.quaternion);
    last[i].copy(wrist);
    matrices[i===0?2:7]=jointFrame(rest["el"+s],rest["wr"+s],limbs[i].elbow,wrist);
    for(const {geom,position,arms} of forearms) {
      if(!arms[i].length)continue;
      for(const vtx of arms[i])position(vtx);
      geom.attributes.position.needsUpdate=true;
      if(geom===exposed?.geom && hand) {
        exposed.joined ||= new Map();
        exposed.joined.set(i,seamWrist(geom,exposed.edges[i],hand,wrist,limbs[i].elbow));
        geom.computeVertexNormals();
        for(const stitch of exposed.joined.values())stitch();
      }
      else geom.computeVertexNormals();
      geom.computeBoundingSphere();
    }
  };
}


// Both surfaces come from the same MakeHuman body. Match their open loops after pronation
// so bent wrists remain one continuous surface, including in a close shot in front of a mirror.
function seamWrist(arm, indices, hand, wrist, elbow) {
  const fore=arm.attributes.position, palm=hand.geometry.attributes.position;
  const palmNormals=hand.geometry.attributes.normal;
  function knots(list, positions, isHand) {
    const points=new Map();
    for(const i of list){
      const p=new T.Vector3().fromBufferAttribute(positions,i);
      const key=p.toArray().map(n=>Math.round(n*10000)).join(",");
      if(points.has(key)){points.get(key).ids.push(i);continue;}
      if(isHand)p.applyQuaternion(hand.quaternion).add(hand.position);
      points.set(key,{p,ids:[i]});
    }
    return [...points.values()];
  }
  const a=knots(indices,fore,false),b=knots(handLip,palm,true);
  const center=values=>values.reduce((c,k)=>c.add(k.p),new T.Vector3()).multiplyScalar(1/values.length);
  const ca=center(a),cb=center(b), direction=wrist.clone().sub(elbow).normalize();
  const palmAxis=new T.Vector3(0,-1,0).applyQuaternion(hand.quaternion);
  const axis=direction.clone().add(palmAxis).normalize();
  const across=Math.abs(axis.z)<.8?new T.Vector3(0,0,1):new T.Vector3(1,0,0);
  across.addScaledVector(axis,-axis.dot(across)).normalize();
  const up=axis.clone().cross(across);
  for(const [curve,c] of [[a,ca],[b,cb]]){
    for(const k of curve){const d=k.p.clone().sub(c);k.angle=Math.atan2(d.dot(up),d.dot(across));}
    curve.sort((p,q)=>p.angle-q.angle);
  }
  let best=0,score=Infinity;
  for(let start=0;start<b.length;start++){
    let cost=0;
    for(let j=0;j<a.length;j++)cost+=a[j].p.distanceToSquared(b[(start+Math.round(j*b.length/a.length))%b.length].p);
    if(cost<score){score=cost;best=start;}
  }
  for(let j=0;j<a.length;j++){
    const k=a[j],q=b[(best+Math.round(j*b.length/a.length))%b.length];
    for(const id of k.ids)fore.setXYZ(id,q.p.x,q.p.y,q.p.z);
    k.dst=q;
  }
  return ()=>{
    const normal=arm.attributes.normal;
    // Smooth the two cut surfaces with the same normals on both sides of the join.
    const inv=hand.quaternion.clone().invert();
    for(const k of a){
      const n=new T.Vector3().fromBufferAttribute(palmNormals,k.dst.ids[0]).applyQuaternion(hand.quaternion);
      const ax=new T.Vector3().fromBufferAttribute(normal,k.ids[0]);
      const joined=n.add(ax).normalize();
      for(const id of k.ids)normal.setXYZ(id,joined.x,joined.y,joined.z);
      const handN=joined.applyQuaternion(inv);
      for(const id of k.dst.ids)palmNormals.setXYZ(id,handN.x,handN.y,handN.z);
    }
    normal.needsUpdate=true;palmNormals.needsUpdate=true;
  };
}

function fabricMesh(group,geometry,material,name) {
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  return mesh;
}

function finishShirt(group,shirt,character,transform) {
  if(character==="one")return;
  // Place the buttons on the actually posed shirt; their highlights rotate with the placket.
  const ray=new T.Raycaster(),up=new T.Vector3(0,1,0);
  const buttonMat=new T.MeshStandardMaterial({color:character==="hero"||character==="friend"?0xe0dacc:0x4a4340,roughness:.48});
  const buttonGeo=new T.CylinderGeometry(.0046,.0043,.0019,10);
  let used=false;
  for(const h of [1.046,1.109,1.172,1.238,1.303,1.369,1.432]){
    const origin=transform(.003,h,.28);
    const forward=transform(.003,h,-.14).sub(origin).normalize();
    ray.set(origin,forward);
    const hit=ray.intersectObject(shirt)[0];
    if(!hit)continue;
    const mesh=fabricMesh(group,buttonGeo,buttonMat,"shirt_button");
    mesh.position.copy(hit.point).addScaledVector(forward,-.0016);
    mesh.quaternion.setFromUnitVectors(up,hit.normal || hit.face.normal);
    used=true;
  }
  if(!used){buttonGeo.dispose();buttonMat.dispose();}
}

function shoulderBag(group, transform) {
  const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
  const ctx=canvas.getContext("2d");ctx.fillStyle="#b5b4b0";ctx.fillRect(0,0,128,128);
  for(let n=0;n<128;n+=2){
    ctx.fillStyle=n%4?"rgba(40,42,41,.25)":"rgba(240,238,232,.2)";
    ctx.fillRect(0,n,128,1);ctx.fillRect(n,0,1,128);
  }
  const cloth=new T.CanvasTexture(canvas);cloth.wrapS=cloth.wrapT=T.RepeatWrapping;cloth.repeat.set(2,7);cloth.colorSpace=T.SRGBColorSpace;
  const fabric=new T.MeshStandardMaterial({color:0x464541,map:cloth,roughness:.94,side:T.DoubleSide});
  // The strap passes around the left clavicle and crosses the chest to the opposite hip.
  const path=[[-.217,.91,.028],[-.175,1.025,.100],[-.055,1.206,.155],[.066,1.381,.151],
    [.128,1.478,.066],[.139,1.481,-.016],[.154,1.442,-.103],[.088,1.305,-.132],
    [-.054,1.152,-.141],[-.176,.955,-.097],[-.218,.909,-.075]];
  const curve=new T.CatmullRomCurve3(path.map(p=>transform(...p)));
  const pos=[],uv=[],idx=[];
  for(let i=0;i<=40;i++){
    const t=i/40,c=curve.getPoint(t),tangent=curve.getTangent(t);
    const width=new T.Vector3(1,0,0).addScaledVector(tangent,-tangent.x).normalize().multiplyScalar(.0165);
    pos.push(...c.clone().sub(width).toArray(),...c.clone().add(width).toArray());uv.push(0,t,1,t);
    if(i<40){const j=i*2;idx.push(j,j+1,j+2,j+1,j+3,j+2);}
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute("position",new T.Float32BufferAttribute(pos,3));geom.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geom.setIndex(idx);geom.computeVertexNormals();
  fabricMesh(group,geom,fabric,"bag_strap");
  const bag=new T.Group();group.add(bag);bag.position.copy(transform(-.223,.906,-.027));bag.rotation.set(.04,-.04,-.13);
  const contour=new T.Shape();
  contour.moveTo(-.108,.087);contour.quadraticCurveTo(-.119,.084,-.12,.067);contour.lineTo(-.122,-.076);
  contour.quadraticCurveTo(-.121,-.115,-.088,-.12);contour.lineTo(.084,-.119);contour.quadraticCurveTo(.119,-.118,.122,-.084);
  contour.lineTo(.118,.06);contour.quadraticCurveTo(.115,.088,.085,.089);contour.closePath();
  const pouch=new T.ExtrudeGeometry(contour,{depth:.059,bevelEnabled:true,bevelThickness:.009,bevelSize:.009,bevelSegments:3,curveSegments:6});
  const mesh=fabricMesh(bag,pouch,fabric,"canvas_satchel");mesh.rotation.y=-Math.PI/2;mesh.position.x=.024;
  const flap=fabricMesh(bag,new T.BoxGeometry(.008,.076,.221),fabric,"bag_flap");
  flap.position.set(-.053,.049,-.004);flap.rotation.z=.045;
  const metal=new T.MeshStandardMaterial({color:0x676965,metalness:.66,roughness:.39});
  const zip=fabricMesh(bag,new T.CapsuleGeometry(.003,.020,3,6),metal,"zip_pull");
  zip.position.set(-.059,.043,.093);
}

// Small analog watch worn by the first woman. Its band follows her forearm, including the wiping pose.
export function wristWatch(group, wrist, elbow, dorsum) {
  const y=wrist.clone().sub(elbow).normalize();
  const z=dorsum.clone().addScaledVector(y,-dorsum.dot(y)).normalize();
  const x=y.clone().cross(z).normalize();
  const watch=new T.Group();group.add(watch);
  watch.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  watch.position.copy(wrist).addScaledVector(y,-.018);
  const leather=new T.MeshStandardMaterial({color:0x574840,roughness:.64, side:T.DoubleSide});
  const steel=new T.MeshStandardMaterial({color:0xb6a692,metalness:.70,roughness:.31});
  const face=new T.MeshStandardMaterial({color:0xe4decb,roughness:.31});
  const casing=fabricMesh(watch,new T.CylinderGeometry(.013,.013,.0042,24),steel,"watch_case");
  casing.position.z=.024;casing.rotation.x=Math.PI/2;
  const dial=fabricMesh(watch,new T.CircleGeometry(.0109,24),face,"watch_face");dial.position.z=.02635;
  const band=fabricMesh(watch,new T.CylinderGeometry(1,1,.012,28,1,true),leather,"watch_band");
  band.scale.set(.0275,1,.0228);
  const minute=fabricMesh(watch,new T.BoxGeometry(.0014,.008,.00056),leather,"watch_hands");
  minute.position.set(-.0024,.0024,.02665);minute.rotation.z=.72;
}

// Skin three phalanges per digit against precise points on the handset.
// Contact is authored in the frame of the device and consequently remains correct while the glass rotates.
export function fitContactFingers(hand,side,center,halfWidth,halfHeight,horizontal,vertical,normal) {
  if(hand.userData.hasContactFingers)return;
  const pos=hand.geometry.getAttribute("position"), count=pos.count;
  if(fingerData.length!==count*8)return;
  hand.userData.hasContactFingers=true;
  const inv=hand.quaternion.clone().invert();
  const intoHand=point=>point.sub(hand.position).applyQuaternion(inv);
  const toHand=(u,v,n)=>intoHand(center.clone().addScaledVector(horizontal,side*u).addScaledVector(vertical,v).addScaledVector(normal,n));
  const unit=(u,v,n)=>horizontal.clone().multiplyScalar(side*u).addScaledVector(vertical,v).addScaledVector(normal,n).applyQuaternion(inv).normalize();
  const lengths=fingerJoints;
  const shifts=[.007,.040,.050,.042,.027];
  const levels=[.010,.020,.006,-.007,-.019];
  const transforms=[new T.Matrix4()];
  for(let f=0;f<5;f++){
    const src=lengths[f].map(([x,y,z])=>new T.Vector3(x*side,y,z));
    const first=src[0], thumb=f===0;
    const len1=src[1].distanceTo(first), len2=src[2].distanceTo(src[1]), len3=src[3].distanceTo(src[2]);
    const tip=toHand(-halfWidth+shifts[f], levels[f]-(halfHeight>.06?.01:0),thumb?.009:-.009);
    const lastAxis=thumb?unit(1,.06,-.16):unit(.91,.06,.27);
    const dip=tip.clone().addScaledVector(lastAxis,-len3);
    // The pad rests on glass/back; the middle joint bends away from the hard surface.
    const span=dip.clone().sub(first), distance=span.length(), axis=span.normalize();
    const reach=T.MathUtils.clamp(distance,Math.abs(len1-len2)+.0005,len1+len2-.0004);
    const anchor=first.clone().addScaledVector(axis,reach);
    const along=(len1*len1-len2*len2+reach*reach)/(2*reach), lateral=Math.sqrt(Math.max(0,len1*len1-along*along));
    const hinge=thumb?unit(-.77,.07,.64):unit(-.11,.03,-1);
    hinge.addScaledVector(axis,-hinge.dot(axis)).normalize();
    const pip=first.clone().addScaledVector(axis,along).addScaledVector(hinge,lateral);
    const target=[first,pip,anchor,tip];
    for(let j=0;j<3;j++)transforms.push(jointFrame(src[j],src[j+1],target[j],target[j+1]));
  }
  const v=new T.Vector3(), out=new T.Vector3(), temp=new T.Vector3();
  for(let i=0;i<count;i++) {
    v.fromBufferAttribute(pos,i);out.set(0,0,0);
    for(let j=0;j<4;j++){
      const at=i*4+j,w=fingerData[count*4+at]/255;
      if(w)out.addScaledVector(temp.copy(v).applyMatrix4(transforms[fingerData[at]]),w);
    }
    pos.setXYZ(i,out.x,out.y,out.z);
  }
  pos.needsUpdate=true;hand.geometry.computeVertexNormals();hand.geometry.computeBoundingSphere();
}
