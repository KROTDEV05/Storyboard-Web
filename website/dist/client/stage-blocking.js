const identity = {
  hero:{label:"ผู้ชายตัวเอก",skin:0xb68166,shirt:0xdedbd4,pants:0x353a41,hair:0x252526},
  one:{label:"ผู้หญิงคนที่ 1",skin:0xc08e76,shirt:0xc2aa70,pants:0x353632,hair:0x292423,longHair:true},
  two:{label:"ผู้หญิงคนที่ 2",skin:0xc4937d,shirt:0x713449,pants:0x3f383a,hair:0x211f22,longHair:true},
  three:{label:"ผู้หญิงคนที่ 3",skin:0xad806b,shirt:0x526f74,pants:0x3a494c,hair:0x302a29,longHair:true},
  friend:{label:"เพื่อน",skin:0xb88b77,shirt:0x8a8b70,pants:0x454742,hair:0x302823,longHair:true}
};
const choreography = {
  "01A":[["hero","walk",24]], "01B":[["hero","selfie",6]],
  "02A":[["hero","reach",67],["one","reach",-60]],
  "03A":[["two","laugh",-20],["friend","stand",22]],
  "03B":[["hero","stand",150],["three","walk",-30]],
  "04A":[["hero","run",169]], "04B":[["hero","stand",142],["one","walk",25]],
  "04C":[["one","stand",-15]], "04D":[["hero","stand",150],["two","stand",-17]],
  "04E":[["three","stand",-22]], "04F":[["one","stand",-18]],
  "04G":[["one","stand",20],["two","stand",-15],["three","stand",-45]],
  "04H":[["hero","stand",51]], "05A":[["hero","walk",8]], "05B":[["hero","collar",145]],
  "06A":[["two","stagger",0],["friend","steady",13]],
  "06B":[["one","weep",-14],["hero","stand",160]],
  "06C":[["three","recoil",-42],["friend","support",36]],
  "07C":[["hero","walk",166]], "08A":[["hero","walk",-10]],
  "10C":[["hero","sit",-21]], "09B":[["hero","sit",18]], "11C":[["hero","floor-sit",131]], "11D":[["hero","sit"]]
};
const inserts = new Set(["01C","07B","08B","10A","10B","11A","11D"]);
export const isScreenInsert = code => inserts.has(code);

export function castForShot({code,id,pose,actor2Pose,actor3Pose}) {
  const sequence = choreography[code] || (Number(id) === 25 ? [["hero","walk",142],["three","walk",-25]] :
    Number(id) === 26 ? [["hero","walk"],["friend","walk",170]] : []);
  return ["hero","two","three"].map((fallback,i) => {
    const [character,action,rotation] = sequence[i] || [fallback];
    const savedPose = [pose,actor2Pose,actor3Pose][i];
    const poseName = action || savedPose || "stand";
    return {character, scheme:{...identity[character],character,carryBag:character==="hero"&&["04A","05A","07C","08A","06B"].includes(code)}, pose:poseName, yaw:(rotation || 0) + (i === 0 && inserts.has(code) ? -145 : 0)};
  });
}
