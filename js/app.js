/* CalTrack — app logic. All data stays in localStorage on the device. */
(function () {
  "use strict";

  const STORE_KEY = "caltrack:data:v1";

  const $ = function (id) { return document.getElementById(id); };

  const DEFAULTS = {
    settings: { goal: 2000, cutoff: 4, provider: "", key: "", model: "", baseUrl: "" },
    entries: []
  };

  let state = load();
  let viewDate = dayKeyFor(Date.now());
  let pendingItems = [];
  let zxingReader = null;

  /* ---------- storage ---------- */

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return structuredClone(DEFAULTS);
      const data = JSON.parse(raw);
      return {
        settings: Object.assign({}, DEFAULTS.settings, data.settings || {}),
        entries: Array.isArray(data.entries) ? data.entries : []
      };
    } catch (e) {
      return structuredClone(DEFAULTS);
    }
  }

  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  /* ---------- dates ---------- */

  function localDateKey(d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function dayKeyFor(ts) {
    const cutoff = Number(state.settings.cutoff) || 0;
    const d = new Date(ts);
    d.setHours(d.getHours() - cutoff);
    return localDateKey(d);
  }

  function shiftViewDate(days) {
    const d = new Date(viewDate + "T12:00:00");
    d.setDate(d.getDate() + days);
    viewDate = localDateKey(d);
    render();
  }

  function isToday(key) { return key === dayKeyFor(Date.now()); }

  function formatDayLabel(key) {
    if (isToday(key)) return "Today";
    const d = new Date(key + "T12:00:00");
    const yesterday = dayKeyFor(Date.now() - 86400000);
    if (key === yesterday) return "Yesterday";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  /* ---------- entries ---------- */

  function entriesForDay(key) {
    return state.entries.filter(function (e) { return e.date === key; })
      .sort(function (a, b) { return a.ts - b.ts; });
  }

  function totalForDay(key) {
    return entriesForDay(key).reduce(function (a, e) { return a + Number(e.kcal || 0); }, 0);
  }

  function addEntry(name, kcal, grams, source, text) {
    state.entries.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      date: viewDate,
      ts: Date.now(),
      name: name,
      kcal: Math.round(Number(kcal) || 0),
      grams: grams || null,
      source: source || "manual",
      text: text || null
    });
    save();
  }

  function deleteEntry(id) {
    state.entries = state.entries.filter(function (e) { return e.id !== id; });
    save();
  }

  /* ---------- rendering ---------- */

  function render() {
    renderSummary();
    renderEntries();
    renderHistory();
    renderDateLabel();
    renderSettingsFields();
  }

  function renderDateLabel() {
    $("btnToday").textContent = formatDayLabel(viewDate);
    $("entriesTitle").textContent = isToday(viewDate) ? "Today's food" : formatDayLabel(viewDate) + "'s food";
  }

  function renderSummary() {
    const goal = Number(state.settings.goal) || 0;
    const total = totalForDay(viewDate);
    const remaining = goal - total;
    $("sumConsumed").textContent = total.toLocaleString();
    $("sumGoalLabel").textContent = goal ? "Goal " + goal.toLocaleString() : "No goal set";
    const rem = $("sumRemaining");
    rem.textContent = goal
      ? (remaining >= 0 ? "Remaining " + remaining.toLocaleString() : "Over by " + (-remaining).toLocaleString())
      : "";
    rem.classList.toggle("over", remaining < 0);
    const pct = goal ? Math.min(100, (total / goal) * 100) : 0;
    const bar = $("progressBar");
    bar.style.width = pct + "%";
    bar.classList.toggle("over", goal > 0 && total > goal);
  }

  const SOURCE_LABELS = { local: "db", off: "OFF", ai: "AI", manual: "manual", barcode: "barcode" };

  function renderEntries() {
    const list = $("entryList");
    list.innerHTML = "";
    const entries = entriesForDay(viewDate);
    $("emptyMsg").hidden = entries.length > 0;
    entries.forEach(function (e) {
      const li = document.createElement("li");
      li.className = "entry-item";
      const time = new Date(e.ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      li.innerHTML =
        '<div class="entry-info">' +
          '<div class="entry-name"></div>' +
          '<div class="entry-meta"></div>' +
        '</div>' +
        '<div class="entry-kcal"></div>' +
        '<button class="entry-del" aria-label="Delete">🗑️</button>';
      li.querySelector(".entry-name").textContent = e.name;
      li.querySelector(".entry-meta").textContent =
        time + (e.grams ? " · " + e.grams + " g" : "") + (SOURCE_LABELS[e.source] ? " · " + SOURCE_LABELS[e.source] : "");
      li.querySelector(".entry-kcal").textContent = e.kcal.toLocaleString() + " kcal";
      li.querySelector(".entry-del").addEventListener("click", function () {
        deleteEntry(e.id);
        render();
      });
      list.appendChild(li);
    });
  }

  function renderHistory() {
    const container = $("historyList");
    container.innerHTML = "";
    const goal = Number(state.settings.goal) || 0;
    const days = [];
    for (let i = 13; i >= 0; i--) {
      days.push(dayKeyFor(Date.now() - i * 86400000));
    }
    days.forEach(function (key) {
      const total = totalForDay(key);
      const row = document.createElement("div");
      row.className = "history-day";
      row.innerHTML =
        '<span class="history-date"></span>' +
        '<div class="history-bar-track"><div class="history-bar"></div></div>' +
        '<span class="history-kcal"></span>';
      row.querySelector(".history-date").textContent = formatDayLabel(key);
      const bar = row.querySelector(".history-bar");
      bar.style.width = goal ? Math.min(100, (total / goal) * 100) + "%" : (total > 0 ? "100%" : "0%");
      bar.classList.toggle("over", goal > 0 && total > goal);
      row.querySelector(".history-kcal").textContent = total.toLocaleString();
      if (key !== viewDate) {
        row.style.cursor = "pointer";
        row.addEventListener("click", function () { viewDate = key; render(); window.scrollTo({ top: 0, behavior: "smooth" }); });
      } else {
        row.style.borderColor = "var(--primary)";
      }
      container.appendChild(row);
    });
  }

  function renderSettingsFields() {
    $("goalInput").value = state.settings.goal;
    $("cutoffInput").value = state.settings.cutoff;
    $("aiProvider").value = state.settings.provider || "";
    $("aiKeyRow").hidden = !state.settings.provider;
    $("aiKey").value = state.settings.key || "";
    $("aiModel").value = state.settings.model || "";
    $("aiBaseUrl").value = state.settings.baseUrl || "";
    $("btnAiEstimate").hidden = !state.settings.provider || !state.settings.key;
  }

  /* ---------- estimation ---------- */

  function toast(msg, isError) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    t.classList.toggle("error", !!isError);
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }

  function estimate() {
    const text = $("foodInput").value.trim();
    if (!text) { toast("Type what you ate first"); return; }
    const parsed = window.FoodParser.parse(text);
    pendingItems = parsed.items.map(function (it) {
      return { name: it.name, label: it.label, kcal: it.kcal, grams: it.grams, source: "local", editing: false };
    });
    renderResults();
    if (parsed.unmatched.length) {
      parsed.unmatched.forEach(function (u) {
        const row = document.createElement("div");
        row.className = "skeleton";
        row.textContent = "Searching Open Food Facts for \"" + u.text + "\"…";
        $("resultsList").appendChild(row);
        window.OpenFoodFacts.search(u.phrase || u.text)
          .then(function (products) {
            row.remove();
            if (!products.length) {
              row.textContent = "No match for \"" + u.text + "\" — add it manually below.";
              $("resultsList").appendChild(row);
              return;
            }
            const p = products[0];
            pendingItems.push({
              name: (p.brand ? p.brand + " " : "") + p.name,
              label: "per 100 g",
              kcal: p.kcal100,
              grams: 100,
              source: "off",
              editing: false
            });
            renderResults();
          })
          .catch(function () {
            row.remove();
            toast("Could not reach Open Food Facts", true);
          });
      });
    }
  }

  function renderResults() {
    const area = $("resultsArea");
    const list = $("resultsList");
    list.innerHTML = "";
    area.hidden = pendingItems.length === 0;
    pendingItems.forEach(function (item, idx) {
      const div = document.createElement("div");
      div.className = "result-item";
      div.innerHTML =
        '<div class="result-info">' +
          '<div class="result-name"></div>' +
          '<div class="result-label"></div>' +
        '</div>' +
        '<div class="result-kcal"><input type="number" min="0" inputmode="numeric"></div>' +
        '<button class="icon-btn" aria-label="Remove">✕</button>';
      div.querySelector(".result-name").textContent = item.name;
      div.querySelector(".result-label").textContent = item.label + (item.source !== "local" ? "" : "");
      const input = div.querySelector("input");
      input.value = item.kcal;
      input.addEventListener("change", function () {
        item.kcal = Math.max(0, Math.round(Number(input.value) || 0));
      });
      div.querySelector("button").addEventListener("click", function () {
        pendingItems.splice(idx, 1);
        renderResults();
      });
      list.appendChild(div);
    });
  }

  function addPendingItems() {
    if (!pendingItems.length) return;
    pendingItems.forEach(function (item) {
      addEntry(item.name, item.kcal, item.grams, item.source, item.label);
    });
    pendingItems = [];
    $("foodInput").value = "";
    renderResults();
    render();
    toast("Added to " + formatDayLabel(viewDate));
  }

  /* ---------- manual add ---------- */

  function manualAdd() {
    const name = $("manualName").value.trim();
    const kcal = Math.round(Number($("manualKcal").value) || 0);
    if (!name || kcal <= 0) { toast("Enter a name and calories"); return; }
    addEntry(name, kcal, null, "manual", null);
    $("manualName").value = "";
    $("manualKcal").value = "";
    render();
    toast("Added");
  }

  /* ---------- barcode ---------- */

  function openScanner() {
    $("scanModal").hidden = false;
    $("scanStatus").textContent = "Point the camera at a product barcode.";
    if (typeof ZXing === "undefined") {
      $("scanStatus").textContent = "Scanner library not loaded (offline?). Type the barcode digits instead.";
      return;
    }
    try {
      zxingReader = new ZXing.BrowserMultiFormatReader();
      zxingReader.decodeFromVideoDevice(null, $("scanVideo"), function (result, err) {
        if (result) {
          const code = result.getText();
          stopScanner();
          $("scanModal").hidden = true;
          lookupBarcode(code);
        }
      });
    } catch (e) {
      $("scanStatus").textContent = "Camera unavailable: " + e.message;
    }
  }

  function stopScanner() {
    if (zxingReader) {
      try { zxingReader.reset(); } catch (e) { /* ignore */ }
      zxingReader = null;
    }
  }

  async function lookupBarcode(code) {
    code = String(code).trim();
    if (!/^\d+$/.test(code)) { toast("Barcode must be digits", true); return; }
    toast("Looking up " + code + "…");
    try {
      const p = await window.OpenFoodFacts.getByBarcode(code);
      if (!p) { toast("Product not found in Open Food Facts", true); return; }
      showProduct(p);
    } catch (e) {
      toast("Lookup failed: " + e.message, true);
    }
  }

  function showProduct(p) {
    const box = $("productDetails");
    box.innerHTML = "";
    const kcal100 = p.kcal100;
    const options = [];
    if (p.servingKcal !== null && p.servingKcal !== undefined) {
      options.push({ label: "One serving (" + (p.servingSize || "1 serving") + ") — " + p.servingKcal + " kcal", kcal: p.servingKcal, grams: p.nutriments && p.serving_quantity ? Math.round(p.serving_quantity) : null });
    }
    if (kcal100 !== null) {
      options.push({ label: "100 g — " + kcal100 + " kcal", kcal: kcal100, grams: 100 });
    }
    if (p.quantity) {
      const m = String(p.quantity).match(/(\d+(?:\.\d+)?)\s*g/i);
      if (m) {
        const grams = parseFloat(m[1]);
        if (kcal100 !== null) options.push({ label: "Whole package (" + grams + " g) — " + Math.round(kcal100 * grams / 100) + " kcal", kcal: Math.round(kcal100 * grams / 100), grams: grams });
      }
    }
    if (!options.length) {
      box.innerHTML = '<p class="hint">No calorie data for this product. You can add it manually.</p>';
    }
    const title = document.createElement("div");
    title.className = "product-name";
    title.textContent = p.name || "Unnamed product";
    const brand = document.createElement("div");
    brand.className = "product-brand";
    brand.textContent = p.brand || "";
    box.appendChild(title);
    box.appendChild(brand);
    if (p.image) {
      const img = document.createElement("img");
      img.className = "product-img";
      img.src = p.image;
      img.alt = "";
      box.insertBefore(img, title);
    }
    const kcalDiv = document.createElement("div");
    kcalDiv.className = "product-kcal";
    kcalDiv.textContent = kcal100 !== null ? kcal100 + " kcal / 100 g" : "";
    box.appendChild(kcalDiv);
    const optBox = document.createElement("div");
    optBox.className = "product-options";
    options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.className = "btn primary";
      btn.textContent = opt.label;
      btn.addEventListener("click", function () {
        addEntry((p.brand ? p.brand + " " : "") + (p.name || "Product"), opt.kcal, opt.grams, "barcode", null);
        $("productModal").hidden = true;
        render();
        toast("Product added");
      });
      optBox.appendChild(btn);
    });
    box.appendChild(optBox);
    $("productModal").hidden = false;
  }

  /* ---------- optional AI estimation ---------- */

  const AI_ENDPOINTS = {
    mistral: { url: "https://api.mistral.ai/v1/chat/completions", model: "mistral-small-latest" },
    openai: { url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" }
  };

  async function aiEstimate() {
    const text = $("foodInput").value.trim();
    if (!text) { toast("Type what you ate first"); return; }
    const s = state.settings;
    if (!s.provider || !s.key) { toast("Add an AI provider and key in Settings", true); return; }
    const endpoint = s.provider === "custom"
      ? { url: s.baseUrl, model: s.model || "gpt-4o-mini" }
      : { url: AI_ENDPOINTS[s.provider].url, model: s.model || AI_ENDPOINTS[s.provider].model };
    if (!endpoint.url) { toast("Missing base URL for custom provider", true); return; }

    $("btnAiEstimate").disabled = true;
    try {
      const res = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + s.key
        },
        body: JSON.stringify({
          model: endpoint.model,
          messages: [
            { role: "system", content: "You estimate calories from food descriptions. Reply ONLY with JSON: {\"items\":[{\"name\":string,\"grams\":number,\"kcal\":number}]}. Use realistic averages; split multi-item descriptions into separate items." },
            { role: "user", content: text }
          ],
          temperature: 0.2,
          response_format: { type: "json_object" }
        })
      });
      if (!res.ok) throw new Error("API error " + res.status);
      const data = await res.json();
      const content = data.choices[0].message.content;
      const parsed = JSON.parse(content);
      pendingItems = (parsed.items || []).map(function (it) {
        return {
          name: it.name || "Food",
          label: (it.grams ? it.grams + " g" : ""),
          kcal: Math.round(it.kcal),
          grams: it.grams ? Math.round(it.grams) : null,
          source: "ai",
          editing: false
        };
      });
      renderResults();
    } catch (e) {
      toast("AI estimate failed: " + e.message, true);
    } finally {
      $("btnAiEstimate").disabled = false;
    }
  }

  /* ---------- settings actions ---------- */

  function saveSettingsFromForm() {
    state.settings.goal = Math.max(0, Math.round(Number($("goalInput").value) || 0));
    state.settings.cutoff = Math.min(6, Math.max(0, Math.round(Number($("cutoffInput").value) || 0)));
    state.settings.provider = $("aiProvider").value;
    state.settings.key = $("aiKey").value.trim();
    state.settings.model = $("aiModel").value.trim();
    state.settings.baseUrl = $("aiBaseUrl").value.trim();
    save();
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "caltrack-export-" + dayKeyFor(Date.now()) + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.entries)) throw new Error("Unexpected file format");
        state.entries = state.entries.concat(data.entries);
        if (data.settings) state.settings = Object.assign({}, state.settings, data.settings);
        save();
        render();
        toast("Imported " + data.entries.length + " entries");
      } catch (e) {
        toast("Import failed: " + e.message, true);
      }
    };
    reader.readAsText(file);
  }

  function clearAll() {
    if (!confirm("Delete ALL saved days and settings? This cannot be undone.")) return;
    state = structuredClone(DEFAULTS);
    save();
    viewDate = dayKeyFor(Date.now());
    render();
    toast("All data cleared");
  }

  /* ---------- wiring ---------- */

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (!secure) return;
    navigator.serviceWorker.register("sw.js").catch(function () { /* offline shell unavailable */ });
  }

  function init() {
    registerServiceWorker();
    $("btnPrevDay").addEventListener("click", function () { shiftViewDate(-1); });
    $("btnNextDay").addEventListener("click", function () { shiftViewDate(1); });
    $("btnToday").addEventListener("click", function () { viewDate = dayKeyFor(Date.now()); render(); });
    $("btnEstimate").addEventListener("click", estimate);
    $("btnAiEstimate").addEventListener("click", aiEstimate);
    $("btnAddAll").addEventListener("click", addPendingItems);
    $("btnManualAdd").addEventListener("click", manualAdd);
    $("btnScan").addEventListener("click", openScanner);
    $("btnCloseScan").addEventListener("click", function () { stopScanner(); $("scanModal").hidden = true; });
    $("btnCloseProduct").addEventListener("click", function () { $("productModal").hidden = true; });
    $("btnCloseSettings").addEventListener("click", function () { saveSettingsFromForm(); render(); $("settingsModal").hidden = true; });
    $("btnSettings").addEventListener("click", function () { renderSettingsFields(); $("settingsModal").hidden = false; });
    $("btnBarcodeLookup").addEventListener("click", function () {
      const code = $("barcodeInput").value;
      $("scanModal").hidden = true;
      stopScanner();
      lookupBarcode(code);
    });
    $("btnExport").addEventListener("click", exportData);
    $("btnImport").addEventListener("click", function () { $("importFile").click(); });
    $("importFile").addEventListener("change", function (ev) {
      if (ev.target.files[0]) importData(ev.target.files[0]);
      ev.target.value = "";
    });
    $("btnClear").addEventListener("click", clearAll);
    $("aiProvider").addEventListener("change", function () {
      $("aiKeyRow").hidden = !$("aiProvider").value;
    });
    $("foodInput").addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); estimate(); }
    });
    render();
  }

  init();
})();
