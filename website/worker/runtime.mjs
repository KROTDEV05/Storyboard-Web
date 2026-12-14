function json(data,status=200){
  return Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}

export function allowedValue(field,value){
  const {type,p}=field;
  if(type==="stage-number") return typeof value==="number" && Number.isFinite(value) && value>=field.min && value<=field.max;
  if(type==="percent") return Number.isInteger(value) && value>=0 && value<=100;
  if(type==="kelvin") return Number.isInteger(value) && value>=2800 && value<=7500;
  if(type==="angle") return Number.isInteger(value) && value>=0 && value<=359;
  if(typeof value!=="string" || value.length>(type==="long"?64000:2048)) return false;
  if(type==="choice") return field.choices.some(([id])=>id===value);
  if(type==="time") return /^\d{1,3}:[0-5]\d$/.test(value);
  if(type==="coords"){
    if(!value) return !field.value;
    const match=value.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    return !!match && Math.abs(+match[1])<=90 && Math.abs(+match[2])<=180;
  }
  if(["url","image","imageFile"].includes(type)){
    if(!value) return !field.value;
    if(type!=="url" && /^(?:img\/)?[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(value)) return true;
    if(/[\x00-\x20<>"\\]/.test(value)) return false;
    try{
      const url=new URL(value);
      return url.protocol==="https:" && !url.username && !url.password;
    }catch{return false;}
  }
  if(p[0]==="production" && p[1]==="story"){
    return value.startsWith(field.value.split(" ")[0]+" ") && value.includes(" | ");
  }
  return true;
}

function fieldRegistry(seed){
  return new Map(seed.groups.flatMap(group=>group.fields.map(field=>[field.id,field])));
}

export async function handleGuideApi(request, db, getSeed) {
  if(!["GET","POST"].includes(request.method)) return json({error:"คำขอนี้ใช้ไม่ได้"},405);
  if(!db) return json({error:"ฐานข้อมูลกำลังตั้งค่า"},503);
  try{
    const read=db.prepare("SELECT revision, edits FROM guide_content WHERE id=1");
    let current=await read.first();
    if(!current){
      const initial=Object.fromEntries([...fieldRegistry(await getSeed())].map(([key,field])=>[key,field.value]));
      await db.prepare("INSERT OR IGNORE INTO guide_content(id,revision,edits) VALUES(1,0,?)").bind(JSON.stringify(initial)).run();
      current=await read.first();
    }
    const edits=JSON.parse(current.edits);
    if(request.method==="GET") return json({revision:current.revision,edits});

    if(!request.headers.get("content-type")?.startsWith("application/json") ||
      +(request.headers.get("content-length")||0)>700000) return json({error:"ข้อมูลที่ส่งมามีขนาดใหญ่เกินไปหรือรูปแบบไม่รองรับ"},400);
    const payload=await request.text();
    if(payload.length>700000) return json({error:"ข้อมูลที่ส่งมาใหญ่เกินไป"},413);
    let input;
    try{input=JSON.parse(payload);}catch{return json({error:"อ่านข้อมูลที่ส่งมาไม่ได้"},400);}
    if(!Number.isInteger(input?.revision) || !input.changes || Array.isArray(input.changes) || typeof input.changes!=="object")
      return json({error:"กรุณาเลือกข้อมูลที่ต้องการแก้"},400);
    if(input.revision!==current.revision) return json({error:"มีคนบันทึกก่อนคุณ กรุณาโหลดข้อมูลล่าสุด"},409);
    const entries=Object.entries(input.changes);
    if(!entries.length) return json({revision:current.revision,edits});
    const seed=await getSeed();
    if(Object.hasOwn(input.changes,catalogKey)){
      const value=input.changes[catalogKey];
      if(!validProductionCatalog(value,seed,edits[catalogKey])) return json({error:"ตรวจรายการที่ต้องการเพิ่มหรือนำออก"},422);
      edits[catalogKey]=value;
    }
    const fullSeed=composeProductionSeed(seed,edits);
    const fields=fieldRegistry(fullSeed);
    for(const [key,value] of entries){
      if(key===catalogKey) continue;
      const field=fields.get(key);
      if(!field || !allowedValue(field,value)) return json({error:"ตรวจช่อง "+(field?.label||"ข้อมูลที่เลือก")+" แล้วลองอีกครั้ง"},422);
      edits[key]=value;
    }
    const productionState=applyComposedGuideEdits(fullSeed,edits);
    const {hiddenShots,hiddenPlaces}=productionState.settings.catalog;
    if(productionState.scout.scenes.some(([loc],i)=>!hiddenShots.includes(i+1) && hiddenPlaces.includes(loc)))
      return json({error:"ยังมีช็อตใช้โลเคชันนี้อยู่ ย้ายช็อตไปโลเคชันอื่นหรือนำช็อตออกก่อน"},422);
    const encoded=JSON.stringify(edits);
    if(new TextEncoder().encode(encoded).length>1900000) return json({error:"ข้อมูลรวมเกินขนาดที่บันทึกได้"},413);
    const result=await db.prepare("UPDATE guide_content SET edits=?, revision=revision+1 WHERE id=1 AND revision=?")
      .bind(encoded,current.revision).run();
    if(!result.meta.changes) return json({error:"มีคนบันทึกก่อนคุณ กรุณาโหลดข้อมูลล่าสุด"},409);
    return json({revision:current.revision+1,edits});
  }catch{
    return json({error:"ติดต่อฐานข้อมูลไม่ได้ในขณะนี้"},503);
  }
}
