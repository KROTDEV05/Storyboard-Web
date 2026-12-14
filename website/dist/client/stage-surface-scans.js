import * as T from "./three.module.js";

const physicalSize={wall:4,weather:1.8,asphalt:4.04,paving:1.8,wood:1.5,cloth:.5};
const images=new Map(), pending=new Map();
const url=name=>new URL("./set-surfaces/"+name+".webp",import.meta.url).href;

function load(name) {
  if(images.has(name)) return;
  if(!pending.has(name)) {
    const img=new Image();
    img.decoding="async"; img.src=url(name);
    pending.set(name,img.decode().then(()=>{images.set(name,img);}).catch(()=>{}).finally(()=>pending.delete(name)));
  }
  return pending.get(name);
}

function surfaceKeys(name,wet) {
  const base=wet?name+"-wet":name;
  return [base+"-color",name+"-normal",base+"-rough"];
}

export async function prepareSetSurfaces(config) {
  const loc=config.loc, wet=config.atmosphere==="night" || config.light==="กลางคืน" || config.scene==="puddle";
  const keys=loc==="room" ? [...surfaceKeys("wall"),...surfaceKeys("wood"),...surfaceKeys("cloth"),...surfaceKeys("paving")] :
    ["rama8","park","canal"].includes(loc) ? [...surfaceKeys("paving",wet),...surfaceKeys("weather")] :
    [...surfaceKeys("asphalt",wet),...surfaceKeys("weather"),"mural"];
  if(loc==="canal" && ["06B","09B"].includes(config.code)) keys.push(...surfaceKeys("paving"));
  if(loc==="room"||loc==="rama8") {keys.push("riverfront");if(wet)keys.push("night-towers");}
  await Promise.all([...new Set(keys)].map(load));
}

function texture(name,color) {
  const image=images.get(name);
  if(!image) return null;
  const map=new T.Texture(image);
  map.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;map.needsUpdate=true;
  return map;
}

export function fitSurface(mat,name,{wet=false,tint=0xffffff,strength=.68,roughness=1}={}) {
  const keys=surfaceKeys(name,wet);
  if(!keys.every(k=>images.has(k)))return false;
  const oldTextures=new Set([mat.map,mat.bumpMap,mat.normalMap,mat.roughnessMap]);
  oldTextures.forEach(t=>t?.dispose());
  mat.bumpMap=null;
  mat.map=texture(keys[0],true);
  mat.normalMap=texture(keys[1],false);
  mat.roughnessMap=texture(keys[2],false);
  mat.normalScale.setScalar(strength);
  mat.roughness=roughness;mat.metalness=0;
  mat.color.setHex(tint);
  mat.userData.scanSize=physicalSize[name];
  mat.needsUpdate=true;
  return true;
}

// Assign a metre-scaled planar projection on each actual box face. Equal world
// distances now cover equal texel ranges on a small pier and on a 14 m floor.
export function metricUV(mesh,material) {
  const size=material?.userData.scanSize;
  if(!size || mesh.geometry?.type!=="BoxGeometry") return;
  const positions=mesh.geometry.getAttribute("position");
  const normals=mesh.geometry.getAttribute("normal"),uv=mesh.geometry.getAttribute("uv");
  const p=new T.Vector3(),n=new T.Vector3();
  mesh.updateWorldMatrix(true,false);
  const inverseTranspose=new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for(let i=0;i<uv.count;i++) {
    p.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
    n.fromBufferAttribute(normals,i).applyNormalMatrix(inverseTranspose);
    if(Math.abs(n.y)>.65)uv.setXY(i,p.x/size,-p.z/size);
    else if(Math.abs(n.z)>Math.abs(n.x))uv.setXY(i,p.x*Math.sign(n.z)/size,p.y/size);
    else uv.setXY(i,-p.z*Math.sign(n.x)/size,p.y/size);
  }
  uv.needsUpdate=true;
}

export function muralTexture() {return geographicPlate("mural");}
export function geographicPlate(name) {
  const map=texture(name,true);
  if(map)map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  return map;
}

// Architectural instances with long, narrow dimensions require a real-world
// UV phase across adjacent bays. Bake only the small number of wall/floor boxes.
export function mergeScannedBoxes(source,original,matrices,colors) {
  const position=[],normal=[],uv=[],rgb=[],indices=[];
  const p=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
  const pos=source.getAttribute("position"),nor=source.getAttribute("normal");
  const size=original.userData.scanSize;
  for(let k=0;k<matrices.length;k++){
    const m=matrices[k],col=colors[k],off=position.length/3;nm.getNormalMatrix(m);
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(m);n.fromBufferAttribute(nor,i).applyNormalMatrix(nm);
      position.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);rgb.push(col.r,col.g,col.b);
      if(Math.abs(n.y)>.65)uv.push(p.x/size,-p.z/size);
      else if(Math.abs(n.z)>Math.abs(n.x))uv.push(p.x*Math.sign(n.z)/size,p.y/size);
      else uv.push(-p.z*Math.sign(n.x)/size,p.y/size);
    }
    for(const i of source.index.array)indices.push(off+i);
  }
  const geo=new T.BufferGeometry();
  for(const [key,values,itemSize] of [["position",position,3],["normal",normal,3],["color",rgb,3],["uv",uv,2]]){
    geo.setAttribute(key,new T.Float32BufferAttribute(values,itemSize));
  }
  geo.setIndex(indices);geo.computeBoundingSphere();
  const mat=original.clone();mat.vertexColors=true;
  const mesh=new T.Mesh(geo,mat);mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
