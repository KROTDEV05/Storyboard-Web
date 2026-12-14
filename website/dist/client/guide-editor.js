"use strict";

(async function setupEditor(){
  const get=id=>document.getElementById(id);
  const status=get("status"), category=get("category"), record=get("record"), fieldsBox=get("edit-fields");
  const hideButton=get("hide-record"), visibility=get("record-visibility");
  const docIds=["reading","story-document","story-slides","camera-slides","frames","flow-kit","prompts","shot-order"];
  const kinds={
    place:{category:"โลเคชัน",count:"places",hidden:"hiddenPlaces"},
    shot:{category:"ช็อต",count:"shots",hidden:"hiddenShots"},
    doc:{category:"เอกสาร",count:"docs",hidden:"hiddenDocs"}
  };
  let state, rawSeed, seed, current;
  const loadedValue=f=>state.edits[f.id]??f.value;
  const setOptions=(select,options)=>select.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
  const say=message=>{status.textContent=message;};
  const findField=(prefix,index,column)=>seed.groups.flatMap(g=>g.fields).find(f=>f.p[0]===prefix[0] && f.p[1]===prefix[1] && f.p[2]===index && f.p[3]===column);
  const catalog=()=>readProductionCatalog(state.edits[catalogKey]);

  function recordFor(group){
    if(group.record) return group.record;
    for(const {p:[scope,key,index]} of group.fields){
      if(scope==="scout" && key==="locations") return {kind:"place",id:seed.base.scout.locations[index].id};
      if(scope==="scout" && key==="scenes") return {kind:"shot",id:index+1};
      if(scope==="production" && key==="docs") return {kind:"doc",id:docIds[index]};
    }
    return undefined;
  }
  function recordTitle(group){
    const info=recordFor(group);
    if(!info) return group.title;
    if(info.kind==="place"){
      const i=seed.base.scout.locations.findIndex(p=>p.id===info.id);
      const name=findField(["scout","locations"],i,"short") || findField(["scout","locations"],i,"title");
      return name ? loadedValue(name)||group.title : group.title;
    }
    if(info.kind==="shot" || info.kind==="lighting"){
      const index=info.id-1, shot=seed.base.scout.scenes[index];
      const title=findField(["scout","scenes"],index,2);
      const code=findField(["scout","scenes"],index,1);
      return [(code?loadedValue(code):shot[1]) || "ช็อต "+info.id,title ? loadedValue(title) : shot[2]].join(" · ");
    }
    if(info.kind==="doc"){
      const original=docIds.indexOf(info.id);
      const title=group.fields.find(f=>f.p[0]==="production" && f.p[1]==="docs" && f.p[3]===1);
      return title ? loadedValue(title) : seed.base.production.docs[original]?.[1] || group.title;
    }
    return group.title;
  }
  const isArchived=info=>kinds[info?.kind] ? catalog()[kinds[info.kind].hidden].includes(info.id) : false;

  function showFields(){
    current=record.value===""?null:seed.groups[Number(record.value)];
    fieldsBox.replaceChildren();
    const info=current && recordFor(current);
    const removable=Boolean(info && kinds[info.kind]);
    const archived=removable && isArchived(info);
    hideButton.hidden=!removable;
    hideButton.textContent=archived?"กู้คืนรายการ":"นำรายการออก";
    visibility.hidden=!archived;
    visibility.textContent=archived?"รายการนี้ถูกนำออกจากคู่มือแล้ว ข้อมูลและบันทึกยังอยู่และกู้คืนได้":"";
    get("save").disabled=!current;
    if(!current) return;
    for(const field of current.fields){
      const label=document.createElement("label");
      label.className="field";
      label.textContent=field.label;
      const element=document.createElement(field.type==="long"?"textarea":field.type==="choice"?"select":"input");
      element.name=field.id;
      if(field.type==="choice"){
        setOptions(element,field.choices.map(([key,name])=>{
          if(field.p.includes("scenes") && field.p.at(-1)===0 || field.p[1]==="shootOrder" && field.p.at(-1)===0){
            const i=seed.base.scout.locations.findIndex(place=>place.id===key);
            const nameField=findField(["scout","locations"],i,"short");
            if(nameField) name=loadedValue(nameField)||name;
          }
          return [key,name];
        }));
      }else if(field.type==="long"){
        element.rows=4;
      }else if(["angle","percent","kelvin","stage-number"].includes(field.type)){
        const [min,max]=field.type==="stage-number"?[field.min,field.max]:{angle:[0,359],percent:[0,100],kelvin:[2800,7500]}[field.type];
        element.step=field.type==="stage-number"?"any":1;
        element.type="number";
        element.min=min;
        element.max=max;
        element.required=true;
      }else if(field.type==="url"){
        element.type="url";
      }else{
        element.type="text";
        if(field.type==="coords") element.placeholder="13.761303,100.500919";
        if(field.type==="time") element.placeholder="0:30";
      }
      element.value=loadedValue(field);
      label.append(element);
      fieldsBox.append(label);
    }
  }
  function showRecords(selected){
    const choices=seed.groups.flatMap((group,index)=>group.category===category.value
      ? [[String(index),recordTitle(group)+(isArchived(recordFor(group))?" · นำออกแล้ว":"")]] : []);
    setOptions(record,choices);
    if(choices.some(([id])=>id===String(selected))) record.value=String(selected);
    showFields();
  }
  function refreshUI(info){
    seed=composeProductionSeed(structuredClone(rawSeed),state.edits);
    const previousCategory=category.value||"โลเคชัน";
    setOptions(category,[...new Set(seed.groups.map(g=>g.category))].map(name=>[name,name]));
    category.value=info?(kinds[info.kind]?.category||"จัดแสง"):previousCategory;
    const index=info?seed.groups.findIndex(g=>{
      const found=recordFor(g);
      return found?.kind===info.kind && String(found.id)===String(info.id);
    }):undefined;
    showRecords(index);
  }
  async function saveChanges(changes){
    state=await requestGuide("guide-api.php",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({revision:state.revision,changes})
    });
  }
  function freeze(value){
    for(const button of get("edit-controls").querySelectorAll("button")) button.disabled=value;
  }

  try{
    [rawSeed,state]=await Promise.all([requestGuide("guide-seed.json"),requestGuide("guide-api.php")]);
    const query=new URLSearchParams(location.search);
    const type=["place","shot","doc","lighting"].find(name=>query.has(name));
    refreshUI(type?{kind:type,id:query.get(type)}:undefined);
    say("เปิดข้อมูลล่าสุดแล้ว");
    get("edit-controls").hidden=false;
  }catch(error){say(error.message);return;}

  category.addEventListener("change",()=>showRecords());
  record.addEventListener("change",showFields);
  get("load-current").addEventListener("click",async()=>{
    freeze(true);
    try{
      const active=current && recordFor(current);
      state=await requestGuide("guide-api.php");
      refreshUI(active);
      say("โหลดข้อมูลล่าสุดแล้ว");
    }catch(error){say(error.message);}
    finally{freeze(false);}
  });

  get("edit-controls").addEventListener("click",async event=>{
    const button=event.target.closest("[data-add]");
    if(!button) return;
    const kind=button.dataset.add;
    const {count}=kinds[kind];
    const c=catalog();
    if(c[count]>=catalogLimits[count]){say("เพิ่มรายการถึงขีดจำกัดของหมวดนี้แล้ว");return;}
    if(kind==="shot" && !seed.base.scout.locations.some(p=>!c.hiddenPlaces.includes(p.id))){say("เพิ่มหรือกู้คืนโลเคชันก่อนสร้างช็อต");return;}
    c[count]++;
    const id=kind==="shot"?rawSeed.base.scout.scenes.length+c.shots:(kind==="place"?"place-":"note-")+c[count];
    const changes={[catalogKey]:JSON.stringify(c)};
    if(kind==="shot"){
      const place=seed.base.scout.locations.find(p=>!c.hiddenPlaces.includes(p.id));
      changes["custom-shot-"+id+"-location"]=place.id;
    }
    freeze(true);
    try{
      await saveChanges(changes);
      refreshUI({kind,id});
      say("เพิ่มรายการแล้ว กรอกรายละเอียดและกดบันทึก");
      fieldsBox.querySelector("input,select,textarea")?.focus();
    }catch(error){say(error.message);}
    finally{freeze(false);}
  });
  hideButton.addEventListener("click",async()=>{
    const active=recordFor(current);
    const c=catalog(), key=kinds[active.kind].hidden;
    const archived=c[key].includes(active.id);
    c[key]=archived?c[key].filter(id=>id!==active.id):[...c[key],active.id];
    freeze(true);
    try{
      await saveChanges({[catalogKey]:JSON.stringify(c)});
      refreshUI(active);
      say(archived?"กู้คืนรายการแล้ว":"นำรายการออกจากคู่มือแล้ว");
    }catch(error){say(error.message);}
    finally{freeze(false);}
  });
  get("edit-form").addEventListener("submit",async event=>{
    event.preventDefault();
    if(!current) return;
    const input=new FormData(event.target), changes={};
    for(const field of current.fields){
      const raw=input.get(field.id);
      const value=["angle","percent","kelvin","stage-number"].includes(field.type)?Number(raw):raw.trim();
      if(value!==loadedValue(field)) changes[field.id]=value;
    }
    if(!Object.keys(changes).length){say("ยังไม่มีข้อมูลที่เปลี่ยน");return;}
    const active=recordFor(current);
    const selected=record.value;
    freeze(true);
    try{
      await saveChanges(changes);
      if(active) refreshUI(active); else showRecords(selected);
      say("บันทึกการแก้ไขแล้ว");
    }catch(error){say(error.message);}
    finally{freeze(false);}
  });
})();

