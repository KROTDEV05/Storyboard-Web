(() => {
  "use strict";

  const fields = {
    key: ["ไฟหลัก", 0, 100, 1, "%", "key"],
    fill: ["ไฟเติมเงา", 0, 100, 1, "%", "fill"],
    rim: ["ไฟขอบ", 0, 100, 1, "%", "rim"],
    temperature: ["อุณหภูมิไฟหลัก", 2800, 7500, 100, " K", "key"],
    keyAngle: ["มุมไฟหลัก", 0, 359, 1, "°", "key"],
    fillAngle: ["มุมไฟเติม", 0, 359, 1, "°", "fill"],
    rimAngle: ["มุมไฟขอบ", 0, 359, 1, "°", "rim"]
  };
  const lightKinds = {
    key: { angle: "keyAngle", color: [255, 197, 122], mark: "K" },
    fill: { angle: "fillAngle", color: [116, 189, 249], mark: "F" },
    rim: { angle: "rimAngle", color: [222, 160, 255], mark: "R" }
  };
  const kinds = {
    room: "ผังหอ นะโม ระเบียงอยู่ซ้ายบนและมองออกไปเห็นสะพานพระราม 8",
    park: "ผังทางเดินในสวน",
    rama8: "ผังทางเดินริมน้ำ",
    "talat-noi": "ผังปากตรอก",
    athit: "ผังแนวตึกและทางเท้า",
    canal: "ผังทางเดินริมคลอง",
    exterior: "ผังตำแหน่งกล้องและไฟ"
  };
  const W = 560, H = 344;
  const sims = new WeakMap();

  function defaults(shot, plan) {
    const place = typeof shot.loc === "string" ? shot.loc : "";
    const kind = Object.hasOwn(kinds, place) ? place : "exterior";
    const night = /กลางคืน|ค่ำ|มืด|night/i.test(shot.light || "");
    const dusk = /เย็น|โพล้เพล้|dusk/i.test(shot.light || "");
    const base = {
      key: night ? 48 : 78, fill: night ? 12 : 34, rim: night ? 22 : 28,
      temperature: night ? 3800 : dusk ? 4600 : 5300,
      keyAngle: kind === "room" ? 85 : 135, fillAngle: 238, rimAngle: 12
    };
    const explanation = plan?.simulation;
    for (const [name, [, min, max]] of Object.entries(fields)) {
      const input = explanation?.[name];
      if (input === "" || input == null || !Number.isFinite(Number(input))) continue;
      base[name] = Math.max(min, Math.min(max, Math.round(Number(input))));
    }
    const facingBalcony = kind === "room" && (shot.code === "01B" || shot.code === "11C");
    return { base, kind, night, dusk, cameraAngle: facingBalcony ? 148 : 192 };
  }

  function slider(name, value) {
    const [title, min, max, step, unit, tone] = fields[name];
    return '<label class="msim-slider msim-' + tone + '"><span>' + title +
      '<output data-msim-value="' + name + '">' + value + unit + '</output></span>' +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value +
      '" data-msim-range="' + name + '" aria-valuetext="' + value + unit + '"></label>';
  }

  function render(shot = {}, plan) {
    const {base, kind, night, dusk, cameraAngle} = defaults(shot, plan);
    const payload = [kind, Number(night), Number(dusk), cameraAngle, ...Object.keys(fields).map(name => base[name])].join(",");
    const roomCaption = kind === "room"
      ? "พื้นที่สีเขียวมุมซ้ายบนคือระเบียง มองออกไปด้านบนของผังเห็นสะพานพระราม 8 เส้นเขียวเฉียงคือประตู ตำแหน่งกล้องและไฟเป็นตัวอย่าง"
      : "ผังวางไฟและทิศกล้องตัวอย่างสำหรับซ้อมจัดแสง";
    return '<details class="msim" data-msim="' + payload + '"><summary class="msim-head"><span class="msim-head-icon" aria-hidden="true">◒</span>' +
      '<span><strong>จำลองการจัดแสง</strong><small>ดูทิศไฟและลองปรับความสว่าง</small></span><span class="msim-arr" aria-hidden="true"></span></summary>' +
      '<div class="msim-content"><div class="msim-segment" role="group" aria-label="มุมมองจำลอง">' +
      '<button type="button" data-msim-mode="top" aria-pressed="true">ผังมองจากด้านบน</button>' +
      '<button type="button" data-msim-mode="camera" aria-pressed="false">ดูแสงบนตัวแบบ</button></div>' +
      '<figure class="msim-figure"><canvas width="1120" height="688" role="img" aria-label="' + kinds[kind] + '">' +
      'ตำแหน่งไฟระบุด้วย K สำหรับไฟหลัก F สำหรับไฟเติม และ R สำหรับไฟขอบ</canvas><figcaption>' + roomCaption + '</figcaption></figure>' +
      '<ul class="msim-legend"><li class="msim-key"><b>K</b>ไฟหลัก</li><li class="msim-fill"><b>F</b>ไฟเติมเงา</li>' +
      '<li class="msim-rim"><b>R</b>ไฟขอบ</li><li class="msim-camera"><b>●</b>กล้อง</li></ul>' +
      '<div class="msim-switches" role="group" aria-label="ทดสอบแบบจัดไฟ"><button type="button" data-msim-preset="plan">คืนค่าตามแผน</button>' +
      '<button type="button" data-msim-preset="solo">ไฟหลักดวงเดียว</button></div>' +
      '<div class="msim-sliders">' + ["key", "fill", "rim", "temperature"].map(name => slider(name, base[name])).join("") + '</div>' +
      '<details class="msim-angles"><summary>ปรับมุมไฟ</summary><div><p>0° อยู่ด้านบนผัง มุมเพิ่มตามเข็มนาฬิกา</p>' +
      '<div class="msim-sliders">' + ["keyAngle", "fillAngle", "rimAngle"].map(name => slider(name, base[name])).join("") + '</div></div></details>' +
      '<p class="msim-note">เปอร์เซ็นต์ใช้เทียบระดับแสงในภาพจำลอง ให้เช็กทิศเงาและแสงจริงก่อนล็อกเฟรม</p></div></details>';
  }

  function line(ctx, points, color, width = 2, dash = []) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
    ctx.restore();
  }

  function circle(ctx, x, y, radius, fill, stroke, width = 2) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function box(ctx, x, y, width, height, radius, fill, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function text(ctx, value, x, y, size = 15, color = "#d8e5f7", align = "left", weight = 650) {
    ctx.font = weight + ' ' + size + 'px system-ui, "Leelawadee UI", Tahoma, sans-serif';
    ctx.textBaseline = "middle";
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function tag(ctx, value, x, y, color = "#d4e4fa") {
    ctx.font = '650 15px system-ui, "Leelawadee UI", Tahoma, sans-serif';
    const width = ctx.measureText(value).width + 18;
    box(ctx, x, y - 12, width, 24, 7, "#17263b", "#344863");
    text(ctx, value, x + 9, y + 1, 15, color);
  }

  function polar(x, y, radius, degrees) {
    const angle = degrees * Math.PI / 180;
    return [x + radius * Math.sin(angle), y - radius * Math.cos(angle)];
  }

  function rgb(color, alpha) { return "rgba(" + color.join(",") + "," + alpha + ")"; }

  function keyColor(temperature) {
    const blend = (temperature - 2800) / (7500 - 2800);
    return [Math.round(255 - 46 * blend), Math.round(168 + 69 * blend), Math.round(104 + 151 * blend)];
  }

  const point = ([x, y]) => [18 + x * 3.98, 29 + y * 3.24];
  const walls = [[[8, 8], [36, 8], [36, 30], [60, 30]], [[78, 30], [78, 87]], [[8, 8], [8, 87], [57, 87]]];
  const doors = [[[62, 23], [78, 30]], [[64, 75], [78, 87]]];
  const obstacles = [
    [[12, 56], [57, 56], [57, 85], [12, 85], [12, 56]],
    [[72, 40], [78, 40], [78, 74], [72, 74], [72, 40]]
  ];

  function backdrop(ctx, state) {
    ctx.fillStyle = state.night ? "#101827" : "#142237";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#344860";
    for (let y = 16; y < H; y += 15) {
      for (let x = 15; x < W; x += 15) ctx.fillRect(x, y, 1, 1);
    }
    if (state.kind === "room") {
      const polygon = [[8, 8], [36, 8], [36, 30], [78, 30], [78, 87], [8, 87]].map(point);
      ctx.beginPath();
      ctx.moveTo(...polygon[0]);
      for (const pt of polygon.slice(1)) ctx.lineTo(...pt);
      ctx.closePath();
      ctx.fillStyle = "#26374c";
      ctx.fill();
      return;
    }
    if (["rama8", "canal"].includes(state.kind)) {
      box(ctx, 387, 17, 157, 313, 14, "#11304a", "#31536b");
      for (let i = 0; i < 8; i++) line(ctx, [[412, 68 + i * 28], [503, 73 + i * 28]], "#2c5475", 1);
      line(ctx, [[387, 29], [387, 315]], "#5b7896", 3, [4, 7]);
      tag(ctx, state.kind === "rama8" ? "แม่น้ำเจ้าพระยา" : "แนวคลอง", 404, 36);
    } else if (["talat-noi", "athit"].includes(state.kind)) {
      box(ctx, 17, 17, 112, 310, 9, "#233349", "#465973");
      box(ctx, 428, 17, 115, 310, 9, "#233349", "#465973");
      tag(ctx, "แนวผนัง", 34, 36);
      tag(ctx, "แนวผนัง", 446, 36);
    } else if (state.kind === "park") {
      box(ctx, 401, 17, 143, 310, 9, "#204136", "#456e63");
      tag(ctx, "แนวสวน", 418, 36);
    }
  }

  function roomLines(ctx) {
    const balconyCenter = 106;
    box(ctx, 52, 57, 108, 68, 4, "rgba(55, 180, 132, .18)", "#498b7c");
    for (const wall of walls) line(ctx, wall.map(point), "#f18f8f", 3.5);
    for (const door of doors) line(ctx, door.map(point), "#70dfae", 4.5);
    for (const obstacle of obstacles) line(ctx, obstacle.map(point), "#ad856c", 2.6);
    tag(ctx, "หอ นะโม", 57, 163);
    text(ctx, "ระเบียง", balconyCenter, 106, 15, "#c9f6e2", "center", 720);

    line(ctx, [[balconyCenter, 85], [balconyCenter, 48]], "#a4e1cd", 1.6, [3, 4]);
    line(ctx, [[balconyCenter - 5, 54], [balconyCenter, 48], [balconyCenter + 5, 54]], "#a4e1cd", 1.6);

    text(ctx, "วิวสะพานพระราม 8", balconyCenter, 12, 14, "#f4d9aa", "center", 700);
    line(ctx, [[65, 41], [147, 41]], "#a3c4e3", 1.7);
    line(ctx, [[99, 41], [balconyCenter, 21], [113, 41]], "#f4d49a", 2);
    for (const x of [69, 81, 91, 121, 131, 143]) {
      line(ctx, [[balconyCenter, 22], [x, 41]], "#d2ab71", 0.85);
    }
  }

  function topView(ctx, state) {
    backdrop(ctx, state);
    const center = state.kind === "room" ? [202, 169] : [276, 159];
    const [sx, sy] = center;
    const cameraAngle = state.cameraAngle;
    const [cx, cy] = polar(sx, sy, state.kind === "room" ? 69 : 96, cameraAngle);
    for (const [name, kind] of Object.entries(lightKinds)) {
      const amount = state.values[name] / 100;
      const [x, y] = polar(sx, sy, name === "fill" ? 104 : 121, state.values[kind.angle]);
      const color = name === "key" ? keyColor(state.values.temperature) : kind.color;
      const [endA, endB] = [polar(sx, sy, 29, state.values[kind.angle] - 90), polar(sx, sy, 29, state.values[kind.angle] + 90)];
      if (amount > 0) {
        const beam = ctx.createLinearGradient(x, y, sx, sy);
        beam.addColorStop(0, rgb(color, 0.15 + amount * 0.45));
        beam.addColorStop(1, rgb(color, 0.025 + amount * 0.21));
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(...endA);
        ctx.lineTo(...endB);
        ctx.closePath();
        ctx.fill();
        line(ctx, [[x, y], center], rgb(color, 0.18 + amount * 0.68), 2, [4, 5]);
      }
    }
    if (state.kind === "room") roomLines(ctx);
    line(ctx, [[cx, cy], center], "#a2b4ce", 1.5, [3, 5]);
    circle(ctx, sx, sy, 17, "#edf4ff", "#6885a6", 4);
    text(ctx, "ตัวแบบ", sx, sy + 27, 15, "#f3f7fe", "center");
    for (const [name, kind] of Object.entries(lightKinds)) {
      const amount = state.values[name] / 100;
      const [x, y] = polar(sx, sy, name === "fill" ? 104 : 121, state.values[kind.angle]);
      const color = name === "key" ? keyColor(state.values.temperature) : kind.color;
      circle(ctx, x, y, 13, amount ? rgb(color, 1) : "#23344a", rgb(color, amount ? 0.95 : 0.56));
      text(ctx, kind.mark, x, y + 1, 15, amount ? "#191f2a" : "#d0ddef", "center", 820);
    }
    box(ctx, cx - 16, cy - 10, 32, 20, 5, "#a9bce0", "#e1ecff");
    circle(ctx, cx, cy, 5.3, "#203146", "#607b9f");
    text(ctx, "กล้อง", cx, cy + 22, 15, "#e6efff", "center");
  }

  function screenView(ctx, state) {
    const { key, fill, rim, temperature, keyAngle, fillAngle, rimAngle } = state.values;
    const color = keyColor(temperature);
    const relative = degrees => Math.sin((state.cameraAngle - degrees) * Math.PI / 180);
    const separation = degrees => Math.cos((state.cameraAngle - degrees) * Math.PI / 180);
    const backdrop = ctx.createRadialGradient(278, 131, 25, 280, 154, 306);
    backdrop.addColorStop(0, state.night ? "#2c364a" : "#495970");
    backdrop.addColorStop(1, "#111725");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath();
    ctx.moveTo(165, 344);
    ctx.bezierCurveTo(176, 270, 210, 244, 247, 237);
    ctx.lineTo(257, 194);
    ctx.lineTo(303, 194);
    ctx.lineTo(312, 237);
    ctx.bezierCurveTo(350, 244, 382, 275, 395, 344);
    ctx.closePath();
    ctx.fillStyle = "#202c3f";
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(280, 148, 53, 75, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#283043";
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (const [amount, angle, tint, spread] of [[key, keyAngle, color, 108], [fill, fillAngle, [133, 190, 250], 128]]) {
      const side = relative(angle);
      const front = Math.max(0.22, (separation(angle) + 1) / 2);
      const x = 280 + 68 * side;
      const gradient = ctx.createRadialGradient(x, 132, 0, x, 132, spread);
      gradient.addColorStop(0, rgb(tint, amount / 100 * front * 0.96));
      gradient.addColorStop(1, rgb(tint, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(222, 70, 116, 156);
    }
    ctx.restore();
    if (rim > 0) {
      const side = relative(rimAngle);
      ctx.beginPath();
      ctx.ellipse(280, 148, 53, 75, 0, side > 0 ? -1.42 : 1.65, side > 0 ? 1 : 4.32);
      ctx.strokeStyle = rgb(lightKinds.rim.color, rim / 100);
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    line(ctx, [[251, 145], [267, 145]], "rgba(20,25,39,.57)", 2.2);
    line(ctx, [[294, 145], [310, 145]], "rgba(20,25,39,.57)", 2.2);
    line(ctx, [[273, 178], [286, 178]], "rgba(26,28,39,.45)", 2);
    tag(ctx, "แสงบนตัวแบบ", 20, 30);
  }

  function draw(root, state) {
    const canvas = root.querySelector("canvas");
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    if (state.mode === "top") topView(ctx, state);
    else screenView(ctx, state);
    canvas.setAttribute("aria-label", (state.mode === "top" ? kinds[state.kind] : "แสงบนตัวแบบ") + " ไฟหลัก " +
      state.values.key + "% ไฟเติม " + state.values.fill + "% ไฟขอบ " + state.values.rim + "%");
  }

  function getState(root) {
    let state = sims.get(root);
    if (state) return state;
    const [kind, night, dusk, cameraAngle, ...values] = root.dataset.msim.split(",");
    const base = Object.fromEntries(Object.keys(fields).map((name, index) => [name, Number(values[index])]));
    state = {base, values: {...base}, kind, night: night === "1", dusk: dusk === "1", cameraAngle: Number(cameraAngle), mode: "top"};
    sims.set(root, state);
    return state;
  }

  document.addEventListener("toggle", event => {
    const root = event.target;
    if (root.matches?.("[data-msim]") && root.open) draw(root, getState(root));
  }, true);

  function refreshInputs(root, state) {
    for (const input of root.querySelectorAll("[data-msim-range]")) {
      const name = input.dataset.msimRange;
      const shown = state.values[name] + fields[name][4];
      input.value = state.values[name];
      input.setAttribute("aria-valuetext", shown);
      root.querySelector('[data-msim-value="' + name + '"]').textContent = shown;
    }
    draw(root, state);
  }

  document.addEventListener("input", event => {
    const name = event.target.dataset?.msimRange;
    if (!Object.hasOwn(fields, name)) return;
    const root = event.target.closest("[data-msim]");
    const state = getState(root);
    state.values[name] = Number(event.target.value);
    const shown = state.values[name] + fields[name][4];
    root.querySelector('[data-msim-value="' + name + '"]').textContent = shown;
    event.target.setAttribute("aria-valuetext", shown);
    draw(root, state);
  });

  document.addEventListener("click", event => {
    const button = event.target.closest?.("[data-msim-mode], [data-msim-preset]");
    if (!button) return;
    const root = button.closest("[data-msim]");
    const state = getState(root);
    if (button.dataset.msimMode) {
      state.mode = button.dataset.msimMode;
      for (const tab of root.querySelectorAll("[data-msim-mode]")) {
        tab.setAttribute("aria-pressed", String(tab === button));
      }
      draw(root, state);
      return;
    }
    state.values = {...state.base};
    if (button.dataset.msimPreset === "solo") {
      state.values.fill = 0;
      state.values.rim = 0;
    }
    refreshInputs(root, state);
  });

  window.LightingSim = {render};
})();
