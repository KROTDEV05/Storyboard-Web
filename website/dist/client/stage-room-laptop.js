import * as T from "./three.module.js";

export function floorLaptop(stage, block) {
  const laptop = new T.Group();
  laptop.name = "แล็ปท็อปงานข้างที่นั่ง";
  laptop.position.set(.32,.003,-.64);
  laptop.rotation.y = -.87;
  stage.add(laptop);
  const graphite = new T.MeshStandardMaterial({color:0x343941,metalness:.56,roughness:.38});
  const keys = new T.MeshStandardMaterial({color:0x202427,roughness:.78});
  block(laptop,graphite,0,.008,0,.338,.014,.229);
  const keyboard = new T.InstancedMesh(new T.BoxGeometry(.020,.002,.015),keys,48);
  const placement = new T.Matrix4();
  for(let row=0;row<4;row++) for(let column=0;column<12;column++){
    placement.makeTranslation((column-5.5)*.024,.016,-.062+row*.020);
    keyboard.setMatrixAt(row*12+column,placement);
  }
  keyboard.receiveShadow = true;
  laptop.add(keyboard);
  block(laptop,keys,0,.016,.067,.112,.001,.053);
  const hinge = new T.Group();
  hinge.position.set(0,.016,-.108);
  hinge.rotation.x = -.25;
  laptop.add(hinge);
  block(hinge,graphite,0,.106,0,.338,.212,.009);
  const canvas = document.createElement("canvas");
  canvas.width=256; canvas.height=144;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#899aaf"; ctx.fillRect(0,0,256,144);
  ctx.fillStyle="#454d60"; ctx.fillRect(0,0,256,14);
  ctx.fillStyle="#65768c"; ctx.fillRect(0,14,52,130);
  ctx.fillStyle="#b6c4d0"; ctx.fillRect(82,26,137,108);
  ctx.fillStyle="#758697";
  for(let row=0;row<8;row++)ctx.fillRect(94,42+row*8,row%3===2?74:109,2);
  const display=new T.CanvasTexture(canvas);
  display.colorSpace=T.SRGBColorSpace;
  const screen=new T.MeshStandardMaterial({map:display,emissive:0xcadfff,emissiveMap:display,emissiveIntensity:.60,roughness:.30});
  const face=new T.Mesh(new T.PlaneGeometry(.319,.188),screen);
  face.position.set(0,.107,.005);
  hinge.add(face);
  const backlight=new T.PointLight(0xbcd6ff,0,.82,2);
  backlight.position.set(-.09,.15,.12);
  laptop.add(backlight);
  return level => {screen.emissiveIntensity=.06+level*.95;backlight.intensity=level*.27;};
}
