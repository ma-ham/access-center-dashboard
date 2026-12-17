/* Oregon School District Data Dashboard: no build step, no dependencies. */
(() => {
  "use strict";
  const STATE_ID = "OR";
  const KEY_VARS = ["enroll_total", "pct_students_of_color", "pct_swd", "pct_el", "pct_poverty",
    "chronic_abs_all", "ela_prof_all", "ela_prof_g3", "math_prof_all", "ontrack9_all", "grad4_all",
    "disc_oss_per100", "svi_overall", "svi_pct_pop_high"];
  const ALWAYS = ["district_name", "county"];
  const TILE_VARS = ["enroll_total", "pct_swd", "pct_el", "pct_poverty", "chronic_abs_all",
    "ela_prof_all", "math_prof_all", "grad4_all", "svi_overall"];

  let rows = [], dict = [], meta = {}, V = {}, domains = [];
  const ui = { q: "", county: "", hideEsd: true, groups: new Set(["Key indicators"]), sort: { key: "district_name", dir: 1 } };
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- formatting ----------
  function fmt(name, v) {
    if (v === null || v === undefined || v === "" || Number.isNaN(v)) return "";
    const u = V[name]?.unit;
    if (typeof v !== "number") return String(v);
    if (u === "%") return v.toFixed(1) + "%";
    if (u === "0-1") return v.toFixed(3);
    if (u === "per 100") return v.toFixed(2);
    if (u === "percentile") return v.toFixed(0);
    if (["students", "people", "tracts"].includes(u)) return v.toLocaleString("en-US");
    return String(v);
  }
  const isNum = (name) => !["text", "ID"].includes(V[name]?.unit);

  // ---------- load ----------
  Promise.all(["data/districts.json", "data/dictionary.json", "data/metadata.json"].map((u) => fetch(u).then((r) => r.json())))
    .then(([r, d, m]) => {
      rows = r; dict = d; meta = m;
      dict.forEach((x) => (V[x.name] = x));
      domains = [...new Set(dict.map((x) => x.domain))];
      init();
    })
    .catch((e) => { $("#build-info").textContent = "Could not load data: " + e; });

  function init() {
    const yrs = {};
    meta.datasets.forEach((d) => (yrs[d.id] = d.year));
    $("#build-info").innerHTML = `${meta.n_districts} districts · ODE enrollment ${esc(yrs.enrollment)}, attendance ${esc(yrs.attendance)}, ` +
      `assessment ${esc(yrs.assessment)}, graduation ${esc(yrs.graduation)} · CDC/ATSDR SVI ${esc(yrs.svi)} · Updated ${esc(meta.built)}`;
    setupTabs();
    setupExplore();
    setupProfile();
    setupCompare();
    setupDictionary();
    setupAbout();
    routeFromHash();
  }

  // ---------- tabs ----------
  function setupTabs() {
    document.querySelectorAll('[role="tab"]').forEach((b) => b.addEventListener("click", () => showTab(b.id.slice(2))));
    document.querySelectorAll("[data-goto]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); showTab(a.dataset.goto); }));
    window.addEventListener("hashchange", routeFromHash);
  }
  function showTab(name, keepHash) {
    document.querySelectorAll('[role="tab"]').forEach((b) => b.setAttribute("aria-selected", String(b.id === "t-" + name)));
    document.querySelectorAll('[role="tabpanel"]').forEach((p) => (p.hidden = p.id !== "tab-" + name));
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
    $("#q").addEventListener("input", (e) => { ui.q = e.target.value.trim().toLowerCase(); renderGrid(); });
    $("#county").addEventListener("change", (e) => { ui.county = e.target.value; renderGrid(); });
    $("#hide-esd").addEventListener("change", (e) => { ui.hideEsd = e.target.checked; renderGrid(); });
    $("#dl-csv").addEventListener("click", () => download(visibleCols(), filteredRows(), ","));
    $("#dl-txt").addEventListener("click", () => download(visibleCols(), filteredRows(), "\t"));
    $("#dl-all").addEventListener("click", () => download(dict.map((d) => d.name), rows, ",", "oregon_districts_full"));
    renderGrid();
  }
  function visibleCols() {
    return ["district_id", ...visibleColsRaw()];
  }
  function visibleColsRaw() {
    const cols = dict.map((d) => d.name).filter((n) =>
      ALWAYS.includes(n) || ui.groups.has(V[n].domain) || (ui.groups.has("Key indicators") && KEY_VARS.includes(n)));
    if (ui.groups.has("Key indicators") && ui.groups.size === 1) {
      return [...ALWAYS, ...KEY_VARS];
    }
    return cols;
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
      if (xn || yn) return xn - yn; // blanks always last
      return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * dir;
    });
    return [...state, ...out];
  }
  function renderGrid() {
    const cols = visibleColsRaw(), data = filteredRows();
    const n = data.filter((r) => r.district_id !== STATE_ID).length;
    $("#count").textContent = `${n} district${n === 1 ? "" : "s"} shown · ${cols.length} columns`;
    const head = "<thead><tr>" + cols.map((c) => {
      const s = ui.sort.key === c ? (ui.sort.dir === 1 ? "ascending" : "descending") : "none";
      const yr = meta.datasets.find((d) => d.id === V[c].dataset)?.year;
      return `<th scope="col" data-col="${c}" aria-sort="${s}" class="${isNum(c) ? "" : "txt"}" title="${esc(V[c].description)}${yr ? " (" + esc(yr) + ")" : ""}" tabindex="0">` +
        `<span class="grp">${esc(V[c].domain === "Identifiers" ? "" : V[c].domain)}</span>${esc(V[c].label)}</th>`;
    }).join("") + "</tr></thead>";
    const body = "<tbody>" + data.map((r) => `<tr class="${r.district_id === STATE_ID ? "state" : ""}">` + cols.map((c, i) => {
      const v = fmt(c, r[c]);
      if (i === 0) return r.district_id === STATE_ID ? `<td class="txt">${esc(v)}</td>` :
        `<td class="txt"><button class="link" data-id="${esc(r.district_id)}">${esc(v)}</button></td>`;
      return `<td class="${isNum(c) ? "" : "txt"} ${v === "" ? "na" : ""}">${v === "" ? "–" : esc(v)}</td>`;
    }).join("") + "</tr>").join("") + "</tbody>";
    const t = $("#grid");
    t.innerHTML = head + body;
    t.querySelectorAll("th").forEach((th) => {
      const go = () => {
        const c = th.dataset.col;
        ui.sort = ui.sort.key === c ? { key: c, dir: -ui.sort.dir } : { key: c, dir: isNum(c) ? -1 : 1 };
        renderGrid();
      };
      th.addEventListener("click", go);
      th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    t.querySelectorAll("button.link").forEach((b) => b.addEventListener("click", () => { renderProfile(b.dataset.id); showTab("profile"); }));
  }

  // ---------- downloads ----------
  function download(cols, data, sep, base) {
    const cell = (v) => {
      if (v === null || v === undefined) return "";
      let s = String(v);
      if (sep === "\t") return s.replace(/[\t\r\n]+/g, " ");
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [cols.join(sep), ...data.map((r) => cols.map((c) => cell(r[c])).join(sep))];
    const ext = sep === "\t" ? "txt" : "csv";
    const name = `${base || "oregon_districts_filtered"}_${new Date().toISOString().slice(0, 10)}.${ext}`;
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
    const big = rows.filter((r) => r.district_id !== STATE_ID).sort((a, b) => (b.enroll_total || 0) - (a.enroll_total || 0))[0];
    renderProfile(big.district_id);
  }
  function renderProfile(id) {
    const r = rows.find((x) => String(x.district_id) === String(id));
    if (!r) return;
    currentProfile = r.district_id;
    const s = rows.find((x) => x.district_id === STATE_ID);
    $("#profile-pick").value = r.district_name;
    const tiles = TILE_VARS.map((n) => `<div class="tile"><div class="k">${esc(V[n].label)}</div><div class="v">${fmt(n, r[n]) || "–"}</div>` +
      `<div class="s">${s[n] !== null && s[n] !== undefined && n !== "enroll_total" ? "Oregon: " + fmt(n, s[n]) : n === "svi_overall" ? "0 = least, 1 = most vulnerable" : "students, " + esc(yearOf("enrollment"))}</div></div>`).join("");
    const groups = domains.filter((d) => d !== "Identifiers").map((dom) => {
      const vars = dict.filter((d) => d.domain === dom);
      const trs = vars.map((d) => {
        const n = d.name, v = r[n], sv = s[n];
        let bar = "";
        const scale = d.unit === "%" ? 1 : d.unit === "0-1" ? 100 : d.unit === "percentile" ? 1 : null;
        if (scale && v !== null && v !== undefined) {
          bar = `<div class="barbox" aria-hidden="true"><div class="fill" style="width:${Math.min(100, v * scale)}%"></div>` +
            (sv !== null && sv !== undefined ? `<div class="ref" style="left:calc(${Math.min(100, sv * scale)}% - 1px)"></div>` : "") + "</div>";
        }
        return `<tr><td title="${esc(d.description)}">${esc(d.label)}</td><td>${fmt(n, v) || "–"}</td><td>${fmt(n, sv) || "–"}</td><td class="bar">${bar}</td></tr>`;
      }).join("");
      const yr = [...new Set(vars.map((d) => d.year))].join(", ");
      return `<section class="pgroup"><h3>${esc(dom)} <span class="note">(${esc(yr)})</span></h3><table><thead><tr><th>Indicator</th><th>${esc(r.district_name)}</th><th>Oregon</th><th></th></tr></thead><tbody>${trs}</tbody></table></section>`;
    }).join("");
    $("#profile").innerHTML = `<div class="profile-head"><h2>${esc(r.district_name)}</h2><p>${esc(r.county)} County · ODE ID ${esc(r.district_id)}` +
      `${r.NCES_LEAID ? " · NCES " + esc(r.NCES_LEAID) : ""} · ${esc(r.sd_type || "")}</p></div>` +
      `<div class="tiles">${tiles}</div>` +
      `<p class="legend-inline"><span><i style="background:var(--series-1)"></i>District</span><span><i style="background:var(--text-primary);width:3px"></i>Oregon</span></p>` + groups;
  }
  const yearOf = (id) => meta.datasets.find((d) => d.id === id)?.year ?? "";

  // ---------- compare (scatter) ----------
  let hlId = null;
  function setupCompare() {
    const opts = dict.filter((d) => isNum(d.name) && !["students", "people", "tracts"].includes(d.unit) || d.name === "enroll_total")
      .map((d) => `<option value="${d.name}">${esc(d.domain)}: ${esc(d.label)}</option>`).join("");
    $("#x-var").innerHTML = opts; $("#y-var").innerHTML = opts;
    $("#x-var").value = "svi_overall"; $("#y-var").value = "chronic_abs_all";
    $("#x-var").addEventListener("change", drawScatter);
    $("#y-var").addEventListener("change", drawScatter);
    $("#min-n").addEventListener("change", drawScatter);
    const names = byName();
    $("#hl-pick").addEventListener("change", (e) => { hlId = names[e.target.value] || null; drawScatter(); });
    window.addEventListener("resize", () => { if (!$("#tab-compare").hidden) drawScatter(); });
  }
  function ticks(lo, hi, n = 6) {
    const span = hi - lo || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || mag * 10;
    const out = [];
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    for (let t = a; t <= b + step * 1e-9; t += step) out.push(+t.toFixed(10));
    return { ticks: out, lo: a, hi: b };
  }
  function drawScatter() {
    const svg = $("#scatter"), xv = $("#x-var").value, yv = $("#y-var").value;
    const W = svg.clientWidth || 900, H = svg.clientHeight || 560, m = { l: 64, r: 24, t: 20, b: 56 };
    const minN = +$("#min-n").value;
    const pts = rows.filter((r) => r.district_id !== STATE_ID && (r.enroll_total || 0) >= minN && typeof r[xv] === "number" && typeof r[yv] === "number");
    const st = rows.find((r) => r.district_id === STATE_ID);
    const xs = pts.map((p) => p[xv]), ys = pts.map((p) => p[yv]);
    if (!pts.length) { svg.innerHTML = ""; $("#scatter-stats").textContent = "No districts have both values."; return; }
    const X = ticks(Math.min(...xs), Math.max(...xs)), Y = ticks(Math.min(...ys), Math.max(...ys));
    const sx = (v) => m.l + (v - X.lo) / (X.hi - X.lo || 1) * (W - m.l - m.r);
    const sy = (v) => H - m.b - (v - Y.lo) / (Y.hi - Y.lo || 1) * (H - m.t - m.b);
    let g = `<title id="scatter-title">${esc(V[yv].label)} by ${esc(V[xv].label)}, ${pts.length} districts</title>`;
    g += X.ticks.map((t) => `<g class="axis"><line x1="${sx(t)}" x2="${sx(t)}" y1="${m.t}" y2="${H - m.b}" class="gridline"/><text x="${sx(t)}" y="${H - m.b + 18}" text-anchor="middle">${fmt(xv, t)}</text></g>`).join("");
    g += Y.ticks.map((t) => `<g class="axis"><line x1="${m.l}" x2="${W - m.r}" y1="${sy(t)}" y2="${sy(t)}" class="gridline"/><text x="${m.l - 8}" y="${sy(t) + 4}" text-anchor="end">${fmt(yv, t)}</text></g>`).join("");
    g += `<text class="axis-title" x="${(m.l + W - m.r) / 2}" y="${H - 12}" text-anchor="middle">${esc(V[xv].label)} (${esc(V[xv].year)})</text>`;
    g += `<text class="axis-title" transform="translate(16 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">${esc(V[yv].label)} (${esc(V[yv].year)})</text>`;
    if (typeof st[xv] === "number" && st[xv] >= X.lo && st[xv] <= X.hi)
      g += `<line class="ref-line" x1="${sx(st[xv])}" x2="${sx(st[xv])}" y1="${m.t}" y2="${H - m.b}"/><text class="ref-label" x="${sx(st[xv]) + 4}" y="${m.t + 12}">Oregon</text>`;
    if (typeof st[yv] === "number" && st[yv] >= Y.lo && st[yv] <= Y.hi)
      g += `<line class="ref-line" x1="${m.l}" x2="${W - m.r}" y1="${sy(st[yv])}" y2="${sy(st[yv])}"/><text class="ref-label" x="${W - m.r - 4}" y="${sy(st[yv]) - 5}" text-anchor="end">Oregon</text>`;
    g += pts.map((p) => `<circle class="pt${p.district_id === hlId ? " hl" : ""}" cx="${sx(p[xv])}" cy="${sy(p[yv])}" r="${p.district_id === hlId ? 7 : 5}"/>`).join("");
    const h = pts.find((p) => p.district_id === hlId);
    if (h) g += `<text class="hl-label" x="${sx(h[xv]) + 10}" y="${sy(h[yv]) - 10}">${esc(h.district_name)}</text>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = g;
    // correlation
    const n = pts.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
    const r = sxy / Math.sqrt(sxx * syy);
    $("#scatter-stats").textContent = `${n} districts with both values · Pearson r = ${Number.isFinite(r) ? r.toFixed(2) : "n/a"}` +
      (hlId && !h ? " · The highlighted district has no value for one of these indicators." : "");
    // hover: nearest point within 24px
    const tip = $("#tip");
    svg.onmousemove = (e) => {
      const b = svg.getBoundingClientRect(), k = W / b.width;
      const px = (e.clientX - b.left) * k, py = (e.clientY - b.top) * k;
      let best = null, bd = 24 * k;
      pts.forEach((p) => { const d = Math.hypot(sx(p[xv]) - px, sy(p[yv]) - py); if (d < bd) { bd = d; best = p; } });
      if (!best) { tip.hidden = true; return; }
      tip.innerHTML = `<b>${esc(best.district_name)}</b>${esc(best.county)} County · ${fmt("enroll_total", best.enroll_total)} students<br>` +
        `${esc(V[xv].label)}: ${fmt(xv, best[xv])}<br>${esc(V[yv].label)}: ${fmt(yv, best[yv])}`;
      tip.hidden = false;
      const cb = svg.parentElement.getBoundingClientRect();
      tip.style.left = Math.min(e.clientX - cb.left + 14, cb.width - 270) + "px";
      tip.style.top = (e.clientY - cb.top + 14) + "px";
      svg.style.cursor = "pointer";
      svg.onclick = () => { renderProfile(best.district_id); showTab("profile"); };
    };
    svg.onmouseleave = () => { tip.hidden = true; };
  }

  // ---------- dictionary ----------
  const DCOLS = [["name", "Variable"], ["label", "Label"], ["domain", "Group"], ["unit", "Unit"],
    ["description", "Definition"], ["source", "Source"], ["year", "Year"]];
  const dsort = { key: null, dir: 1 };
  function setupDictionary() {
    $("#dgroup").insertAdjacentHTML("beforeend", domains.map((d) => `<option>${esc(d)}</option>`).join(""));
    $("#dq").addEventListener("input", () => { renderDict(); renderDatasets(); });
    $("#dgroup").addEventListener("change", renderDict);
    $("#dl-dict").addEventListener("click", () => download(["name", "label", "domain", "unit", "description", "notes", "source", "year"], dictRows(), ",", "data_dictionary"));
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
    const head = "<thead><tr>" + DCOLS.map(([k, l]) =>
      `<th scope="col" tabindex="0" data-k="${k}" aria-sort="${dsort.key === k ? (dsort.dir === 1 ? "ascending" : "descending") : "none"}">${l}</th>`).join("") + "</tr></thead>";
    const t = $("#dict");
    t.innerHTML = head + "<tbody>" +
      list.map((d) => `<tr><td>${hi(d.name, q)}</td><td>${hi(d.label, q)}</td><td>${hi(d.domain, q)}</td><td>${esc(d.unit)}</td>` +
        `<td class="desc">${hi(d.description, q)}${d.notes ? `<br><span class="note">${hi(d.notes, q)}</span>` : ""}</td>` +
        `<td>${hi(d.source, q)}</td><td>${esc(d.year)}</td></tr>`).join("") + "</tbody>";
    t.querySelectorAll("th").forEach((th) => {
      const go = () => {
        const k = th.dataset.k;
        if (dsort.key === k) dsort.dir = -dsort.dir; else { dsort.key = k; dsort.dir = 1; }
        renderDict();
        t.querySelector(`th[data-k="${k}"]`).focus();
      };
      th.addEventListener("click", go);
      th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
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
    document.querySelectorAll(".cite-dashboard").forEach((e) => (e.textContent = `Oregon School District Data Dashboard (data updated ${meta.built}). ` +
      `Compiled from Oregon Department of Education report card files and the CDC/ATSDR Social Vulnerability Index. ${location.href.split("#")[0]}`));
    // compact source list for the Explore tab
    $("#source-list").innerHTML = "<table><thead><tr><th>Source</th><th>Data year</th><th>Used for</th></tr></thead><tbody>" +
      meta.datasets.filter((d) => d.id !== "ids").map((d) => {
        const doms = [...new Set(dict.filter((x) => x.dataset === d.id).map((x) => x.domain))].join(", ");
        return `<tr><td><a href="${esc(d.url)}">${esc(d.title)}</a></td><td>${esc(d.year)}</td><td>${esc(doms)}</td></tr>`;
      }).join("") + "</tbody></table><p class=\"note\">Full overviews, citations and definitions are on the <a href=\"#\" data-goto=\"dictionary\">Data dictionary</a> tab.</p>";
    $("#source-list").querySelectorAll("[data-goto]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); showTab(a.dataset.goto); }));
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
        `<p><a href="${esc(d.url)}">Source page</a></p>${links ? `<details><summary>Files used</summary><ul>${links}</ul></details>` : ""}</article>`;
    }).join("") || `<p class="note">No dataset overview matches “${esc(q)}”.</p>`;
  }
})();
