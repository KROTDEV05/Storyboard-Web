"use strict";

const stageFields = {
  keyDistance:["ระยะไฟหลัก","ม.",0.5,8,0.01,2.5],
  fillDistance:["ระยะไฟเติม","ม.",0.5,8,0.01,2.8],
  rimDistance:["ระยะไฟขอบ","ม.",0.5,8,0.01,2],
  keyHeight:["ความสูงไฟหลัก","ม.",0.3,4,0.01,2.5],
  fillHeight:["ความสูงไฟเติม","ม.",0.3,4,0.01,1.8],
  rimHeight:["ความสูงไฟขอบ","ม.",0.3,4,0.01,2.4],
  keySize:["ขนาดหน้าไฟหลัก","ม.",0.05,2.4,0.01,0.65],
  fillSize:["ขนาดหน้าไฟเติม","ม.",0.05,2.4,0.01,0.85],
  rimSize:["ขนาดหน้าไฟขอบ","ม.",0.05,2.4,0.01,0.3],
  keyBeam:["องศาลำไฟหลัก","°",12,110,1,62],
  fillBeam:["องศาลำไฟเติม","°",12,110,1,82],
  rimBeam:["องศาลำไฟขอบ","°",12,110,1,39],
  flagAngle:["มุมตั้งแผงบังไฟ","°",0,359,1,260],
  flagDistance:["ระยะแผงบังไฟจากจุดยืน","ม.",0.4,4,0.01,1],
  ambient:["แสงฟ้าหรือแสงแวดล้อม","%",0,100,1,30],
  practicalIntensity:["แสงจากโคมในฉาก","%",0,100,1,50],
  exposure:["การชดเชยแสงจำลอง","EV",-3,3,0.1,0],
  cameraAngle:["ทิศที่ตั้งกล้อง","°",0,359,1,180],
  cameraDistance:["ระยะกล้องจากตัวแบบ","ม.",0.65,10,0.01,4],
  cameraHeight:["ความสูงกล้อง","ม.",0.18,4,0.01,1.55],
  focalLength:["ทางยาวโฟกัสเทียบฟูลเฟรม","มม.",18,105,1,35],
  aperture:["รูรับแสง","f/",1.4,16,.1,4],
  focusDistance:["ระยะโฟกัสจากกล้อง","ม.",.15,30,.01,2],
  subjectRotation:["หมุนตัวนักแสดงหลัก","°",-180,180,1,0],
  subjectX:["ตัวแบบหลัก ซ้าย–ขวา","ม.",-4,4,0.01,0],
  subjectZ:["ตัวแบบหลัก ด้านบน–ด้านล่าง","ม.",-4,4,0.01,0],
  actor2X:["ตัวแบบ 2 ซ้าย–ขวา","ม.",-4,4,0.01,1.1],
  actor2Z:["ตัวแบบ 2 ด้านบน–ด้านล่าง","ม.",-4,4,0.01,-0.4],
  actor3X:["ตัวแบบ 3 ซ้าย–ขวา","ม.",-4,4,0.01,-1.1],
  actor3Z:["ตัวแบบ 3 ด้านบน–ด้านล่าง","ม.",-4,4,0.01,0.3]
};
const stageText = {
  lightingType:"ประเภทการจัดแสง",sources:"แหล่งไฟและหน้าที่",blocking:"ตำแหน่งตัวละครและกล้องหน้างาน",frameNote:"ข้อสังเกตในการถ่าย"
};
const stageChoices = {
  manualFocus:["กำหนดระยะโฟกัสเอง",[[0,"ตามตัวแบบ"],[1,"กำหนดเอง"]]],
  flagEnabled:["ใส่แผงบังไฟในผัง",[[0,"ปิด"],[1,"เปิด"]]],
  actor2Visible:["แสดงตัวแบบ 2",[[0,"ซ่อน"],[1,"แสดง"]]],
  actor3Visible:["แสดงตัวแบบ 3",[[0,"ซ่อน"],[1,"แสดง"]]]
};

function stageDefaults(shot, preset = {}){
  const phase = preset.atmosphere || (shot.light==="กลางคืน"?"night":shot.light==="เย็น"?"dusk":"day");
  const atmospheric={day:[52,30],dusk:[30,50],night:[12,66]}[phase] || [26,42];
  const geometry={room:"room",park:"park",rama8:"riverside","talat-noi":"alley",athit:"alley",canal:"canal",edit:"post"};
  const lightShape={day:[.9,1,.35,74,92,48],dusk:[.65,.85,.3,62,82,39],night:[.45,.75,.22,50,75,34]}[phase]||[.65,.85,.3,62,82,39];
  const shapeKeys=["keySize","fillSize","rimSize","keyBeam","fillBeam","rimBeam"];
  const values={aperture:preset.scene==="mirror"||preset.scene==="puddle"?8:preset.frame==="detail"?4:preset.frame==="close"?2.8:preset.frame==="wide"?5.6:4,focusDistance:preset.cameraDistance??2,ambient:atmospheric[0],practicalIntensity:atmospheric[1],...Object.fromEntries(shapeKeys.map((name,i)=>[name,lightShape[i]]))};
  for(const [key,[, , min,max, ,fallback]] of Object.entries(stageFields)){
    const num=preset[key] ?? values[key] ?? fallback;
    values[key]=typeof num==="number"&&Number.isFinite(num)?Math.min(max,Math.max(min,num)):fallback;
  }
  return {
    ...preset,...values,
    scene:preset.scene||geometry[shot.loc]||"alley",atmosphere:phase,
    manualFocus:Number(Boolean(preset.manualFocus)),flagEnabled:Number(Boolean(preset.flagEnabled)),actor2Visible:Number(Boolean(preset.actor2Visible)),actor3Visible:Number(Boolean(preset.actor3Visible))
  };
}

