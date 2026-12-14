import * as T from "./three.module.js";
import {fitSurface,metricUV,mergeScannedBoxes} from "./stage-surface-scans.js";
import {wetGround} from "./stage-wet-ground.js";
import {dressBridge,fitPracticalSteps,shophouseForeground,photographicRiverfront,canalPassageEnd} from "./stage-location-details.js";
export {prepareSetSurfaces} from "./stage-surface-scans.js";

// Small repeated pieces share geometry and draw calls, including their shadow pass.
class SetPieces {
  constructor(scene) {
    this.scene = scene;
    this.batches = new Map();
    this.shapes = {
      box: new T.BoxGeometry(1, 1, 1),
      pipe: new T.CylinderGeometry(.5, .5, 1, 9),
      pebble: new T.SphereGeometry(.5, 12, 8),
      card: new T.PlaneGeometry(1, 1),
    };
    this.matte = new T.MeshStandardMaterial({ roughness: .82 });
    this.metal = new T.MeshStandardMaterial({ roughness: .48, metalness: .42 });
    this.glass = new T.MeshStandardMaterial({ roughness: .23, metalness: .25 });
    this.object = new T.Object3D();
    this.up = new T.Vector3(0, 1, 0);
  }
  piece(shape, color, xyz, size, rotation = [0,0,0], material = this.matte) {
    const obj = this.object;
    obj.position.fromArray(xyz);
    obj.scale.fromArray(size);
    if (rotation.isQuaternion) obj.quaternion.copy(rotation);
    else obj.rotation.set(...rotation);
    obj.updateMatrix();
    const key = shape + material.uuid;
    if (!this.batches.has(key)) this.batches.set(key, {shape, material, matrices:[], colors:[]});
    const batch = this.batches.get(key);
    batch.matrices.push(obj.matrix.clone());
    batch.colors.push(new T.Color(color));
  }
  box(color,x,y,z,w,h,d,rot,mat) {
    if (!mat && this.wallFinish && h>1.25 && Math.max(w,d)>1.6 && Math.min(w,d)<.50) mat=this.wallFinish;
    this.piece("box",color,[x,y,z],[w,h,d],rot,mat);
  }
  rod(color,a,b,diameter,material) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b);
    const direction = end.clone().sub(start), length = direction.length();
    if (length < .00001) return;
    const rotation = new T.Quaternion().setFromUnitVectors(this.up, direction.normalize());
    this.piece("pipe",color,start.lerp(end,.5).toArray(),[diameter,length,diameter],rotation,material);
  }
  flush() {
    const used = new Set();
    for (const {shape,material,matrices,colors} of this.batches.values()) {
      if(shape==="box" && material.userData.scanSize) {
        this.scene.add(mergeScannedBoxes(this.shapes.box,material,matrices,colors));
        continue;
      }
      const mesh = new T.InstancedMesh(this.shapes[shape],material,matrices.length);
      for (let i=0;i<matrices.length;i++) {
        mesh.setMatrixAt(i,matrices[i]);
        mesh.setColorAt(i,colors[i]);
      }
      mesh.castShadow = !material.userData.decorOnly;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      used.add(mesh.geometry);
    }
    for (const geo of Object.values(this.shapes)) if (!used.has(geo)) geo.dispose();
  }
}

function seeded(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
}
function canvasMap(width,height,draw) {
  const el = document.createElement("canvas");
  el.width = width; el.height = height;
  draw(el.getContext("2d"),width,height);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function assignSurface(surface,map,repeat,bump) {
  surface.map?.dispose();
  surface.bumpMap?.dispose();
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(...repeat);
  surface.map = map;
  surface.bumpMap = map.clone();
  surface.bumpMap.colorSpace = T.NoColorSpace;
  surface.bumpMap.needsUpdate = true;
  surface.bumpScale = bump;
  surface.needsUpdate = true;
}

function pavingMap(alley,river) {
  return canvasMap(384,384,(c,w,h)=>{
    const r = seeded(96);
    const rows = river ? 4 : 6, cols = river ? 3 : 5;
    const sy=h/rows, sx=w/cols;
    c.fillStyle="#696760";c.fillRect(0,0,w,h);
    for (let y=0;y<rows;y++) {
      const start=alley && y%2 ? -.5*sx : 0;
      for (let x=start;x<w;x+=sx) {
        const v = Math.round((alley ? 130 : 154) + r()*19 - (river && y===0 ? 31 : 0));
        c.fillStyle="rgb("+v+","+(v-3)+","+(v-8)+")";
        c.fillRect(x+.7,y*sy+.65,sx-1.4,sy-1.3);
        c.fillStyle="rgba(248,242,224,.19)";
        c.fillRect(x+.8,y*sy+.9,sx-2,.7);
      }
    }
    for(let i=0;i<8000;i++) {
      c.fillStyle=i%2?"rgba(40,33,25,.095)":"rgba(255,248,228,.13)";
      c.fillRect(r()*w,r()*h,.45+2*r(),.55+1.3*r());
    }
    c.strokeStyle="rgba(55,48,41,.34)";c.lineWidth=.8;
    c.beginPath(); c.moveTo(84,192);c.lineTo(90,200);c.lineTo(94,204);c.lineTo(94,208);c.lineTo(109,216);c.stroke();
  });
}
function plasterMap() {
  return canvasMap(256,256,(c,w,h)=>{
    const r=seeded(553);
    c.fillStyle="#d7cebb";c.fillRect(0,0,w,h);
    for (let i=0;i<230;i++) {
      const x=r()*w,y=r()*h,s=2+r()*20;
      const fade=c.createRadialGradient(x,y,0,x,y,s);
      fade.addColorStop(0,i%3?"rgba(118,102,76,.07)":"rgba(255,246,228,.17)");
      fade.addColorStop(1,"rgba(167,157,135,0)");
      c.fillStyle=fade;c.fillRect(x-s,y-s,s*2,s*2);
    }
    for(let i=0;i<1500;i++) { c.fillStyle="rgba(72,67,56,.085)";c.fillRect(r()*w,r()*h,.7,1.2); }
  });
}

function fabricPanel(stage,color,columns,rows,position,point) {
  const geom=new T.PlaneGeometry(1,1,columns,rows);
  const vertices=geom.getAttribute("position");
  for(let i=0;i<vertices.count;i++) {
    const u=(i%(columns+1))/columns,v=Math.floor(i/(columns+1))/rows;
    vertices.setXYZ(i,...point(u,v));
  }
  geom.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.94});
  if(fitSurface(mat,"cloth",{tint:color,strength:.42})) {
    const curtain=rows===12;
    for(const tex of [mat.map,mat.normalMap,mat.roughnessMap])tex.repeat.set(curtain?.65:3.5,curtain?4.4:3);
  }
  const mesh=new T.Mesh(geom,mat);
  mesh.position.set(...position);
  mesh.castShadow=mesh.receiveShadow=true;
  stage.add(mesh);
  return mesh;
}
function furnishRoom(stage,kit,palette,code) {
  const green=0x476d5c;
  // Single-sided underside keeps the real ceiling in the lens and the overhead plan legible.
  const ceiling=new T.Mesh(new T.PlaneGeometry(6.12,5.45),new T.MeshStandardMaterial({color:0xcac1ae,roughness:.96}));
  ceiling.position.set(0,2.693,1.01);ceiling.rotation.x=Math.PI*.5;ceiling.receiveShadow=true;stage.add(ceiling);
  kit.box(0xb8ad98,1.35,2.64,-1.58,3.78,.065,.061);
  kit.box(0xb8ad98,-2.95,2.64,.73,.061,.065,4.72);
  // Gathered curtains leave the marked sightline through the northwest balcony clear.
  kit.rod(0x66665d,[-3.00,2.49,-1.51],[-.58,2.49,-1.51],.027,kit.metal);
  for(const [x,sign] of [[-2.99,1],[-.64,-1]]) {
    fabricPanel(stage,0xcbb693,24,12,[x,0,-1.50],(u,v)=>{
      const spread=.22+.08*v+.035*Math.sin(v*Math.PI*2);
      return [sign*u*spread,2.45-v*(2.21+.018*Math.cos(u*28)),.046*Math.sin(u*Math.PI*8)+.025*Math.sin(v*3)];
    });
  }
  kit.rod(0xa8a296,[-2.93,.018,-1.68],[-.66,.018,-1.68],.027,kit.metal);
  kit.box(green,-2.65,1.22,-1.66,.045,2.39,.044);
  kit.box(green,-2.80,.84,-1.66,.30,.047,.044);
  kit.box(0x998873,1.32,.055,-1.593,3.76,.102,.025);
  kit.box(0x998873,-2.97,.055,.23,.032,.102,2.98);
  kit.box(0xc8bcaa,-.48,1.10,-1.58,.083,.143,.021);
  kit.box(0xe1d6c4,-.48,1.12,-1.564,.04,.048,.016);
  kit.box(0xd6cbbb,2.54,.40,-1.58,.15,.081,.019);
  for(const x of [2.50,2.57]) kit.box(0x685f51,x,.40,-1.566,.014,.026,.008);
  const frontDoor=stage.children.find(mesh=>mesh.material===palette.wood && Math.abs(mesh.position.x-2.8)<.01);
  if(frontDoor) {
    frontDoor.material = new T.MeshStandardMaterial({color:green,roughness:.69});
    frontDoor.updateMatrix();
    const doorPoint=(x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(frontDoor.matrix).toArray();
    for(const y of [-.43,.46]) {
      kit.piece("box",0x597d68,doorPoint(-.105,y,0),[.026,.75,.71],[0,-.35,0]);
      kit.piece("box",green,doorPoint(-.123,y,0),[.015,.68,.64],[0,-.35,0]);
    }
    kit.rod(0x9b9b8e,doorPoint(-.119,-.08,.337),doorPoint(-.162,-.08,.337),.042,kit.metal);
    kit.rod(0xb7b3a4,doorPoint(-.162,-.08,.337),doorPoint(-.162,-.08,.215),.019,kit.metal);
  }
  // A soft blanket drops over the long sides and the foot of the mattress.
  fabricPanel(stage,0x939b9e,26,22,[-1.93,0,1.76],(u,v)=>{
    const edge=Math.max(0,Math.abs(u-.5)-.43)*2.92;
    return [(u-.5)*1.83,.597-edge-.07*Math.max(0,.09-v)*11+.009*Math.sin(u*16+v*9)+.005*Math.cos(v*39+u*7),(v-.5)*1.49];
  });
  for(let i=0;i<3;i++) kit.box([0xa08b68,0x5e6c64,0x8d5d4d][i],2.49,.76+i*.028,-.28,.16,.022,.23,[0,.09*i,0]);
  kit.piece("pipe",0xb8aa92,[2.04,.808,-.25],[.075,.116,.075]);
  kit.piece("pipe",0x65574d,[2.04,.867,-.25],[.062,.004,.062]);
  // Exposed electric conduit follows the wall, including a short return into the outlet.
  kit.rod(0xc5bba8,[2.70,.38,-1.587],[2.70,2.48,-1.587],.015);
  kit.rod(0xc5bba8,[2.55,.38,-1.587],[2.70,.38,-1.587],.015);
  const late=/^(08|10|11)/.test(code);
  for(const [x,z,w,h,d] of [[1.68,1.83,.54,.36,.42],[2.02,1.98,.46,.31,.36]]) {
    kit.box(late?0x9c805d:0xab8a62,x,h*.5,z,w,h,d);
    kit.box(0xc4a77c,x,h+.002,z,.055,.005,d*.99);
    kit.box(0xb69d7c,x,h*.54,z+d*.5+.002,.052,h*.88,.004);
  }
}

function signMaterial(text,bg,fg) {
  const map=canvasMap(256,68,(c,w,h)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.strokeStyle=fg;c.lineWidth=1.3;c.strokeRect(5,5,w-10,h-10);
    c.fillStyle=fg;c.textAlign="center";c.textBaseline="middle";
    c.font="bold 34px Tahoma, sans-serif";c.fillText(text,w/2,h*.54,w*.90);
  });
  return new T.MeshStandardMaterial({map,roughness:.76,side:T.DoubleSide});
}
function street(kit,talat,night) {
  const warm=talat ? [0xa89c85,0xad937d,0xaba898,0xbfa783] : [0xc2ad84,0xabc0b3,0xcbbaa5,0xbabeae];
  const shutter=talat ? [0x536563,0x786650,0x536259,0x607377] : [0x47685f,0x706250,0x698084,0x805f4f];
  const signs=talat ? [signMaterial("อะไหล่","#675041","#e4d2ac"),signMaterial("งานเหล็ก","#46544f","#dfd7b9")] :
    [signMaterial("ร้านกาแฟ","#45584e","#e5d9b7"),signMaterial("ตัดผม","#674d43","#eadabc")];
  for (const side of [-1,1]) {
    for(let i=0;i<6;i++) {
      const z=-11.56 + 2.98*i, k=(i+(side===1?1:0))%4;
      const x=side*2.32, edge=side*2.19, inset=side*2.12;
      if(i<2) kit.box(warm[k],x,1.47,z,.25,2.94,2.97);
      const upperHeight=1.62 + (k%3)*.11, upperY=2.90+upperHeight*.5;
      kit.box(warm[k],x,upperY,z,.40,upperHeight,2.98);
      kit.box(0x877c68,side*2.09,2.95,z,.40,.10,2.99);
      kit.box(0xcebb9a,side*2.03,2.99+upperHeight,z,.48,.13,2.99);
      // Shutter slats, transoms and open panes are shaded geometry, not painted windows.
      for (const center of [-.64,.63]) {
        kit.box(0x574f43,side*2.08,3.68,z+center,.09,1.02,.87);
        kit.box(k%2?0x5e6c6b:0x6f796e,side*2.025,3.69,z+center,.04,.87,.76,undefined,kit.glass);
        for(const wing of [-1,1]) {
          for(let j=0;j<8;j++) kit.box(shutter[k],side*1.996,3.36+j*.087,z+center+wing*.20,.055,.049,.31,[0,0,side*.15]);
        }
        kit.box(0x8d8472,side*1.996,3.68,z+center,.066,.91,.039);
        kit.box(0xb3a590,side*1.99,3.15,z+center,.18,.075,.98);
      }
      const lowerCenter=z-.66;
      if (k!==3) {
        kit.box(shutter[k],edge,1.08,lowerCenter,.13,1.95,.94);
        for(let j=0;j<16;j++) kit.box(k%2?0x65716c:0x837a69,inset,.22+j*.112,lowerCenter,.075,.021,.90);
        kit.box(0x383f38,inset,1.00,lowerCenter+.28,.089,.084,.039);
      }
      kit.rod(0x716a5a,[side*2.04,.12,z+1.36],[side*2.04,4.35,z+1.36],.045,kit.metal);
      if(k===1 || k===3) {
        kit.box(k===1?0x607c70:0x916f55,side*1.92,2.55,z,.56,.047,2.42,[0,0,side*.17]);
        kit.box(k===1?0x607c70:0x916f55,side*1.65,2.45,z,.04,.135,2.42);
        for(const dz of [-.87,.87]) kit.rod(0x65635a,[side*2.15,2.18,z+dz],[side*1.67,2.49,z+dz],.022,kit.metal);
      }
      if (k===2) {
        kit.piece("card",0xffffff,[side*2.008,2.13,z+.58],[1.10,.31,1],[0,-side*Math.PI*.5,0],signs[side===1?1:0]);
        kit.box(0xc2bcab,side*1.95,3.04,z+1.04,.31,.37,.62);
        for(let j=0;j<6;j++) kit.box(0x716e63,side*1.785,2.91+j*.044,z+1.09,.012,.012,.40);
      }
      if(k===0 || k===3) {
        kit.box(0x514a41,side*2.005,2.11,z+.95,.32,.037,.072);
        kit.piece("pebble",night?0xffcc86:0xe8dac0,[side*1.87,2.02,z+.95],[.082,.16,.078],undefined,kit.glass);
      }
    }
  }
  // Slightly different sags keep the wires legible in profile and in the mirror.
  for(let line=0;line<5;line++) {
    const x=-1.82+line*.082;
    for(let span=0;span<3;span++) {
      const z0=-12+span*5.6;
      for(let n=0;n<5;n++) {
        const at=t=>[x+.012*Math.sin(t*Math.PI),4.00+line*.045-(.18+line*.016)*Math.sin(t*Math.PI),z0+t*5.6];
        kit.rod(0x393b37,at(n/5),at((n+1)/5),.015);
      }
    }
  }
  for(const z of [-5,-1.2,3.5]) {
    kit.box(0x68675d,-1.78,.009,z,.34,.010,.49);
    for(let n=0;n<8;n++) kit.box(0x373c37,-1.78,.017,z-.18+n*.05,.27,.005,.018);
  }
}

function laneEnd(stage,kit,palette,talat) {
  // The road continues to a cross street, avoiding an abrupt floor edge behind the actors.
  for(const item of stage.children) {
    if(item.position.z<-7.7 && [palette.horizon,palette.distant,palette.window].includes(item.material)) item.visible=false;
  }
  const mat=palette.paving;
  kit.box(0xefede5,.02,-.087,-11.70,5.10,.16,9.01,undefined,mat);
  kit.box(0x888a7c,0,-.11,-16.18,16,.18,2.2);
  for(let i=0;i<4;i++) {
    const x=-5.61+i*3.28,z=-16.84+(i%2)*.07;
    kit.box([0xab9d86,0xbbad8e,0x9caba0,0xb49e84][i],x,2.38,z,3.19,4.78,.76);
    kit.box(0x706f60,x,1.15,z+.405,2.48,2.22,.08);
    for(let m=0;m<16;m++) kit.box(i%2?0x717b70:0x8b8270,x,.16+m*.129,z+.46,2.42,.035,.041);
    kit.box(i===2?0x647c69:0x8f7661,x,2.63,z+.56,3.20,.093,.47,[-.10,0,0]);
    for(const dx of [-.79,.42]) {
      kit.box(0x574f44,x+dx,3.70,z+.396,.86,1.10,.065);
      kit.box(0x74817b,x+dx,3.70,z+.44,.75,.98,.043,undefined,kit.glass);
      kit.box(0xb1a58f,x+dx,3.69,z+.47,.042,1.0,.040);
    }
  }
  const shade=talat?0x677169:0x8b725a;
  kit.box(shade,.62,2.36,-16.09,1.72,.25,.070);
}

function branchTexture() {
  return canvasMap(128,128,(c)=>{
    const r=seeded(311);
    c.lineCap="round";
    function twig(x,y,angle,length,level) {
      const endX=x+Math.cos(angle)*length,endY=y+Math.sin(angle)*length;
      c.lineWidth=.70+level*.5;c.strokeStyle=level?"#6a6551":"#898b60";
      c.beginPath();c.moveTo(x,y);c.lineTo(endX,endY);c.stroke();
      if(level) {
        for(const side of [-1,1]) twig(x+(endX-x)*(.38+r()*.24),y+(endY-y)*.58,angle+side*(.45+r()*.40),length*(.52+r()*.10),level-1);
        twig(endX,endY,angle+(r()-.5)*.36,length*.52,level-1);
      } else {
        for(let i=0;i<6;i++) {
          const u=(i+1)/7,side=i%2===0?1:-1;
          const a=angle+side*(.75+r()*.55),len=6+r()*6;
          const bx=x+(endX-x)*u,by=y+(endY-y)*u;
          c.save();c.translate(bx,by);c.rotate(a);
          c.fillStyle=["#9aab6f","#849664","#a4b47d","#738a5b"][i%4];
          c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.5,-3.5,len,.1);c.quadraticCurveTo(len*.45,3,0,0);c.fill();c.restore();
        }
      }
    }
    twig(67,124,-Math.PI*.54,51,3);
  });
}
function trees(stage,kit,palette) {
  const crowns=stage.children.filter(object=>object.geometry?.type==="IcosahedronGeometry" && (object.material===palette.leaf || object.material===palette.darkLeaf));
  if(!crowns.length) return;
  const leaves=new T.MeshStandardMaterial({map:branchTexture(),side:T.DoubleSide,alphaTest:.34,roughness:.88});
  const r=seeded(17);
  for(const crown of crowns) {
    const {x,y,z}=crown.position, rad=crown.geometry.parameters.radius;
    // Cards describe individual leaf clusters; gaps pass light to branches, actors and paving.
    crown.visible=false;
    for(let i=0;i<17;i++) {
      const a=i*2.399+r()*.6,v=r()*1.65-.67,scale=Math.sqrt(Math.max(0,1-v*v));
      const dx=Math.sin(a)*rad*scale,dz=Math.cos(a)*rad*scale;
      const bx=x+dx*.91,bz=z+dz*.91,by=y+v*rad*.62;
      if(i%4===0) kit.rod(0x696052,[x,y-.52,z],[bx,by,bz],.029);
      kit.piece("card",i%3===0?0x849573:0xb4bc95,[bx,by,bz],[1.22*rad,1.36*rad,1],
        [r()*.40-.17,a+(r()-.5),r()*.72-.32],leaves);
    }
  }
}

function riverbank(stage,kit,family,night) {
  const lamp= new T.MeshStandardMaterial({color:0xffdfac,emissive:0xffbf79,emissiveIntensity:night?1.75:.09,roughness:.48});
  for(const z of [-10,-5.7,3.65]) {
    kit.piece("pipe",0x414b46,[-2.17,.13,z],[.143,.26,.143],undefined,kit.metal);
    kit.rod(0x686d60,[-2.17,.23,z],[-2.17,2.89,z],.058,kit.metal);
    kit.box(0x5c665d,-2.17,2.96,z,.19,.09,.19);
    kit.piece("pipe",0xffffff,[-2.17,3.06,z],[.136,.17,.136],undefined,lamp);
    kit.box(0x46534b,-2.17,3.16,z,.22,.042,.22);
  }
  // Keep the river's centre line clear for the moving camera and retain live planar reflections.
  const water=stage.children.find(o=>o.isReflector && o.position.x>5);
  if(water) {
    water.scale.set(1.70,2.58,1);water.position.set(10.56,water.position.y,-4.25);
    const mat=water.material;
    mat.vertexShader=mat.vertexShader.replace("varying vec4 vUv;","varying vec4 vUv; varying vec2 waterPlane;")
      .replace("vUv = textureMatrix","waterPlane = position.xy; vUv = textureMatrix");
    mat.fragmentShader=mat.fragmentShader.replace("varying vec4 vUv;","varying vec4 vUv; varying vec2 waterPlane;")
      .replace("vec4 base = texture2DProj( tDiffuse, vUv );",`
        vec2 p = waterPlane;
        float slow = sin(p.x*4.4+p.y*2.6)+.34*sin(p.y*13.2-p.x*1.4);
        float wave = sin(p.y*29.0+slow)+.39*sin(p.y*54.0+p.x*4.1+slow*1.7);
        vec2 uv = vUv.xy / vUv.w;
        uv += vec2(slow*.0009, wave*.0050);
        vec4 base = texture2D(tDiffuse,clamp(uv,.001,.999));
        base.rgb = mix(base.rgb, vec3(.054,.080,.075),.14);
      `);
    mat.needsUpdate=true;
  }
  for(const mesh of stage.children) {
    if(mesh.position.y===-.192 && mesh.geometry?.type==="BoxGeometry") mesh.visible=false;
  }
  if(family==="riverside") {
    // Open-sided gabled pavilion at the edge of the promenade.
    for(const z of [-7.8,-5.2]) for(const x of [-4.75,-2.90]) {
      kit.box(0xb7aa8b,x,.18,z,.27,.36,.27);
      kit.box(0xc4baa1,x,1.34,z,.16,2.25,.16);
      kit.box(0xd0c3a6,x,2.48,z,.25,.13,.25);
    }
    for(const side of [-1,1]) {
      kit.box(0x845548,-3.825+side*.66,2.95,-6.5,1.5,.095,3.37,[0,0,-side*.47]);
      for(let k=0;k<10;k++) {
        const x=-3.825+side*(k+.4)*.136;
        kit.rod(0x986454,[x,3.31-k*.070,-8.17],[x,3.31-k*.070,-4.82],.022);
      }
    }
    for (const z of [-7.8,-5.2]) kit.box(0xb79e80,-3.82,2.52,z,2.08,.14,.14);
  } else {
    kit.box(0xb3b1a0,.0,-.087,-12.64,5.0,.15,11.42);
    // The land side of the canal is a line of service fronts, opposite the water rail.
    for(let i=0;i<7;i++) {
      const z=-15.62+i*3.10,x=-3.20;
      kit.box([0xaca48f,0xa49a83,0x999c8b][i%3],x,1.67,z,.22,3.34,3.07);
      kit.box(0x787768,x+.13,.09,z,.06,.16,3.06);
      kit.box(i%3===1?0x65716b:0x7d806f,x+.14,1.12,z-.37,.08,2.02,1.18);
      for(let j=0;j<13;j++) kit.box(0x6c7065,x+.19,.24+j*.137,z-.37,.054,.023,1.13);
      kit.box(0x6c6f65,x+.15,1.66,z+.77,.06,.75,.53);
      for(let j=0;j<3;j++) kit.box(0x928d7c,x+.20,1.66,z+.56+j*.18,.038,.77,.027);
      kit.box(i%2?0x827562:0x67766b,x+.27,2.72,z,.67,.071,3.02,[0,0,-.13]);
      kit.rod(0x77766a,[x+.19,.07,z+1.42],[x+.19,3.25,z+1.42],.043,kit.metal);
    }
    kit.box(0x8a8c78,10.2,-.07,-1,3.9,.33,20.1);
    // Opposite bank of the canal. Shaded balconies and uneven windows reflect on water.
    for(let i=0;i<5;i++) {
      const z=-8+i*3.45,x=9.30+(i%2)*.21;
      kit.box([0xaaa38f,0x9f917c,0xa9a394][i%3],x,1.19,z,1.75,2.70,3.32);
      kit.box(0x6c6d63,x-.15,2.58,z,2.03,.13,3.51,[0,0,-.07]);
      kit.box(0x8c806d,x-.96,.99,z,.43,.11,2.94);
      for(const dz of [-.71,.52]) {
        kit.box(0x57554d,x-.89,1.65,z+dz,.05,.85,.82);
        kit.box(i%3===1?0x9d8866:0x66716b,x-.925,1.66,z+dz,.036,.74,.72,undefined,kit.glass);
      }
    }
  }
}

function distantArchitecture(kit,family,night) {
  const r=seeded(75);
  const lit=new T.MeshStandardMaterial({color:0xf4d7a4,emissive:0xffad66,emissiveIntensity:night?1.20:.035,roughness:.40});
  lit.userData.decorOnly=true;
  const river=family==="riverside" || family==="room";
  const nearZ=river?-17.6:-14.9;
  const wall=[0x9c9c93,0xb3a58d,0x929c98,0xa1988a,0xb0a89a];
  let x=-18;
  while(x<18) {
    const w=1.15+r()*2.3, h=1.6+r()*(river?1.75:3.15),z=nearZ-r()*2.6;
    kit.box(wall[Math.floor(r()*wall.length)],x+w/2,h/2-.22,z,w,h,1.40);
    kit.box(0x807d71,x+w/2,h-.22,z,w+.13,.09,1.5);
    const storeys=Math.max(2,Math.floor(h/.60)), windows=Math.max(2,Math.floor(w/.54));
    for(let j=0;j<storeys;j++) {
      const y=.15+(j+.4)*(h-.47)/storeys;
      if(j%2===0) kit.box(0x969486,x+w/2,y-.12,z+.73,w,.047,.12);
      for(let k=0;k<windows;k++) {
        const warm=r()<(night?.18:.06),cx=x+(k+.48)*w/windows;
        kit.box(warm?0xe5d1a9:0x717c7b,cx,y+.12,z+.716,.18+r()*.12,.19,.027,undefined,warm?lit:kit.glass);
      }
    }
    if(r()>.49) {
      kit.box(0x9e9988,x+w*.51,h+.02,z,w*.38,.47,.75);
      if(r()>.55) kit.rod(0x696e67,[x+w*.34,h+.22,z],[x+w*.34,h+.66,z],.020);
    }
    x+=w+.06+r()*.26;
  }
}

function puddleSurface(stage,reflectionInsert) {
  const puddle=stage.children.find(mesh=>mesh.isReflector && mesh.geometry.type==="ShapeGeometry");
  if(!puddle) return false;
  const outline=puddle.geometry.parameters.shapes.getPoints(25),min=-1.18,span=2.36;
  const edge=canvasMap(128,128,(c,w,h)=>{
    c.fillStyle="#000";c.fillRect(0,0,w,h);
    c.fillStyle="#fff";c.filter="blur(3px)";c.beginPath();
    outline.forEach((p,i)=>{
      const x=(p.x-min)/span*w,y=h-(p.y-min)/span*h;
      if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
    });
    c.closePath();c.fill();
  });
  edge.colorSpace=T.NoColorSpace;
  if(reflectionInsert) {
    // This shot uses a shallow dark-backed tray. The backing suppresses the bright
    // paving visible through natural shallow water when framing the reflected face.
    const geometry=puddle.geometry.clone(), pos=geometry.getAttribute("position"),uv=geometry.getAttribute("uv");
    for(let i=0;i<pos.count;i++) uv.setXY(i,(pos.getX(i)-min)/span,(pos.getY(i)-min)/span);
    const backing=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x202222,alphaMap:edge,transparent:true,opacity:.94,depthWrite:false}));
    backing.position.copy(puddle.position);backing.position.y-=.00045;
    backing.rotation.copy(puddle.rotation);backing.renderOrder=2;
    puddle.renderOrder=3;stage.add(backing);
  }
  const mat=puddle.material;
  // The canvas edge mask also occupies map for the shared stage resource disposal pass.
  mat.map=edge;
  mat.uniforms.shoreFeather={value:edge}; mat.transparent=true; mat.depthWrite=false;
  mat.vertexShader=mat.vertexShader.replace("varying vec4 vUv;","varying vec4 vUv; varying vec2 puddlePoint; varying vec3 waterPosition;")
    .replace("vUv = textureMatrix","puddlePoint=position.xy; waterPosition=(modelMatrix*vec4(position,1.0)).xyz; vUv = textureMatrix");
  mat.fragmentShader=mat.fragmentShader.replace("varying vec4 vUv;","varying vec4 vUv; varying vec2 puddlePoint; varying vec3 waterPosition; uniform sampler2D shoreFeather;")
    .replace("vec4 base = texture2DProj( tDiffuse, vUv );",`
      float mask = texture2D(shoreFeather,(puddlePoint+1.18)/2.36).r;
      float edge = smoothstep(.51,.89,mask);
      float undulation = sin(puddlePoint.x*18.0+puddlePoint.y*22.0)*sin(puddlePoint.y*13.0);
      vec2 sampleUv=vUv.xy/vUv.w + vec2(.00045,.00085)*undulation*(1.0-edge*.85);
      vec4 base=texture2D(tDiffuse,clamp(sampleUv,.001,.999));
      float grazing=1.-clamp(normalize(cameraPosition-waterPosition).y,0.,1.);
    `).replace("blendOverlay( base.rgb, color ), 1.0",reflectionInsert
      ?"mix(base.rgb,blendOverlay(base.rgb,color),.45), edge*(.78+.19*grazing)"
      :"blendOverlay( base.rgb, color ), edge*(.36+.52*grazing)");
  mat.needsUpdate=true;
  return true;
}
function lanePracticals(stage,kit) {
  const list=[];
  for(const [x,y,z,w,h,d,color,candela] of [
    [-1.96,2.22,-1.24,.12,.10,.38,0xf0a364,11],
    [2.02,2.04,-4.10,.07,.46,.12,0xdd6d5a,12],
    [-1.88,2.40,-6.74,.08,.08,.60,0x89bbce,18],
  ]) {
    const source=new T.PointLight(color,0,5.5,2);
    source.position.set(x,y-.04,z);
    stage.add(source);
    const glass=new T.MeshStandardMaterial({color:0xece9d9,emissive:color,emissiveIntensity:1.4,roughness:.41});
    kit.box(0x42443b,x*1.025,y+.06,z,w+.045,h+.037,d+.052);
    kit.box(0xffffff,x,y,z,w,h,d,undefined,glass);
    list.push({source,glass,candela});
  }
  return level=>{
    for(const {source,glass,candela} of list) {
      source.intensity=candela*level;
      glass.emissiveIntensity=level*2.8;
    }
  };
}

export function enrichEnvironment(stage,palette,{family,phase,loc,code=""}) {
  const kit=new SetPieces(stage),night=phase==="night";
  const practicals=[];
  const room=family==="room", river=family==="riverside",canal=family==="canal",park=family==="park";
  const wet=night || code==="04E";
  if(room) {
    if(!fitSurface(palette.plaster,"wall",{strength:.52}))assignSurface(palette.plaster,plasterMap(),[1,1],.012);
    fitSurface(palette.floor,"wood",{strength:.50});
    fitSurface(palette.balcony,"paving",{tint:0xb8c1b9,strength:.48});
    furnishRoom(stage,kit,palette,code);
  } else {
    const ground=river || park || canal ? "paving" : "asphalt";
    if(!fitSurface(palette.paving,ground,{wet,strength:wet?.50:.72,tint:wet?0xdddcd9:0xffffff})) {
      assignSurface(palette.paving,pavingMap(!river && !park,river),[1.9,3.6],.012);
      palette.paving.roughness=night?.57:.82;
    }
    kit.wallFinish=new T.MeshStandardMaterial({roughness:.88});
    fitSurface(kit.wallFinish,"weather",{strength:.72});
    if(!river && !canal && !park) {
      if(!fitSurface(palette.plaster,"weather",{strength:.80}))assignSurface(palette.plaster,plasterMap(),[1,1],.020);
      fitSurface(palette.brick,"weather",{tint:0xe3cfb7,strength:.74});
      street(kit,loc==="talat-noi",night);
      practicals.push(shophouseForeground(stage,kit,loc==="talat-noi",phase));
      laneEnd(stage,kit,palette,loc==="talat-noi");
    }
    if(river || canal) riverbank(stage,kit,family,night);
    if(canal && ["07A","07C"].includes(code)) wetGround(stage);
    if(canal && ["06B","09B"].includes(code)) practicals.push(fitPracticalSteps(stage));
    trees(stage,kit,palette);
  }
  const puddle=puddleSurface(stage,code==="04E");
  if(puddle && night && loc==="athit" && !code) practicals.push(lanePracticals(stage,kit));
  if(room || river) dressBridge(stage,kit,palette,room,phase);
  stage.traverse(mesh=>{if(mesh.isMesh && mesh.material?.userData.scanSize && !mesh.isInstancedMesh)metricUV(mesh,mesh.material);});
  if(canal)canalPassageEnd(stage,kit,palette);
  else if(!(room||river)||!photographicRiverfront(stage,kit,palette,room,night)) distantArchitecture(kit,family,night);
  kit.flush();
  const updateLights=level=>{for(const adjust of practicals)adjust(level);};
  updateLights(.62);
  return updateLights;
}

// A loose wrap made from overlapping folds. The diagonal rim reveals the stems at the front.
function flowerWrap(group) {
  const radiusAt=v=>.031+.143*Math.pow(v,1.35);
  const paperMap=canvasMap(128,128,(c,w,h)=>{
    const r=seeded(189);c.fillStyle="#bba07a";c.fillRect(0,0,w,h);
    for(let i=0;i<1500;i++) {
      c.fillStyle=i%2?"rgba(96,69,39,.13)":"rgba(241,218,172,.22)";
      c.fillRect(r()*w,r()*h,1.1+2*r(),.82);
    }
  });
  const paper=new T.MeshStandardMaterial({map:paperMap,side:T.DoubleSide,roughness:.96});
  for(let panel=0;panel<2;panel++) {
    const columns=28,rows=6;
    const geo=new T.PlaneGeometry(1,1,columns,rows),pos=geo.getAttribute("position");
    for(let i=0;i<pos.count;i++) {
      const u=(i%(columns+1))/columns,v=Math.floor(i/(columns+1))/rows;
      const a=(-.31+panel*.84+1.16*u)*Math.PI;
      const fold=1+.037*Math.cos(a*8+.7*panel)+.032*Math.sin(v*Math.PI*2+u*6);
      const radius=radiusAt(v)*fold+.003*panel;
      const height=(.200+.037*Math.cos(a)+.022*Math.cos(2*Math.PI*u))*v;
      pos.setXYZ(i,Math.sin(a)*radius,height+.074,Math.cos(a)*radius);
    }
    geo.computeVertexNormals();
    const piece=new T.Mesh(geo,paper);
    piece.castShadow=piece.receiveShadow=true;group.add(piece);
  }
}

function rubbishSack(stage,x,z) {
  const radii=[.06,.27,.31,.30,.23,.10,.041,.095,.015], heights=[0,.06,.17,.28,.37,.45,.49,.54,.56];
  const rows=radii.map((r,i)=>new T.Vector2(r,heights[i]));
  const geo=new T.LatheGeometry(rows,27),pos=geo.getAttribute("position");
  for(let i=0;i<pos.count;i++) {
    const y=pos.getY(i),a=Math.atan2(pos.getX(i),pos.getZ(i));
    const pleat=1+.060*Math.sin(a*12+y*6)+.068*Math.sin(a*5-y*9);
    pos.setXYZ(i,pos.getX(i)*pleat+y*.11,y,pos.getZ(i)*pleat*.78);
  }
  geo.computeVertexNormals();
  const sack=new T.Mesh(geo,new T.MeshStandardMaterial({color:0x252925,roughness:.41,metalness:.07,side:T.DoubleSide}));
  sack.position.set(x,.001,z);sack.castShadow=sack.receiveShadow=true;stage.add(sack);
}
export function makeBouquet(stage,palette,discarded=false,loose=false,nearCamera=false) {
  const group=new T.Group();
  stage.add(group);
  if(discarded) {
    const axis = nearCamera ? new T.Vector3(-.97,.05,.22) : new T.Vector3(-.76,.08,.64);
    group.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
    group.scale.setScalar(nearCamera ? 1.30 : 1);
    group.position.set(nearCamera ? .06 : .23,.145,nearCamera ? .26 : .09);
    rubbishSack(stage,-.84,nearCamera ? .13 : -.42);
  } else group.rotation.z=-.10;
  const kit=new SetPieces(group),r=seeded(107),green=discarded?0x747752:0x5d794d;
  if(!loose) flowerWrap(group);
  const stems=loose?5:13;
  for(let i=0;i<stems;i++) {
    const a=i*2.399,radius=.027+(loose?.073:.125)*Math.sqrt(i/(stems-1));
    const x=radius*Math.cos(a), z=radius*Math.sin(a);
    const y=.39+.045*Math.cos(i*1.7)-radius*.25;
    const from=[x*.12,.008+r()*.035,z*.14],base=[x*.43,.194,z*.45],head=[x,y,z];
    kit.rod(green,from,base,loose?.0045:.006);kit.rod(green,base,head,loose?.0036:.005);
    const pivot=new T.Object3D();
    pivot.position.set(...head);
    pivot.rotation.set(.42*Math.cos(a)+(loose?1.05:.29),0,.50*Math.sin(a)-(discarded?.34:0));
    pivot.updateMatrix();
    function headPiece(color,px,py,pz,sx,sy,sz,rot) {
      const piece=new T.Object3D();piece.position.set(px,py,pz);piece.rotation.set(...rot);
      piece.scale.set(sx,sy,sz);piece.updateMatrix();
      const matrix=pivot.matrix.clone().multiply(piece.matrix);
      matrix.decompose(piece.position,piece.quaternion,piece.scale);
      kit.piece("pebble",color,piece.position.toArray(),piece.scale.toArray(),piece.quaternion);
    }
    const petals=14+(i%3),yellow=i%4===0||i===3;
    for(let j=0;j<petals;j++) {
      const theta=j*2*Math.PI/petals+r()*.073,rad=.025+.005*r();
      const tint=yellow?(discarded?0xcaa24b:0xe2b943):(discarded?0xc9c0a2:0xf2ece0);
      headPiece(tint,Math.sin(theta)*rad,-.002+r()*.006,Math.cos(theta)*rad,.012,.004,.043,
        [discarded?.13+r()*.24:-.16+r()*.24,theta,0]);
    }
    headPiece(discarded?0x9a7835:0xe1b341,0,.005,0,.027,.014,.027,[0,0,0]);
    for(let j=0;j<16;j++) {
      const h=j*2.40,radius=.0023*Math.sqrt(j);
      headPiece(j%3?0xc99b38:0xa47d31,Math.cos(h)*radius,.0119-.0022*radius/.009,Math.sin(h)*radius,
        .0034,.0028,.0034,[0,0,0]);
    }
    if(i%2===1) kit.piece("pebble",green,[x*.55,.252,z*.65],[.025,.090,.009],[.48,a,.61]);
  }
  if(loose) {
    kit.flush();
    const spill=new SetPieces(stage);
    // A few fallen blooms mark the pickup at pavement level below the hands.
    [[.075,.175,.3,0xf2ead4],[.22,.205,-.7,0xdec155],[-.067,.07,2.1,0xf2ead4]].forEach(([x,z,a,tint],i)=>{
      const len=i===2?.064:.091;
      spill.rod(green,[x,.008,z],[x+Math.cos(a)*len,.003,z+Math.sin(a)*len],.0035);
      for(let j=0;j<14;j++) {
        const az=j*Math.PI/7+.15*i;
        spill.piece("pebble",tint,[x+.020*Math.sin(az),.008,z+.020*Math.cos(az)],[.011,.004,.034],[.07,az,0]);
      }
      spill.piece("pebble",0xc39840,[x,.011,z],[.021,.012,.021]);
    });
    spill.flush();
    return group;
  }
  const red=discarded?0x8e3c32:0xb04136;
  for(let i=0;i<21;i++) {
    const p=t=>[Math.cos(t)*.048,.119+.006*t/(Math.PI*2),Math.sin(t)*.048];
    kit.rod(red,p(2*Math.PI*i/21),p(2*Math.PI*(i+1)/21),.006);
  }
  kit.rod(red,[.046,.122,-.001],[.068,.075,.013],.004);
  kit.rod(red,[.068,.075,.013],[.077,.045,.037],.004);
  kit.rod(red,[.046,.122,-.001],[.067,.081,-.031],.004);
  kit.flush();
  if(discarded) {
    // Settle the actual tilted paper rim and flower petals on uneven-looking pavement.
    group.updateMatrixWorld(true);
    const vertex=new T.Vector3(),instance=new T.Matrix4(),world=new T.Matrix4();
    let low=Infinity;
    for(const mesh of group.children) {
      const pos=mesh.geometry?.getAttribute("position");
      if(!pos)continue;
      const count=mesh.isInstancedMesh?mesh.count:1;
      for(let j=0;j<count;j++) {
        if(mesh.isInstancedMesh) {mesh.getMatrixAt(j,instance);world.multiplyMatrices(mesh.matrixWorld,instance);}
        else world.copy(mesh.matrixWorld);
        for(let i=0;i<pos.count;i++) low=Math.min(low,vertex.fromBufferAttribute(pos,i).applyMatrix4(world).y);
      }
    }
    if(Number.isFinite(low))group.position.y+=.001-low;
  }
  return group;
}
