import {dressActor, wristWatch, fitContactFingers} from "./stage-wardrobe.js";
import * as T from "./three.module.js";
import {complexion, shapeFace, addEyes} from "./stage-complexion.js";
import { makeHeadGeometry, headEyes, makeHandGeometry, makeHandMap } from "./stage-head-asset.js";
import { makeCastHair } from "./stage-hair-asset.js";

const v = (x, y, z) => new T.Vector3(x, y, z);
function attach(group, geom, mat) {
  const mesh = new T.Mesh(geom, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function ellipsoid(group, mat, point, rx, ry, rz) {
  const mesh = attach(group, new T.SphereGeometry(1,18,12), mat);
  mesh.position.copy(point);
  mesh.scale.set(rx,ry,rz);
  return mesh;
}

// Displacements in metres preserve eyelid rims, nasal projection and the neck seam.
function expression(geometry,pose) {
  const smile=pose==="laugh"?1:pose==="selfie"?.73:0;
  const tense=pose==="weep"?1:pose==="recoil"?.75:pose==="stagger"?.35:0;
  if(!smile&&!tense) return geometry;
  const pos=geometry.attributes.position;
  const weight=(dx,dy,wx,wy)=>Math.exp(-.5*((dx/wx)**2+(dy/wy)**2));
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(z<.040) continue;
    const side=Math.sign(x), ax=Math.abs(x), cheek=weight(ax-.046,y+.023,.020,.020);
    const mouth=weight(ax-.025,y+.066,.012,.012), brow=weight(ax-.021,y-.036,.012,.010);
    const lid=weight(ax-.034,y-.016,.012,.006);
    const gate=T.MathUtils.smoothstep(z,.040,.074);
    const deltaY=smile*(.0095*mouth+.0046*cheek) - tense*.004*mouth + tense*.004*brow
      - Math.tanh((y-.015)/.004)*lid*(.0019*smile+.0038*tense);
    pos.setXYZ(i,x+side*gate*(.0049*smile*mouth-.0028*tense*brow),y+gate*deltaY,z+.0028*gate*cheek*smile);
  }
  geometry.computeVertexNormals();
  return geometry;
}
function extendNeck(group,face,headMesh,mat,transform) {
  const {position,normal,uv}=headMesh.geometry.attributes, tris=headMesh.geometry.index.array;
  const cuts=new Map(), key=i=>[position.getX(i),position.getY(i),position.getZ(i)].join(",");
  for(let i=0;i<tris.length;i+=3) for(let j=0;j<3;j++) {
    const a=tris[i+j],b=tris[i+(j+1)%3];
    if(Math.max(position.getY(a),position.getY(b))>-.10) continue;
    const A=key(a),B=key(b), edge=A<B?A+";"+B:B+";"+A;
    if(cuts.has(edge)) cuts.get(edge).count++; else cuts.set(edge,{a,b,count:1});
  }
  const P=[],N=[],U=[],I=[];
  function column(i) {
    const top=v().fromBufferAttribute(position,i), n=v().fromBufferAttribute(normal,i).applyQuaternion(face.quaternion);
    const angle=Math.atan2(top.x/.071,(top.z+.020)/.059);
    top.applyQuaternion(face.quaternion).add(face.position);
    const lower=transform(Math.sin(angle)*.077,1.465,Math.cos(angle)*.070-.014);
    const lowerN=v(Math.sin(angle),.08,Math.cos(angle)).normalize();
    for(const [point,norm] of [[top,n],[lower,lowerN]]) {
      P.push(...point.toArray());N.push(...norm.toArray());U.push(uv.getX(i),uv.getY(i));
    }
  }
  for(const {a,b,count} of cuts.values()) if(count===1) {
    const i=P.length/3;column(a);column(b);I.push(i+2,i,i+1,i+2,i+1,i+3);
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(P,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(N,3));g.setAttribute("uv",new T.Float32BufferAttribute(U,2));
  g.setIndex(I);attach(group,g,mat);
}

// Set the full mesh into a grip frame. Local -Y follows the fingers and +Z is the back of the hand.
function orientHand(hand,wrist,direction,dorsum) {
  const y=direction.clone().normalize().negate();
  const z=dorsum.clone().addScaledVector(y,-dorsum.dot(y)).normalize();
  const x=y.clone().cross(z).normalize();
  hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  hand.position.copy(wrist);
}
function gripFrame(center,side,halfWidth,halfHeight,horizontal,vertical,n) {
  return {
    wrist:center.clone().addScaledVector(horizontal,-side*(halfWidth+.066))
      .addScaledVector(vertical,-(halfHeight>.06?.077:.064)).addScaledVector(n,-.003),
    direction:vertical.clone().multiplyScalar(.49).addScaledVector(horizontal,side*.84).addScaledVector(n,-.20),
    dorsum:n.clone().multiplyScalar(-1).addScaledVector(horizontal,-side*.16)
  };
}
function bodyPose(pose) {
  const seated=["sit","seated","weep","floor-sit"].includes(pose);
  const lean=({weep:.26,"floor-sit":.23,sit:.11,seated:.11,reach:.71,run:.20,stagger:.26,steady:.14,support:.09,recoil:-.12,collar:.04})[pose]||0;
  const off=pose==="floor-sit"?-.71:seated?-.44:0;
  const twist=({walk:.07,run:.13,stagger:-.08,steady:.11,support:.08,recoil:-.14})[pose]||0;
  return {seated,lean,off,twist};
}

export function actor(scene,scheme,pose="stand",heldProp="") {
  const character=scheme.character || (scheme.longHair?"one":"hero");
  const female=character!=="hero" && character!=="male";
  const width=female?.9:1;
  const shoulderScale=female?.96:1;
  const stance=bodyPose(pose);
  const {seated,twist}=stance;
  const lean=pose==="reach"?(female?.31:.69):stance.lean;
  const off=pose==="reach"?(female?-.56:-.39):stance.off;
  const body=new T.Group();
  scene.add(body);
  const clothes=new T.Group();
  body.add(clothes);
  const handMaterial=new T.MeshStandardMaterial({color:0xd0aa92,map:makeHandMap(character),roughness:.72});
  const headMat=complexion(character);
  const transform=(x,y,z)=>{
    const dy=(y-.95)*shoulderScale;
    const a=twist*Math.min(1,Math.max(0,dy/.49));
    const weightShift=pose==="stagger"?.13:pose==="steady"?-.06:0;
    const xx=x*Math.cos(a)+z*Math.sin(a)+weightShift*Math.max(0,dy), zz=z*Math.cos(a)-x*Math.sin(a);
    return v(xx,.95+off+dy*Math.cos(lean)-zz*Math.sin(lean),dy*Math.sin(lean)+zz*Math.cos(lean)-.012);
  };
  const limbs=[];
  const face=new T.Group();
  const headOrigin=transform(0,1.669,.014);
  face.position.copy(headOrigin);
  const lookingDown=heldProp.startsWith("phone")&&pose!=="selfie";
  face.rotation.order="YXZ";
  face.rotation.set(lean+(pose==="weep"?.40:lookingDown?.22:pose==="collar"?.13:pose==="stagger"?.11:pose==="laugh"?-.11:-.025),
    twist+(pose==="support"?.30:pose==="recoil"?-.35:pose==="selfie"?.23:lookingDown?.16:pose==="reach"?.06:0),
    pose==="stagger"?.19:pose==="weep"?.08:pose==="selfie"?-.06:0);
  const skinMesh=attach(face,expression(shapeFace(makeHeadGeometry(character),character,lookingDown,headEyes(character)),pose),headMat);
  extendNeck(body,face,skinMesh,headMat,transform);
  face.add(makeCastHair(character));
  body.add(face);
  const phone=heldProp.startsWith("phone") || pose==="selfie";
  const landscape=heldProp==="phone-landscape";
  const phoneCenter=pose==="selfie"?v(.18,1.62,.51):heldProp==="phone-tap"?v(.095,seated?1.05:1.40,.29):v(.13,seated?.90:1.21,.40);
  const eyeMark=addEyes(face,skinMesh.geometry,headEyes(character),pose,heldProp,phoneCenter);
  const gripHands=[],wornHands=[];
  let handAnchor;
  for(const side of [-1,1]) {
    const hip=transform(side*.091*width,.947,-.003);
    const walk=pose==="walk"||pose==="run";
    const striding=pose==="run"?1.45:1;
    const knee=v(side*.101*width,seated?.485:.525,seated?.376:walk?side*.143*striding+.055:pose==="reach"?.12:.028);
    const ankle=v(side*(pose==="stagger"?.178:.114)*width,.103,seated?.395:walk?side*.219*striding:pose==="recoil"?side*.079:-.030);
    if(pose==="reach") {
      knee.set(side*(female?.177:.143),female?.22:.375,side>0?.278:.321);
      ankle.set(side*(female?.246:.153),.095,side>0?-.07:.03);
    }
    if(pose==="stagger" || pose==="steady") {
      const stagger=pose==="stagger";
      knee.z += side*(stagger?.05:-.045);
      ankle.z += side*(stagger?.13:-.085);
      ankle.x=side*(stagger?.112:.094);
    }
    if(pose==="floor-sit"){
      knee.set(side*.154,.438,.32);
      ankle.set(side*.159,.095,.56);
    }
    const shoulder=transform(side*.169*width,1.424,-.008);
    let elbow=transform(side*.215*width,1.167,walk?-side*.106:.006);
    let wrist=transform(side*.218*width,.968,walk?-side*.183:.044);
    let fingers=v(side*.035,-1,.10), dorsum=v(side,0,.18), grip=.23;
    if(seated) {
      elbow=transform(side*.229*width,1.164,.045);
      wrist=v(side*.145,.575,.33); fingers=v(-side*.17,-.88,.47); dorsum=v(side,.28,.12);
    }
    if(pose==="run") {
      elbow=transform(side*.246,1.193,-side*.144);
      wrist=transform(side*.206,1.254,-side*.149+.189);
      fingers=v(0,.44,.90); dorsum=v(side,.2,-.12);grip=.71;
    }
    if(pose==="weep") {
      if(side===-1){
        elbow=v(-.15,.71,.27);
        wrist=v(-.077,headOrigin.y-.132,headOrigin.z+.105);
        fingers=v(.17,.82,-.19);dorsum=v(-.48,-.04,1);grip=.82;
      }else{
        elbow=v(.184,.653,.30);
        wrist=v(-.092,.568,.413);
        fingers=v(-.64,-.52,.38);dorsum=v(.02,1,.23);grip=.30;
      }
    } else if(pose==="floor-sit"){
      elbow=v(side*.183,.53,.287);
      wrist=v(side*.089,.461,.361);
      fingers=v(-side*.35,-.65,.53);dorsum=v(side*.52,.55,.39);grip=.27;
    } else if(pose==="steady" && side===-1) {
      // A bent elbow supports the upper arm of the woman beside her at the 06A mark.
      elbow=transform(-.104,1.132,.103);
      wrist=transform(-.128,1.339,.11);
      fingers=v(-.39,-.83,-.22);dorsum=v(.84,.08,.41);grip=.70;
    } else if(pose==="steady" && side===1) {
      elbow=transform(.178,1.191,.048);wrist=transform(-.015,1.097,.14);
      fingers=v(-.80,-.18,.40);dorsum=v(.02,.52,.68);grip=.40;
    } else if(pose==="support" && side===1) {
      elbow=transform(.34,1.40,.045);wrist=transform(.48,1.42,.094);
      fingers=v(.77,-.53,.11);dorsum=v(0,1,.18);
    } else if(pose==="stagger") {
      elbow=transform(side*.277,1.162,.07);wrist=transform(side*.285,.994,.095);
      fingers=v(side*.18,-1,.22);dorsum=v(side,0,.37);grip=.38;
    } else if(pose==="recoil" && side===1) {
      elbow=transform(.204,1.19,.095);wrist=transform(.118,1.331,.252);
      fingers=v(-.22,1,.17);dorsum=v(.15,.03,-1);grip=.12;
    } else if(pose==="collar") {
      elbow=transform(side*.24,1.201,.156);wrist=transform(side*.115,1.424,.145);
      fingers=v(-side*.70,.67,-.19);dorsum=v(side*.57,0,1);grip=.72;
    } else if(pose==="laugh" && side===-1) {
      elbow=transform(-.22,1.184,.06);wrist=transform(-.111,1.293,.175);
      fingers=v(.47,.79,.24);dorsum=v(-.33,.18,.91);grip=.36;
    } else if(pose==="reach" && side===(female?-1:1)) {
      // Both forearms extend into the same working plane. The giver clasps the
      // stems low; the receiver presents the palm higher up the stems.
      elbow=female?transform(side*.205,1.175,.14):v(.153,.676,.15);
      wrist=female?v(-.133,.399,.397):v(.142,.369,.385);
      fingers=female?v(.32,-.24,.86):v(-.13,-.69,.76);
      dorsum=female?v(-.25,-.87,.06):v(-.91,.25,.35);
      grip=female?.22:.92;
    } else if(pose==="reach" && !female) {
      // His spare hand rests on the raised knee as he bends to the ground.
      elbow=transform(-.215,1.16,.045);wrist=v(-.17,.484,.255);
      fingers=v(.30,-.58,.69);dorsum=v(-.51,.65,.34);grip=.28;
    } else if(pose==="reach" && female) {
      elbow=transform(.24,1.12,.045);wrist=v(.16,.279,.35);
      fingers=v(-.32,-.14,.92);dorsum=v(.23,-.94,-.15);grip=.28;
    } else if(heldProp==="phone-tap" && side===-1){
      elbow=seated?v(-.175,.784,.164):transform(-.21,1.19,.095);
      wrist=phoneCenter.clone().add(v(-.14,-.065,-.031));
      fingers=v(.87,.45,.23);dorsum=v(-.14,.10,.94);grip=.13;
    } else if(phone && (landscape || side===1)) {
      // Build this grip in screen space. The fingers run along the case and the
      // thumb rests on its side; the central display remains visible in close-up.
      const n=face.position.clone().add(v(0,0,.071)).sub(phoneCenter).normalize();
      const horizontal=v(0,1,0).cross(n).normalize();
      const vertical=n.clone().cross(horizontal).normalize();
      const gripPose=gripFrame(phoneCenter,side,landscape?.0765:.0375,landscape?.0375:.0765,horizontal,vertical,n);
      wrist=gripPose.wrist;
      if(pose==="selfie") elbow=transform(.275,1.385,.251);
      else elbow=seated?v(side*.199,.753,.18):transform(side*.221,1.158,.110);
      fingers=gripPose.direction;dorsum=gripPose.dorsum;grip=.38;
    } else if(side===1&&(heldProp==="door"||heldProp==="hand")) {
      // Worn keys hang below a partly closed hand; a cigarette rests between distal fingers.
      grip=heldProp==="door"?.86:.47;
      wrist=transform(.225,heldProp==="door"?1.012:1.037,.108);
      fingers=v(-.18,-.86,.47);dorsum=v(.81,.13,.48);
    }
    limbs.push({hip,knee,ankle,shoulder,elbow,wrist});
    if(character==="one" && side===-1) wristWatch(clothes,wrist,elbow,dorsum);
    const hand=attach(body,makeHandGeometry(character,side,phone&&(landscape||side===1)?0:grip),handMaterial);
    orientHand(hand,wrist,fingers,dorsum);
    wornHands.push({side,wrist,hand});
    if(phone && (landscape || side===1)) {
      gripHands.push({hand,side,wrist});
    }
    if(side===(pose==="reach" && female?-1:1)) {
      // Local thumb/index pinch point, expressed in the actor's coordinate system.
      handAnchor=v(-.032,-.113,-.026).applyQuaternion(hand.quaternion).add(wrist);
    }
  }
  const updateSleeve=dressActor(clothes,character,scheme,transform,limbs,handMaterial.color);
  for(const h of wornHands)updateSleeve(h.side,h.wrist,h.hand);
  function fitPhoneGrip(rotation) {
    const horizontal=v(1,0,0).applyQuaternion(rotation),vertical=v(0,1,0).applyQuaternion(rotation),n=v(0,0,1).applyQuaternion(rotation);
    for(const grip of gripHands) {
      const pose=gripFrame(phoneCenter,grip.side,landscape?.0765:.0375,landscape?.0375:.0765,horizontal,vertical,n);
      orientHand(grip.hand,pose.wrist,pose.direction,pose.dorsum);
      fitContactFingers(grip.hand,grip.side,phoneCenter,landscape?.0765:.0375,landscape?.0375:.0765,horizontal,vertical,n);
      updateSleeve(grip.side,pose.wrist,grip.hand);
    }
  }
  return {body,headY:headOrigin.y,seated,hand:handAnchor,eyeMark,phoneCenter,fitPhoneGrip,anchor:transform(0,1.35,0)};
}

