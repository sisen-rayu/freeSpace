/* ダイエットトラッカー
 * - localStorage にプロフィールと日次記録を保存
 * - カレンダーから日付を選び、体重・食事を記録
 * - BMI / 開始体重との差からアバターを描画
 */

const STORAGE_KEY = "diet-tracker-v1";
const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"];
const MEAL_LABELS = {
  breakfast: "朝食",
  lunch: "昼食",
  dinner: "夕食",
  snack: "間食",
};

const state = {
  profile: { height: 165, startWeight: null, targetWeight: null, gender: "neutral" },
  records: {},
  view: { year: 0, month: 0 },
  selectedDate: null,
  selectedMeal: "breakfast",
};

// ========== Storage ==========
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.profile) Object.assign(state.profile, data.profile);
    if (data.records) state.records = data.records;
  } catch (e) {
    console.warn("load failed", e);
  }
}

function save() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ profile: state.profile, records: state.records })
  );
}

// ========== Date helpers ==========
function todayKey() {
  return toKey(new Date());
}
function toKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function fromKey(k) {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// ========== Avatar ==========
/**
 * 体重と身長から BMI を計算し、体型レベルを返す。
 * 0=細い 1=スリム 2=標準 3=やや肥満 4=肥満
 */
function bodyLevel(weight, heightCm) {
  if (!weight || !heightCm) return 2;
  const m = heightCm / 100;
  const bmi = weight / (m * m);
  if (bmi < 17) return 0;
  if (bmi < 19.5) return 1;
  if (bmi < 25) return 2;
  if (bmi < 29) return 3;
  return 4;
}

function renderAvatar() {
  const svg = document.getElementById("avatar");
  const cw = currentWeight();
  const level = bodyLevel(cw, state.profile.height);
  const gender = state.profile.gender;

  // 体型レベルに応じて胴体の幅を変える
  const widths = [42, 50, 60, 72, 84];
  const w = widths[level];
  const headFill = "#f4c9a4";
  const skinStroke = "#c79b78";
  const hairFill = gender === "male" ? "#3a2b1c" : "#5a3a26";
  const clothFill = gender === "female" ? "#ffb84d" : "#5cb85c";
  const pantFill = "#3a4a3a";

  // 表情: 目標達成度で口角が変わる
  const goalProgress = computeGoalProgress();
  let mouth;
  if (goalProgress >= 0.95) mouth = "M85 130 Q100 145 115 130"; // smile
  else if (goalProgress >= 0.4) mouth = "M88 132 Q100 138 112 132";
  else mouth = "M88 134 Q100 132 112 134";

  // 髪 (簡易: 男性は短め)
  const hair =
    gender === "male"
      ? `<path d="M70 95 Q100 60 130 95 L130 102 Q100 80 70 102 Z" fill="${hairFill}"/>`
      : `<path d="M68 100 Q100 55 132 100 L135 130 Q130 110 120 110 L120 100 Q100 75 80 100 L80 110 Q70 110 65 130 Z" fill="${hairFill}"/>`;

  svg.innerHTML = `
    <!-- 影 -->
    <ellipse cx="100" cy="305" rx="${w * 0.7}" ry="6" fill="rgba(0,0,0,0.08)"/>

    <!-- 脚 -->
    <rect x="${100 - w / 3}" y="240" width="${w / 3 - 4}" height="60" rx="8" fill="${pantFill}"/>
    <rect x="${100 + 4}" y="240" width="${w / 3 - 4}" height="60" rx="8" fill="${pantFill}"/>

    <!-- 胴体 -->
    <path d="M${100 - w / 2} 165
             Q${100 - w / 2 - 4} 200 ${100 - w / 2 + 2} 245
             L${100 + w / 2 - 2} 245
             Q${100 + w / 2 + 4} 200 ${100 + w / 2} 165 Z"
          fill="${clothFill}" stroke="${skinStroke}" stroke-width="1"/>

    <!-- 腕 -->
    <rect x="${100 - w / 2 - 14}" y="170" width="14" height="55" rx="7" fill="${headFill}" stroke="${skinStroke}" stroke-width="1"/>
    <rect x="${100 + w / 2}" y="170" width="14" height="55" rx="7" fill="${headFill}" stroke="${skinStroke}" stroke-width="1"/>

    <!-- 首 -->
    <rect x="92" y="150" width="16" height="20" fill="${headFill}"/>

    <!-- 頭 -->
    <ellipse cx="100" cy="120" rx="32" ry="36" fill="${headFill}" stroke="${skinStroke}" stroke-width="1.5"/>
    ${hair}

    <!-- 目 -->
    <circle cx="88" cy="120" r="3" fill="#2c2c2c"/>
    <circle cx="112" cy="120" r="3" fill="#2c2c2c"/>
    <!-- 頬 -->
    <circle cx="80" cy="130" r="4" fill="#ffb3b3" opacity="0.5"/>
    <circle cx="120" cy="130" r="4" fill="#ffb3b3" opacity="0.5"/>
    <!-- 口 -->
    <path d="${mouth}" fill="none" stroke="#2c2c2c" stroke-width="2" stroke-linecap="round"/>
  `;
}

// ========== Calculations ==========
function currentWeight() {
  // 直近の記録された体重
  const keys = Object.keys(state.records)
    .filter((k) => state.records[k].weight != null)
    .sort();
  if (keys.length === 0) return null;
  return state.records[keys[keys.length - 1]].weight;
}

function computeGoalProgress() {
  const start = state.profile.startWeight;
  const target = state.profile.targetWeight;
  const cur = currentWeight();
  if (start == null || target == null || cur == null) return 0;
  if (start === target) return 1;
  const ratio = (start - cur) / (start - target);
  return Math.max(0, Math.min(1, ratio));
}

// ========== Summary ==========
function renderSummary() {
  const cur = currentWeight();
  const target = state.profile.targetWeight;
  const start = state.profile.startWeight;

  document.getElementById("current-weight").textContent =
    cur != null ? `${cur.toFixed(1)} kg` : "-- kg";
  document.getElementById("target-weight").textContent =
    target != null ? `${target.toFixed(1)} kg` : "-- kg";

  if (cur != null && state.profile.height) {
    const m = state.profile.height / 100;
    const bmi = cur / (m * m);
    document.getElementById("bmi").textContent = bmi.toFixed(1);
  } else {
    document.getElementById("bmi").textContent = "--";
  }

  if (cur != null && start != null) {
    const diff = cur - start;
    const sign = diff > 0 ? "+" : "";
    document.getElementById("weight-change").textContent = `${sign}${diff.toFixed(1)} kg`;
  } else {
    document.getElementById("weight-change").textContent = "-- kg";
  }

  const progress = computeGoalProgress();
  document.getElementById("progress-bar").style.width = `${progress * 100}%`;
  if (cur != null && target != null) {
    const remaining = cur - target;
    const label =
      remaining > 0
        ? `目標まで ${remaining.toFixed(1)} kg`
        : remaining < 0
        ? `目標を ${Math.abs(remaining).toFixed(1)} kg 超達成 🎉`
        : `目標達成 🎉`;
    document.getElementById("progress-label").textContent = label;
  } else {
    document.getElementById("progress-label").textContent =
      "設定から目標体重を入力してください";
  }
}

// ========== Calendar ==========
function renderCalendar() {
  const { year, month } = state.view;
  const first = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0).getDate();
  const startWeek = first.getDay();
  const todayK = todayKey();

  document.getElementById("month-label").textContent = `${year}年 ${month + 1}月`;

  const grid = document.getElementById("calendar");
  grid.innerHTML = "";

  // 前月分の空セル
  for (let i = 0; i < startWeek; i++) {
    const empty = document.createElement("div");
    empty.className = "calendar-cell empty";
    grid.appendChild(empty);
  }

  for (let d = 1; d <= lastDay; d++) {
    const date = new Date(year, month, d);
    const k = toKey(date);
    const cell = document.createElement("div");
    cell.className = "calendar-cell";
    if (k === todayK) cell.classList.add("today");
    if (k === state.selectedDate) cell.classList.add("selected");
    cell.dataset.date = k;

    const num = document.createElement("span");
    num.textContent = d;
    cell.appendChild(num);

    const rec = state.records[k];
    if (rec && rec.weight != null) {
      const w = document.createElement("span");
      w.className = "weight-text";
      w.textContent = `${rec.weight.toFixed(1)}`;
      cell.appendChild(w);
    }

    const dots = document.createElement("div");
    dots.className = "dots";
    if (rec && rec.weight != null) {
      const dot = document.createElement("span");
      dot.className = "dot dot-w";
      dots.appendChild(dot);
    }
    if (rec && rec.meals && MEAL_TYPES.some((t) => rec.meals[t]?.length)) {
      const dot = document.createElement("span");
      dot.className = "dot dot-m";
      dots.appendChild(dot);
    }
    cell.appendChild(dots);

    cell.addEventListener("click", () => {
      state.selectedDate = k;
      renderCalendar();
      renderDetail();
    });

    grid.appendChild(cell);
  }
}

// ========== Detail (selected date) ==========
function ensureRecord(date) {
  if (!state.records[date]) {
    state.records[date] = { weight: null, meals: { breakfast: [], lunch: [], dinner: [], snack: [] } };
  }
  if (!state.records[date].meals) {
    state.records[date].meals = { breakfast: [], lunch: [], dinner: [], snack: [] };
  }
  for (const t of MEAL_TYPES) {
    if (!state.records[date].meals[t]) state.records[date].meals[t] = [];
  }
  return state.records[date];
}

function renderDetail() {
  const date = state.selectedDate;
  const label = document.getElementById("selected-date");
  if (!date) {
    label.textContent = "日付を選択";
    document.getElementById("weight").value = "";
    document.getElementById("meal-list").innerHTML = "";
    document.getElementById("kcal-total").textContent = "合計: 0 kcal";
    return;
  }

  const d = fromKey(date);
  const wd = ["日", "月", "火", "水", "木", "金", "土"][d.getDay()];
  label.textContent = `${d.getFullYear()}年 ${d.getMonth() + 1}月 ${d.getDate()}日 (${wd})`;

  const rec = state.records[date];
  document.getElementById("weight").value = rec?.weight ?? "";

  // meal tabs
  document.querySelectorAll(".meal-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.meal === state.selectedMeal);
  });

  renderMealList();
}

function renderMealList() {
  const list = document.getElementById("meal-list");
  list.innerHTML = "";
  const date = state.selectedDate;
  if (!date) return;

  const rec = state.records[date];
  const items = rec?.meals?.[state.selectedMeal] ?? [];

  if (items.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = `${MEAL_LABELS[state.selectedMeal]}の記録はありません`;
    list.appendChild(li);
  } else {
    items.forEach((item, idx) => {
      const li = document.createElement("li");
      const left = document.createElement("span");
      left.textContent = item.kcal != null ? `${item.name} (${item.kcal} kcal)` : item.name;
      const del = document.createElement("button");
      del.className = "delete";
      del.textContent = "削除";
      del.addEventListener("click", () => {
        items.splice(idx, 1);
        save();
        renderMealList();
        renderKcalTotal();
        renderCalendar();
      });
      li.appendChild(left);
      li.appendChild(del);
      list.appendChild(li);
    });
  }

  renderKcalTotal();
}

function renderKcalTotal() {
  const date = state.selectedDate;
  let total = 0;
  if (date && state.records[date]?.meals) {
    for (const t of MEAL_TYPES) {
      for (const item of state.records[date].meals[t] ?? []) {
        if (typeof item.kcal === "number") total += item.kcal;
      }
    }
  }
  document.getElementById("kcal-total").textContent = `合計: ${total} kcal (1日)`;
}

// ========== Event handlers ==========
function bindEvents() {
  document.getElementById("prev-month").addEventListener("click", () => {
    let { year, month } = state.view;
    month -= 1;
    if (month < 0) { month = 11; year -= 1; }
    state.view = { year, month };
    renderCalendar();
  });
  document.getElementById("next-month").addEventListener("click", () => {
    let { year, month } = state.view;
    month += 1;
    if (month > 11) { month = 0; year += 1; }
    state.view = { year, month };
    renderCalendar();
  });

  document.getElementById("save-weight").addEventListener("click", () => {
    if (!state.selectedDate) {
      alert("カレンダーから日付を選択してください");
      return;
    }
    const v = parseFloat(document.getElementById("weight").value);
    if (isNaN(v) || v < 20 || v > 300) {
      alert("体重を 20 〜 300 kg で入力してください");
      return;
    }
    const rec = ensureRecord(state.selectedDate);
    rec.weight = v;
    // 開始体重未設定なら、初めて記録した体重を開始体重に
    if (state.profile.startWeight == null) state.profile.startWeight = v;
    save();
    renderAll();
  });

  document.getElementById("delete-weight").addEventListener("click", () => {
    if (!state.selectedDate) return;
    const rec = state.records[state.selectedDate];
    if (rec) {
      rec.weight = null;
      // 食事も無ければレコードごと削除
      const hasMeals = MEAL_TYPES.some((t) => rec.meals?.[t]?.length);
      if (!hasMeals) delete state.records[state.selectedDate];
      save();
    }
    document.getElementById("weight").value = "";
    renderAll();
  });

  document.querySelectorAll(".meal-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedMeal = btn.dataset.meal;
      renderDetail();
    });
  });

  document.getElementById("add-meal").addEventListener("click", () => {
    if (!state.selectedDate) {
      alert("カレンダーから日付を選択してください");
      return;
    }
    const nameEl = document.getElementById("meal-name");
    const kcalEl = document.getElementById("meal-kcal");
    const name = nameEl.value.trim();
    if (!name) return;
    const kcalVal = kcalEl.value.trim();
    const kcal = kcalVal === "" ? null : Math.max(0, parseInt(kcalVal, 10) || 0);

    const rec = ensureRecord(state.selectedDate);
    rec.meals[state.selectedMeal].push({ name, kcal });
    save();
    nameEl.value = "";
    kcalEl.value = "";
    renderMealList();
    renderCalendar();
  });

  // Enter で追加
  document.getElementById("meal-name").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("add-meal").click();
  });
  document.getElementById("meal-kcal").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("add-meal").click();
  });
  document.getElementById("weight").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("save-weight").click();
  });

  // Settings modal
  const modal = document.getElementById("modal");
  document.getElementById("btn-settings").addEventListener("click", () => {
    document.getElementById("profile-height").value = state.profile.height ?? "";
    document.getElementById("profile-start").value = state.profile.startWeight ?? "";
    document.getElementById("profile-target").value = state.profile.targetWeight ?? "";
    document.getElementById("profile-gender").value = state.profile.gender ?? "neutral";
    modal.classList.remove("hidden");
  });
  document.getElementById("cancel-settings").addEventListener("click", () => {
    modal.classList.add("hidden");
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });

  document.getElementById("save-settings").addEventListener("click", () => {
    const h = parseFloat(document.getElementById("profile-height").value);
    const s = document.getElementById("profile-start").value;
    const t = document.getElementById("profile-target").value;
    const g = document.getElementById("profile-gender").value;

    if (!isNaN(h) && h >= 100 && h <= 250) state.profile.height = h;
    state.profile.startWeight = s === "" ? null : parseFloat(s);
    state.profile.targetWeight = t === "" ? null : parseFloat(t);
    state.profile.gender = g;
    save();
    modal.classList.add("hidden");
    renderAll();
  });

  document.getElementById("reset-data").addEventListener("click", () => {
    if (confirm("全データを消去します。よろしいですか？")) {
      localStorage.removeItem(STORAGE_KEY);
      state.profile = { height: 165, startWeight: null, targetWeight: null, gender: "neutral" };
      state.records = {};
      modal.classList.add("hidden");
      renderAll();
    }
  });
}

// ========== Init ==========
function renderAll() {
  renderSummary();
  renderAvatar();
  renderCalendar();
  renderDetail();
}

function init() {
  load();
  const now = new Date();
  state.view = { year: now.getFullYear(), month: now.getMonth() };
  state.selectedDate = todayKey();
  bindEvents();
  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
