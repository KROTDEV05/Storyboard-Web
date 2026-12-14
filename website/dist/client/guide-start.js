"use strict";

(async function loadGuide() {
  try {
    const seed = await requestGuide("guide-seed.json");
    let edits = {};
    try {
      const saved = await requestGuide("guide-api.php");
      edits = saved.edits;
    } catch {
      document.querySelector("#guide-notice").hidden = false;
    }
    const state = applyGuideEdits(seed,edits);
    window.PRODUCTION = state.production;
    window.SCOUT = state.scout;
    window.SCOUT_DOCUMENTS = state.documents;
    window.GUIDE_SETTINGS = state.settings;
    window.GUIDE_PHOTOS = state.photos;
    let readinessQueue = Promise.resolve();
    async function persistShotReady(id, ready){
      const endpoint = "guide-api.php";
      const key = "ready-shot-" + id;
      const value = ready ? "yes" : "no";
      for(let attempt=0;attempt<2;attempt++){
        const latest = await requestGuide(endpoint);
        try{
          const result = await requestGuide(endpoint,{
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({revision:latest.revision,changes:{[key]:value}})
          });
          for(let i=1;i<=state.scout.scenes.length;i++){
            state.settings.shotReadiness[i]=result.edits["ready-shot-"+i] || "no";
          }
          return;
        }catch(error){
          if(error.status!==409 || attempt===1) throw error;
        }
      }
    }
    window.saveShotReady = (id, ready) => {
      const operation = readinessQueue.then(() => persistShotReady(id,ready));
      readinessQueue = operation.catch(() => {});
      return operation;
    };
    window.saveStageSettings = (id,baseline,values,keys) => {
      const operation=readinessQueue.then(async()=>{
        const endpoint="guide-api.php";
        const latest=await requestGuide(endpoint);
        const entries=keys.map(key=>{
          const isLamp=Object.hasOwn(window.ProductionStage.lightFields,key);
          const fieldId=isLamp?"light-"+id+"-sim-"+key:"stage-"+id+"-"+key;
          if(Object.hasOwn(latest.edits,fieldId)&&latest.edits[fieldId]!==baseline[key]&&latest.edits[fieldId]!==values[key])
            throw new Error("มีคนแก้ค่าเดียวกันแล้ว โหลดหน้าล่าสุดก่อนบันทึกอีกครั้ง");
          return [fieldId,values[key]];
        });
        await requestGuide(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision:latest.revision,changes:Object.fromEntries(entries)})});
        for(const key of keys){
          const record=Object.hasOwn(window.ProductionStage.lightFields,key)?state.settings.lighting[id].simulation:state.settings.stage[id];
          record[key]=values[key];
        }
        return "บันทึกค่าลงแผนที่ทีมใช้ร่วมกันแล้ว";
      });
      readinessQueue=operation.catch(()=>{});
      return operation;
    };
    document.title = state.settings.name + " · " + state.settings.heading;
    document.querySelector("#guide-name").textContent = state.settings.name;
    document.querySelector("#guide-tagline").textContent = state.settings.tagline;
    const clip = document.querySelector(".movie-link");
    clip.href = state.settings.clip;
    clip.querySelector("#guide-duration").textContent = "ดูคลิป " + state.settings.duration;
    window.renderGuide();
  } catch {
    document.querySelector("#guide-notice").textContent = "เปิดคู่มือไม่ได้ กรุณาโหลดหน้านี้อีกครั้ง";
    document.querySelector("#guide-notice").hidden = false;
  }
})();
