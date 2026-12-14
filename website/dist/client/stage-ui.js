(() => {
  "use strict";
  const moduleUrl=new URL("lighting-stage.js",document.currentScript.src);
  let stageModule;
  const precision = new Intl.NumberFormat("th-TH",{maximumFractionDigits:2});
  const lightFields={
    key:["กำลังไฟหลัก","%",0,100,1,75],
    fill:["กำลังไฟเติม","%",0,100,1,25],
    rim:["กำลังไฟขอบ","%",0,100,1,20],
    keyAngle:["มุมไฟหลัก","°",0,359,1,45],
    fillAngle:["มุมไฟเติม","°",0,359,1,315],
    rimAngle:["มุมไฟขอบ","°",0,359,1,170],
    temperature:["อุณหภูมิไฟหลัก","K",2800,7500,50,4800]
  };
  const controls={...lightFields,...stageFields};
  const groups=[
    ["กำลังไฟและแสงในฉาก",["key","fill","rim","temperature","ambient","practicalIntensity","exposure"]],
    ["หน้าไฟ ลำแสง และแผงบัง",["keySize","keyBeam","fillSize","fillBeam","rimSize","rimBeam","flagEnabled","flagAngle","flagDistance"]],
    ["ตำแหน่งโคม",["keyAngle","keyDistance","keyHeight","fillAngle","fillDistance","fillHeight","rimAngle","rimDistance","rimHeight"]],
    ["เลนส์และระยะชัด",["focalLength","aperture","manualFocus","focusDistance"]],
    ["กล้องและตัวละคร",["cameraAngle","cameraDistance","cameraHeight","subjectRotation","subjectX","subjectZ","actor2Visible","actor2X","actor2Z","actor3Visible","actor3X","actor3Z"]]
  ];
  const escape=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
  const fmt=(field,value)=>{
    const [,unit]=controls[field];
    if(unit==="f/") return "f/"+precision.format(value);
    return precision.format(value)+(unit==="%"||unit==="°"?unit:" "+unit);
  };

  function panelInput(name){
    if(Object.hasOwn(stageChoices,name)){
      return '<label class="stage-switch"><input type="checkbox" data-stage-param="'+name+'"> '+stageChoices[name][0]+'</label>';
    }
    const [label,unit,min,max,step]=controls[name];
    return '<label class="stage-slider"><span>'+label+' <output data-stage-output="'+name+'"></output></span>'+
      '<input type="range" data-stage-param="'+name+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
  }

  class StageBoard extends HTMLElement {
    connectedCallback(){
      this.generation=(this.generation||0)+1;
      if(this.ready) return;
      this.ready=true;
      const id=Number(this.dataset.shot);
      const entry=window.SCOUT?.scenes[id-1];
      if(!entry) return;
      const [loc,code,title,light]=entry;
      this.shot={id,loc,code,title,light};
      const config=stageDefaults(this.shot,window.GUIDE_SETTINGS.stage[id]);
      this.config={...this.shot,...config};
      this.values=Object.fromEntries(Object.entries(controls).map(([key,[,,,,,fallback]])=>[key,config[key]??fallback]));
      Object.assign(this.values,window.GUIDE_SETTINGS.lighting[id]?.simulation||{},{
        manualFocus:config.manualFocus,flagEnabled:config.flagEnabled,actor2Visible:config.actor2Visible,actor3Visible:config.actor3Visible
      });
      this.initial={...this.values};
      this.querySelector("canvas").addEventListener("click",event=>{
        if(this.mode!=="camera" || !this.stage) return;
        const depth=this.stage.focusAt(event.clientX,event.clientY);
        if(depth===null) return;
        this.values.manualFocus=1;
        this.values.focusDistance=Math.round(depth*100)/100;
        this.sync();
        this.stage.update(this.renderValues());
        this.flashFocus(event,depth);
      });
      this.setMode("camera");
      this.setLook("full");
      this.querySelectorAll("[data-stage-param]").forEach(input=>{
        input.addEventListener("input",()=>this.adjust(input));
      });
      this.addEventListener("click",event=>{
        const button=event.target.closest("button");
        if(!button) return;
        if(button.dataset.stageMode) this.setMode(button.dataset.stageMode);
        if(button.dataset.stageLook) this.setLook(button.dataset.stageLook);
        if(button.hasAttribute("data-stage-reset")){
          this.values={...this.initial};this.sync();this.setLook("full");this.status("");
        }
        if(button.hasAttribute("data-stage-zoom")) this.toggleZoom();
        if(button.hasAttribute("data-stage-obj")) this.exportModels(button);
        if(button.hasAttribute("data-stage-copy")) this.copy();
        if(button.hasAttribute("data-stage-save")) this.save(button);
      });
      const panel=this.querySelector("[data-stage-panel]");
      panel.addEventListener("toggle",()=>{
        if(panel.open){this.start();this.stage?.resize();}
      });
      const viewer=this.querySelector("[data-stage-zoom-dialog]");
      viewer.addEventListener("close",()=>{
        this.querySelector("[data-stage-slot]").append(this.querySelector("[data-stage-fig]"));
        this.querySelector("[data-stage-zoom]").textContent="ขยายภาพ";
        this.stage?.resize();
      });
      this.sync();
      if(panel.open) this.start();
    }

    disconnectedCallback(){
      this.generation++;
      this.release();
      this.ready=false;
    }

    flashFocus(event,depth){
      const frame=this.querySelector(".stage-image");
      const rect=frame.getBoundingClientRect();
      const mark=this.querySelector("[data-focus-marker]");
      mark.style.left=(event.clientX-rect.left)+"px";
      mark.style.top=(event.clientY-rect.top)+"px";
      mark.hidden=false;
      clearTimeout(this.focusTimer);
      this.focusTimer=setTimeout(()=>{mark.hidden=true;},1250);
      this.status("ตั้งระยะโฟกัส "+precision.format(depth)+" เมตร");
    }
    release(){
      clearTimeout(this.focusTimer);
      this.stage?.dispose();
      this.stage=null;
    }

    async start(){
      if(this.stage || this.starting) return;
      const canvas=this.querySelector("canvas");
      const generation=this.generation;
      const panel=this.querySelector("[data-stage-panel]");
      this.starting=true;
      this.querySelector("[data-stage-fig]").classList.remove("stage-unavailable");
      this.status("กำลังโหลดฉาก 3D…");
      try{
        stageModule ||= import(moduleUrl.href).catch(error=>{stageModule=null;throw error;});
        const {mountStage,prepareStageAssets}=await stageModule;
        await prepareStageAssets(this.config);
        if(this.generation!==generation || !this.isConnected || !panel.open) return;
        this.stage=mountStage(canvas,{...this.config,...this.renderValues()});
        this.stage.setView(this.mode);
        window.requestAnimationFrame(()=>this.stage?.resize());
        this.status("");
      }catch{
        if(this.generation===generation && this.isConnected){
          this.status("เปิดฉาก 3D ไม่ได้บนอุปกรณ์นี้ เปิดผัง 2D ด้านล่างเพื่อดูการวางไฟได้");
          this.querySelector("[data-stage-fig]").classList.add("stage-unavailable");
        }
      }finally{this.starting=false;}
    }

    status(text){this.querySelector("[data-stage-status]").textContent=text;}

    setMode(mode){
      this.mode=mode;
      this.querySelectorAll("[data-stage-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.stageMode===mode)));
      this.stage?.setView(mode);
      this.querySelector("[data-stage-gesture]").textContent=mode==="camera"?"แตะจุดในภาพเพื่อดึงโฟกัส ปรับรูรับแสงได้ในแผงเลนส์":mode==="orbit"?"ลากเพื่อหมุนดูฉากและตำแหน่งไฟ":"มุมสูงสำหรับตรวจตำแหน่งนักแสดงและโคม";
    }

    renderValues(){
      if(this.look==="ambient") return {...this.values,key:0,fill:0,rim:0,flagEnabled:0};
      if(this.look==="key") return {...this.values,fill:0,rim:0};
      return this.values;
    }
    setLook(look){
      this.look=look;
      this.querySelectorAll("[data-stage-look]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.stageLook===look)));
      const captions={full:"ดูผลของไฟทุกดวงรวมกับแสงในฉาก",ambient:"สำรวจแสงฟ้าและโคมที่มีในฉากก่อนตั้งโคมเพิ่ม",key:"ดูทิศเงาจากไฟหลักก่อนเติมไฟดวงอื่น"};
      this.querySelector("[data-stage-look-hint]").textContent=captions[look];
      this.stage?.update(this.renderValues());
    }
    updateFloorCard(){
      const v=this.values;
      for(const lamp of ["key","fill","rim"]){
        const fields=[[lamp,"กำลัง"],[lamp+"Angle","มุม"],[lamp+"Distance","ระยะ"],[lamp+"Height","สูง"],[lamp+"Size","หน้าไฟ"],[lamp+"Beam","ลำแสง"]];
        this.querySelector("[data-stage-card="+lamp+"]").textContent=fields.map(([id,label])=>label+" "+fmt(id,v[id])).join(" · ");
      }
    }
    sync(){
      this.querySelectorAll("[data-stage-param]").forEach(input=>{
        const field=input.dataset.stageParam,value=this.values[field];
        if(input.type==="checkbox") input.checked=Boolean(value);
        else{
          input.value=value;
          const text=fmt(field,value);
          this.querySelector("[data-stage-output="+field+"]").value=text;
          input.setAttribute("aria-valuetext",text);
        }
      });
      this.updateFloorCard();
    }

    adjust(input){
      const field=input.dataset.stageParam;
      const value=input.type==="checkbox"?Number(input.checked):Number(input.value);
      this.values[field]=value;
      if(field==="focusDistance"){
        this.values.manualFocus=1;
        this.querySelector("[data-stage-param=manualFocus]").checked=true;
      }
      const output=this.querySelector("[data-stage-output="+field+"]");
      if(output){const text=fmt(field,value);output.value=text;input.setAttribute("aria-valuetext",text);}
      this.stage?.update(this.renderValues());
      this.updateFloorCard();
    }

    toggleZoom(){
      const viewer=this.querySelector("[data-stage-zoom-dialog]");
      if(viewer.open){viewer.close();return;}
      viewer.append(this.querySelector("[data-stage-fig]"));
      this.querySelector("[data-stage-zoom]").textContent="ย่อภาพ";
      viewer.showModal();
      this.stage?.resize();
    }

    async exportModels(button) {
      if(!this.stage) {this.status("รอให้ภาพ 3D โหลดเสร็จก่อน");return;}
      button.disabled=true;
      this.status("กำลังเตรียมโมเดลและไฟล์พื้นผิว…");
      try {
        const blob=await this.stage.exportModels();
        const url=URL.createObjectURL(blob), link=document.createElement("a");
        link.href=url;link.download="MV-"+(this.shot.code||this.shot.id)+"-OBJ.zip";
        document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
        this.status("เตรียมไฟล์ OBJ พร้อมวัสดุและพื้นผิวแล้ว");
      } catch(error) {this.status(error.message);}
      finally {button.disabled=false;}
    }

    async copy(){
      const recipe=window.GUIDE_SETTINGS.gaffer?.[this.shot.id]||{};
      const steps={kit:"อุปกรณ์",placement:"ลำดับตั้งไฟ",meter:"ตรวจแสงที่กล้อง",continuity:"จดก่อนย้ายกอง",simplify:"ชุดย่อ"};
      const notes=Object.entries(steps).flatMap(([k,label])=>recipe[k]?[label+": "+recipe[k]]:[]);
      const parts=[this.shot.code+" "+this.shot.title,this.config.lightingType,this.config.sources,this.config.blocking,...notes,
        ...groups.map(([name,fields])=>name+"\n"+fields.map(field=>Object.hasOwn(controls,field)?controls[field][0]+" "+fmt(field,this.values[field]):stageChoices[field][0]+" "+stageChoices[field][1][Number(Boolean(this.values[field]))][1]).join(" · "))];
      try{await navigator.clipboard.writeText(parts.filter(Boolean).join("\n\n"));this.status("คัดลอกแผนจัดไฟแล้ว");}
      catch{this.status("เบราว์เซอร์ไม่ให้เข้าถึงคลิปบอร์ด ใช้ปุ่มบันทึกค่าที่ตั้งไว้ได้");}
    }

    async save(button){
      const changed=Object.keys(this.values).filter(key=>this.values[key]!==this.initial[key]);
      if(!changed.length){this.status("ยังไม่มีค่าที่เปลี่ยน");return;}
      const snapshot={...this.values};
      button.disabled=true;
      try{
        const result=await window.saveStageSettings(this.shot.id,this.initial,snapshot,changed);
        for(const key of changed) this.initial[key]=snapshot[key];
        this.status(result);
      }catch(error){this.status(error.message);}
      finally{button.disabled=false;}
    }
  }

  customElements.define("production-stage",StageBoard);
  window.ProductionStage={
    markup(shot,plan,reference){
      const fallback=window.LightingSim.render(shot,plan);
      return '<production-stage data-shot="'+shot.id+'"><details class="stage-panel" data-stage-panel><summary>เปิดซิมูเลเตอร์ 3D</summary>'+
        '<div class="stage-content"><div class="stage-modes" aria-label="มุมมองฉาก" role="group">'+
        '<button type="button" data-stage-mode="camera">จากกล้อง</button><button type="button" data-stage-mode="orbit">หมุนดูฉาก</button>'+
        '<button type="button" data-stage-mode="top">จากด้านบน</button></div>'+
        '<div class="stage-looks" aria-label="เปรียบเทียบชุดไฟ" role="group"><button type="button" data-stage-look="ambient">แสงที่มี</button>'+
        '<button type="button" data-stage-look="key">เพิ่มไฟหลัก</button><button type="button" data-stage-look="full">ไฟครบชุด</button></div><p class="stage-look-hint" data-stage-look-hint></p>'+
        '<div data-stage-slot><figure class="stage-frame" data-stage-fig><div class="stage-image"><canvas aria-label="ฉาก 3D ปรับตำแหน่งนักแสดง กล้อง และเงาจากแหล่งไฟได้"></canvas><span data-focus-marker hidden aria-hidden="true"></span></div>'+
        '<figcaption><span data-stage-gesture></span><button type="button" data-stage-zoom>ขยายภาพ</button></figcaption></figure></div><dialog data-stage-zoom-dialog class="stage-zoom" aria-label="ภาพจากซิมูเลเตอร์"></dialog>'+
        (reference?'<details class="stage-reference"><summary>เทียบกับเฟรมสตอรี่บอร์ด</summary><img src="'+escape(reference)+'" alt="ภาพอ้างอิงของช็อต" loading="lazy"></details>':"")+
        '<details class="stage-card"><summary>ใบวางโคมจากค่าปัจจุบัน</summary><dl><div><dt>ไฟหลัก</dt><dd data-stage-card="key"></dd></div>'+
        '<div><dt>ไฟเติม</dt><dd data-stage-card="fill"></dd></div><div><dt>ไฟขอบ</dt><dd data-stage-card="rim"></dd></div></dl><p>0° อยู่ด้านบนของผัง 90° อยู่ด้านขวา วัดกำลังจริงจากโคมและวัสดุหน้าไฟที่ใช้</p></details>'+
        groups.map(([title,fields],index)=>'<details class="stage-group"'+(index===0?" open":"")+'><summary>'+title+'</summary>'+
          '<div class="stage-controls">'+fields.map(panelInput).join("")+'</div></details>').join("")+
        '<div class="stage-actions"><button type="button" class="button primary" data-stage-save>บันทึกค่าลงแผน</button>'+
        ((shot.id!==16)?'<button type="button" class="button" data-stage-obj>โหลดตัวละครและพร็อพ OBJ</button>':'')+
        '<button type="button" class="button" data-stage-copy>คัดลอกแผน</button>'+
        '<button type="button" class="button" data-stage-reset>คืนค่าที่บันทึกไว้</button></div>'+
        '<p class="stage-status" data-stage-status role="status"></p></div></details>'+
        '<div class="stage-plan2d">'+fallback+'</div></production-stage>';
    },
    lightFields
  };
})();

