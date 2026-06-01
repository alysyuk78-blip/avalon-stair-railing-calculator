const defaults = {
  riserCount: 12,
  riserHeight: 165,
  treadDepth: 300,
  treadMode: "risers-minus-one",
  customTreads: 11,
  railHeight: 900,
  lowerExtension: 150,
  upperExtension: 150,
  cutReserve: 40,
  measuredAngle: "",
};

const ids = Object.keys(defaults);
const form = document.querySelector("#calculatorForm");
const customTreadsField = document.querySelector("#customTreadsField");
const individualSection = document.querySelector("#individualSection");
const stepRows = document.querySelector("#stepRows");
const statusMessage = document.querySelector("#statusMessage");
const saveStatusMessage = document.querySelector("#saveStatusMessage");
const detailsList = document.querySelector("#detailsList");
const stairSvg = document.querySelector("#stairSvg");
const scaleLabel = document.querySelector("#scaleLabel");
const tabButtons = document.querySelectorAll(".tab-button");
const tabPanels = document.querySelectorAll(".tab-panel");
const projectNameInput = document.querySelector("#projectName");
const customerNameInput = document.querySelector("#customerName");
const entranceNameInput = document.querySelector("#entranceName");
const flightNameInput = document.querySelector("#flightName");
const geoLocationInput = document.querySelector("#geoLocation");
const photoInput = document.querySelector("#photoInput");
const photoPreview = document.querySelector("#photoPreview");
const savedList = document.querySelector("#savedList");
const storageKey = "avalon.stairRailingCalculations.v1";
let currentPhoto = null;

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      // Offline mode is optional; the calculator still works without service worker support.
    });
  });
}

const outputs = {
  angle: document.querySelector("#angleResult"),
  frameAngle: document.querySelector("#frameAngleResult"),
  slope: document.querySelector("#slopeResult"),
  rail: document.querySelector("#railResult"),
  cut: document.querySelector("#cutResult"),
  verticalCut: document.querySelector("#verticalCutResult"),
};

function activateTab(tabId) {
  tabButtons.forEach((button) => {
    const isActive = button.dataset.tab === tabId;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  tabPanels.forEach((panel) => {
    panel.classList.toggle("is-hidden", panel.id !== tabId);
  });
}

function valueOf(id) {
  const input = document.querySelector(`#${id}`);
  if (input.type === "number") {
    return input.value.trim() === "" ? null : Number(input.value);
  }
  return input.value;
}

function modeOf() {
  return document.querySelector("input[name='calculationMode']:checked").value;
}

function readInputs() {
  return {
    calculationMode: modeOf(),
    ...Object.fromEntries(ids.map((id) => [id, valueOf(id)])),
  };
}

function getUniformTreadCount(data) {
  if (data.treadMode === "risers") {
    return data.riserCount;
  }
  if (data.treadMode === "custom") {
    return data.customTreads;
  }
  return Math.max(1, data.riserCount - 1);
}

function numberOrDefault(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function uniformStepData(data) {
  const riserCount = Math.max(1, Math.round(numberOrDefault(data.riserCount, defaults.riserCount)));
  const treadCount = Math.max(0, Math.round(numberOrDefault(getUniformTreadCount(data), defaults.customTreads)));
  const rise = numberOrDefault(data.riserHeight, defaults.riserHeight);
  const run = numberOrDefault(data.treadDepth, defaults.treadDepth);

  return Array.from({ length: riserCount }, (_, index) => ({
    rise,
    run: index < treadCount ? run : 0,
  }));
}

function readIndividualStepData() {
  return [...stepRows.querySelectorAll(".step-row")].map((row) => ({
    rise: Number(row.querySelector(".step-rise").value),
    run: Number(row.querySelector(".step-run").value),
  }));
}

function syncStepRows(data, forceFill = false) {
  const count = Math.max(1, Math.round(numberOrDefault(data.riserCount, defaults.riserCount)));
  const existing = readIndividualStepData();
  const uniform = uniformStepData(data);

  if (!forceFill && existing.length === count) {
    return;
  }

  const rows = Array.from({ length: count }, (_, index) => {
    const source = forceFill ? uniform[index] : existing[index] || uniform[index];
    return {
      rise: numberOrDefault(source?.rise, defaults.riserHeight),
      run: Number.isFinite(source?.run) && source.run >= 0 ? source.run : index < count - 1 ? defaults.treadDepth : 0,
    };
  });

  stepRows.innerHTML = `
    <div class="step-head" aria-hidden="true">
      <span>№</span>
      <span>Висота, мм</span>
      <span>Глибина, мм</span>
    </div>
    ${rows
      .map(
        (row, index) => `
          <div class="step-row">
            <div class="step-row-number">${index + 1}</div>
            <label>
              <span class="sr-only">Висота сходинки ${index + 1}, мм</span>
              <input class="step-rise" min="1" step="1" type="number" value="${Math.round(row.rise)}" />
            </label>
            <label>
              <span class="sr-only">Глибина сходинки ${index + 1}, мм</span>
              <input class="step-run" min="0" step="1" type="number" value="${Math.round(row.run)}" />
            </label>
          </div>
        `,
      )
      .join("")}
  `;
}

function stepDataFor(data) {
  if (data.calculationMode === "individual") {
    syncStepRows(data);
    return readIndividualStepData();
  }
  return uniformStepData(data);
}

function calculate(data) {
  const stepData = stepDataFor(data);
  const totalRise = stepData.reduce((sum, step) => sum + step.rise, 0);
  const totalRun = stepData.reduce((sum, step) => sum + step.run, 0);
  const slopeLength = Math.hypot(totalRun, totalRise);
  const angle = Math.atan2(totalRise, totalRun) * (180 / Math.PI);
  const measuredAngle = Number.isFinite(data.measuredAngle) && data.measuredAngle > 0 ? data.measuredAngle : null;
  const frameAngle = measuredAngle || angle;
  const frameRadians = frameAngle * (Math.PI / 180);
  const frameSin = Math.sin(frameRadians);
  const frameCos = Math.cos(frameRadians);
  const baseRailLength = totalRun > 0 && frameCos > 0 ? totalRun / frameCos : slopeLength;
  const railLength = baseRailLength + data.lowerExtension + data.upperExtension;
  const cutLength = railLength + data.cutReserve;
  const topRailHeight = data.railHeight + Math.tan(frameRadians) * totalRun - totalRise;

  return {
    stepData,
    riserCount: stepData.length,
    treadCount: stepData.filter((step) => step.run > 0).length,
    totalRise,
    totalRun,
    slopeLength,
    angle,
    measuredAngle,
    frameAngle,
    frameSin,
    frameCos,
    baseRailLength,
    railLength,
    cutLength,
    verticalCutAngle: 90 - frameAngle,
    topRailHeight,
  };
}

function mm(value) {
  return `${Math.round(value).toLocaleString("uk-UA")} мм`;
}

function deg(value) {
  return `${value.toFixed(1).replace(".", ",")}°`;
}

function isoLocalDateTime(date = new Date()) {
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 19);
}

function displayDateTime(value) {
  return new Date(value).toLocaleString("uk-UA", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function setStatus(message, type = "warning") {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-ok", type === "ok");
  if (saveStatusMessage) {
    saveStatusMessage.textContent = message;
    saveStatusMessage.classList.toggle("is-ok", type === "ok");
  }
}

function validate(data, calc) {
  const errors = [];
  const requiredFields = ["riserCount", "railHeight", "lowerExtension", "upperExtension", "cutReserve"];

  if (data.calculationMode === "uniform") {
    requiredFields.push("riserHeight", "treadDepth");
    if (data.treadMode === "custom") {
      requiredFields.push("customTreads");
    }
  }

  requiredFields.forEach((field) => {
    if (!Number.isFinite(data[field]) || data[field] < 0) {
      errors.push("Заповніть числові поля коректно.");
    }
  });

  if (data.measuredAngle !== null && (!Number.isFinite(data.measuredAngle) || data.measuredAngle <= 0 || data.measuredAngle >= 89)) {
    errors.push("Виміряний кут має бути від 1° до 89°.");
  }

  if (calc.stepData.some((step) => !Number.isFinite(step.rise) || step.rise <= 0 || !Number.isFinite(step.run) || step.run < 0)) {
    errors.push("У Варіанті 2 перевірте висоту і глибину кожної сходинки.");
  }

  if (calc.totalRise <= 0 || calc.totalRun <= 0) {
    errors.push("Марш має мати додатну висоту і довжину.");
  }

  if (calc.angle < 20 || calc.angle > 45) {
    errors.push("Розрахунковий кут поза типовим діапазоном 20-45°.");
  }

  if (calc.frameAngle < 20 || calc.frameAngle > 45) {
    errors.push("Робочий кут каркасу поза типовим діапазоном 20-45°.");
  }

  if (data.railHeight - data.lowerExtension * calc.frameSin < 0) {
    errors.push("Нижній винос опускає старт перила нижче рівня підлоги.");
  }

  return [...new Set(errors)];
}

function renderDetails(data, calc) {
  const rows = [
    ["Режим", data.calculationMode === "individual" ? "Варіант 2: кожна сходинка" : "Варіант 1: однакові сходинки"],
    ["Загальна висота маршу", mm(calc.totalRise)],
    ["Горизонтальна проєкція", mm(calc.totalRun)],
    ["Підйомів / проступів", `${calc.riserCount} / ${calc.treadCount}`],
    ["Джерело кута каркасу", calc.measuredAngle ? "Виміряний кут" : "Розрахунок з розмірів"],
    ["Висота перила на фініші", mm(calc.topRailHeight)],
    ["Точка старту на марші", `X ${mm(0)}, Y ${mm(data.railHeight)}`],
    ["Точка фінішу на марші", `X ${mm(calc.totalRun)}, Y ${mm(data.railHeight + calc.baseRailLength * calc.frameSin)}`],
  ];

  detailsList.innerHTML = rows
    .map(([label, value]) => `<div class="detail-row"><span>${label}</span><strong>${value}</strong></div>`)
    .join("");
}

function stairPath(points) {
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}

function stepPolyline(stepData, sx, sy) {
  let x = 0;
  let y = 0;
  const points = [{ x: sx(x), y: sy(y) }];

  stepData.forEach((step) => {
    y += step.rise;
    points.push({ x: sx(x), y: sy(y) });
    x += step.run;
    points.push({ x: sx(x), y: sy(y) });
  });

  return points;
}

function draw(data, calc) {
  if (!Number.isFinite(calc.slopeLength) || calc.slopeLength <= 0) {
    stairSvg.innerHTML = "";
    scaleLabel.textContent = "Масштаб авто";
    return;
  }

  const padding = { left: 72, right: 54, top: 54, bottom: 72 };
  const width = 900;
  const height = 420;
  const railStartY = data.railHeight;
  const railEndY = data.railHeight + calc.baseRailLength * calc.frameSin;
  const maxY = Math.max(calc.totalRise, railEndY, railStartY);
  const minX = 0;
  const maxX = calc.totalRun;
  const usableWidth = width - padding.left - padding.right;
  const usableHeight = height - padding.top - padding.bottom;
  const scale = Math.min(usableWidth / Math.max(1, maxX - minX), usableHeight / Math.max(1, maxY));
  const baseX = padding.left - minX * scale;
  const baseY = height - padding.bottom;

  const sx = (x) => baseX + x * scale;
  const sy = (y) => baseY - y * scale;

  const railStart = {
    x: sx(0),
    y: sy(railStartY),
  };
  const railEnd = {
    x: sx(calc.totalRun),
    y: sy(railEndY),
  };

  stairSvg.innerHTML = `
    <line class="svg-guide" x1="${sx(0)}" y1="${sy(0)}" x2="${sx(calc.totalRun)}" y2="${sy(0)}"></line>
    <line class="svg-guide" x1="${sx(0)}" y1="${sy(0)}" x2="${sx(0)}" y2="${sy(railEndY)}"></line>
    <line class="svg-guide" x1="${sx(calc.totalRun)}" y1="${sy(0)}" x2="${sx(calc.totalRun)}" y2="${sy(railEndY)}"></line>
    <line class="svg-guide" x1="${sx(0)}" y1="${sy(railEndY)}" x2="${sx(calc.totalRun)}" y2="${sy(railEndY)}"></line>
    <path class="svg-stair" d="${stairPath(stepPolyline(calc.stepData, sx, sy))}"></path>
    <line class="svg-rail" x1="${railStart.x}" y1="${railStart.y}" x2="${railEnd.x}" y2="${railEnd.y}"></line>
    <circle cx="${railStart.x}" cy="${railStart.y}" r="6" fill="#c65d2e"></circle>
    <circle cx="${railEnd.x}" cy="${railEnd.y}" r="6" fill="#c65d2e"></circle>
    <text class="svg-text" x="${sx(calc.totalRun / 2) - 46}" y="${sy(data.railHeight + calc.totalRise / 2) - 18}">${deg(calc.frameAngle)}</text>
    <text class="svg-muted" x="${sx(calc.totalRun / 2) - 58}" y="${sy(0) + 42}">проєкція ${mm(calc.totalRun)}</text>
    <text class="svg-muted" x="${sx(calc.totalRun) + 12}" y="${sy(calc.totalRise / 2)}">висота ${mm(calc.totalRise)}</text>
    <text class="svg-muted" x="${railStart.x}" y="${railStart.y - 16}">старт</text>
    <text class="svg-muted" x="${railEnd.x - 48}" y="${railEnd.y - 16}">фініш</text>
  `;

  scaleLabel.textContent = `1 px = ${Math.max(1, Math.round(1 / scale))} мм`;
}

function render() {
  const data = readInputs();
  const calc = calculate(data);
  const errors = validate(data, calc);

  document.querySelectorAll(".uniform-only").forEach((field) => {
    field.classList.toggle("is-hidden", data.calculationMode === "individual");
  });
  individualSection.classList.toggle("is-hidden", data.calculationMode !== "individual");
  customTreadsField.classList.toggle("is-hidden", data.calculationMode !== "uniform" || data.treadMode !== "custom");

  outputs.angle.textContent = deg(calc.angle);
  outputs.frameAngle.textContent = deg(calc.frameAngle);
  outputs.slope.textContent = mm(calc.baseRailLength);
  outputs.rail.textContent = mm(calc.railLength);
  outputs.cut.textContent = mm(calc.cutLength);
  outputs.verticalCut.textContent = deg(calc.verticalCutAngle);
  setStatus(errors.join(" "), errors.length ? "warning" : "ok");
  renderDetails(data, calc);
  draw(data, calc);

  return { data, calc, errors };
}

function resetForm() {
  ids.forEach((id) => {
    document.querySelector(`#${id}`).value = defaults[id];
  });
  document.querySelector("input[name='calculationMode'][value='uniform']").checked = true;
  stepRows.innerHTML = "";
  render();
}

function resultText() {
  const { data, calc, errors } = render();
  return [
    "Калькулятор сходинкових перил",
    `Режим: ${data.calculationMode === "individual" ? "Варіант 2" : "Варіант 1"}`,
    `Підйомів: ${calc.riserCount}`,
    `Проступів: ${calc.treadCount}`,
    `Загальна висота: ${mm(calc.totalRise)}`,
    `Горизонтальна проєкція: ${mm(calc.totalRun)}`,
    `Кут нахилу розрах.: ${deg(calc.angle)}`,
    `Робочий кут каркасу: ${deg(calc.frameAngle)}`,
    `Кут до вертикалі: ${deg(calc.verticalCutAngle)}`,
    `Похила довжина каркасу: ${mm(calc.baseRailLength)}`,
    `Загальна довжина перила: ${mm(calc.railLength)}`,
    `Довжина з запасом: ${mm(calc.cutLength)}`,
    errors.length ? `Попередження: ${errors.join(" ")}` : "Попередження: немає",
  ].join("\n");
}

function loadSavedCalculations() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || [];
  } catch {
    return [];
  }
}

function storeSavedCalculations(items) {
  localStorage.setItem(storageKey, JSON.stringify(items));
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} Б`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} КБ`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`;
}

function dataUrlSize(dataUrl) {
  const base64 = dataUrl.split(",")[1] || "";
  return Math.round((base64.length * 3) / 4);
}

function renderPhotoPreview() {
  if (!currentPhoto) {
    photoPreview.classList.add("is-hidden");
    photoPreview.innerHTML = "";
    return;
  }

  photoPreview.classList.remove("is-hidden");
  photoPreview.innerHTML = `
    <img alt="Фото для збереження" src="${currentPhoto.dataUrl}" />
    <div>
      <strong>${currentPhoto.name}</strong>
      <span>${formatBytes(currentPhoto.size)} · буде збережено до поточного об'єкта, під'їзду і маршу</span>
    </div>
  `;
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", reject);
    reader.addEventListener("load", () => {
      const image = new Image();
      image.addEventListener("error", reject);
      image.addEventListener("load", () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
        resolve({
          name: file.name || "photo.jpg",
          type: "image/jpeg",
          dataUrl,
          size: dataUrlSize(dataUrl),
          originalSize: file.size,
          createdAt: new Date().toISOString(),
        });
      });
      image.src = reader.result;
    });
    reader.readAsDataURL(file);
  });
}

function calculationSnapshot() {
  const { data, calc, errors } = render();
  const createdAt = new Date().toISOString();

  return {
    id: `${Date.now()}`,
    createdAt,
    localDateTime: isoLocalDateTime(new Date(createdAt)),
    object: projectNameInput.value.trim(),
    customer: customerNameInput.value.trim(),
    entrance: entranceNameInput.value.trim(),
    stairFlight: flightNameInput.value.trim(),
    geolocation: geoLocationInput.value.trim(),
    photo: currentPhoto,
    mode: data.calculationMode,
    inputs: {
      riserCount: data.riserCount,
      riserHeight: data.riserHeight,
      treadDepth: data.treadDepth,
      treadMode: data.treadMode,
      customTreads: data.customTreads,
      railHeight: data.railHeight,
      lowerExtension: data.lowerExtension,
      upperExtension: data.upperExtension,
      cutReserve: data.cutReserve,
      measuredAngle: data.measuredAngle,
      steps: calc.stepData,
    },
    results: {
      totalRise: Math.round(calc.totalRise),
      totalRun: Math.round(calc.totalRun),
      calculatedAngle: Number(calc.angle.toFixed(1)),
      frameAngle: Number(calc.frameAngle.toFixed(1)),
      verticalCutAngle: Number(calc.verticalCutAngle.toFixed(1)),
      frameSlopeLength: Math.round(calc.baseRailLength),
      railLength: Math.round(calc.railLength),
      cutLength: Math.round(calc.cutLength),
      topRailHeight: Math.round(calc.topRailHeight),
    },
    warnings: errors,
  };
}

function objectKey(item) {
  return [item.object || "Без назви", item.customer || "Без замовника"].join("::");
}

function groupSavedByObject(items) {
  return items.reduce((groups, item) => {
    const key = objectKey(item);
    if (!groups.has(key)) {
      groups.set(key, {
        object: item.object || "Без назви",
        customer: item.customer || "Без замовника",
        geolocation: item.geolocation || "",
        items: [],
      });
    }
    groups.get(key).items.push(item);
    return groups;
  }, new Map());
}

function renderSavedCalculations() {
  const items = loadSavedCalculations();

  if (!items.length) {
    savedList.innerHTML = `<div class="saved-item"><strong>Записів ще немає</strong><span>Після збереження розрахунки з'являться тут.</span></div>`;
    return;
  }

  savedList.innerHTML = [...groupSavedByObject(items).values()]
    .map((group) => {
      const entrances = new Set(group.items.map((item) => item.entrance || "-")).size;
      return `
        <div class="saved-group">
          <div class="saved-group-head">
            <strong>${group.object}</strong>
            <span>${group.customer} · під'їздів: ${entrances} · маршів: ${group.items.length}</span>
            <span>${group.geolocation || "Геолокацію не вказано"}</span>
          </div>
          <div class="saved-group-rows">
            ${group.items
              .map(
                (item) => `
                  <div class="saved-item">
                    <strong>Під'їзд ${item.entrance || "-"} · Марш ${item.stairFlight || "-"}</strong>
                    <span>${displayDateTime(item.createdAt)} · ${item.results.cutLength.toLocaleString("uk-UA")} мм · ${item.results.frameAngle.toFixed(1).replace(".", ",")}° · фото: ${item.photo ? "так" : "ні"}</span>
                    ${item.photo ? `<img alt="Фото під'їзд ${item.entrance || "-"}, марш ${item.stairFlight || "-"}" class="saved-photo" src="${item.photo.dataUrl}" />` : ""}
                  </div>
                `,
              )
              .join("")}
          </div>
        </div>
      `;
    })
    .join("");
}

function saveCalculation() {
  const snapshot = calculationSnapshot();
  const items = loadSavedCalculations();
  items.unshift(snapshot);
  storeSavedCalculations(items);
  renderSavedCalculations();
  setStatus("Розрахунок збережено.", "ok");
}

function getGeolocation() {
  if (!navigator.geolocation) {
    setStatus("Геолокація недоступна у цьому браузері.");
    return;
  }

  setStatus("Отримую геолокацію...", "ok");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      geoLocationInput.value = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}; точність ${Math.round(accuracy)} м`;
      setStatus("Геолокацію додано.", "ok");
    },
    () => {
      setStatus("Не вдалося отримати геолокацію. Можна внести її вручну.");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function exportSaved(format) {
  const items = loadSavedCalculations();
  if (!items.length) {
    setStatus("Немає збережених розрахунків для експорту.");
    return;
  }

  const stamp = isoLocalDateTime().replaceAll(":", "-");

  if (format === "json") {
    downloadFile(`stair-railing-calculations-${stamp}.json`, JSON.stringify(items, null, 2), "application/json");
  } else {
    const headers = [
      "Дата",
      "Час",
      "Об'єкт",
      "Замовник",
      "Під'їзд",
      "Сходинковий марш",
      "Геолокація",
      "Режим",
      "Загальна висота, мм",
      "Горизонтальна проєкція, мм",
      "Кут розрах., °",
      "Кут каркасу, °",
      "Кут до вертикалі, °",
      "Довжина каркасу, мм",
      "Довжина перила, мм",
      "Довжина з запасом, мм",
      "Фото",
      "Попередження",
    ];
    const rows = items.map((item) => {
      const local = new Date(item.createdAt);
      return [
        local.toLocaleDateString("uk-UA"),
        local.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" }),
        item.object,
        item.customer,
        item.entrance,
        item.stairFlight,
        item.geolocation,
        item.mode === "individual" ? "Варіант 2" : "Варіант 1",
        item.results.totalRise,
        item.results.totalRun,
        item.results.calculatedAngle,
        item.results.frameAngle,
        item.results.verticalCutAngle,
        item.results.frameSlopeLength,
        item.results.railLength,
        item.results.cutLength,
        item.photo ? "так" : "ні",
        item.warnings.join("; "),
      ];
    });
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(";")).join("\n");
    downloadFile(`stair-railing-calculations-${stamp}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8");
  }

  setStatus("Експорт підготовлено.", "ok");
}

function clearSavedCalculations() {
  const items = loadSavedCalculations();
  if (!items.length) {
    setStatus("Збережених розрахунків немає.");
    return;
  }

  const confirmed = window.confirm("Очистити всі збережені розрахунки?");
  if (!confirmed) {
    return;
  }

  storeSavedCalculations([]);
  renderSavedCalculations();
  setStatus("Збережені розрахунки очищено.", "ok");
}

form.addEventListener("input", render);
form.addEventListener("change", render);
tabButtons.forEach((button) => {
  button.addEventListener("click", () => activateTab(button.dataset.tab));
});
document.querySelector("#resetButton").addEventListener("click", resetForm);
document.querySelector("#fillStepsButton").addEventListener("click", () => {
  syncStepRows(readInputs(), true);
  render();
});
document.querySelector("#geoButton").addEventListener("click", getGeolocation);
document.querySelector("#photoButton").addEventListener("click", () => photoInput.click());
document.querySelector("#clearPhotoButton").addEventListener("click", () => {
  currentPhoto = null;
  photoInput.value = "";
  renderPhotoPreview();
  setStatus("Фото очищено.", "ok");
});
photoInput.addEventListener("change", async () => {
  const file = photoInput.files?.[0];
  if (!file) {
    return;
  }
  try {
    currentPhoto = await resizeImage(file);
    renderPhotoPreview();
    setStatus("Фото додано до поточного запису.", "ok");
  } catch {
    setStatus("Не вдалося обробити фото.");
  }
});
document.querySelector("#saveButton").addEventListener("click", saveCalculation);
document.querySelector("#exportJsonButton").addEventListener("click", () => exportSaved("json"));
document.querySelector("#exportCsvButton").addEventListener("click", () => exportSaved("csv"));
document.querySelector("#clearSavedButton").addEventListener("click", clearSavedCalculations);
document.querySelector("#printButton").addEventListener("click", () => window.print());
document.querySelector("#copyButton").addEventListener("click", async () => {
  const text = resultText();
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  } else {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
  setStatus("Результат скопійовано.", "ok");
});

render();
renderSavedCalculations();
