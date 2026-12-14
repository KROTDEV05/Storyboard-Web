import * as T from "./three.module.js";

// Derived from MakeHuman's official CC0 system assets, fitted with its hm08 proxy weights.
// Geometry buffers and decoded colour maps are cached on the CPU. Each stage owns
// its Three resources so disposing a shot cannot invalidate another open camera view.
const hairstyles = {
  hero:"short03",one:"long01",two:"bob01",three:"ponytail01",friend:"ponytail01",
};
const pending = new Map();
const prepared = new Map();
const assetUrl = name => new URL("./cast-hair/"+name,import.meta.url).href;

async function imageAsset(filename) {
  const img=new Image();img.decoding="async";img.src=assetUrl(filename);
  await img.decode();return img;
}
async function readGroom(name) {
  const response=await fetch(assetUrl(name+".bin"));
  if(!response.ok)throw Error("Missing hair mesh "+name);
  const buffer=await response.arrayBuffer(),view=new DataView(buffer);
  const count=view.getUint32(0,true),indexCount=view.getUint32(4,true);
  if(buffer.byteLength!==8+count*10+indexCount*2)throw Error("Incomplete hair mesh");
  const source=new Int16Array(buffer,8,count*5),positions=new Float32Array(count*3),uvs=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    for(let k=0;k<3;k++)positions[i*3+k]=source[i*5+k]/20000;
    uvs[i*2]=source[i*5+3]/20000;uvs[i*2+1]=source[i*5+4]/20000;
  }
  return {positions,uvs,indices:new Uint16Array(buffer,8+count*10,indexCount)};
}

async function loadStyle(style) {
  const [image,normal,flow,cap,locks]=await Promise.all([
    imageAsset(style+".webp"),imageAsset(style+"-normal.webp"),imageAsset(style+"-flow.webp"),
    readGroom(style),style==="short03"?readGroom(style+"-strands"):Promise.resolve(null)]);
  prepared.set(style,{image,normal,flow,cap,locks});
}
export async function prepareHairAssets(characters=Object.keys(hairstyles)) {
  const requested = typeof characters === "string" ? [characters] : characters;
  const styles = new Set(Array.from(requested,character=>hairstyles[character]||hairstyles.hero));
  await Promise.all([...styles].map(style=>{
    if(prepared.has(style)) return;
    if(!pending.has(style)) pending.set(style,loadStyle(style).finally(()=>pending.delete(style)));
    return pending.get(style);
  }));
}
export function makeCastHair(character="hero") {
  const group=new T.Group();
  const asset=prepared.get(hairstyles[character]||hairstyles.hero);
  if(!asset) return group;
  function texture(img,space) {
    const tex=new T.Texture(img);tex.colorSpace=space;tex.anisotropy=4;tex.needsUpdate=true;return tex;
  }
  const material=new T.MeshPhysicalMaterial({
    map:texture(asset.image,T.SRGBColorSpace),
    normalMap:texture(asset.normal,T.NoColorSpace),normalScale:new T.Vector2(.58,.58),
    anisotropyMap:texture(asset.flow,T.NoColorSpace),anisotropy:.58,
    roughness:.60,metalness:0,specularIntensity:.52,ior:1.55,
    side:T.DoubleSide,alphaTest:.39,alphaToCoverage:true,
  });
  function add(source,isFlyaway) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(source.positions,3));
    geometry.setAttribute("uv",new T.BufferAttribute(source.uvs,2));
    geometry.setIndex(new T.BufferAttribute(source.indices,1));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);
    mesh.name=isFlyaway?"hair_fibres":"hair";
    mesh.castShadow=!isFlyaway;mesh.receiveShadow=true;group.add(mesh);
  }
  add(asset.cap,false);
  if(asset.locks)add(asset.locks,true);
  return group;
}
