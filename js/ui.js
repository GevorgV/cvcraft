/* ============================================================
   Infrastructure: Zero Day — UI layer
   Renders state and wires interactions.  Exposed as window.UI
   ============================================================ */
(function () {
  "use strict";
  const C = window.CONTENT;
  const E = window.ENGINE;

  let state = null;
  let openIncidentId = null;
  const shownToasts = new Set();

  const $ = (sel) => document.querySelector(sel);
  const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const STATUS_TEXT = { online: "Առցանց", degraded: "Թերի", offline: "Անջատված" };

  // ------------------------------------------------ bootstrap
  function start(newState) {
    state = newState;
    shownToasts.clear();
    openIncidentId = null;
    $("#modal-end").classList.remove("active");
    $("#modal-incident").classList.remove("active");
    $("#seed-label").textContent = `${state.world.cityName} · ${state.world.seed}`;
    showScreen("game");
    refresh();
  }

  function showScreen(name) {
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    $("#screen-" + name).classList.add("active");
  }

  // ------------------------------------------------ master refresh
  function refresh() {
    if (!state) return;
    renderStats();
    renderServices();
    renderIncidents();
    renderManage();
    renderLog();
    flushToasts();
    if (openIncidentId) renderIncidentModal();
    if (state.over) renderEnd();
    $("#btn-next-hour").disabled = state.over;
  }

  // ------------------------------------------------ stat bar
  function renderStats() {
    const repLow = state.reputation <= 30;
    const slots = E.capacity(state);
    const free = E.freeSlots(state);
    $("#stat-bar").innerHTML = `
      <div class="stat"><span class="k">Օր</span><span class="v">${state.day}/${state.totalDays}</span></div>
      <div class="stat"><span class="k">Ժամ</span><span class="v">${state.hour}/${state.hoursPerDay}</span></div>
      <div class="stat money"><span class="k">Բյուջե</span><span class="v">${money(state.money)}</span></div>
      <div class="stat rep ${repLow ? "low" : ""}"><span class="k">Վստահություն</span><span class="v">${Math.round(state.reputation)}%</span></div>
      <div class="stat"><span class="k">Թիմ</span><span class="v">${state.team.length}</span></div>
      <div class="stat"><span class="k">Ազատ սլոթ</span><span class="v">${free}/${slots}</span></div>
    `;
  }

  // ------------------------------------------------ services
  function renderServices() {
    $("#services-list").innerHTML = state.services.map(svc => `
      <div class="service status-${svc.status}">
        <div class="service-head">
          <span class="service-ico">${svc.icon}</span>
          <span class="service-name">${svc.name}</span>
          <span class="service-dot"></span>
        </div>
        <div class="health-bar"><div class="health-fill" style="width:${svc.health}%"></div></div>
        <div class="service-meta">
          <span>${STATUS_TEXT[svc.status]}</span>
          <span>${money(svc.income * (svc.status === "online" ? 1 : svc.status === "degraded" ? 0.4 : 0))}/ժ</span>
        </div>
      </div>
    `).join("");
  }

  // ------------------------------------------------ incidents
  function renderIncidents() {
    const active = state.incidents.filter(i => !i.resolved);
    $("#incident-count").textContent = active.length;
    if (!active.length) {
      $("#incidents-list").innerHTML = `
        <div class="empty-state">
          ✅ Բոլոր համակարգերը կայուն են։<br/>
          Սեղմի՛ր «Հաջորդ ժամ»՝ ժամանակն առաջ տանելու համար։<br/>
          <small>Օգտագործի՛ր հանգիստ պահերը՝ թիմ ընդունելու և արդիականացնելու համար։</small>
        </div>`;
      return;
    }
    $("#incidents-list").innerHTML = active.map(inc => {
      const svc = C.serviceById(inc.serviceId);
      const repairing = inc.repair ? `<span>🛠️ ${C.remById(inc.repair.remId).name}…</span>` : `<span>${inc.diagnosticsRun.length} դիագնոստիկա</span>`;
      return `
      <div class="incident sev-${inc.severity}" data-inc="${inc.id}">
        <div class="incident-head">
          <span class="incident-ico">${inc.icon}</span>
          <span class="incident-title">${inc.id} · ${svc.icon} ${svc.name}</span>
          <span class="sev-tag s${inc.severity}">SEV ${inc.severity}</span>
        </div>
        <p class="incident-symptom">${inc.symptom}</p>
        <div class="incident-foot">
          ${repairing}
          <span class="age">⏱ ${inc.ageHours}ժ ակտիվ</span>
        </div>
      </div>`;
    }).join("");
    document.querySelectorAll(".incident").forEach(el => {
      el.addEventListener("click", () => openIncident(el.dataset.inc));
    });
  }

  // ------------------------------------------------ manage tab
  function renderManage() {
    const team = state.team;
    const slots = E.capacity(state);
    const busy = E.busyRepairs(state) + state.diagThisHour;
    const capBar = Array.from({ length: slots }, (_, i) =>
      `<div class="cap-slot ${i < busy ? "busy" : "free"}"></div>`).join("");

    const teamHtml = `
      <div class="mng-section">
        <h4>👥 Թիմ (${team.length}/${C.STAFF.maxTeam})</h4>
        <p class="sub">Յուրաքանչյուր ինժեներ տալիս է +1 զուգահեռ սլոթ դիագնոստիկայի և վերանորոգման համար։</p>
        <div class="capacity-bar">${capBar}</div>
        ${team.map(m => `<div class="team-row"><span>🧑‍💻 ${m.name}</span><span class="muted">${m.role}</span></div>`).join("") || `<div class="sub">Դեռ թիմ չկա։</div>`}
        <button class="btn btn-sm btn-block" id="btn-hire" ${team.length >= C.STAFF.maxTeam || state.money < C.STAFF.hireCost ? "disabled" : ""} style="margin-top:10px">
          ➕ Ընդունել ինժեներ — ${money(C.STAFF.hireCost)} <small style="color:var(--muted)">(+${money(C.STAFF.salaryPerDay)}/օր)</small>
        </button>
      </div>`;

    const shopHtml = `
      <div class="mng-section">
        <h4>🛠️ Արդիականացում</h4>
        <p class="sub">Ներդրումները նվազեցնում են ապագա ինցիդենտները կամ ուժեղացնում դիագնոստիկան։</p>
        ${C.UPGRADES.map(up => {
          const owned = state.upgrades[up.id];
          return `
          <div class="shop-item">
            <span class="shop-ico">${up.icon}</span>
            <div class="shop-body">
              <div class="shop-name">${up.name}</div>
              <div class="shop-desc">${up.desc}</div>
            </div>
            ${owned
              ? `<span class="shop-owned">✓ Ակտիվ</span>`
              : `<button class="btn btn-sm" data-up="${up.id}" ${state.money < up.cost ? "disabled" : ""}>${money(up.cost)}</button>`}
          </div>`;
        }).join("")}
      </div>`;

    $("#tab-manage").innerHTML = teamHtml + shopHtml;
    $("#btn-hire") && $("#btn-hire").addEventListener("click", () => { act(E.hire(state)); });
    document.querySelectorAll("[data-up]").forEach(btn => {
      btn.addEventListener("click", () => act(E.buyUpgrade(state, btn.dataset.up)));
    });
  }

  // ------------------------------------------------ log
  function renderLog() {
    $("#event-log").innerHTML = state.log.map(e => `
      <div class="log-row ${e.level}">
        <span class="ts">Օր${e.day}·${e.hour}ժ</span>${e.msg}
      </div>`).join("");
  }

  // ------------------------------------------------ incident modal
  function openIncident(id) {
    openIncidentId = id;
    renderIncidentModal();
    $("#modal-incident").classList.add("active");
  }
  function closeIncident() {
    openIncidentId = null;
    $("#modal-incident").classList.remove("active");
  }

  function renderIncidentModal() {
    const inc = state.incidents.find(i => i.id === openIncidentId);
    if (!inc || inc.resolved) { closeIncident(); return; }
    const svc = state.services.find(s => s.id === inc.serviceId);
    const list = E.suspects(state, inc);

    const suspectsHtml = list.length
      ? list.map((s, i) => `
        <div class="suspect ${i === 0 ? "lead" : ""}">
          <div class="suspect-head"><span>${s.icon} ${s.name}</span><span class="pct">${Math.round(s.conf * 100)}%</span></div>
          <div class="conf-bar"><div class="conf-fill" style="width:${Math.round(s.conf * 100)}%"></div></div>
        </div>`).join("")
      : `<p class="sub" style="color:var(--muted)">Դեռ ապացույց չկա։ Գործարկի՛ր դիագնոստիկա ստորև։</p>`;

    const cluesHtml = inc.clues.length
      ? `<ul class="clue-list">${inc.clues.map(c => `<li>${c.replace(/^✅ |^🚫 /, "")}</li>`).join("")}</ul>`
      : `<p class="sub" style="color:var(--muted)">Հետքեր դեռ չկան։</p>`;

    const free = E.freeSlots(state);
    const diagHtml = C.DIAGNOSTICS.map(d => {
      const used = inc.diagnosticsRun.includes(d.id);
      const dis = used || state.money < d.cost || free < 1;
      return `<button class="btn action-btn" data-diag="${d.id}" ${dis ? "disabled" : ""}>
        <span class="an">${d.icon} ${d.name} ${used ? "✓" : ""}</span>
        <span class="ac">${money(d.cost)}</span>
        <span class="ad">${used ? "կատարված" : "1 սլոթ"}</span>
      </button>`;
    }).join("");

    const repairHtml = C.REMEDIATIONS.map(r => {
      const dis = inc.repair || state.money < r.cost || free < 1;
      return `<button class="btn action-btn" data-rem="${r.id}" ${dis ? "disabled" : ""}>
        <span class="an">${r.icon} ${r.name}</span>
        <span class="ac">${money(r.cost)} · ${r.hours}ժ</span>
        <span class="ad">${r.desc}</span>
      </button>`;
    }).join("");

    const repairBanner = inc.repair
      ? `<div class="warn-text">🛠️ Ընթացքի մեջ՝ «${C.remById(inc.repair.remId).name}»․ կավարտվի ${inc.repair.completeAbs - E.absHour(state)}ժ հետո։ Սխալ ընտրությունը կբացահայտվի ավարտին։</div>`
      : "";

    $("#incident-modal-body").innerHTML = `
      <div class="modal-head">
        <span class="ico">${inc.icon}</span>
        <h2>${inc.id} — ${svc.icon} ${svc.name}</h2>
        <span class="sev-tag s${inc.severity}">SEV ${inc.severity}</span>
      </div>
      <p class="modal-sub">${inc.symptom}<br/>
        <small style="color:var(--muted)">Ծառայության վիճակ՝ ${STATUS_TEXT[svc.status]} · առողջություն ${Math.round(svc.health)}% · ակտիվ ${inc.ageHours}ժ</small>
      </p>

      <div class="section-label">🕵️ Կասկածյալներ (արմատային պատճառ)</div>
      ${suspectsHtml}

      <div class="section-label">🔎 Հավաքված հետքեր</div>
      ${cluesHtml}

      <div class="section-label">🧪 Դիագնոստիկա — հավաքի՛ր ապացույց</div>
      <div class="action-grid">${diagHtml}</div>

      <div class="divider"></div>

      <div class="section-label">🔧 Վերականգնում — ընտրի՛ր լուծումը</div>
      ${repairBanner}
      <div class="action-grid">${repairHtml}</div>

      <div class="modal-actions">
        <button class="btn" id="btn-close-inc">Փակել</button>
      </div>
    `;

    $("#btn-close-inc").addEventListener("click", closeIncident);
    document.querySelectorAll("[data-diag]").forEach(b =>
      b.addEventListener("click", () => act(E.runDiagnostic(state, inc.id, b.dataset.diag), { keepModal: true })));
    document.querySelectorAll("[data-rem]").forEach(b =>
      b.addEventListener("click", () => act(E.startRepair(state, inc.id, b.dataset.rem), { keepModal: true })));
  }

  // ------------------------------------------------ action wrapper
  function act(result, opts) {
    opts = opts || {};
    if (result && result.ok === false) {
      const map = { money: "Բավարար բյուջե չկա։", capacity: "Ազատ սլոթ չկա այս ժամին։", max: "Թիմը լիքն է։", already: "Արդեն կատարված է։" };
      if (result.reason && map[result.reason]) toast("warn", map[result.reason]);
    }
    refresh();
  }

  // ------------------------------------------------ next hour
  function nextHour() {
    if (state.over) return;
    E.advanceHour(state);
    refresh();
  }

  // ------------------------------------------------ toasts
  function flushToasts() {
    // newest entries are at the front; show unseen toast-flagged ones
    const fresh = state.log.filter(e => e.toast && !shownToasts.has(e));
    fresh.reverse().forEach(e => { shownToasts.add(e); toast(e.level, e.msg); });
  }
  function toast(level, msg) {
    const el = document.createElement("div");
    el.className = "toast " + level;
    el.innerHTML = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), 4600);
  }

  // ------------------------------------------------ end screen
  function renderEnd() {
    const won = state.won;
    $("#end-modal-body").innerHTML = `
      <h2 class="end-title ${won ? "win" : "lose"}">${won ? "🏆 Հաղթանակ" : "💀 Պարտություն"}</h2>
      <p class="modal-sub">${state.endReason}</p>
      <div class="end-stats">
        <div class="end-stat"><div class="k">Միավոր</div><div class="v">${state.score.toLocaleString()}</div></div>
        <div class="end-stat"><div class="k">Վերապրած օրեր</div><div class="v">${Math.min(state.day, state.totalDays)}/${state.totalDays}</div></div>
        <div class="end-stat"><div class="k">Մնացած բյուջե</div><div class="v" style="color:var(--money)">${money(Math.max(0, state.money))}</div></div>
        <div class="end-stat"><div class="k">Վստահություն</div><div class="v" style="color:var(--good)">${Math.round(state.reputation)}%</div></div>
      </div>
      <p class="sub" style="color:var(--muted)">Աշխարհ՝ ${state.world.cityName} · սերմ ${state.world.seed}</p>
      <div class="modal-actions">
        <button class="btn btn-primary" id="btn-replay">▶ Նոր աշխարհ</button>
      </div>
    `;
    $("#btn-replay").addEventListener("click", () => { $("#modal-end").classList.remove("active"); showScreen("start"); });
    $("#modal-end").classList.add("active");
  }

  // ------------------------------------------------ static wiring
  function init() {
    $("#btn-next-hour").addEventListener("click", nextHour);
    document.querySelectorAll(".tab").forEach(tab => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
        tab.classList.add("active");
        $("#tab-" + tab.dataset.tab).classList.add("active");
      });
    });
    // close modal on overlay click
    $("#modal-incident").addEventListener("click", (e) => { if (e.target.id === "modal-incident") closeIncident(); });
  }

  window.UI = { init, start, showScreen, toast };
})();
