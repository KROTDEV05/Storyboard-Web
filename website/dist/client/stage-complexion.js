import * as T from "./three.module.js";

const images = {};
let ready;
const sexOf = id => id === "hero" || id === "male" ? "male" : "female";

export function prepareComplexion() {
  if (!ready) {
    ready = Promise.all(["male","female"].flatMap(sex => ["complexion","skin-detail"].map(async kind => {
      const img = new Image();
      img.decoding = "async";
      img.src = new URL("./cast/"+sex+"-"+kind+".webp", import.meta.url).href;
      await img.decode();
      images[sex+kind] = img;
    }))).catch(error => { ready = null; throw error; });
  }
  return ready;
}

function skinTexture(character,kind) {
  const texture = new T.Texture(images[sexOf(character)+kind]);
  texture.colorSpace = kind === "complexion" ? T.SRGBColorSpace : T.NoColorSpace;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}

export function complexion(character) {
  const tint={hero:0xddbba4,one:0xddc0af,two:0xd6b29e,three:0xcca78e,friend:0xdcc0a8};
  const detail=skinTexture(character,"skin-detail");
  return new T.MeshPhysicalMaterial({
    color:tint[character] ?? tint.hero, map:skinTexture(character,"complexion"),
    roughness:1,roughnessMap:detail,bumpMap:detail,bumpScale:.00026,
    ior:1.40,specularIntensity:.66,metalness:0,
    sheen:.09,sheenRoughness:.76,sheenColor:0xbba097
  });
}

// Small cast-specific changes retain the lid openings, neck cut and scalp fit.
export function shapeFace(geometry,character,lookingDown=false,eyes) {
  const traits={hero:[-.0013,.0015,.0011],one:[.0013,-.0018,.0009],
    two:[.0042,-.0038,.0022],three:[-.0032,.0021,-.0016],friend:[-.0005,.0009,.0002]};
  const [width,length,cheek] = traits[character] ?? traits.hero;
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const gate=T.MathUtils.smoothstep(z,.015,.065);
    const jaw=Math.exp(-(((y+.067)/.031)**2));
    const mid=Math.exp(-(((y+.021)/.021)**2)-((Math.abs(x)-.052)/.025)**2);
    let lidDrop=0, forward=0;
    if(lookingDown && z>eyes.z) {
      const dx=(Math.abs(x)-eyes.x)/eyes.rx, dy=(y-eyes.y)/eyes.ry;
      const nasal=T.MathUtils.smoothstep(1-Math.abs(dx),0,.43);
      const orbital=Math.exp(-((dy-.17)**2)/.24);
      lidDrop=(.00030+.00120*T.MathUtils.smoothstep(dy,-.23,.20))*nasal*orbital;
      // Lids slide over the cornea as the gaze lowers; the upper lid shadows the upper iris.
      const dz=1-dx*dx-dy*dy, newDy=dy-lidDrop/eyes.ry;
      const next=1-dx*dx-newDy*newDy;
      if(dz>0&&next>0) forward=eyes.rz*(Math.sqrt(next)-Math.sqrt(dz));
    }
    pos.setXYZ(i,x+width*jaw*Math.tanh(x/.027)*gate, y-length*jaw*gate-lidDrop,z+cheek*mid*gate+forward);
  }
  geometry.computeVertexNormals();
  return geometry;
}

let irisImage;
function eyePigment() {
  if(!irisImage) {
    const canvas=document.createElement("canvas"); canvas.width=512;canvas.height=256;
    const ctx=canvas.getContext("2d"), image=ctx.createImageData(canvas.width,canvas.height);
    for(let y=0;y<256;y++)for(let x=0;x<512;x++){
      const horizontal=(x+.5-128)*Math.PI/256, vertical=(128-y-.5)*Math.PI/256;
      const z=Math.cos(horizontal)*Math.cos(vertical);
      const angle=Math.acos(Math.min(1,Math.max(-1,z)));
      const polar=Math.atan2(Math.sin(vertical),Math.sin(horizontal)*Math.cos(vertical));
      const r=angle/.411;
      let rgb;
      if(r<1.04) {
        const fiber=.52*Math.sin(93*polar+4.6*r+1.8*Math.sin(polar*13))+
          .28*Math.sin(181*polar-2.4*r)+.20*Math.sin(43*polar+9*r);
        const collarette=Math.exp(-(((r-.63+.022*Math.sin(19*polar))/.07)**2));
        const intensity=24+9*fiber+8*collarette;
        const limbus=1-.54*T.MathUtils.smoothstep(r,.77,1.0);
        const iris=[intensity*1.57,intensity*1.08,intensity*.83].map(c=>limbus*c);
        const pupil=T.MathUtils.smoothstep(r,.39,.45);
        rgb=iris.map((c,i)=>T.MathUtils.lerp([10,8,8][i],c,pupil));
        const edge=T.MathUtils.smoothstep(r,.98,1.04);
        rgb=rgb.map((c,i)=>T.MathUtils.lerp(c,[144,123,112][i],edge));
      } else {
        const corner=T.MathUtils.smoothstep(Math.abs(horizontal),.38,1.28);
        const vein=.09*Math.exp(-Math.abs(Math.sin(vertical*44+3.1*Math.sin(horizontal*2.4)+Math.sin(horizontal*8)))*27)*corner;
        rgb=[167+8*corner,151-19*corner,141-21*corner].map((c,i)=>c*(1-(i?1:.19)*vein));
      }
      const i=(y*512+x)*4;
      image.data[i]=rgb[0];image.data[i+1]=rgb[1];image.data[i+2]=rgb[2];image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);irisImage=canvas;
  }
  const texture=new T.CanvasTexture(irisImage);texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=4;
  return texture;
}

// Project the actual posed eyelid silhouette onto the eyeball to place the wet line
// and eyelashes exactly where the two meshes meet. Local dimensions are in metres.
function opening(faceGeometry,center,radii) {
  const attr=faceGeometry.attributes.position, idx=faceGeometry.index, cells=[];
  for(let k=0;k<idx.count;k+=3) {
    const a=new T.Vector3().fromBufferAttribute(attr,idx.getX(k));
    const b=new T.Vector3().fromBufferAttribute(attr,idx.getX(k+1));
    const c=new T.Vector3().fromBufferAttribute(attr,idx.getX(k+2));
    if(Math.max(a.x,b.x,c.x)<center.x-radii.x || Math.min(a.x,b.x,c.x)>center.x+radii.x ||
      Math.max(a.y,b.y,c.y)<center.y-radii.y || Math.min(a.y,b.y,c.y)>center.y+radii.y ||
      Math.max(a.z,b.z,c.z)<center.z)continue;
    const e=b.sub(a), f=c.sub(a),det=e.x*f.y-e.y*f.x;
    if(Math.abs(det)>1e-12) cells.push({a,e,f,det});
  }
  function occlusion(x,y,z) {
    for(const tri of cells){
      const {a,e,f,det}=tri,dx=x-a.x,dy=y-a.y;
      const s=(dx*f.y-dy*f.x)/det,t=(e.x*dy-e.y*dx)/det;
      if(s>=0&&t>=0&&s+t<=1&&a.z+s*e.z+t*f.z>z+.00012)return true;
    }
    return false;
  }
  const borders=[];
  for(let ix=-20;ix<=20;ix++){
    let low,high;
    const u=ix/20.5,x=center.x+u*radii.x;
    for(let iy=-32;iy<=32;iy++){
      const v=iy/32,y=center.y+v*radii.y;
      const depth=1-u*u-v*v;
      if(depth<=0)continue;
      const z=center.z+radii.z*Math.sqrt(depth);
      if(!occlusion(x,y,z)) {if(!low)low=new T.Vector3(x,y,z);high=new T.Vector3(x,y,z);}
    }
    if(low&&high) borders.push([low,high]);
  }
  return borders;
}
function lidStrip(face,edges,top,material) {
  const coords=[],tri=[];
  edges.forEach(([low,high],i)=>{
    const p=top?high:low;
    const w=Math.max(0,Math.sin(Math.PI*(i/(edges.length-1))))**.60;
    const thickness=top?.00085:.00047;
    coords.push(p.x,p.y-thickness*w*.55,p.z+.00031,p.x,p.y+thickness*w*.45,p.z+.00036);
    const j=i*2;if(i)tri.push(j-2,j,j-1,j,j+1,j-1);
  });
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(coords,3));geo.setIndex(tri);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);mesh.castShadow=false;mesh.receiveShadow=true;face.add(mesh);
}

export function addEyes(face,skinGeometry,eyes,pose,heldProp,phoneCenter) {
  const mark=new T.Object3D();mark.position.set(0,eyes.y,eyes.z+eyes.rz);face.add(mark);
  const optical=new T.MeshPhysicalMaterial({map:eyePigment(),vertexColors:true,metalness:0,
    roughness:.43,ior:1.376,specularIntensity:.21,clearcoat:.41,clearcoatRoughness:.12});
  const lash=new T.MeshStandardMaterial({color:0x443127,roughness:.89,side:T.DoubleSide});
  const tear=new T.MeshPhysicalMaterial({color:0x90695f,roughness:.36,clearcoat:.35,clearcoatRoughness:.14,side:T.DoubleSide});
  const near=heldProp.startsWith("phone")||pose==="selfie";
  // Transform the phone prop into the head's coordinates before solving each eye's direction.
  const far=new T.Vector3(pose==="recoil"?-.55:pose==="laugh"?.49:.085,pose==="weep"?-.58:pose==="support"?-.13:.015,2.4);
  const fixation=near?phoneCenter.clone().sub(face.position).applyQuaternion(face.quaternion.clone().invert()):far;
  const radii=new T.Vector3(eyes.rx,eyes.ry,eyes.rz);
  for(const side of [-1,1]) {
    const center=new T.Vector3(side*eyes.x,eyes.y,eyes.z);
    const globe=new T.SphereGeometry(1,48,32);
    const cornea=new T.Mesh(globe,optical);cornea.position.copy(center);cornea.scale.copy(radii);
    const dir=fixation.clone().sub(center).normalize();
    const yaw=T.MathUtils.clamp(Math.atan2(dir.x,dir.z),-.34,.34);
    const pitch=T.MathUtils.clamp(-Math.asin(dir.y),-.23,.31);
    cornea.rotation.set(pitch,yaw,0,"YXZ");cornea.castShadow=false;cornea.receiveShadow=true;face.add(cornea);
    const corners=opening(skinGeometry,center,radii);
    if(corners.length>2){lidStrip(face,corners,true,lash);lidStrip(face,corners,false,tear);}
    const attr=globe.attributes.position, colors=[];
    for(let i=0;i<attr.count;i++){
      const n=new T.Vector3().fromBufferAttribute(attr,i).applyQuaternion(cornea.quaternion);
      // The eyelids and orbital rim reduce diffuse light reaching the top and corners of the globe.
      const upper=T.MathUtils.smoothstep(n.y,-.25,.32),corner=T.MathUtils.smoothstep(Math.abs(n.x),.38,.89);
      const occ=.92-upper*.36-corner*.18;
      colors.push(occ,occ*(1-.03*corner),occ*(1-.07*corner));
    }
    globe.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  }
  return mark;
}
