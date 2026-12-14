import * as T from "./three.module.js";

const encoder = new TextEncoder();
const decimal = n => Number(n.toFixed(5));
const crcTable = Uint32Array.from({length:256}, (_,v) => {
  for (let i=0;i<8;i++) v = (v>>>1) ^ ((v&1)?0xedb88320:0);
  return v>>>0;
});

async function zip(entries) {
  const parts=[], central=[];
  let offset=0, directorySize=0;
  for (const [name,bytes] of entries) {
    let crc=0xffffffff;
    for(const b of bytes) crc=(crc>>>8)^crcTable[(crc^b)&255];
    const filename=encoder.encode(name);
    let data=bytes, method=0;
    if(typeof CompressionStream!=="undefined" && name.endsWith(".obj")){
      try {
        data=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
        method=8;
      } catch { data=bytes; }
    }
    const local=new Uint8Array(30+filename.length), localView=new DataView(local.buffer);
    localView.setUint32(0,0x04034b50,true);localView.setUint16(4,20,true);localView.setUint16(8,method,true);
    localView.setUint16(12,33,true);localView.setUint32(14,(crc^0xffffffff)>>>0,true);
    localView.setUint32(18,data.length,true);localView.setUint32(22,bytes.length,true);
    localView.setUint16(26,filename.length,true);local.set(filename,30);
    const record=new Uint8Array(46+filename.length), recordView=new DataView(record.buffer);
    recordView.setUint32(0,0x02014b50,true);recordView.setUint16(4,20,true);record.set(local.subarray(4,28),6);
    recordView.setUint32(42,offset,true);record.set(filename,46);
    parts.push(local,data);central.push(record);offset+=local.length+data.length;directorySize+=record.length;
  }
  const end=new Uint8Array(22), dv=new DataView(end.buffer);
  dv.setUint32(0,0x06054b50,true);dv.setUint16(8,entries.size,true);dv.setUint16(10,entries.size,true);
  dv.setUint32(12,directorySize,true);dv.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:"application/zip"});
}

export async function exportShotObjects(roots,code){
  const entries=new Map(), obj=["# metres; Y up","mtllib materials.mtl"], mtl=[];
  const images=new Map(), materials=new Map(), tasks=[];
  const world=new T.Matrix4(), local=new T.Matrix4(), normalMatrix=new T.Matrix3();
  const point=new T.Vector3(), instanceColor=new T.Color();
  let vertex=1, texCoord=1, normal=1, objectCount=0;
  async function writeTexture(img,path,opacity){
    const canvas=document.createElement("canvas");
    canvas.width=img.naturalWidth||img.width;canvas.height=img.naturalHeight||img.height;
    const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
    if(opacity){
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      for(let i=0;i<pixels.data.length;i+=4){
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=pixels.data[i+3];
        pixels.data[i+3]=255;
      }
      ctx.putImageData(pixels,0,0);
    }
    const imageBlob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("texture")),"image/png"));
    entries.set(path,new Uint8Array(await imageBlob.arrayBuffer()));
  }
  function materialName(mat, tint) {
    if (!mat) return null;
    const key=mat.uuid+"-"+(tint?tint.getHexString():"");
    if(materials.has(key))return materials.get(key);
    const name="material_"+(materials.size+1);materials.set(key,name);
    const color=(mat.color||new T.Color(.18,.18,.18)).clone();
    if(tint)color.multiply(tint);
    mtl.push("newmtl "+name,"Kd "+color.toArray().map(decimal).join(" "),"Ns "+decimal(2+78*(1-(mat.roughness??1))),"illum 2");
    function mapImage(image,slot,alpha=false){
      if(!image)return;
      if(!images.has(image))images.set(image,"tex_"+(images.size+1));
      const id=images.get(image)+(alpha?"_opacity":"");
      if(!tasks.some(job=>job.path===id))tasks.push({path:id,write:()=>writeTexture(image,id+".png",alpha)});
      mtl.push(slot+" "+id+".png");
    }
    const img=(mat.map||mat.emissiveMap)?.image;
    mapImage(img,"map_Kd");
    if(mat.alphaTest>0)mapImage(img,"map_d",true);
    mapImage(mat.normalMap?.image,"norm");
    mapImage(mat.roughnessMap?.image,"map_Pr");
    if(mat.roughness!==undefined)mtl.push("Pr "+decimal(mat.roughness));
    mtl.push("");return name;
  }
  function writeMesh(mesh,matrix,tint,rootName){
    const geometry=mesh.geometry;
    const pos=geometry.getAttribute("position"), uv=geometry.getAttribute("uv"), normals=geometry.getAttribute("normal");
    if(!pos)return;
    normalMatrix.getNormalMatrix(matrix);
    obj.push("o "+rootName+"_"+(++objectCount));
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(matrix);
      obj.push("v "+point.toArray().map(decimal).join(" "));
    }
    if(uv)for(let i=0;i<uv.count;i++)obj.push("vt "+decimal(uv.getX(i))+" "+decimal(uv.getY(i)));
    if(normals)for(let i=0;i<normals.count;i++){
      point.fromBufferAttribute(normals,i).applyNormalMatrix(normalMatrix);
      obj.push("vn "+point.toArray().map(decimal).join(" "));
    }
    const index=geometry.index, length=index?index.count:pos.count;
    const groups=Array.isArray(mesh.material)?geometry.groups:[{start:0,count:length,materialIndex:0}];
    const facePart=i=>(vertex+i)+(uv||normals?"/"+(uv?texCoord+i:""):"")+(normals?"/"+(normal+i):"");
    const corners=matrix.determinant()<0?[0,2,1]:[0,1,2];
    for(const group of groups){
      const mat=Array.isArray(mesh.material)?mesh.material[group.materialIndex]:mesh.material;
      const name=materialName(mat,tint);if(name)obj.push("usemtl "+name);
      for(let i=group.start;i+2<Math.min(length,group.start+group.count);i+=3){
        obj.push("f "+corners.map(c=>facePart(index?index.getX(i+c):i+c)).join(" "));
      }
    }
    vertex+=pos.count;texCoord+=uv?.count||0;normal+=normals?.count||0;
  }
  for(const [name,root] of roots){
    if(!root?.visible)continue;
    root.updateWorldMatrix(true,true);
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      if(!mesh.isInstancedMesh){writeMesh(mesh,mesh.matrixWorld,null,name);return;}
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,local);world.multiplyMatrices(mesh.matrixWorld,local);
        if(mesh.instanceColor)mesh.getColorAt(i,instanceColor);
        writeMesh(mesh,world,mesh.instanceColor?instanceColor:null,name);
      }
    });
  }
  if(!objectCount)throw Error("ช็อตนี้ไม่มีตัวละครหรือพร็อพให้ส่งออก");
  entries.set("shot-"+code+".obj",encoder.encode(obj.join("\n")));
  entries.set("materials.mtl",encoder.encode(mtl.join("\n")));
  entries.set("credits.txt",encoder.encode("Cast head, hands, arms, hairstyles and weighted wardrobe derived from MakeHuman Community system assets (CC0 1.0). The hero complexion includes de-lit detail from the production storyboard frame 10C. https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html\nScale: metres. Up: Y. The OBJ contains the posed visible cast and featured props. Light, lens and mirror effects are simulated by the web renderer."));
  for(const job of tasks)await job.write();
  return zip(entries);
}
