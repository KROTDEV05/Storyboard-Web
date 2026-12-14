(() => {
  "use strict";
  const { times, story, camera, docs } = window.PRODUCTION;
  const { locations, scenes, pins, cameraPoints } = window.SCOUT;
  const screen = document.querySelector("#screen");
  const dialog = document.querySelector("#photo");
  const titles = {locations:"โลเคชัน",timeline:"ลำดับในคลิป",story:"สตอรี่บอร์ด",docs:"เอกสาร"};
  const storageKey = "mueang-nang-fa-shots-v1";
  const allShots = scenes.map(([loc,code,title,light,tip],i) => ({id:i+1,loc,code,title,light,tip,start:times[i]}));
  const mainLocations = locations.filter(place => !place.extra);
  let done = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    done = new Set(Array.isArray(saved) ? saved.filter(id => Number.isInteger(id) && id >= 1 && id <= allShots.length) : []);
  } catch {}
  let activeFilter = "ทั้งหมด";
  let lastPath = "";

  const escape = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
  const icon = name => {
    const glyph = window.SCOUT_ICONS[name];
    if(!glyph) return "";
    const [viewBox,paths] = glyph;
    return '<svg class="fa-icon" viewBox="' + viewBox + '" aria-hidden="true" focusable="false">' + paths.map(path => '<path d="' + path + '"></path>').join("") + '</svg>';
  };
  document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  const fixed = n => String(n).padStart(2,"0");
  const time = frames => {
    const seconds = Math.round(frames/30);
    return fixed(Math.floor(seconds/60)) + ":" + fixed(seconds%60);
  };
  const imageFor = id => "img/s" + fixed(id === 39 ? 38 : id) + ".jpg";
  const clipAt = start => "https://youtu.be/i3kaYb8nOFk?t=" + Math.max(0,Math.ceil(start/30));
  const external = (url,label,cls = "quiet",glyph = "") => '<a class="' + cls + '" href="' + escape(url) + '" target="_blank" rel="noopener">' + icon(glyph) + escape(label) + '</a>';
  const map = pin => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(pin);
  const route = pin => "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(pin);
  const firstPin = {park:"P1", athit:"A1", canal:"C1"};
  const referencePhotos = {
    fort: {file:"park-fort.jpg", title:"แนวกำแพงป้อมพระสุเมรุจากฝั่งถนน", year:"2566", author:"Supanut Arunoprayote", source:"Fort_Phra_Sumen_(II).jpg", coords:"13.763657,100.495690", license:"BY 4.0"},
    streetAlley: {file:"street-alley.jpg", title:"แนวตึกและช่องทางเดินในซอยชนะสงคราม", year:"2555", author:"David McKelvey", source:"Soi_Chana_Songkhram_Bangkok.jpg", coords:"13.762114,100.494121", license:"BY 2.0"},
    streetGate: {file:"street-gate.jpg", title:"แนวช่องทางเข้าและพื้นทางเดินใกล้หมุด A2", year:"2554", author:"ekeidar", source:"Peeping_into_a_Prince's_Palace_-_panoramio.jpg", coords:"13.762984,100.494690", license:"BY-SA 3.0"},
    streetCycles: {file:"street-cycles.jpg", title:"ทางเท้าช่วงหน้าสวน · ใช้ดูแนวถนนและขอบทาง", year:"2552", author:"Bernard Spragg. NZ", source:"Cycles_for_hire.Bangkok._(11427650853).jpg", coords:"13.763604,100.495322", license:"CC0 1.0"},
    usa2: {file:"usa-2.jpg", title:"ป้ายจริงสะพานอุษาสวัสดิ์และแนวคลองด้านหลัง", year:"2568", author:"Chainwit.", source:"Bangkok_-_Saphan_Usa_Sawat_สะพานอุษาสวัสดิ์_(2025)_-_IMG_02.jpg", coords:"13.761083,100.500908", license:"BY 4.0"},
    canalPath: {file:"canal-path.jpg", title:"แนวทางเดินริมคลองด้านศาลา · ภาพถ่ายปี 2554", year:"2554", author:"Kasom SKULTAB", source:"KING_TAKSIN_SHRINE_NEAT_EAST_END_LANDSCAPE_-_panoramio.jpg", coords:"13.761424,100.500728", license:"BY-SA 3.0"},
    usa4: {file:"usa-4.jpg", title:"แนวราวสะพานอุษาสวัสดิ์และตึกฝั่งตรงข้าม", year:"2568", author:"Chainwit.", source:"Bangkok_-_Saphan_Usa_Sawat_สะพานอุษาสวัสดิ์_(2025)_-_IMG_04.jpg", coords:"13.761172,100.501000", license:"BY 4.0"}
  };
  const coverPhoto = {park:"fort",athit:"streetAlley",canal:"usa2"};
  const photoAsset = file => window.SCOUT_IMAGES?.["img/" + file] || "img/" + file;
  const roomPinKey = "mueang-nang-fa-room-pin-v1";
  const pinNote = "พิกัดเสนอสำหรับตั้งกล้อง อ้างอิงแนวทางเดินใน OpenStreetMap ให้ทีมเช็กมุมและพื้นที่ที่อนุญาตในวันถ่าย";
  function roomPin(){
    try { return localStorage.getItem(roomPinKey) || ""; } catch { return ""; }
  }
  function roomPinForm(){
    const current = roomPin();
    return '<details class="room-pin"><summary>' + icon("location-dot") + (current ? 'แก้หมุดหอ' : 'ใส่หมุดหอ นะโม') +
      '</summary><form data-room-pin><label for="room-location">ลิงก์ Google Maps หรือพิกัดละติจูด, ลองจิจูด</label><input id="room-location" name="pin" type="text" required value="' +
      escape(current) + '" placeholder="https://maps.app.goo.gl/…"><button class="button primary">บันทึกหมุด</button><small role="status">บันทึกไว้ในเบราว์เซอร์เครื่องนี้ ใช้ร่วมกันทุกช็อตในหอ</small></form></details>';
  }
  const locationById = id => locations.find(place => place.id === id);
  const shotsFor = place => place.extra ? place.extra.map(id => allShots[id-1]) : allShots.filter(shot => shot.loc === place.id);
  const option = (value,label,selected) => '<option value="' + escape(value) + '"' + (selected ? " selected" : "") + '>' + escape(label) + '</option>';
  const thumbnail = (src,label,badge) => '<button type="button" class="shot-thumb" data-photo="' + escape(src) + '" data-caption="' + escape(label) + '" aria-label="ขยายภาพ ' + escape(label) + '"><img src="' + escape(src) + '" alt="' + escape(label) + '" loading="lazy" decoding="async"><time>' + escape(badge) + '</time><span class="zoom-mark">' + icon("magnifying-glass-plus") + '</span></button>';

  const walkingRoute = "https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=" + encodeURIComponent(pins.P1[1]) + "&waypoints=" + encodeURIComponent(pins.A2[1]) + "&destination=" + encodeURIComponent(pins.C1[1]);
  const campusPin = "13.7707332,100.5038589";
  const drivingRoute = "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" + encodeURIComponent(campusPin) +
    "&waypoints=" + encodeURIComponent(pins.P1[1] + "|" + pins.A1[1]) + "&destination=" + encodeURIComponent(pins.C1[1]);
  const shootOrder = [
    ["park", "1.5 กม.", "15:15–16:15 น.", "ถ่ายช็อตช่วยเก็บดอกไม้และโคลสอัปช่อที่ทางเดินหน้าป้อม"],
    ["athit", "1.7 กม.", "16:25–18:30 น.", "ถ่ายเงากระจกบนถนนพระอาทิตย์ แล้วเก็บฉากวิ่ง กรอบประตู และสามแยกที่ซอยชนะสงคราม–รามบุตรี"],
    ["canal", "1.8 กม.", "18:45–20:30 น.", "ถ่ายภาพน้ำสะท้อน ฉากเผยอีกด้านของเมือง และช่อดอกไม้เหี่ยว"]
  ];
  const routePlan = '<details class="route"><summary>' + icon("route") + 'เส้นทางและคิวถ่าย' + icon("chevron-down") +
    '</summary><div><p><strong>จุดนัด 15:00 น.</strong> มหาวิทยาลัยเทคโนโลยีราชมงคลพระนคร ศูนย์เทเวศร์ · 399 ถนนสามเสน</p><div class="actions">' +
    external(map(campusPin),"เปิดหมุดมหาวิทยาลัย","button","location-dot") + external(drivingRoute,"เปิดเส้นทางขับตามคิว","button primary","route") +
    '</div><ol class="shoot-order">' + shootOrder.map(([id,distance,slot,description]) => {
      const place = locationById(id);
      return '<li><a href="#locations/' + id + '">' + escape(place.short) + '</a><p><strong>' +
        escape(slot) + '</strong> · ' + escape(distance) + ' จากศูนย์เทเวศร์</p><p>' + escape(description) + '</p></li>';
    }).join("") + '</ol><p>ระยะขับรถจากศูนย์เทเวศร์ถึงแต่ละหมุดเป็นค่าประมาณตามโครงข่ายถนน เทียบจากจุดเริ่มเดียวกัน เส้นทางจอดรถและการจราจรจริงอาจต่างกัน</p>' +
    '<p>ถ้าจัดจุดจอดได้ ให้จอดครั้งเดียวแถวสวนแล้วเดินเชื่อมจุดถ่าย คิวหอ นะโม แยกตามเวลาและหมุดของทีม</p><div class="actions">' +
    external(walkingRoute,"เปิดทางเดินระหว่างกอง","button","route") + external("https://publicspace.bangkok.go.th/Home/Filming","ยื่นขอถ่าย กทม.","button") +
    '</div></div></details>';
  const lastPlaceKey = "mueang-nang-fa-last-place-v1";
  const sheet = document.querySelector("#action-sheet");
  const sheetBody = document.querySelector("#sheet-body");
  const sheetTitle = document.querySelector("#sheet-title");
  const nowPlace = id => locationById(({damrong:"athit",han:"canal"})[id] || id);
  const shortName = place => place.short || place.title;
  const placeGlyph = place => place.id === "edit" ? "film" : "location-dot";
  const remainingCount = place => shotsFor(place).filter(shot => !done.has(shot.id)).length;
  const checkedInput = shot => '<label class="tick shot-check" title="ทำเครื่องหมายช็อตนี้"><input type="checkbox" data-shot="' +
    shot.id + '" aria-label="' + escape((shot.id === 39 ? "ทำแล้ว · " : "ถ่ายแล้ว · ") + shot.title) + '"' + (done.has(shot.id) ? " checked" : "") + '><span class="check-icon">' +
    icon("circle-check") + '</span><span class="check-label">' + (done.has(shot.id) ? "เสร็จแล้ว" : "ติ๊กเสร็จ") + '</span></label>';
  const phaseIcon = phase => ({กลางคืน:"moon",กลางวัน:"sun",เย็น:"sun",ตัดต่อ:"film"})[phase] || "clock";

  function readRoute(){
    const [view,id] = location.hash.slice(1).split("/");
    const resolved = Object.hasOwn(titles,view) ? view : "locations";
    return {view:resolved, place:resolved==="locations" ? nowPlace(id) : undefined, documentKey:resolved==="docs" ? id : ""};
  }
  function shotsMarkup(shots, showLocation = false){
    if(!shots.length) return '<p class="empty">' + (activeFilter==="ยังไม่ถ่าย" && !showLocation ? "ไม่มีช็อตที่ค้างในตัวกรองนี้" : "ไม่พบช็อตในตัวเลือกนี้") + '</p>';
    return shots.map(shot => {
      const label = time(shot.start) + " · " + shot.title;
      const meta = (shot.code ? shot.code + " · " : "") + shot.light;
      const image = shot.id === 39 ? '<span class="compact-shot-image end-still">' + icon("film") + '</span>' :
        '<span class="compact-shot-image"><img src="' + imageFor(shot.id) + '" alt="" loading="lazy" decoding="async"></span>';
      return '<article id="shot-' + shot.id + '" class="shot compact-shot' + (done.has(shot.id) ? " is-done" : "") + '"><button class="compact-shot-open" type="button" data-open-shot="' + shot.id +
        '" aria-label="เปิดช็อต ' + escape(label) + '">' + image + '<span class="compact-shot-title"><span class="shot-code"><time>' +
        time(shot.start) + '</time><span>' + escape(meta) + '</span></span><strong>' + escape(shot.title) + '</strong>' +
        (showLocation ? '<small>' + escape(shortName(nowPlace(shot.loc))) + '</small>' : "") + '</span></button>' + checkedInput(shot) + '</article>';
    }).join("");
  }

  function locationsHome(){
    let recent;
    try { recent=nowPlace(localStorage.getItem(lastPlaceKey)); } catch {}
    const shotCount = allShots.length;
    const count = allShots.filter(shot => done.has(shot.id)).length;
    const cards = locations.map(place => {
      const left = remainingCount(place);
      const cover = referencePhotos[coverPhoto[place.id]];
      const art = place.id==="edit" ? '<span class="home-card-cover edit-cover">' + icon("film") + '</span>' :
        '<span class="home-card-cover"><img src="' + (cover ? photoAsset(cover.file) : imageFor(place.img)) + '" alt="" loading="lazy"></span>';
      return '<a class="home-location" href="#locations/' + place.id + '">' + art +
        '<span class="home-place-label"><strong>' + escape(shortName(place)) + '</strong><small>' + escape(place.type) +
        '</small></span><span class="home-place-end"><span>' + (left ? "เหลือ " + left : "ครบแล้ว") + '</span>' + icon("angle-right") + '</span></a>';
    }).join("");
    screen.innerHTML = '<section class="app-home"><div class="app-hero"><div class="app-hero-copy"><p class="meta">MV · เมืองนางฟ้า</p><h1>คิวถ่ายย่านพระอาทิตย์</h1>' +
      '<div class="home-progress"><span>' + icon("list-check") + ' เสร็จ ' + count + ' / ' + shotCount + ' ช็อต</span><progress max="' + shotCount +
      '" value="' + count + '" aria-label="ความคืบหน้าทั้งโปรเจกต์"></progress></div>' +
      (recent ? '<a class="button primary resume" href="#locations/' + recent.id + '">' + icon("circle-play") + ' ทำต่อที่ ' + escape(shortName(recent)) + '</a>' : '') +
      '</div></div><div class="app-list-heading"><h2>เลือกจุดถ่าย</h2><button type="button" class="button primary" data-open-plan>' + icon("route") + ' คิวถ่ายจากเทเวศร์</button></div>' +
      '<nav class="home-locations" aria-label="รายการสถานที่">' + cards + '</nav></section>';
  }

  function locationView(place){
    try {localStorage.setItem(lastPlaceKey,place.id);} catch {}
    const landmark = pins[firstPin[place.id]];
    const mapButtons = landmark ? external(map(landmark[1]),"หมุดจุดแรก","button primary","map-location-dot") +
      '<button type="button" class="button" data-open-place>' + icon("map-location-dot") + ' หมุดทั้งหมด</button>' :
      place.id === "room" ? (roomPin() ? external(roomPin(),"หมุดหอ นะโม","button primary","map-location-dot") :
        '<button type="button" class="button primary" data-open-place>' + icon("location-dot") + ' ใส่หมุดหอ</button>') : "";
    const phases = [...new Set(shotsFor(place).map(s=>s.light))];
    const periods = phases.map(phase => option(phase,phase,phase===activeFilter)).join("");
    screen.innerHTML = '<section class="app-location" aria-labelledby="loc-title"><div class="app-page-head"><a href="#locations" class="button back-button">' + icon("arrow-left") +
      'จุดถ่ายทั้งหมด</a><button class="button" data-open-place type="button">' + icon("circle-info") + 'ข้อมูลจุดถ่าย</button></div>' +
      '<div class="app-location-title"><span class="app-place-icon">' + icon(placeGlyph(place)) + '</span><div><p class="meta">' + escape(place.type) +
      '</p><h1 id="loc-title">' + escape(shortName(place)) + '</h1></div></div><div class="app-location-controls">' + mapButtons +
      (place.schedule ? '<span class="app-slot">' + icon("clock") + ' ' + escape(place.schedule) + '</span>' : '') +
      '</div><section class="app-checklist" aria-labelledby="queue-title"><div class="app-list-heading"><h2 id="queue-title">เช็กลิสต์ช็อต</h2><span class="progress-label" id="progress-label" aria-live="polite"></span></div><progress class="progressbar" id="shot-progress" aria-label="ช็อตที่เสร็จแล้ว"></progress>' +
      '<div class="app-filters" aria-label="ตัวกรองเช็กลิสต์"><div class="app-segments"><button type="button" data-light="ทั้งหมด">ทั้งหมด</button><button type="button" data-light="ยังไม่ถ่าย">ยังไม่ถ่าย</button></div>' +
      (phases.length>1 ? '<label class="phase-picker"><span class="sr-only">กรองตามช่วงถ่าย</span><select data-phase><option value="">ทุกช่วง</option>' + periods + '</select></label>' : "") +
      '</div><div class="shot-list" id="location-shots"></div></section></section>';
    refreshLocation(place);
  }
  function updateProgress(place) {
    const list = shotsFor(place);
    const remaining = remainingCount(place);
    const progress = document.querySelector("#shot-progress");
    progress.max = list.length || 1;
    progress.value = list.length - remaining;
    document.querySelector("#progress-label").textContent = remaining === 0 ? "ครบแล้ว" : "เหลือ " + remaining + " จาก " + list.length;
  }
  function refreshLocation(place) {
    updateProgress(place);
    const list = shotsFor(place);
    document.querySelectorAll("[data-light]").forEach(button => button.setAttribute("aria-pressed",String(button.dataset.light===activeFilter)));
    const phase = screen.querySelector("[data-phase]");
    if(phase) phase.value = [...phase.options].some(option => option.value===activeFilter) ? activeFilter : "";
    document.querySelector("#location-shots").innerHTML = shotsMarkup(list.filter(shot => activeFilter==="ทั้งหมด" || activeFilter===shot.light || (activeFilter==="ยังไม่ถ่าย" && !done.has(shot.id))));
  }

  function showSheet(title,contents){
    sheetTitle.textContent = title;
    sheetBody.innerHTML = contents;
    if(!sheet.open) sheet.showModal();
    sheetBody.scrollTop = 0;
  }
  function showPlace(place){
    const points = [["จุดนัด",place.id === "room" ? "" : place.map],["เวลาเข้าใช้ทั่วไป",place.access],["ช่วงขอถ่าย",place.filming],["คิวแนะนำ",place.schedule],["ผู้พิจารณา",place.permit],["สิ่งที่ต้องเตรียม",place.prep]];
    const codes = [...new Set(shotsFor(place).map(shot => cameraPoints[shot.id]?.[0]).filter(Boolean))].sort();
    const mapList = codes.length ? '<div class="pin-list"><h3>หมุดตั้งกล้อง</h3><p>' + escape(pinNote) + '</p>' +
      codes.map(code => {
        const [name, coords, , landmark] = pins[code];
        return '<details class="pin-entry"><summary>' + icon("location-dot") + escape(code + " · " + name) + '</summary><div><p>' +
          escape(landmark) + '</p>' + external(map(coords),"เปิดหมุดนี้","button primary","map-location-dot") +
          locationPhoto(code) + '</div></details>';
      }).join("") + '</div>' :
      place.id === "room" ? roomPinForm() : "";
    showSheet(place.title,'<p class="sheet-description">' + escape(place.about) + '</p><dl class="sheet-facts">' +
      points.filter(([,value])=>value).map(([label,value])=>'<div><dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd></div>').join("") +
      '</dl><div class="actions">' +
      (place.source ? external(place.source[1],place.source[0],"button","circle-info") : "")+
      (place.permit ? external("tel:022815578","โทรเขตพระนคร","button","phone") : "")+'</div>' +
      mapList);
  }
  function locationPhoto(code){
    const [, point, , , key] = pins[code];
    const photo = referencePhotos[key];
    const source = "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(photo.source);
    const [kind,version] = photo.license.toLowerCase().split(" ");
    const license = kind === "cc0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : "https://creativecommons.org/licenses/" + kind + "/" + version + "/";
    const [lat,lon] = point.split(",").map(Number);
    const [photoLat,photoLon] = photo.coords.split(",").map(Number);
    const meters = Math.round(111195 * Math.hypot(lat-photoLat,(lon-photoLon)*Math.cos(lat*Math.PI/180)));
    return '<figure class="location-reference"><figcaption><strong>ภาพจริงอ้างอิงหมุด ' + escape(code) + '</strong></figcaption>' +
      thumbnail(photoAsset(photo.file),photo.title,"") + '<div class="reference-caption"><p>' + escape(photo.title) + ' · ' +
      photo.year + '</p><small>พิกัดผู้ถ่ายภาพห่างจากหมุดกล้องประมาณ ' + meters + ' ม. · ' + external(source,photo.author,"reference-link") +
      ' · ' + external(license,kind === "cc0" ? photo.license : "CC " + photo.license,"reference-link") + '</small>' +
      external(map(photo.coords),"เปิดตำแหน่งผู้ถ่ายภาพ","reference-link reference-map") + '</div></figure>';
  }
  function shotPhotos(shot,label){
    if(shot.id === 39) return "";
    const code = cameraPoints[shot.id]?.[0];
    const storyboard = '<figure class="location-reference"><figcaption><strong>ภาพสตอรี่บอร์ด</strong></figcaption>' +
      thumbnail(imageFor(shot.id),label,"") + '</figure>';
    return '<div class="shot-references">' + storyboard + (code ? locationPhoto(code) : "") + '</div>' +
      (shot.loc === "room" ? '<p class="reference-missing">หอ นะโม · ยังไม่มีภาพถ่ายสถานที่จริงจากทีม</p>' : "");
  }
  function shotMap(shot){
    if(shot.loc === "edit") return "";
    if(shot.loc === "room"){
      const url = roomPin();
      return '<div class="shot-pin"><h3>หอ นะโม</h3>' + (url ? external(url,"เปิดหมุดหอ","button primary","location-dot") :
        '<p>ใส่หมุดจริงของทีมเพื่อใช้กับช็อตในหอ</p>') + roomPinForm() + '</div>';
    }
    const [code, direction, heading] = cameraPoints[shot.id];
    const [name, coords, source, landmark] = pins[code];
    const pano = "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + encodeURIComponent(coords) + "&heading=" + heading;
    return '<section class="shot-pin"><h3>' + icon("location-dot") + ' ' + escape(code + " · " + name) + '</h3><div class="actions">' +
      external(map(coords),"เปิดหมุดช็อต","button primary","map-location-dot") + external(route(coords),"นำทาง","button","diamond-turn-right") +
      external(pano,"ลองดูมุม 360°","button","image") + '</div><p><strong>จุดสังเกตหน้างาน</strong> ' + escape(landmark) +
      '</p><p><strong>มุมกล้องเสนอ ' + heading + '°</strong> ' + escape(direction) + '</p><small>' +
      escape(pinNote) + '</small>' + external(source,coords,"pin-coordinates") + '</section>';
  }
  function showShot(shot){
    const place=nowPlace(shot.loc);
    const label=time(shot.start)+" · "+shot.title;
    showSheet(shot.title,
      '<p class="meta shot-sheet-meta">' + icon("clock") + time(shot.start) + ' · ' + escape(shortName(place)) + ' · ' + icon(phaseIcon(shot.light)) + escape(shot.light) + '</p>' +
      shotPhotos(shot,label) +
      shotMap(shot) + (cameraPoints[shot.id] ? "" : '<h3>วิธีถ่าย</h3><p class="sheet-description">' + escape(shot.tip) + '</p>') +
      '<div class="actions sheet-shot-actions">' +
      checkedInput(shot) + external(clipAt(shot.start),"ดูนาทีนี้ในคลิป","button","circle-play") + '</div>');
  }
  function showPlan(){
    const routeDetails = document.createElement("div");
    routeDetails.innerHTML = routePlan;
    showSheet("เส้นทางและคิวถ่าย",routeDetails.querySelector("details>div").innerHTML);
  }

  const heading = (title,desc) => '<header class="section-title"><h2>' + escape(title) + '</h2><p class="desc">' + escape(desc) + '</p></header>';
  function timelineView(){
    const opts = option("","ทุกสถานที่",true) + mainLocations.map(p => option(p.id,p.title)).join("");
    const tools = '<div class="timeline-tools"><label class="field"><span class="field-label">' + icon("magnifying-glass") + ' ค้นหาช็อต</span><input type="search" id="shot-search" placeholder="เช่น 01:09 ดอกไม้ 04G"></label><label class="field"><span class="field-label">' + icon("filter") + ' กรองสถานที่</span><select id="timeline-place">' + opts + '</select></label></div>';
    screen.innerHTML = '<section class="timeline">' + heading("ลำดับในคลิป","39 ช็อตตามไทม์ไลน์ รวมช็อตแทรกและชื่อเรื่อง เวลาปัดเป็นวินาที") + tools + '<div class="shot-list" id="timeline-shots"></div></section>';
    const search = document.querySelector("#shot-search");
    const place = document.querySelector("#timeline-place");
    const refresh = () => {
      const query = search.value.toLowerCase().trim();
      const filtered = allShots.filter(s => (!place.value || s.loc === place.value) && (!query || (time(s.start) + " " + s.code + " " + s.title + " " + locationById(s.loc).title).toLowerCase().includes(query)));
      document.querySelector("#timeline-shots").innerHTML = shotsMarkup(filtered,true);
    };
    search.addEventListener("input",refresh);
    place.addEventListener("change",refresh);
    refresh();
  }
  function storyView(){
    const items = story.map(row => {
      const splitAt = row.indexOf(" ");
      const code = row.slice(0,splitAt);
      const [name,description] = row.slice(splitAt+1).split(" | ");
      const match = allShots.find(shot => shot.code===code);
      const extra = code==="02C" ? external(map(pins.P1[1]),"เปิดหมุด P1","button","location-dot") +
        '<p>ถ่ายข้ามไหล่ให้ผู้หญิงคนที่ 1 ชี้ไปตามทางเดินในสวน ให้ป้อมอยู่เลือน ๆ ด้านหลัง</p>' :
        code==="11B" ? '<button type="button" class="button" data-open-shot="2">' + icon("location-dot") + ' เปิดจุดถ่ายคลิปวันแรก</button><p>ใช้ภาพจากคลิปที่ถ่ายในหอ นะโม</p>' : "";
      const spec = camera[code] || [];
      return '<article class="story-item">' + thumbnail("img/"+code+".jpg",name,code) + '<div class="shot-copy"><h3>' + escape(name) + '</h3><p>' + escape(description) + '</p>' +
        (match ? '<div class="actions"><button type="button" class="button" data-open-shot="' + match.id + '">' + icon("location-dot") + ' เปิดจุดถ่าย</button>' +
          external(clipAt(match.start),"ดูในคลิป " + time(match.start),"jump") + '</div>' : extra) +
        '<details><summary>มุมกล้อง</summary><div>' + (description ? '<p>' + escape(description) + '</p>' : "") + '<ul>' + spec.map(item => '<li>' + escape(item) + '</li>').join("") + '</ul></div></details></div></article>';
    }).join("");
    screen.innerHTML = heading("สตอรี่บอร์ดต้นฉบับ","36 ภาพอ้างอิง กดขยายภาพหรือเปิดรายละเอียดมุมกล้องได้") + '<div class="story-grid">' + items + '</div>';
  }
  const fileIcons = {docx:"file-lines",pptx:"file-powerpoint",zip:"file-zipper",txt:"file-lines",csv:"table-cells"};
  const documentKeys = ["reading","story-document","story-slides","camera-slides","frames","flow-kit","prompts","shot-order"];
  const documentData = window.SCOUT_DOCUMENTS;
  const fileDownload = file => '<a class="button" href="files/' + escape(file) + '" download>' + icon("download") + 'ดาวน์โหลด</a>';
  const docImage = path => window.SCOUT_IMAGES?.[path] || path;
  const shotLinks = {
    prompts:"อ่านพรอมต์ Google Flow",
    frames:"เปิดภาพสตอรี่บอร์ด",
    "shot-order":"เปิดตารางลำดับช็อต"
  };

  function documentBlocks(blocks){
    return blocks.map(([kind,text,style]) => {
      if(kind==="image") return '<figure class="doc-image">' + thumbnail(docImage(text),"ภาพจากเอกสาร","") + '</figure>';
      const tag = style==="Title" || style==="Heading1" ? "h3" : /^Heading|^Shot$/.test(style||"") ? "h4" : "p";
      return '<' + tag + '>' + escape(text) + '</' + tag + '>';
    }).join("");
  }
  function slidesMarkup(slides){
    const index = '<label class="field document-jump">ไปที่สไลด์<select data-doc-jump>' +
      option("","เลือกสไลด์",true) + slides.map((slide,i) => option("slide-"+(i+1),(i+1)+". "+slide.title)).join("") + '</select></label>';
    return index + '<div class="slide-list">' + slides.map((slide,i) => {
      const id = "slide-"+(i+1);
      let intro = [], group = [];
      for (const block of slide.blocks){
        if(block[0]==="image") group.push([block]);
        else if(group.length) group[group.length-1].push(block);
        else intro.push(block);
      }
      const layout = documentBlocks(intro) + (group.length ? '<div class="slide-stills">' + group.map(items => '<div class="slide-still">' + documentBlocks(items) + '</div>').join("") + '</div>' : "");
      return '<details class="slide" id="' + id + '"' + (i===0?" open":"") + '><summary><span class="meta">สไลด์ ' + (i+1) + '</span> ' + escape(slide.title) + '</summary><div class="doc-prose">' + layout + '</div></details>';
    }).join("") + '</div>';
  }
  function galleryMarkup(frames){
    const names = Object.fromEntries(story.map(row => {
      const [label] = row.split(" | ");
      const space = label.indexOf(" ");
      return [label.slice(0,space),label.slice(space+1)];
    }));
    return '<div class="story-grid">' + Object.entries(frames).map(([code,image]) => {
      const title = names[code] || code;
      return '<article class="story-item">' + thumbnail(docImage(image),title,code) + '<div class="shot-copy"><h3>' + escape(title) + '</h3></div></article>';
    }).join("") + '</div>';
  }
  function tableMarkup(rows){
    const [columns,...values] = rows;
    const headings = {order:"ลำดับ",scene:"ฉาก",shot:"ช็อต",image:"ไฟล์ภาพ",prompt:"ไฟล์พรอมต์"};
    return '<div class="doc-table" tabindex="0" role="region" aria-label="ตารางลำดับช็อต"><table><thead><tr>' +
      columns.map(column => '<th scope="col">' + escape(headings[column] || column) + '</th>').join("") + '</tr></thead><tbody>' +
      values.map(row => '<tr>' + row.map(value => '<td>' + escape(value) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
  }
  function promptsMarkup(sections){
    const menu = '<label class="field document-jump">เลือกช็อตจากพรอมต์<select data-doc-jump>' +
      option("","เลือกรหัสช็อต",true) + sections.flatMap(section=>section.shots).map(shot => option("prompt-"+shot.code,shot.title)).join("") + '</select></label>';
    return menu + '<div class="slide-list">' + sections.map((section,i) => '<details class="prompt-section"' + (i===0?" open":"") + '><summary>' + escape(section.title) + '</summary><div>' +
      section.shots.map(shot => '<details class="prompt-shot" id="prompt-' + shot.code + '"><summary>' + escape(shot.title) + '</summary><div>' +
        '<pre class="doc-plain">' + escape(shot.body) + '</pre><div class="prompt-actions"><button class="button" type="button" data-copy-shot="' + shot.code + '">' + icon("copy") + 'คัดลอกพรอมต์</button><span class="meta" aria-live="polite"></span></div></div></details>').join("") +
      '</div></details>').join("") + '</div>';
  }
  function documentContent(source){
    switch(source.kind){
      case "word": return '<article class="doc-prose">'+documentBlocks(source.blocks)+'</article>';
      case "slides": return slidesMarkup(source.slides);
      case "frames": return galleryMarkup(source.frames);
      case "table": return tableMarkup(source.rows);
      case "prompts": return '<pre class="doc-plain doc-intro">'+escape(source.intro)+'</pre>'+promptsMarkup(source.sections);
      case "kit": return '<pre class="doc-plain doc-intro">'+escape(source.intro)+'</pre>'+
        '<div class="actions kit-links">'+Object.entries(shotLinks).map(([id,label]) => '<a class="button" href="#docs/'+id+'">'+escape(label)+'</a>').join("")+'</div>'+
        '<details class="kit-block"><summary>ภาพในชุด Google Flow · 36 ภาพ</summary><div>'+galleryMarkup(source.frames)+'</div></details>'+
        '<details class="kit-block"><summary>พรอมต์ในชุด Google Flow · 36 ช็อต</summary><div>'+promptsMarkup(source.sections)+'</div></details>'+
        '<details class="kit-block"><summary>ตารางลำดับช็อตในชุด</summary><div>'+tableMarkup(source.rows)+'</div></details>';
      default: return "";
    }
  }
  function docsView(key){
    const index = documentKeys.indexOf(key);
    if(index>=0){
      const [file,title,caption] = docs[index];
      screen.innerHTML = '<section class="document-reader"><div class="document-toolbar"><a class="button" href="#docs">' + icon("arrow-left") + 'กลับไปเอกสาร</a>'+fileDownload(file)+'</div>'+
        heading(title,caption)+'<p class="reference-missing">สำหรับถ่ายจริง ใช้พิกัดและคิวย่านพระอาทิตย์ใน <a class="reference-link" href="#locations">แท็บโลเคชัน</a></p>'+
        documentContent(documentData[key])+'</section>';
      return;
    }
    const files = docs.map(([file,title,caption],i) => '<article class="doc"><p class="meta doc-format">' + icon(fileIcons[file.split(".").pop()]) + file.split(".").pop().toUpperCase() +
      '</p><h3>' + escape(title) + '</h3><p>' + escape(caption) + '</p><div class="actions"><a class="button primary" href="#docs/' +
      documentKeys[i] + '">' + icon("book-open") + 'อ่านบนเว็บ</a>' + fileDownload(file) + '</div></article>').join("");
    screen.innerHTML = heading("เอกสารกองถ่าย","อ่านต้นฉบับและคัดลอกพรอมต์ได้จากเว็บ พิกัดและคิวถ่ายฉบับล่าสุดอยู่ในแท็บโลเคชัน") + '<div class="doc-grid">' + files + '</div><div class="field-note">' + routePlan + '</div>';
  }
  function jumpToDocument(id){
    const target = document.getElementById(id);
    if(!target) return;
    for(let node = target; node && node !== screen; node = node.parentElement){
      if(node.tagName==="DETAILS") node.open = true;
    }
    target.scrollIntoView({block:"start"});
    target.querySelector("summary")?.focus({preventScroll:true});
  }
  async function copyPrompt(button){
    const {documentKey} = readRoute();
    const document = documentData[documentKey];
    const shot = document?.sections?.flatMap(section=>section.shots).find(item=>item.code===button.dataset.copyShot);
    if(!shot) return;
    const status = button.nextElementSibling;
    try{
      await navigator.clipboard.writeText(shot.copy);
      status.textContent = "คัดลอกแล้ว";
    }catch{
      const content = button.closest(".prompt-shot").querySelector("pre");
      const selection = window.getSelection();
      const range = window.document.createRange();
      range.selectNodeContents(content);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "เลือกข้อความแล้ว แตะคัดลอก";
    }
  }

  function render(){
    const {view,place,documentKey} = readRoute();
    const path = view + "/" + (place?.id || documentKey || "");
    if(lastPath !== path) activeFilter = "ทั้งหมด";
    lastPath = path;
    document.querySelectorAll("[data-view]").forEach(link => link.setAttribute("aria-current",link.dataset.view===view?"page":"false"));
    document.body.dataset.view = view;
    if(view==="locations") place ? locationView(place) : locationsHome();
    if(view==="timeline") timelineView();
    if(view==="story") storyView();
    if(view==="docs") docsView(documentKey);
  }
  document.addEventListener("click",event => {
    const shotButton = event.target.closest("[data-open-shot]");
    if(shotButton) {
      sheet.dataset.shot = shotButton.dataset.openShot;
      showShot(allShots[Number(sheet.dataset.shot)-1]);
      return;
    }
    if(event.target.closest("[data-open-plan]")) {showPlan(); return;}
    if(event.target.closest("[data-open-place]")) {const {place}=readRoute(); if(place) showPlace(place); return;}
    const copy = event.target.closest("[data-copy-shot]");
    if(copy) {copyPrompt(copy); return;}
    const photo = event.target.closest("[data-photo]");
    if(photo) {
      const full = document.querySelector("#photo-image");
      document.querySelector("#photo-title").textContent = photo.dataset.caption;
      full.src = photo.dataset.photo;
      full.alt = photo.dataset.caption;
      dialog.showModal();
      return;
    }
    const button = event.target.closest("[data-light]");
    if(button) {
      activeFilter = button.dataset.light;
      refreshLocation(readRoute().place);
    }
  });
  document.addEventListener("submit",event => {
    const form = event.target.closest("[data-room-pin]");
    if(!form) return;
    event.preventDefault();
    const input = form.elements.pin;
    const raw = input.value.trim();
    let url = "";
    const coords = raw.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if(coords && Math.abs(+coords[1]) <= 90 && Math.abs(+coords[2]) <= 180) url = map(coords.slice(1).join(","));
    try {
      const parsed = new URL(raw);
      const allowed = parsed.hostname === "maps.app.goo.gl" || parsed.hostname === "maps.google.com" ||
        (["google.com","www.google.com","www.google.co.th","google.co.th"].includes(parsed.hostname) && /^\/maps(?:\/|$)/.test(parsed.pathname)) ||
        (parsed.hostname === "goo.gl" && parsed.pathname.startsWith("/maps/"));
      if(allowed && parsed.protocol === "https:" && !parsed.username && !parsed.password && !parsed.port) url = parsed.href;
    } catch {}
    const status = form.querySelector("[role=status]");
    if(!url) { status.textContent = "ใส่ลิงก์ Google Maps หรือพิกัดที่ใช้ได้"; return; }
    try { localStorage.setItem(roomPinKey,url); } catch { status.textContent = "เบราว์เซอร์นี้เก็บหมุดไม่ได้"; return; }
    const {place} = readRoute();
    if(place?.id === "room") locationView(place);
    if(sheet.dataset.shot) showShot(allShots[Number(sheet.dataset.shot)-1]);
    else showPlace(locationById("room"));
  });
  document.addEventListener("change",event => {
    if(event.target.matches("[data-doc-jump]")) {jumpToDocument(event.target.value); return;}
    if(event.target.matches("[data-phase]")) {
      activeFilter=event.target.value||"ทั้งหมด";
      refreshLocation(readRoute().place);
      return;
    }
    if(!event.target.matches("[data-shot]")) return;
    const box = event.target;
    const shot = Number(box.dataset.shot);
    if(box.checked) done.add(shot); else done.delete(shot);
    try {localStorage.setItem(storageKey,JSON.stringify([...done]));} catch {}
    const {view,place} = readRoute();
    if(view==="locations" && place){
      if(activeFilter==="ยังไม่ถ่าย") refreshLocation(place);
      else updateProgress(place);
    }
    const card=screen.querySelector("#shot-"+shot);
    if(card){
      card.classList.toggle("is-done",box.checked);
      card.querySelector("[data-shot]").checked=box.checked;
      card.querySelector(".check-label").textContent=box.checked?"เสร็จแล้ว":"ติ๊กเสร็จ";
    }
    const inSheet=sheetBody.querySelector(".shot-check");
    if(inSheet?.querySelector("input").dataset.shot===String(shot)) {
      inSheet.querySelector("input").checked=box.checked;
      inSheet.querySelector(".check-label").textContent=box.checked?"เสร็จแล้ว":"ติ๊กเสร็จ";
    }
  });
  [dialog,sheet].forEach(modal => modal.addEventListener("click",event => {
    if(event.target===modal) modal.close();
  }));
  sheet.addEventListener("close",() => { delete sheet.dataset.shot; });
  document.querySelector('[data-view="locations"]').addEventListener("click",event=>{
    if(location.hash==="#locations"){
      event.preventDefault();
      window.scrollTo({top:0,behavior:"instant"});
    }
  });
  window.addEventListener("hashchange",() => {
    if(sheet.open) sheet.close();
    if(dialog.open) dialog.close();
    render();
    window.scrollTo({top:0,behavior:"instant"});
  });
  render();
})();
