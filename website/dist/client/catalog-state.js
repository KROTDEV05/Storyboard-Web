"use strict";

const catalogKey = "production-catalog-v1";
const catalogLimits = {shots:100, places:40, docs:30};
const lightPhases = ["กลางวัน","เย็น","กลางคืน","ตัดต่อ"];

function readProductionCatalog(value){
  return value ? JSON.parse(value) : {shots:0,places:0,docs:0,hiddenShots:[],hiddenPlaces:[],hiddenDocs:[]};
}

function validProductionCatalog(value, seed, previous){
  if(typeof value!=="string" || value.length>20000) return false;
  try{
    const c=readProductionCatalog(value);
    const old=readProductionCatalog(previous);
    if(Object.keys(c).length!==6) return false;
    for(const [key,max] of Object.entries(catalogLimits)){
      if(!Number.isInteger(c[key]) || c[key]<old[key] || c[key]>Math.min(max,old[key]+1)) return false;
    }
    const shots=seed.base.scout.scenes.length;
    const places=seed.base.scout.locations.map(place=>place.id);
    const docs=Object.keys(seed.base.documents);
    const listValid=(list,predicate)=>Array.isArray(list) && new Set(list).size===list.length && list.every(predicate);
    const custom=(id,prefix,max)=>typeof id==="string" && id.startsWith(prefix) &&
      /^(?:[1-9]\d*)$/.test(id.slice(prefix.length)) && Number(id.slice(prefix.length))<=max;
    return listValid(c.hiddenShots,id=>Number.isInteger(id) && id>=1 && id<=shots+c.shots)
      && listValid(c.hiddenPlaces,id=>places.includes(id) || custom(id,"place-",c.places))
      && listValid(c.hiddenDocs,id=>docs.includes(id) || custom(id,"note-",c.docs));
  }catch{return false;}
}

function composeProductionSeed(seed, edits){
  const c=readProductionCatalog(edits[catalogKey]);
  const {scout, production, documents, settings}=seed.base;
  settings.catalog=c;
  settings.lighting ||= {};
  settings.stage ||= {};
  settings.gaffer ||= {};
  const defaultLighting = ()=>({
    look:"กำหนดบรรยากาศและแหล่งกำเนิดแสงก่อนเริ่มถ่าย",
    key:"ตั้งแสงหลักเฉียง 45° ปรับตามตำแหน่งตัวแบบ",fill:"ใช้แผ่นสะท้อนเติมด้านเงาเท่าที่จำเป็น",
    rim:"เริ่มจากปิดไฟขอบ แล้วเปิดเมื่อฉากหลังกับตัวแบบแยกกันไม่ชัด",
    camera:"ล็อกไวต์บาลานซ์และเช็กไฮไลต์ก่อนถ่าย",check:"ถ่ายเทกทดสอบแล้วเทียบมอนิเตอร์กับภาพต่อเนื่อง",
    simulation:{keyAngle:45,fillAngle:315,rimAngle:170,key:75,fill:25,rim:20,temperature:4800}
  });
  const field=(id,p,label,type,value,choices)=>({id,p,label,type,value,...(choices?{choices}:{})});
  const add=(category,title,record,fields)=>seed.groups.push({category,title,record,fields});

  for(let n=1;n<=c.places;n++){
    const id="place-"+n, i=scout.locations.length, pin="pin-new-"+n, photo="photo-new-"+n;
    const place={id,title:"โลเคชันใหม่ "+n,short:"โลเคชันใหม่ "+n,type:"สถานที่ถ่าย",about:"",prep:"",lightingSetup:"",map:"",access:"",filming:"",schedule:"",permit:"",phone:"",source:["ข้อมูลเพิ่มเติม",""]};
    scout.locations.push(place);
    scout.pins[pin]=["จุดตั้งกล้อง","","","",photo];
    seed.base.photos[photo]={file:"",title:"ภาพสถานที่",year:"",source:"",author:"",coords:"",license:"",creditUrl:""};
    settings.firstPin[id]=pin;
    settings.coverPhoto[id]=photo;
    const labels={title:"ชื่อเต็ม",short:"ชื่อบนการ์ด",type:"ลักษณะพื้นที่",about:"ภาพรวม",prep:"ของที่ต้องเตรียม",lightingSetup:"แผนจัดไฟรวมของโลเคชัน",map:"เส้นทางเข้าจุดถ่าย",access:"ทางเข้าและเวลาเปิด",filming:"ช่วงเวลาถ่าย",schedule:"คิวแนะนำ",permit:"การขออนุญาต",phone:"โทรศัพท์"};
    add("โลเคชัน",place.title,{kind:"place",id},[
      ...Object.entries(labels).map(([key,label])=>field(id+"-"+key,["scout","locations",i,key],label,["title","short","type","phone"].includes(key)?"text":"long",place[key])),
      field(id+"-source",["scout","locations",i,"source",1],"ลิงก์ข้อมูลสถานที่","url",""),
      ...[["ชื่อหมุด","text"],["พิกัดละติจูด,ลองจิจูด","coords"],["ลิงก์อ้างอิง","url"],["จุดสังเกต","long"]].map(([label,type],j)=>field(id+"-pin-"+j,["scout","pins",pin,j],label,type,scout.pins[pin][j])),
      field(id+"-photo",["photos",photo,"file"],"ลิงก์ภาพสถานที่จริง","image",""),
      field(id+"-author",["photos",photo,"author"],"เครดิตภาพ","text",""),
      field(id+"-credit",["photos",photo,"creditUrl"],"ลิงก์ที่มาภาพ","url","")
    ]);
  }

  const locationChoices=scout.locations.map(place=>[place.id,place.short||place.title]);
  const pinChoices=[["","ใช้หมุดหลักของสถานที่"],...Object.entries(scout.pins).map(([id,data])=>[id,data[0]])];
  const fallbackPlace=locationChoices.find(([id])=>!c.hiddenPlaces.includes(id))?.[0]||locationChoices[0][0];
  for(let n=1;n<=c.shots;n++){
    const index=scout.scenes.length, id=index+1, key="custom-shot-"+id;
    const title="ช็อตใหม่ "+id;
    scout.scenes.push([fallbackPlace,"",title,"กลางวัน",""]);
    scout.cameraPoints[id]=["","",0];
    production.times.push(0);
    settings.imageOverrides[id]="";
    settings.lighting[id]=defaultLighting();
    const fields=[
      field(key+"-location",["scout","scenes",index,0],"โลเคชัน","choice",fallbackPlace,locationChoices),
      field(key+"-code",["scout","scenes",index,1],"รหัสช็อต","text",""),
      field(key+"-title",["scout","scenes",index,2],"ชื่อช็อต","text",title),
      field(key+"-phase",["scout","scenes",index,3],"ช่วงแสง","choice","กลางวัน",lightPhases.map(v=>[v,v])),
      field(key+"-action",["scout","scenes",index,4],"เหตุการณ์และวิธีถ่าย","long",""),
      field(key+"-time",["production","times",index],"นาทีในคลิป (นาที:วินาที)","time","0:00"),
      field(key+"-image",["settings","imageOverrides",id],"ลิงก์ภาพสตอรี่บอร์ด","image",""),
      field(key+"-pin",["scout","cameraPoints",id,0],"หมุดตั้งกล้อง","choice","",pinChoices),
      field(key+"-camera",["scout","cameraPoints",id,1],"ทิศและวิธีตั้งกล้อง","long",""),
      field(key+"-angle",["scout","cameraPoints",id,2],"องศาของกล้อง","angle",0),
      field("ready-shot-"+id,["settings","shotReadiness",id],"สถานะเช็กสถานที่","choice","no",[["no","รอเช็กสถานที่"],["yes","พร้อมถ่าย"]])
    ];
    add("ช็อต",title,{kind:"shot",id},fields);
  }

  for(let n=1;n<=c.docs;n++){
    const id="note-"+n, index=production.docs.length, title="เอกสารใหม่ "+n;
    production.docs.push(["บันทึก",title,"",""]);
    documents[id]={kind:"word",blocks:[["text","",""]]};
    add("เอกสาร",title,{kind:"doc",id},[
      field(id+"-title",["production","docs",index,1],"ชื่อเอกสาร","text",title),
      field(id+"-caption",["production","docs",index,2],"คำอธิบาย","text",""),
      field(id+"-link",["production","docs",index,3],"ลิงก์ไฟล์ (ถ้ามี)","url",""),
      field(id+"-body",["documents",id,"blocks",0,1],"เนื้อหา","long","")
    ]);
  }

  for(const group of seed.groups){
    for(const f of group.fields){
      if(f.type!=="choice") continue;
      const [scope,key,,column]=f.p;
      if(scope==="scout" && key==="scenes" && column===0){
        f.choices=locationChoices.filter(([id])=>!c.hiddenPlaces.includes(id) || id===(edits[f.id]??f.value));
      }
      if(scope==="scout" && key==="cameraPoints" && column===0) f.choices=pinChoices;
    }
  }
  const descriptions={look:"ภาพที่อยากได้",key:"ไฟหลัก",fill:"ไฟเติมเงา",rim:"ไฟขอบและไฟฉาก",camera:"การตั้งค่ากล้อง",check:"เช็กก่อนกดถ่าย"};
  const simulationLabels={keyAngle:"องศาไฟหลัก",fillAngle:"องศาไฟเติม",rimAngle:"องศาไฟขอบ",key:"ความแรงไฟหลัก (%)",fill:"ความแรงไฟเติม (%)",rim:"ความแรงไฟขอบ (%)",temperature:"อุณหภูมิสี (K)"};
  for(const [key,plan] of Object.entries(settings.lighting)){
    const id=Number(key);
    const path=["settings","lighting",id];
    const [loc,, ,light]=scout.scenes[id-1];
    const stage=settings.stage[id]=stageDefaults({loc,light},settings.stage[id]);
    const stagePath=["settings","stage",id];
    const recipe=settings.gaffer[id]||={};
    const recipeLabels={kit:"อุปกรณ์สำหรับกอง",placement:"ลำดับตั้งไฟ",meter:"การตรวจแสงที่กล้อง",continuity:"การจดค่าก่อนย้ายกอง",simplify:"ชุดย่อสำหรับทีมเล็ก"};
    const stageGroup=[
      ...Object.entries(stageText).map(([prop,label])=>field("stage-"+id+"-"+prop,[...stagePath,prop],label,"long",stage[prop]||"")),
      ...Object.entries(stageFields).map(([prop,[label,unit,min,max,step]])=>({...field("stage-"+id+"-"+prop,[...stagePath,prop],label+" ("+unit+")","stage-number",stage[prop]),min,max,step})),
      ...Object.entries(stageChoices).map(([prop,[label,options]])=>({...field("stage-"+id+"-"+prop,[...stagePath,prop],label+" (0 = "+options[0][1]+", 1 = "+options[1][1]+")","stage-number",stage[prop]),min:0,max:1,step:1}))
    ];
    add("จัดแสง",scout.scenes[id-1]?.[2]||"ช็อต "+id,{kind:"lighting",id},[
      ...Object.entries(descriptions).map(([prop,label])=>field("light-"+id+"-"+prop,[...path,prop],label,"long",plan[prop])),
      ...Object.entries(simulationLabels).map(([prop,label])=>field("light-"+id+"-sim-"+prop,[...path,"simulation",prop],label,prop.endsWith("Angle")?"angle":prop==="temperature"?"kelvin":"percent",plan.simulation[prop])),
      ...stageGroup,
      ...Object.entries(recipeLabels).map(([key,label])=>field("gaffer-"+id+"-"+key,["settings","gaffer",id,key],label,"long",recipe[key]||""))
    ]);
  }
  return seed;
}

