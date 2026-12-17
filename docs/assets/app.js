/* Oregon School District Data Dashboard: no build step, no dependencies.
   Accessibility notes: tabs follow the WAI-ARIA tabs pattern (arrow keys,
   Home/End); sortable headers are buttons with aria-sort; every chart has a
   table equivalent; suppression is shown as text, never by color alone. */
(() => {
  "use strict";
  const STATE_ID = "OR";
  const KEY_VARS = ["enroll_total", "pct_students_of_color", "pct_swd", "pct_el", "pct_poverty",
    "chronic_abs_all", "ela_prof_all", "ela_prof_g3", "math_prof_all", "ontrack9_all", "grad4_all",
    "disc_oss_per100", "svi_overall", "svi_pct_pop_high"];
  const ALWAYS = ["district_name", "county"];
  const TILE_VARS = ["enroll_total", "pct_swd", "pct_el", "pct_poverty", "chronic_abs_all",
    "ela_prof_all", "math_prof_all", "grad4_all", "svi_overall"];
  const FLAG_TEXT = { suppressed: "supp.", "n/a": "n/a" };
  const FLAG_LONG = {
    suppressed: "Suppressed by ODE: fewer than 10 students",
    "n/a": "Not reported by ODE (for example, no students tested)",
  };
  const COUNT_UNITS = ["students", "people", "tracts"];

  let rows = [], dict = [], meta = {}, V = {}, domains = [], YEAR = {};
  const ui = { q: "", county: "", hideEsd: true, groups: new Set(["Key indicators"]), sort: { key: "district_name", dir: 1 } };
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: (k) => { try { return localStorage.getItem("acd-" + k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem("acd-" + k, v); } catch { /* private mode */ } },
  };

  // ---------- display settings (text size, contrast, theme) ----------
  function setupDisplay() {
    const root = document.documentElement;
    const apply = () => {
      root.dataset.text = $("#text-size").value;
      root.dataset.contrast = $("#contrast").value;
      const t = $("#theme").value;
      if (t === "auto") delete root.dataset.theme; else root.dataset.theme = t;
      if (!$("#tab-compare").hidden && meta.datasets) drawScatter();
    };
    for (const id of ["text-size", "contrast", "theme"]) {
      const saved = store.get(id);
      if (saved && [...$("#" + id).options].some((o) => o.value === saved)) $("#" + id).value = saved;
      $("#" + id).addEventListener("change", (e) => { store.set(id, e.target.value); apply(); });
    }
    if (!store.get("contrast") && matchMedia("(prefers-contrast: more)").matches) $("#contrast").value = "high";
    apply();
  }
  setupDisplay();

  // ---------- formatting ----------
  function fmt(name, v) {
    if (v === null || v === undefined || v === "" || Number.isNaN(v)) return "";
    const u = V[name]?.unit;
    if (typeof v !== "number") return String(v);
    if (u === "%") return v.toFixed(1) + "%";
    if (u === "0-1") return v.toFixed(3);
    if (u === "per 100") return v.toFixed(2);
    if (u === "percentile") return v.toFixed(0);
    if (COUNT_UNITS.includes(u)) return v.toLocaleString("en-US");
    return String(v);
  }
  const isNum = (name) => !["text", "ID"].includes(V[name]?.unit);
  const flagOf = (r, c) => r._f?.[c];
  const flagShort = (f) => FLAG_TEXT[f] || (f + "%");
  const flagLong = (f) => FLAG_LONG[f] || (f.startsWith("<") ? `Below ${f.slice(1)}% (ODE reports only a range)` : `Above ${f.slice(1)}% (ODE reports only a range)`);
  /** Cell HTML: value, or a labelled suppression code, or a dash. */
  function cellHtml(r, c) {
    const v = fmt(c, r[c]);
    if (v !== "") return esc(v);
    const f = flagOf(r, c);
    if (f) return `<span class="flag" title="${esc(flagLong(f))}"><span aria-hidden="true">${esc(flagShort(f))}</span><span class="sr-only">${esc(flagLong(f))}</span></span>`;
    return `<span aria-hidden="true">–</span><span class="sr-only">No data</span>`;
  }
  const unitText = (u) => ({ "%": "percent", "0-1": "0 to 1", "per 100": "per 100 students", percentile: "percentile" }[u] || u);

  // ---------- load ----------
  Promise.all(["data/districts.json", "data/dictionary.json", "data/metadata.json"].map((u) => fetch(u).then((r) => r.json())))
    .then(([r, d, m]) => {
      rows = r; dict = d; meta = m;
      dict.forEach((x) => (V[x.name] = x));
      domains = [...new Set(dict.map((x) => x.domain))];
      meta.datasets.forEach((x) => (YEAR[x.id] = x.year));
      init();
    })
    .catch((e) => { $("#build-info").textContent = "Could not load data: " + e; });

  function init() {
    $("#build-info").textContent = `${meta.n_districts} districts · ODE enrollment ${YEAR.enrollment}, attendance ${YEAR.attendance}, ` +
      `assessment ${YEAR.assessment}, graduation ${YEAR.graduation} · CDC/ATSDR SVI ${YEAR.svi} · Data updated ${meta.built}`;
    setupTabs();
    setupExplore();
    setupProfile();
    setupCompare();
    setupDictionary();
    setupAbout();
    routeFromHash();
  }

  // ---------- tabs (WAI-ARIA tabs pattern) ----------
  const TABS = () => [...document.querySelectorAll('[role="tab"]')];
  function setupTabs() {
    TABS().forEach((b, i) => {
      b.addEventListener("click", () => showTab(b.id.slice(2)));
      b.addEventListener("keydown", (e) => {
        const t = TABS(); let j = null;
        if (e.key === "ArrowRight") j = (i + 1) % t.length;
        if (e.key === "ArrowLeft") j = (i - 1 + t.length) % t.length;
        if (e.key === "Home") j = 0;
        if (e.key === "End") j = t.length - 1;
        if (j !== null) { e.preventDefault(); showTab(t[j].id.slice(2)); t[j].focus(); }
      });
    });
    document.addEventListener("click", (e) => {
      const a = e.target.closest("[data-goto]");
      if (a) { e.preventDefault(); showTab(a.dataset.goto); $("#t-" + a.dataset.goto).focus(); }
    });
    window.addEventListener("hashchange", routeFromHash);
  }
  function showTab(name, keepHash) {
    TABS().forEach((b) => {
      const on = b.id === "t-" + name;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('[role="tabpanel"]').forEach((p) => (p.hidden = p.id !== "tab-" + name));
    const label = $("#t-" + name)?.textContent || "";
    document.title = `${label} · Oregon School District Data Dashboard`;
    if (!keepHash) history.replaceState(null, "", "#" + name + (name === "profile" && currentProfile ? "=" + currentProfile : ""));
    if (name === "compare") drawScatter();
  }
  function routeFromHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return;
    const [tab, arg] = h.split("=");
    if (tab === "profile" && arg) renderProfile(arg);
    if (document.getElementById("tab-" + tab)) showTab(tab, true);
  }

  // ---------- sortable header (shared) ----------
  /** A <th> whose content is a <button>; aria-sort sits on the th only when sorted. */
  function sortHeader(key, inner, sorted, dir, extraClass = "", title = "") {
    const s = sorted ? (dir === 1 ? "ascending" : "descending") : null;
    const arrow = s ? `<span class="arrow" aria-hidden="true">${dir === 1 ? "▲" : "▼"}</span>` : "";
    return `<th scope="col" class="${extraClass}"${s ? ` aria-sort="${s}"` : ""}>` +
      `<button type="button" class="sort" data-k="${esc(key)}"${title ? ` title="${esc(title)}"` : ""}>${inner}${arrow}</button></th>`;
  }
  function announce(el, text) { el.textContent = ""; setTimeout(() => (el.textContent = text), 50); }

  // ---------- explore ----------
  function setupExplore() {
    const counties = [...new Set(rows.filter((r) => r.district_id !== STATE_ID).map((r) => r.county))].sort();
    $("#county").insertAdjacentHTML("beforeend", counties.map((c) => `<option>${esc(c)}</option>`).join(""));
    const groups = ["Key indicators", ...domains.filter((d) => d !== "Identifiers"), "Identifiers"];
    $("#group-toggles").innerHTML = groups.map((g) =>
      `<label><input type="checkbox" value="${esc(g)}" ${ui.groups.has(g) ? "checked" : ""}> ${esc(g)}</label>`).join("");
    $("#group-toggles").addEventListener("change", (e) => {
      e.target.checked ? ui.groups.add(e.target.value) : ui.groups.delete(e.target.value);
      renderGrid();
    });
    let t;
    $("#q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { ui.q = e.target.value.trim().toLowerCase(); renderGrid(); }, 150); });
    $("#county").addEventListener("change", (e) => { ui.county = e.target.value; renderGrid(); });
    $("#hide-esd").addEventListener("change", (e) => { ui.hideEsd = e.target.checked; renderGrid(); });
    $("#dl-csv").addEventListener("click", () => download(visibleCols(), filteredRows(), ","));
    $("#dl-txt").addEventListener("click", () => download(visibleCols(), filteredRows(), "\t"));
    $("#dl-all").addEventListener("click", () => download(dict.map((d) => d.name), rows, ",", "oregon_districts_full"));
    $("#grid").addEventListener("click", (e) => {
      const b = e.target.closest("button.sort");
      if (b) {
        const c = b.dataset.k;
        ui.sort = ui.sort.key === c ? { key: c, dir: -ui.sort.dir } : { key: c, dir: isNum(c) ? -1 : 1 };
        renderGrid();
        $(`#grid button.sort[data-k="${c}"]`).focus();
        announce($("#sort-status"), `Sorted by ${V[c].label}, ${ui.sort.dir === 1 ? "ascending" : "descending"}.`);
        return;
      }
      const l = e.target.closest("button.link");
      if (l) { renderProfile(l.dataset.id); showTab("profile"); $("#t-profile").focus(); }
    });
    renderGrid();
  }
  function visibleCols() { return ["district_id", ...visibleColsRaw()]; }
  function visibleColsRaw() {
    if (ui.groups.has("Key indicators") && ui.groups.size === 1) return [...ALWAYS, ...KEY_VARS];
    return dict.map((d) => d.name).filter((n) =>
      ALWAYS.includes(n) || ui.groups.has(V[n].domain) || (ui.groups.has("Key indicators") && KEY_VARS.includes(n)));
  }
  function filteredRows() {
    const q = ui.q;
    let out = rows.filter((r) => {
      if (r.district_id === STATE_ID) return !q && !ui.county;
      if (ui.hideEsd && String(r.sd_type).startsWith("ESD")) return false;
      if (ui.county && r.county !== ui.county) return false;
      if (q && !(`${r.district_name} ${r.county} ${r.district_id} ${r.NCES_LEAID ?? ""}`.toLowerCase().includes(q))) return false;
      return true;
    });
    const { key, dir } = ui.sort;
    const state = out.filter((r) => r.district_id === STATE_ID);
    out = out.filter((r) => r.district_id !== STATE_ID).sort((a, b) => {
      const x = a[key], y = b[key];
      const xn = x === null || x === undefined, yn = y === null || y === undefined;
      if (xn || yn) return xn - yn;
      return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * dir;
    });
    return [...state, ...out];
  }
  function headerInner(c) {
    const v = V[c], yr = v.year;
    const grp = v.domain === "Identifiers" ? "" : `<span class="grp">${esc(v.domain)}</span>`;
    const metaTxt = isNum(c) ? `${unitText(v.unit)}${yr ? " · " + yr : ""}` : "";
    return `${grp}<span class="lbl">${esc(v.label)}</span>${metaTxt ? `<span class="meta">${esc(metaTxt)}</span>` : ""}`;
  }
  function renderGrid() {
    const cols = visibleColsRaw(), data = filteredRows();
    const n = data.filter((r) => r.district_id !== STATE_ID).length;
    $("#count").textContent = `${n} district${n === 1 ? "" : "s"} shown · ${cols.length} columns`;
    const head = "<thead><tr>" + cols.map((c) => sortHeader(c, headerInner(c), ui.sort.key === c, ui.sort.dir,
      isNum(c) ? "" : "txt", `${V[c].description}${V[c].notes ? " " + V[c].notes : ""}`)).join("") + "</tr></thead>";
    const body = "<tbody>" + data.map((r) => `<tr class="${r.district_id === STATE_ID ? "state" : ""}">` + cols.map((c, i) => {
      if (i === 0) return `<th scope="row">${r.district_id === STATE_ID ? esc(r.district_name) :
        `<button type="button" class="link" data-id="${esc(r.district_id)}">${esc(r.district_name)}</button>`}</th>`;
      const v = fmt(c, r[c]);
      return `<td class="${isNum(c) ? "" : "txt"} ${v === "" ? "na" : ""}">${cellHtml(r, c)}</td>`;
    }).join("") + "</tr>").join("") + "</tbody>";
    $("#grid").innerHTML = `<caption id="grid-caption" class="sr-only">Oregon school districts, ${n} shown. Column headers are buttons that sort the table.</caption>` + head + body;
  }

  // ---------- downloads ----------
  function download(cols, data, sep, base, opts = {}) {
    const codes = opts.codes ?? $("#opt-codes").checked;
    const header = opts.header ?? $("#opt-header").checked;
    const cell = (r, c) => {
      let v = r[c];
      if ((v === null || v === undefined) && codes && flagOf(r, c)) v = flagOf(r, c) === "suppressed" ? "*" : flagOf(r, c);
      if (v === null || v === undefined) return "";
      const s = String(v);
      if (sep === "\t") return s.replace(/[\t\r\n]+/g, " ");
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [];
    if (header) {
      lines.push(`# Oregon School District Data Dashboard, data updated ${meta.built}`, `# ${location.href.split("#")[0]}`,
        "# Created by the ACCESS Center Methods Core, University of Oregon; supported by P50 MH139449 (2025-2030). Contact: mhammon5@uoregon.edu");
      meta.datasets.filter((d) => d.cite).forEach((d) => lines.push(`# Source: ${d.cite.replace("{year}", d.year)}`));
      lines.push("# Variable definitions: see the Data dictionary tab or data/dictionary.json",
        codes ? "# Codes: * = suppressed (fewer than 10 students); <5 / >95 = ODE reports only a range; n/a = not reported" :
          "# Blank cells: suppressed by ODE, reported only as a range (<5% or >95%), or not available");
    }
    lines.push(cols.join(sep), ...data.map((r) => cols.map((c) => cell(r, c)).join(sep)));
    const ext = sep === "\t" ? "txt" : "csv";
    const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const name = `${base || "oregon_districts_filtered"}_${stamp}.${ext}`;
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: sep === "\t" ? "text/plain" : "text/csv" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- profile ----------
  let currentProfile = null;
  const byName = () => Object.fromEntries(rows.map((r) => [r.district_name, r.district_id]));
  function setupProfile() {
    $("#district-list").innerHTML = rows.filter((r) => r.district_id !== STATE_ID)
      .map((r) => `<option value="${esc(r.district_name)}">${esc(r.county)} County</option>`).join("");
    const names = byName();
    $("#profile-pick").addEventListener("change", (e) => {
      const id = names[e.target.value];
      if (id) { renderProfile(id); history.replaceState(null, "", "#profile=" + id); }
    });
    const profRows = () => {
      const r = rows.find((x) => x.district_id === currentProfile), s = rows.find((x) => x.district_id === STATE_ID);
      return r ? [r, s] : [];
    };
    $("#dl-profile-csv").addEventListener("click", () => currentProfile && download(dict.map((d) => d.name), profRows(), ",", "district_" + currentProfile));
    $("#dl-profile-txt").addEventListener("click", () => currentProfile && download(dict.map((d) => d.name), profRows(), "\t", "district_" + currentProfile));
    $("#fig-profile-png").addEventListener("click", () => exportProfile("png"));
    $("#fig-profile-svg").addEventListener("click", () => exportProfile("svg"));
    const big = rows.filter((r) => r.district_id !== STATE_ID).sort((a, b) => (b.enroll_total || 0) - (a.enroll_total || 0))[0];
    renderProfile(big.district_id);
  }
  function diffHtml(n, v, sv) {
    if (typeof v !== "number" || typeof sv !== "number" || COUNT_UNITS.includes(V[n].unit)) return `<span aria-hidden="true">–</span><span class="sr-only">No comparison</span>`;
    const d = v - sv, u = V[n].unit;
    const pp = u === "%" ? " pts" : "";
    const txt = (Math.abs(d) < 1e-9 ? "0" : (d > 0 ? "+" : "−") + fmt(n, Math.abs(d)).replace("%", "")) + pp;
    return `<span title="${u === "%" ? "Difference in percentage points" : "Difference from Oregon"}">${esc(txt)}</span>`;
  }
  function renderProfile(id) {
    const r = rows.find((x) => String(x.district_id) === String(id));
    if (!r) return;
    currentProfile = r.district_id;
    const s = rows.find((x) => x.district_id === STATE_ID);
    $("#profile-pick").value = r.district_name;
    const tiles = TILE_VARS.map((n) => {
      const sub = n === "enroll_total" ? `students, ${YEAR.enrollment}` :
        n === "svi_overall" ? "0 = least, 1 = most vulnerable" :
        (typeof s[n] === "number" ? `Oregon: ${fmt(n, s[n])}` : "");
      return `<li class="tile"><div class="k">${esc(V[n].label)}</div><div class="v">${cellHtml(r, n)}</div><div class="s">${esc(sub)}</div></li>`;
    }).join("");
    const groups = domains.filter((d) => d !== "Identifiers").map((dom) => {
      const vars = dict.filter((d) => d.domain === dom);
      const hid = "pg-" + dom.replace(/\W+/g, "-");
      const trs = vars.map((d) => {
        const n = d.name, v = r[n], sv = s[n];
        let bar = "";
        const scale = d.unit === "%" ? 1 : d.unit === "0-1" ? 100 : d.unit === "percentile" ? 1 : null;
        if (scale && typeof v === "number") {
          bar = `<div class="barbox" aria-hidden="true"><div class="fill" style="width:${Math.min(100, v * scale)}%"></div>` +
            (typeof sv === "number" ? `<div class="ref" style="left:calc(${Math.min(100, sv * scale)}% - 1px)"></div>` : "") + "</div>";
        }
        return `<tr><th scope="row" title="${esc(d.description)}">${esc(d.label)}</th><td>${cellHtml(r, n)}</td><td>${cellHtml(s, n)}</td>` +
          `<td>${diffHtml(n, v, sv)}</td><td class="bar">${bar}</td></tr>`;
      }).join("");
      const yr = [...new Set(vars.map((d) => d.year))].join(", ");
      return `<section class="pgroup" aria-labelledby="${hid}"><h3 id="${hid}">${esc(dom)} <span class="yr">(${esc(yr)})</span></h3>` +
        `<table><thead><tr><th scope="col">Indicator</th><th scope="col">${esc(r.district_name)}</th><th scope="col">Oregon</th>` +
        `<th scope="col">Difference</th><th scope="col"><span class="sr-only">Bar chart of the district value, with the Oregon value marked</span><span aria-hidden="true">District vs. Oregon</span></th></tr></thead><tbody>${trs}</tbody></table></section>`;
    }).join("");
    $("#profile").innerHTML = `<div class="profile-head"><h2>${esc(r.district_name)}</h2><p>${esc(r.county)} County · ODE ID ${esc(r.district_id)}` +
      `${r.NCES_LEAID ? " · NCES " + esc(r.NCES_LEAID) : ""} · ${esc(r.sd_type || "")}</p></div>` +
      `<ul class="tiles" aria-label="Headline indicators">${tiles}</ul>` +
      `<ul class="legend-inline" aria-hidden="true"><li><span class="sw"></span>District value (bar)</li><li><span class="tick"></span>Oregon value (tick)</li><li>Difference = district minus Oregon (percentage points for rates)</li></ul>` + groups;
  }

  // ---------- compare (scatter) ----------
  let hlId = null, plotted = [];
  function setupCompare() {
    const opts = domains.filter((d) => d !== "Identifiers").map((dom) =>
      `<optgroup label="${esc(dom)}">` + dict.filter((d) => d.domain === dom && isNum(d.name) && (!COUNT_UNITS.includes(d.unit) || d.name === "enroll_total"))
        .map((d) => `<option value="${d.name}">${esc(d.label)}</option>`).join("") + "</optgroup>").join("");
    $("#x-var").innerHTML = opts; $("#y-var").innerHTML = opts;
    $("#x-var").value = "svi_overall"; $("#y-var").value = "chronic_abs_all";
    for (const id of ["#x-var", "#y-var", "#min-n", "#fit-line"]) $(id).addEventListener("change", () => drawScatter());
    $("#fig-scatter-png").addEventListener("click", () => exportScatter("png"));
    $("#fig-scatter-svg").addEventListener("click", () => exportScatter("svg"));
    const names = byName();
    $("#hl-pick").addEventListener("change", (e) => { hlId = names[e.target.value] || null; drawScatter(); });
    $("#dl-scatter").addEventListener("click", () => {
      const xv = $("#x-var").value, yv = $("#y-var").value;
      download(["district_id", "district_name", "county", "enroll_total", xv, yv], plotted, ",", `scatter_${xv}_vs_${yv}`);
    });
    const ro = new ResizeObserver(() => { if (!$("#tab-compare").hidden) drawScatter(); });
    ro.observe($("#scatter"));
  }
  function ticks(lo, hi, n = 6) {
    const span = hi - lo || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || mag * 10;
    const out = [];
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    for (let t = a; t <= b + step * 1e-9; t += step) out.push(+t.toFixed(10));
    return { ticks: out, lo: a, hi: b };
  }
  function drawScatter(fixedW, fixedH) {
    if (!meta.datasets) return;
    const svg = $("#scatter"), xv = $("#x-var").value, yv = $("#y-var").value;
    const rem = fixedW ? 16 : (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    const W = fixedW || svg.clientWidth || 900, H = fixedH || svg.clientHeight || 560;
    const m = { l: 4.5 * rem, r: 1.5 * rem, t: 1.25 * rem, b: 3.6 * rem };
    const minN = +$("#min-n").value;
    const pts = rows.filter((r) => r.district_id !== STATE_ID && (r.enroll_total || 0) >= minN && typeof r[xv] === "number" && typeof r[yv] === "number");
    plotted = pts;
    const st = rows.find((r) => r.district_id === STATE_ID);
    if (!pts.length) { svg.innerHTML = ""; $("#scatter-stats").textContent = "No districts have both values."; $("#scatter-table").innerHTML = ""; return; }
    const xs = pts.map((p) => p[xv]), ys = pts.map((p) => p[yv]);
    const X = ticks(Math.min(...xs), Math.max(...xs)), Y = ticks(Math.min(...ys), Math.max(...ys));
    const sx = (v) => m.l + (v - X.lo) / (X.hi - X.lo || 1) * (W - m.l - m.r);
    const sy = (v) => H - m.b - (v - Y.lo) / (Y.hi - Y.lo || 1) * (H - m.t - m.b);
    const n = pts.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
    const r = sxy / Math.sqrt(sxx * syy), slope = sxy / sxx, icpt = my - slope * mx;
    const xLab = `${V[xv].label} (${V[xv].year})`, yLab = `${V[yv].label} (${V[yv].year})`;

    let g = `<title id="scatter-title">${esc(V[yv].label)} by ${esc(V[xv].label)}</title>` +
      `<desc id="scatter-desc">Scatter plot of ${n} Oregon districts. Pearson r = ${Number.isFinite(r) ? r.toFixed(2) : "not available"}. A table of the plotted data follows the chart.</desc>`;
    g += X.ticks.map((t) => `<line x1="${sx(t)}" x2="${sx(t)}" y1="${m.t}" y2="${H - m.b}" class="gridline"/><text class="tick-label" x="${sx(t)}" y="${H - m.b + 1.2 * rem}" text-anchor="middle">${esc(fmt(xv, t))}</text>`).join("");
    g += Y.ticks.map((t) => `<line x1="${m.l}" x2="${W - m.r}" y1="${sy(t)}" y2="${sy(t)}" class="gridline"/><text class="tick-label" x="${m.l - .5 * rem}" y="${sy(t) + .3 * rem}" text-anchor="end">${esc(fmt(yv, t))}</text>`).join("");
    g += `<line class="axis-line" x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}"/><line class="axis-line" x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${H - m.b}"/>`;
    g += `<text class="axis-title" x="${(m.l + W - m.r) / 2}" y="${H - .6 * rem}" text-anchor="middle">${esc(xLab)}</text>`;
    g += `<text class="axis-title" transform="translate(${1 * rem} ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">${esc(yLab)}</text>`;
    if (typeof st[xv] === "number" && st[xv] >= X.lo && st[xv] <= X.hi)
      g += `<line class="ref-line" x1="${sx(st[xv])}" x2="${sx(st[xv])}" y1="${m.t}" y2="${H - m.b}"/><text class="ref-label" x="${sx(st[xv]) + 4}" y="${m.t + .9 * rem}">Oregon ${esc(fmt(xv, st[xv]))}</text>`;
    if (typeof st[yv] === "number" && st[yv] >= Y.lo && st[yv] <= Y.hi)
      g += `<line class="ref-line" x1="${m.l}" x2="${W - m.r}" y1="${sy(st[yv])}" y2="${sy(st[yv])}"/><text class="ref-label" x="${W - m.r - 4}" y="${sy(st[yv]) - 5}" text-anchor="end">Oregon ${esc(fmt(yv, st[yv]))}</text>`;
    const rad = Math.max(4.5, .32 * rem);
    g += pts.filter((p) => p.district_id !== hlId).map((p) => `<circle class="pt" cx="${sx(p[xv])}" cy="${sy(p[yv])}" r="${rad}"/>`).join("");
    if ($("#fit-line").checked && Number.isFinite(slope)) {
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      g += `<line class="fit-line" x1="${sx(x0)}" y1="${sy(icpt + slope * x0)}" x2="${sx(x1)}" y2="${sy(icpt + slope * x1)}"/>`;
    }
    const h = pts.find((p) => p.district_id === hlId);
    if (h) {
      const cx = sx(h[xv]), cy = sy(h[yv]), k = rad * 2.1;
      g += `<path class="hl" d="M${cx} ${cy - k}L${cx + k} ${cy}L${cx} ${cy + k}L${cx - k} ${cy}Z"/>`;
      const right = cx < W - 12 * rem;
      g += `<text class="hl-label" x="${right ? cx + k + 6 : cx - k - 6}" y="${cy + .3 * rem}" text-anchor="${right ? "start" : "end"}">${esc(h.district_name)}</text>`;
    }
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = g;

    const fitTxt = Number.isFinite(slope) ? ` · Linear fit: y = ${icpt.toFixed(3)} ${slope < 0 ? "−" : "+"} ${Math.abs(slope).toFixed(3)}x` : "";
    $("#scatter-stats").textContent = `${n} districts plotted · Pearson r = ${Number.isFinite(r) ? r.toFixed(2) : "n/a"}${fitTxt}` +
      (hlId && !h ? " · The highlighted district is not plotted (missing value or below the minimum enrollment)." : "");
    $("#scatter-caption").textContent = `Each dot is a district with at least ${minN.toLocaleString("en-US")} students. Sources: ${V[xv].source} (${V[xv].year}); ${V[yv].source} (${V[yv].year}).`;

    const sorted = [...pts].sort((a, b) => a.district_name.localeCompare(b.district_name));
    $("#scatter-table").innerHTML = `<caption class="sr-only">Plotted data: ${esc(xLab)} and ${esc(yLab)} for ${n} districts</caption>` +
      `<thead><tr><th scope="col" class="txt"><span class="th-pad">District</span></th><th scope="col"><span class="th-pad">Enrollment</span></th>` +
      `<th scope="col"><span class="th-pad">${esc(xLab)}</span></th><th scope="col"><span class="th-pad">${esc(yLab)}</span></th></tr></thead><tbody>` +
      sorted.map((p) => `<tr><th scope="row">${esc(p.district_name)}</th><td>${fmt("enroll_total", p.enroll_total)}</td><td>${fmt(xv, p[xv])}</td><td>${fmt(yv, p[yv])}</td></tr>`).join("") + "</tbody>";

    const tip = $("#tip");
    let best = null;
    svg.onmousemove = (e) => {
      const b = svg.getBoundingClientRect(), k = W / b.width;
      const px = (e.clientX - b.left) * k, py = (e.clientY - b.top) * k;
      best = null; let bd = 24 * k;
      pts.forEach((p) => { const d = Math.hypot(sx(p[xv]) - px, sy(p[yv]) - py); if (d < bd) { bd = d; best = p; } });
      svg.style.cursor = best ? "pointer" : "default";
      if (!best) { tip.hidden = true; return; }
      tip.innerHTML = `<b>${esc(best.district_name)}</b>${esc(best.county)} County · ${fmt("enroll_total", best.enroll_total)} students<br>` +
        `${esc(V[xv].label)}: ${fmt(xv, best[xv])}<br>${esc(V[yv].label)}: ${fmt(yv, best[yv])}<br><i>Click to open profile</i>`;
      tip.hidden = false;
      const cb = svg.parentElement.getBoundingClientRect();
      tip.style.left = Math.max(0, Math.min(e.clientX - cb.left + 14, cb.width - tip.offsetWidth - 8)) + "px";
      tip.style.top = (e.clientY - cb.top + 14) + "px";
    };
    svg.onclick = () => { if (best) { renderProfile(best.district_id); showTab("profile"); } };
    svg.onmouseleave = () => { tip.hidden = true; best = null; };
  }


  // ---------- figure export (PNG and SVG) ----------
  // Figures are exported in the light theme on white, at publication-friendly
  // sizes, with a title, data years, sources and a credit line baked in.
  const CREDIT = "Oregon School District Data Dashboard · ACCESS Center Methods Core, University of Oregon (P50 MH139449)";
  const FIG_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  function wrapText(text, maxChars) {
    const out = []; let line = "";
    for (const w of String(text).split(/\s+/)) {
      if ((line + " " + w).trim().length > maxChars) { if (line) out.push(line); line = w; } else line = (line + " " + w).trim();
    }
    if (line) out.push(line);
    return out;
  }
  function textLines(lines, x, y, lh, attrs) {
    return lines.map((l, i) => `<text x="${x}" y="${y + i * lh}" ${attrs}>${esc(l)}</text>`).join("");
  }
  function stamp() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function saveBlob(blob, name) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  function exportSvg(svgText, W, H, base, kind) {
    const name = `${base}_${stamp()}.${kind}`;
    if (kind === "svg") { saveBlob(new Blob([svgText], { type: "image/svg+xml" }), name); return; }
    const img = new Image(), scale = 3; // 3x for print-quality PNG
    const url = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = W * scale; c.height = H * scale;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => saveBlob(b, name), "image/png");
    };
    img.src = url;
  }
  /** Copy computed styles onto each SVG node so the file stands alone. */
  function inlineStyles(src, dst) {
    const props = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-opacity", "opacity",
      "font-size", "font-weight", "font-family", "paint-order", "text-anchor"];
    const a = src.querySelectorAll("*"), b = dst.querySelectorAll("*");
    a.forEach((el, i) => {
      const cs = getComputedStyle(el);
      b[i].setAttribute("style", props.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";"));
    });
  }
  function figureFrame(innerSvg, w, h, title, subtitle, notes) {
    const pad = 24, titleLines = wrapText(title, Math.floor(w / 10)), subLines = subtitle ? wrapText(subtitle, Math.floor(w / 7.5)) : [];
    const noteLines = notes.flatMap((n) => wrapText(n, Math.floor(w / 6.6)));
    const top = pad + titleLines.length * 24 + subLines.length * 18 + 10;
    const W = w + pad * 2, H = top + h + 14 + noteLines.length * 16 + pad;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family='${FIG_FONT}'>` +
      `<rect width="100%" height="100%" fill="#ffffff"/>` +
      textLines(titleLines, pad, pad + 18, 24, 'font-size="19" font-weight="700" fill="#191919"') +
      textLines(subLines, pad, pad + 18 + titleLines.length * 24, 18, 'font-size="13.5" fill="#4a5260"') +
      `<g transform="translate(${pad} ${top})">${innerSvg}</g>` +
      textLines(noteLines, pad, top + h + 26, 16, 'font-size="11.5" fill="#4a5260"') + "</svg>";
    return { svg, W, H };
  }
  function withLightTheme(fn) {
    const root = document.documentElement, saved = { theme: root.dataset.theme, contrast: root.dataset.contrast, text: root.dataset.text };
    root.dataset.theme = "light"; root.dataset.contrast = "normal"; root.dataset.text = "100";
    try { return fn(); } finally {
      if (saved.theme) root.dataset.theme = saved.theme; else delete root.dataset.theme;
      root.dataset.contrast = saved.contrast; root.dataset.text = saved.text;
    }
  }
  function exportScatter(kind) {
    const xv = $("#x-var").value, yv = $("#y-var").value;
    const out = withLightTheme(() => {
      drawScatter(960, 600);
      const svg = $("#scatter"), clone = svg.cloneNode(true);
      inlineStyles(svg, clone);
      clone.querySelectorAll("title,desc").forEach((n) => n.remove());
      const inner = `<svg width="960" height="600" viewBox="0 0 960 600">${clone.innerHTML}</svg>`;
      const stats = $("#scatter-stats").textContent;
      return figureFrame(inner, 960, 600, `${V[yv].label} by ${V[xv].label}, Oregon school districts`, stats,
        [$("#scatter-caption").textContent, "Dashed lines: Oregon values. Solid line: unweighted linear fit." + (hlId ? " Diamond: highlighted district." : ""), CREDIT]);
    });
    drawScatter();
    exportSvg(out.svg, out.W, out.H, `figure_${xv}_vs_${yv}`, kind);
  }
  function exportProfile(kind) {
    const r = rows.find((x) => x.district_id === currentProfile), s = rows.find((x) => x.district_id === STATE_ID);
    if (!r) return;
    const blue = "#257de0", ink = "#191919", sub = "#4a5260", track = "#eceff3";
    const W = 900, labelW = 330, barX = labelW + 10, barW = 400, rowH = 22;
    let y = 0, g = "";
    const doms = domains.filter((d) => d !== "Identifiers");
    for (const dom of doms) {
      const vars = dict.filter((d) => d.domain === dom && d.unit === "%" && typeof r[d.name] === "number");
      if (!vars.length) continue;
      const yr = [...new Set(vars.map((d) => d.year))].join(", ");
      y += 22;
      g += `<text x="0" y="${y}" font-size="14" font-weight="700" fill="${ink}">${esc(dom)} (${esc(yr)})</text>`;
      y += 8;
      for (const d of vars) {
        const v = r[d.name], sv = s[d.name];
        y += rowH;
        g += `<text x="0" y="${y - 6}" font-size="12.5" fill="${ink}">${esc(d.label)}</text>`;
        g += `<rect x="${barX}" y="${y - 17}" width="${barW}" height="14" fill="${track}" rx="3"/>`;
        g += `<rect x="${barX}" y="${y - 15}" width="${Math.max(0, Math.min(100, v)) / 100 * barW}" height="10" fill="${blue}" rx="2"/>`;
        if (typeof sv === "number") g += `<rect x="${barX + Math.min(100, sv) / 100 * barW - 1.5}" y="${y - 21}" width="3" height="22" fill="${ink}"/>`;
        g += `<text x="${barX + barW + 12}" y="${y - 6}" font-size="12.5" fill="${ink}" font-weight="600">${esc(fmt(d.name, v))}</text>`;
        g += `<text x="${barX + barW + 70}" y="${y - 6}" font-size="12.5" fill="${sub}">OR ${esc(typeof sv === "number" ? fmt(d.name, sv) : "–")}</text>`;
      }
      y += 6;
    }
    const legend = `<rect x="0" y="${y + 14}" width="14" height="10" fill="${blue}" rx="2"/><text x="20" y="${y + 23}" font-size="12" fill="${sub}">${esc(r.district_name)}</text>` +
      `<rect x="${30 + r.district_name.length * 7}" y="${y + 10}" width="3" height="18" fill="${ink}"/><text x="${40 + r.district_name.length * 7}" y="${y + 23}" font-size="12" fill="${sub}">Oregon (OR)</text>`;
    const H = y + 34;
    const inner = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}${legend}</svg>`;
    const used = [...new Set(dict.filter((d) => d.unit === "%" && typeof r[d.name] === "number").map((d) => d.dataset))];
    const srcs = meta.datasets.filter((d) => used.includes(d.id)).map((d) => `${d.title} (${d.year})`).join("; ");
    const out = figureFrame(inner, W, H, `${r.district_name}: percentage indicators compared with Oregon`,
      `${r.county} County · ODE district ID ${r.district_id}${r.NCES_LEAID ? " · NCES " + r.NCES_LEAID : ""} · Suppressed values are omitted`,
      [`Sources: ${srcs}.`, CREDIT]);
    exportSvg(out.svg, out.W, out.H, `figure_profile_${r.district_id}`, kind);
  }

  // ---------- dictionary ----------
  const DCOLS = [["name", "Variable"], ["label", "Label"], ["domain", "Group"], ["unit", "Unit"],
    ["description", "Definition"], ["source", "Source"], ["year", "Year"]];
  const dsort = { key: null, dir: 1 };
  function setupDictionary() {
    $("#dgroup").insertAdjacentHTML("beforeend", domains.map((d) => `<option>${esc(d)}</option>`).join(""));
    let t;
    $("#dq").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { renderDict(); renderDatasets(); }, 150); });
    $("#dgroup").addEventListener("change", renderDict);
    $("#dl-dict").addEventListener("click", () => download(["name", "label", "domain", "unit", "description", "notes", "source", "year"], dictRows(), ",", "data_dictionary", { codes: false, header: false }));
    $("#dict").addEventListener("click", (e) => {
      const b = e.target.closest("button.sort");
      if (!b) return;
      const k = b.dataset.k;
      if (dsort.key === k) dsort.dir = -dsort.dir; else { dsort.key = k; dsort.dir = 1; }
      renderDict();
      $(`#dict button.sort[data-k="${k}"]`).focus();
      announce($("#dcount"), `Sorted by ${DCOLS.find((c) => c[0] === k)[1]}, ${dsort.dir === 1 ? "ascending" : "descending"}. ${dictRows().length} variables.`);
    });
    renderDict();
  }
  function hi(text, q) {
    const t = esc(text);
    if (!q) return t;
    const re = new RegExp("(" + esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
    return t.replace(re, "<mark>$1</mark>");
  }
  function dictRows() {
    const q = $("#dq").value.trim().toLowerCase(), g = $("#dgroup").value;
    const list = dict.filter((d) => (!g || d.domain === g) &&
      (!q || [d.name, d.label, d.description, d.notes, d.domain, d.source].join(" ").toLowerCase().includes(q)));
    if (dsort.key) {
      const k = dsort.key;
      list.sort((a, b) => String(a[k] ?? "").localeCompare(String(b[k] ?? ""), undefined, { numeric: true }) * dsort.dir);
    }
    return list;
  }
  function renderDict() {
    const q = $("#dq").value.trim(), list = dictRows();
    $("#dcount").textContent = `${list.length} of ${dict.length} variables`;
    const head = "<thead><tr>" + DCOLS.map(([k, l]) => sortHeader(k, `<span class="lbl">${l}</span>`, dsort.key === k, dsort.dir, "txt")).join("") + "</tr></thead>";
    $("#dict").innerHTML = `<caption id="dict-caption" class="sr-only">Data dictionary, ${list.length} variables. Column headers are buttons that sort the table.</caption>` + head + "<tbody>" +
      list.map((d) => `<tr><th scope="row">${hi(d.name, q)}</th><td>${hi(d.label, q)}</td><td>${hi(d.domain, q)}</td><td>${esc(d.unit)}</td>` +
        `<td class="desc">${hi(d.description, q)}${d.notes ? `<br><span class="note">${hi(d.notes, q)}</span>` : ""}</td>` +
        `<td>${hi(d.source, q)}</td><td>${esc(d.year)}</td></tr>`).join("") + "</tbody>";
  }

  // ---------- about the data (shown at the top of each tab) ----------
  const FILES = {
    enrollment: ["enrollment"], attendance: ["attendance"], assessment: ["ela", "math", "science", "ela_state", "math_state", "science_state"],
    ontrack9: ["ontrack9"], graduation: ["graduation"], mobility: ["mobility"], discipline: ["discipline"], svi: ["svi_tract", "svi_county"],
  };
  function setupAbout() {
    const repo = (() => {
      const m = location.hostname.match(/^([^.]+)\.github\.io$/);
      const p = location.pathname.split("/").filter(Boolean)[0];
      return m && p ? `https://github.com/${m[1]}/${p}` : "https://github.com/ma-ham/access-center-dashboard";
    })();
    document.querySelectorAll(".repo-link").forEach((a) => (a.href = repo));
    document.querySelectorAll(".cite-dashboard").forEach((e) => (e.textContent = `ACCESS Center Methods Core. Oregon School District Data Dashboard (data updated ${meta.built}). University of Oregon; supported by P50 MH139449. ` +
      `Compiled from Oregon Department of Education report card files and the CDC/ATSDR Social Vulnerability Index. ${location.href.split("#")[0]}`));
    $("#source-list").innerHTML = "<table><caption class=\"sr-only\">Data sources and years</caption><thead><tr><th scope=\"col\">Source</th><th scope=\"col\">Data year</th><th scope=\"col\">Used for</th></tr></thead><tbody>" +
      meta.datasets.filter((d) => d.id !== "ids").map((d) => {
        const doms = [...new Set(dict.filter((x) => x.dataset === d.id).map((x) => x.domain))].join(", ");
        return `<tr><th scope="row"><a href="${esc(d.url)}">${esc(d.title)}</a></th><td>${esc(d.year)}</td><td>${esc(doms)}</td></tr>`;
      }).join("") + "</tbody></table><p class=\"note\">Full overviews, citations and definitions are on the <a href=\"#dictionary\" data-goto=\"dictionary\">Data dictionary</a> tab.</p>";
    renderDatasets();
  }
  function renderDatasets() {
    const src = Object.fromEntries(meta.sources.map((s) => [s.key, s.url]));
    const q = $("#dq").value.trim(), ql = q.toLowerCase();
    const list = meta.datasets.filter((d) => !q || [d.title, d.publisher, d.overview, d.cite].join(" ").toLowerCase().includes(ql));
    $("#datasets").innerHTML = list.map((d) => {
      const nv = dict.filter((x) => x.dataset === d.id).length;
      const links = (FILES[d.id] || []).filter((k) => src[k]).map((k) => `<li><a href="${esc(src[k])}">${esc(src[k].split("/").pop())}</a></li>`).join("");
      return `<article class="card"><h3>${hi(d.title, q)}</h3><p class="meta">${hi(d.publisher, q)} · Data year: <b>${esc(d.year)}</b> · ${nv} variable${nv === 1 ? "" : "s"}</p>` +
        `<p>${hi(d.overview, q)}</p>${d.cite ? `<p class="cite">${hi(d.cite.replace("{year}", d.year), q)}</p>` : ""}` +
        `<p><a href="${esc(d.url)}">Source page<span class="sr-only"> for ${esc(d.title)}</span></a></p>${links ? `<details><summary>Files used</summary><ul>${links}</ul></details>` : ""}</article>`;
    }).join("") || `<p class="note">No dataset overview matches “${esc(q)}”.</p>`;
  }
})();
