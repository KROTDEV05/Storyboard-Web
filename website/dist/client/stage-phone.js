import * as T from "./three.module.js";
import {Reflector} from "./lighting-reflector.js";

let clipStill;
function loadClipStill() {
  if (!clipStill) {
    const image = new Image();
    image.src = new URL("./img/11A.jpg", import.meta.url).href;
    clipStill = image.decode().then(() => image).catch(() => null);
  }
  return clipStill;
}

function roundedOutline(w, h, r) {
  const x = w / 2, y = h / 2, shape = new T.Shape();
  shape.moveTo(-x+r, -y); shape.lineTo(x-r, -y); shape.quadraticCurveTo(x, -y, x, -y+r);
  shape.lineTo(x, y-r); shape.quadraticCurveTo(x, y, x-r, y);
  shape.lineTo(-x+r, y); shape.quadraticCurveTo(-x, y, -x, y-r);
  shape.lineTo(-x, -y+r); shape.quadraticCurveTo(-x, -y, -x+r, -y);
  return shape;
}

function glassFace(w, h, r) {
  const geometry = new T.ShapeGeometry(roundedOutline(w, h, r), 7);
  const uv = geometry.getAttribute("uv"), position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; ++i) uv.setXY(i, position.getX(i) / w + .5, position.getY(i) / h + .5);
  return geometry;
}

function displayImage(code, night) {
  const landscape = code === "11A";
  const canvas = document.createElement("canvas");
  canvas.width = landscape ? 792 : 396; canvas.height = landscape ? 396 : 792;
  const ctx = canvas.getContext("2d");
  const bg = night ? "#131a20" : "#eef2f0", fg = night ? "#d6dedb" : "#263334";
  const muted = night ? "#a1acae" : "#58666a";
  const panel = night ? "#263137" : "#ffffff", outgoing = night ? "#355248" : "#c2e3d5";
  function rect(x, y, w, h, color, r = 0) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
  }
  function label(value, x, y, size, color = fg, weight = 500) {
    ctx.fillStyle = color; ctx.font = weight+" "+size+"px 'Leelawadee UI', Tahoma, sans-serif";
    ctx.textBaseline = "middle"; ctx.fillText(value, x, y);
  }
  function clipFrame(x, y, w, h, image) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(x,y,w,h,landscape ? 0 : 14); ctx.clip();
    rect(x,y,w,h,"#92684c");
    if (image) {
      // Extract only the first-day selfie inside the screen of the project's own 11A frame.
      ctx.drawImage(image,180,78,340,176,x,y,w,h);
    }
    const shade = ctx.createLinearGradient(x,y+h*.55,x,y+h);
    shade.addColorStop(0,"rgba(0,0,0,0)"); shade.addColorStop(1,"rgba(0,0,0,.56)");
    rect(x,y,w,h,shade);
    ctx.restore();
  }
  function paint(image) {
    rect(0,0,canvas.width,canvas.height,bg);
    if (landscape) {
      clipFrame(0,0,792,396,image);
      rect(43,334,702,4,"#8b9294",2); rect(43,334,91,4,"#edf0eb",2);
      rect(45,350,5,19,"#f3f4ed",1); rect(54,350,5,19,"#f3f4ed",1);
      label("0:02  /  0:16",75,360,17,"#f3f4ed"); return;
    }
    label(night ? "22:48" : "16:24",29,33,17,fg,650);
    for (let b=0;b<4;b++) rect(299+b*6,37-b*2.5,4,3+b*2.5,fg,1);
    rect(334,25,29,13,muted,3); rect(336,27,20,9,bg,2); rect(337,28,16,7,fg,1);
    if (code === "08B") {
      label("บัญชีของฉัน",28,111,32,fg,650);
      rect(22,172,352,187,"#2b4a4a",22);
      label("ยอดเงินคงเหลือ",45,218,22,"#c4d9d4");
      label("฿ 86.00",43,281,51,"#f2f4e9",650);
      label("รายการล่าสุด",28,412,24,fg,650);
      label("ค่าเดินทาง",35,488,22); label("− 35.00",263,488,22,muted);
      rect(30,528,335,1,muted); label("อาหาร",35,571,22); label("− 55.00",263,571,22,muted);
    } else if (code === "07B") {
      const grad=ctx.createLinearGradient(0,65,350,716); grad.addColorStop(0,"#263a48");grad.addColorStop(1,"#1b252f");
      rect(0,61,396,730,grad);
      label("22:48",91,198,72,"#dbe4e9",400);
      rect(19,336,358,131,"#35434c",19);
      label("กลุ่มงาน",43,370,22,"#e3e9e4",700);
      label("ขอไฟล์แก้คืนนี้นะ",43,422,31,"#f2f4e9",550);
    } else {
      rect(0,69,396,83,panel); label("‹",22,109,44,muted,400);
      label("ที่บ้าน",84,111,29,fg,650);
      const first = code === "01C";
      label("วันแรกที่ถึงกรุงเทพฯ",104,199,18,muted);
      clipFrame(105,248,256,142,image);
      ctx.fillStyle="#f7f7ec"; ctx.beginPath();ctx.moveTo(225,298);ctx.lineTo(225,335);ctx.lineTo(253,316);ctx.fill();
      rect(25,414,227,69,panel,22);
      label("กินข้าวด้วยนะ",47,450,30,fg,600);
      if (first) {
        rect(81,519,282,74,outgoing,22);
        label("เดี๋ยวออกไปหาอะไรกิน",98,557,23);
      }
      rect(19,694,358,53,panel,25);label("ข้อความ",43,720,20,muted);
    }
    rect(140,770,116,6,muted,3);
  }
  paint(null);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 2;
  const needsClip = !["07B","08B"].includes(code);
  const ready = needsClip ? loadClipStill().then(image => {if(image){paint(image);texture.needsUpdate=true;}}) : null;
  return {texture,ready};
}

const standard = (color, roughness, metalness = 0) => new T.MeshStandardMaterial({color,roughness,metalness});
function mesh(parent, geo, mat, x, y, z) {
  const result = new T.Mesh(geo,mat);
  result.castShadow = result.receiveShadow = true;
  result.position.set(x,y,z); parent.add(result);
  return result;
}

export function handheld(stage, materials, model, code, night) {
  const selfie = code === "01B", mirror = code === "11D", landscape = mirror || code === "11A";
  const w = landscape ? .153 : .075, h = landscape ? .075 : .153;
  const group = new T.Group();
  model.body.add(group);
  if (model.phoneCenter) group.position.copy(model.phoneCenter);
  else if (selfie && model.hand) group.position.copy(model.hand).add(new T.Vector3(0,.045,0));
  else group.position.set(.13,model.seated ? .9 : 1.21,.40);
  const face = new T.Vector3(0,model.headY+.034,.089);
  const screenDirection = face.clone().sub(group.position).normalize();
  const upward = new T.Vector3(0,1,0), origin = new T.Vector3(), orientation = new T.Matrix4();
  const previousGrip = new T.Quaternion();
  let hasGrip = false;
  function faceToward(normal) {
    orientation.lookAt(normal,origin,upward);
    group.quaternion.setFromRotationMatrix(orientation);
    group.rotateZ(landscape ? -.045 : selfie ? .055 : .075);
    if (!hasGrip || previousGrip.angleTo(group.quaternion) > .0001) {
      model.fitPhoneGrip?.(group.quaternion);
      previousGrip.copy(group.quaternion);
      hasGrip = true;
    }
  }
  faceToward(screenDirection);

  const rim = standard(0x4d5252,.32,.68), back = standard(0x555b60,.43,.41);
  const black = standard(0x15191d,.28,.28), lens = standard(0x182535,.10,.47);
  const chassis = new T.ExtrudeGeometry(roundedOutline(w-.0014,h-.0014,.009),{
    depth:.006,bevelEnabled:true,bevelSegments:2,steps:1,bevelThickness:.0007,bevelSize:.0007,curveSegments:7,
  });
  const shell = mesh(group,chassis,rim,0,0,-.003);
  const backPanel = mesh(group,glassFace(w-.002,h-.002,.008),back,0,0,-.0038);
  backPanel.rotation.y = Math.PI;
  mesh(group,glassFace(w-.001,h-.001,.008),black,0,0,.0039);
  const cameraX = landscape ? -(w/2-.014) : w/2-.015, cameraY = h/2-.021;
  const cameraIsland = mesh(group,new T.BoxGeometry(.020,.031,.0024),back,cameraX,cameraY,-.0049);
  for (const delta of [-.007,.007]) {
    const bezel = mesh(cameraIsland,new T.CylinderGeometry(.0058,.0058,.0018,16),rim,0,delta,-.0017);
    bezel.rotation.x = -Math.PI/2;
    mesh(bezel,new T.CylinderGeometry(.0042,.0042,.0007,16),lens,0,.001,0);
  }
  mesh(group,new T.BoxGeometry(.0016,.016,.0027),rim,w/2,-h*.095,0);
  let screen, ready;
  if (mirror) {
    const reflectorShader = Reflector.ReflectorShader;
    screen = new Reflector(glassFace(w-.005,h-.005,.007), {
      color:0xf3f6fb,textureWidth:512,textureHeight:320,clipBias:.0002,multisample:0,
      shader:{
        ...reflectorShader,name:"BlackDisplayGlass",
        uniforms:{...reflectorShader.uniforms,reflectance:{value:.16}},
        // A switched-off cover glass scales scene-linear radiance. Overlay blending
        // makes bright skin in the reflection glow even though the handset is dark.
        fragmentShader:`
          uniform sampler2D tDiffuse;
          uniform vec3 color;
          uniform float reflectance;
          varying vec4 vUv;
          #include <logdepthbuf_pars_fragment>
          void main() {
            #include <logdepthbuf_fragment>
            vec3 reflected = max(vec3(0.), texture2DProj(tDiffuse, vUv).rgb);
            gl_FragColor=vec4(vec3(.0008,.0011,.0014)+reflected*color*reflectance,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    screen.position.z=.00425; group.add(screen);
  } else {
    const image = displayImage(code,night); ready=image.ready;
    // The pixels emit light; they must not receive a bright specular echo from
    // the practical used to model the handset's own light on the actor.
    const display = new T.MeshBasicMaterial({
      map:image.texture,color:new T.Color().setScalar(night ? .64 : .93),
      envMap:stage.environment || null,combine:T.MixOperation,reflectivity:.018,
    });
    screen = mesh(group,glassFace(w-.005,h-.006,.006),display,0,0,.00425);
    screen.castShadow = screen.receiveShadow = false;
  }
  if (!landscape) mesh(group,new T.CircleGeometry(.0019,12),black,0,h*.445,.0045);
  const eyeDir = new T.Vector3(), cameraDir = new T.Vector3();
  function aimReflection(camera) {
    if (!mirror) return;
    model.body.updateWorldMatrix(true,false);
    if (model.eyeMark) {
      model.eyeMark.getWorldPosition(eyeDir);
      model.body.worldToLocal(eyeDir);
    } else eyeDir.copy(face);
    // Place the eyes just above the middle of the landscape screen. It only
    // subtends a portion of the face when held at a natural reading distance.
    eyeDir.y -= .011;
    eyeDir.sub(group.position).normalize();
    camera.getWorldPosition(cameraDir);
    model.body.worldToLocal(cameraDir).sub(group.position).normalize();
    const cosine = Math.sqrt(Math.max(0,(1 + eyeDir.dot(cameraDir)) * .5));
    screen.material.uniforms.reflectance.value = .16 + .84 * (1-cosine)**5;
    cameraDir.add(eyeDir);
    if (cameraDir.lengthSq() > .001) faceToward(cameraDir.normalize());
  }
  return {group,screen,shell,ready,aimReflection};
}
