// ==============================
// Утилита: безопасный парсинг чисел
// ==============================
const num = (v, def = 0) => {
  if (typeof v === 'string') {
    v = v.replace(',', '.');  // ✅ Поддержка десятичной запятой
  }
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : def;
};

const fmtT = (t) => (t || 0).toFixed(3).replace('.', ',');
const fmtT2 = (t) => (t || 0).toFixed(2).replace('.', ',');
const fmtKg = (kg) => Math.round(kg || 0).toLocaleString('ru');
const fmtL = (l) => Math.round(l || 0).toLocaleString('ru');

const $ = (id) => typeof id === 'string' ? document.getElementById(id) : id;

// ==============================
// База продуктов с плотностью и коэффициентом расширения (alpha)
// ==============================
const defaultProducts = [
  { key: "water", label: "Вода", rho: 1.00, alpha: 0.00021 },
  { key: "crude_oil", label: "Сырая нефть", rho: 0.88, alpha: 0.00075 },
  { key: "diesel", label: "Дизельное топливо (ДТ)", rho: 0.84, alpha: 0.00072 },
  { key: "gasoline", label: "Бензин", rho: 0.74, alpha: 0.0010 },
  { key: "kerosene", label: "Керосин", rho: 0.80, alpha: 0.0008 },
  { key: "ethanol", label: "Этанол", rho: 0.789, alpha: 0.0011 },
  { key: "methanol", label: "Метанол", rho: 0.791, alpha: 0.0012 },
  { key: "jet_fuel", label: "Топливо реактивное (Jet A-1)", rho: 0.804, alpha: 0.0008 },
  { key: "syrup", label: "Сироп", rho: 1.30, alpha: 0.0003 },
  { key: "mazut", label: "Мазут", rho: 0.96, alpha: 0.0006 },
  { key: "acid", label: "Кислота (H2SO4)", rho: 1.84, alpha: 0.00055 },
  { key: "alkali", label: "Щёлочь", rho: 1.20, alpha: 0.00035 },
  { key: "oil", label: "Моторное масло", rho: 0.88, alpha: 0.0007 },
  { key: "adblue", label: "AdBlue", rho: 1.09, alpha: 0.0003 }
];

function getAllProducts() {
  return defaultProducts;
}

// ==============================
// Глобальное состояние
// ==============================
let app = {
  singleCargoTypeKey: 'diesel',
  trailerState: null,
  tractorAxles: 2,
  trailerKey: '',
  warns: [],
  lastOverflowLiters: 0,
  cargoTemp: 15,  // 🌡️ Температура по умолчанию
  customTrailers: JSON.parse(localStorage.getItem('customTrailers') || '[]'),
  customProducts: JSON.parse(localStorage.getItem('customProducts') || '[]')
};

// ==============================
// Пересчёт плотности с учётом температуры
// ==============================
function getCurrentRho(productKey, temp) {
  const baseTemp = 15;
  const product = getAllProducts().find(p => p.key === productKey);
  if (!product || !product.alpha) return product?.rho || 0.84;

  const deltaT = (temp || 0) - baseTemp;
  const rhoT = product.rho * (1 - product.alpha * deltaT);

  return Math.max(0.1, rhoT); // Защита от отрицательной плотности
}

// ==============================
// Перерисовка текущих настроек
// ==============================
function renderCurrent() {
  const single = $('singleCargo').checked;
  const singleSelect = $('singleCargoType');
  const typeKey = single ? app.singleCargoTypeKey : '';

  if (singleSelect) {
    singleSelect.value = typeKey;
  }

  // 🌡️ Обновление температуры
  if ($('cargoTemp')) {
    $('cargoTemp').value = app.cargoTemp !== undefined ? String(app.cargoTemp) : '15';
  }

  // Обновление плотности, если включено
  if ($('singleRho') && single) {
    const rho = getCurrentRho(app.singleCargoTypeKey, app.cargoTemp);
    $('singleRho').value = rho.toFixed(3).replace('.', ',');
  }

  buildTrailerOptions();
  selectTrailer(app.trailerKey);
}

// ==============================
// Построение списка прицепов
// ==============================
function buildTrailerOptions() {
  const sel = $('trailerKey');
  if (!sel) return;

  sel.innerHTML = '<option value="">— выберите прицеп —</option>';
  const templates = [
    { key: 'tanker_3x', label: 'Цистерна 3 оси (12000+6500+12500)', type: 'tanker', caps: [12000, 6500, 12500], tare: 7800 },
    { key: 'tanker_4x', label: 'Цистерна 4 оси (29340)', type: 'tanker', caps: [29340], tare: 8200 },
    { key: 'platform_20', label: 'Платформа (20 позиций)', type: 'platform', count: 20 }
  ];

  templates.forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.key;
    opt.textContent = t.label;
    if (app.trailerKey === t.key) opt.selected = true;
    sel.appendChild(opt);
  });

  app.customTrailers.forEach(t => {
    const opt = document.createElement('option');
    opt.value = 'custom_' + t.key;
    opt.textContent = '🔧 ' + t.label;
    if (app.trailerKey === 'custom_' + t.key) opt.selected = true;
    sel.appendChild(opt);
  });
}

// ==============================
// Выбор прицепа
// ==============================
function selectTrailer(key) {
  app.trailerKey = key;
  const templates = [
    { key: 'tanker_3x', type: 'tanker', caps: [12000, 6500, 12500], tare: 7800 },
    { key: 'tanker_4x', type: 'tanker', caps: [29340], tare: 8200 },
    { key: 'platform_20', type: 'platform', count: 20 }
  ];

  const template = templates.find(t => t.key === key) || app.customTrailers.find(t => 'custom_' + t.key === key);
  app.trailerState = template ? { ...template } : null;

  buildTrailerUI();
  recalc();
}

// ==============================
// Построение UI прицепа
// ==============================
function buildTrailerUI() {
  const cont = $('trailerContainer');
  if (!cont) return;

  cont.innerHTML = '';

  if (!app.trailerState) {
    cont.innerHTML = '<p>Выберите тип прицепа</p>';
    return;
  }

  if (app.trailerState.type === 'tanker') {
    buildTankRows(cont);
  } else if (app.trailerState.type === 'platform') {
    buildPlatformRows(cont);
  }
}

// ==============================
// Создание строк для цистерны (с контролем переполнения)
// ==============================
function buildTankRows(cont) {
  const table = document.createElement('table');
  table.innerHTML = `
    <tr>
      <th>Отсек</th>
      <th>Ёмкость, л</th>
      <th>Объём, л</th>
      <th>Масса, т</th>
      <th>Тип груза</th>
    </tr>
  `;

  const single = $('singleCargo').checked;
  const rows = app.trailerState.rows || [];

  app.trailerState.rows = app.trailerState.caps.map((cap, i) => {
    const state = rows[i] || {};
    return {
      cap: cap,
      liters: num(state.liters, 0),
      tons: num(state.tons, 0),
      typeKey: state.typeKey || app.singleCargoTypeKey
    };
  });

  app.trailerState.caps.forEach((cap, i) => {
    const row = document.createElement('tr');
    const state = app.trailerState.rows[i];

    const typeOptions = getAllProducts().map(p => `
      <option value="${p.key}" ${state.typeKey === p.key ? 'selected' : ''}>${p.label}</option>
    `).join('');

    row.innerHTML = `
      <td>Отсек ${i+1}</td>
      <td class="cap">${fmtL(cap)}</td>
      <td><input type="number" class="inpL" value="${state.liters}" min="0" max="${cap}" step="1"></td>
      <td><input type="number" class="inpT" value="${state.tons}" min="0" step="0.001"></td>
      <td>
        ${single ? 
          `<span>${getAllProducts().find(p => p.key === app.singleCargoTypeKey)?.label || '—'}</span>` :
          `<select class="typeSelect">${typeOptions}</select>`
        }
      </td>
    `;

    const inpL = row.querySelector('.inpL');
    const inpT = row.querySelector('.inpT');
    const typeSelect = row.querySelector('.typeSelect');

    // 🔴 Ввод объёма с ограничением
    inpL.addEventListener('input', e => {
      const v = num(e.target.value);
      if (v > cap) {
        e.target.style.backgroundColor = '#fee2e2';
        e.target.title = `Превышение (${cap} л макс.)`;
      } else {
        e.target.style.backgroundColor = '';
        e.target.title = '';
      }
      app.trailerState.rows[i].liters = Math.max(0, Math.min(v, cap));
      recalc();
    });

    // 🔴 Ввод массы
    inpT.addEventListener('input', e => {
      app.trailerState.rows[i].tons = Math.max(0, num(e.target.value));
      recalc();
    });

    // Смена типа груза
    if (typeSelect) {
      typeSelect.addEventListener('change', e => {
        app.trailerState.rows[i].typeKey = e.target.value;
        recalc();
      });
    }

    table.appendChild(row);
  });

  cont.appendChild(table);
}

// ==============================
// Пересчёт массы и объёма
// ==============================
function recalc() {
  const warns = [];
  let totalLiters = 0;
  let totalKg = 0;
  const single = $('singleCargo').checked;

  if (app.trailerState?.type === 'tanker') {
    app.trailerState.rows.forEach((row, i) => {
      let typeKey = single ? app.singleCargoTypeKey : row.typeKey || 'diesel';
      let rho = single 
        ? getCurrentRho(app.singleCargoTypeKey, app.cargoTemp)
        : num($(`rho_${i}`)?.value) || getCurrentRho(typeKey, app.cargoTemp);

      let liters = num(row.liters);
      let tons = num(row.tons);
      let kg = tons * 1000;

      if (liters > 0 && kg === 0) {
        kg = liters * rho;
      } else if (kg > 0 && liters === 0) {
        liters = kg / rho;
      } else if (liters === 0 && kg === 0) {
        kg = 0;
        liters = 0;
      }

      if (rho <= 0) {
        warns.push(`Отсек #${i+1}: плотность ≤ 0`);
      }

      // 🔴 Контроль переполнения
      if (liters > row.cap) {
        warns.push(`Отсек #${i+1}: объём ${fmtL(liters)} л > ёмкости ${fmtL(row.cap)} л`);
      }

      row.liters = liters;
      row.tons = kg / 1000;

      totalLiters += liters;
      totalKg += kg;
    });
  }

  // 🚛 Общая масса
  const trailerTareKg = app.trailerState?.tare || 0;
  const totalMassKg = totalKg + trailerTareKg;
  const totalMassTons = totalMassKg / 1000;
  const MAX_MASS_TONS = 40; // РФ

  if (totalMassTons > MAX_MASS_TONS) {
    warns.push(`Превышение массы: ${totalMassTons.toFixed(2)} т > ${MAX_MASS_TONS} т`);
  }

  // 🔺 Переполнение
  const totalCapacity = (app.trailerState?.caps || []).reduce((a, b) => a + b, 0);
  const overflowLiters = Math.max(0, totalLiters - totalCapacity);
  app.lastOverflowLiters = overflowLiters;

  // 💬 Вывод итогов
  const fitBox = $('fitSummary');
  if (fitBox) {
    const overflowText = overflowLiters > 0
      ? `Не поместилось: ${fmtL(overflowLiters)}`
      : 'Всё поместилось';

    fitBox.innerHTML = `Всего: ${fmtL(totalLiters)} / ${fmtKg(totalKg)} / ${fmtT2(totalMassTons)} · ${overflowText}`;
    fitBox.style.color = (overflowLiters > 0 || totalMassTons > MAX_MASS_TONS)
      ? 'rgba(220, 38, 38, 0.9)'
      : 'inherit';
  }

  // 🧾 Мини-бриф
  const brief = $('brief');
  if (brief) {
    const cargoLabel = getAllProducts().find(p => p.key === app.singleCargoTypeKey)?.label || 'Неизвестный груз';
    brief.value = `Загрузка: ${fmtL(totalLiters)} л ${cargoLabel} (${fmtT2(totalMassTons)} т, ρ=${getCurrentRho(app.singleCargoTypeKey, app.cargoTemp).toFixed(3)} кг/л при ${app.cargoTemp}°C)\n`
      + `Цистерна: ${app.trailerKey} (${fmtKg(trailerTareKg)} кг тара)\n`
      + `Статус: ${overflowLiters > 0 ? 'НЕ ПОМЕСТИЛОСЬ' : 'OK'}${totalMassTons > MAX_MASS_TONS ? ' (ПЕРЕГРУЗ)' : ''}`;
  }

  // 🟡 Вывод предупреждений (можно улучшить — например, вывести в отдельный блок)
  app.warns = warns;
  if (warns.length > 0 && !$('warningBox')) {
    const warnEl = document.createElement('div');
    warnEl.id = 'warningBox';
    warnEl.style.color = '#b91c1c';
    warnEl.style.fontSize = '0.9em';
    warnEl.style.marginTop = '8px';
    warnEl.innerHTML = warns.map(w => `⚠️ ${w}`).join('<br>');
    if (fitBox) fitBox.parentNode.insertBefore(warnEl, fitBox.nextSibling);
  } else if (warns.length === 0 && $('warningBox')) {
    $('warningBox').remove();
  }
}

// ==============================
// Привязка событий
// ==============================
function bind() {
  if ($('singleCargo')) {
    $('singleCargo').addEventListener('change', () => {
      renderCurrent();
      recalc();
    });
  }

  if ($('singleCargoType')) {
    $('singleCargoType').addEventListener('change', (e) => {
      app.singleCargoTypeKey = e.target.value;
      renderCurrent();
      recalc();
    });
  }

  // 🌡️ Температура
  if ($('cargoTemp')) {
    $('cargoTemp').addEventListener('input', () => {
      app.cargoTemp = num($('cargoTemp').value, 15);
      renderCurrent(); // Обновляет плотность
      recalc();
    });
  }

  // Выбор прицепа
  if ($('trailerKey')) {
    $('trailerKey').addEventListener('change', (e) => {
      selectTrailer(e.target.value);
    });
  }

  // Кнопки
  if ($('fillCargoByMass')) {
    $('fillCargoByMass').addEventListener('click', () => {
      const val = prompt('Введите массу груза (т):');
      const massTons = num(val);
      if (massTons > 0) {
        const totalCap = (app.trailerState?.caps || []).reduce((a, b) => a + b, 0);
        const rho = getCurrentRho(app.singleCargoTypeKey, app.cargoTemp);
        const volL = (massTons * 1000) / rho;

        if (volL > totalCap) {
          alert(`⚠️ Объём (${fmtL(volL)} л) превышает вместимость (${fmtL(totalCap)} л)`);
          return;
        }

        app.trailerState.rows.forEach((r, i) => {
          const part = app.trailerState.caps[i] / totalCap;
          r.liters = volL * part;
          r.tons = 0;
        });
        recalc();
      }
    });
  }

  // Остальные кнопки: clearAll, fillByVolume — аналогично
}

// ==============================
// Инициализация
// ==============================
document.addEventListener('DOMContentLoaded', () => {
  bind();
  renderCurrent();
  selectTrailer(app.trailerKey || 'tanker_3x');
  recalc();
});
