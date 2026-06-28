/* ============================================================
   Infrastructure: Zero Day — game engine (UI-agnostic core)
   Holds state + all rules.  Exposed as window.ENGINE
   ============================================================ */
(function () {
  "use strict";
  const C = window.CONTENT;
  const S = window.SCENARIO;

  const FIRST_NAMES = ["Արամ", "Նարե", "Դավիթ", "Անի", "Տիգրան", "Մարիամ", "Հայկ", "Լիլիթ", "Գոռ", "Սոնա", "Վահե", "Մանե"];
  const ROLES = ["NetOps", "SecOps", "SysAdmin", "SRE", "Helpdesk", "DevOps"];

  // ---- tuning constants ----
  const DAMAGE_PER_HOUR = 8;      // health lost/hr per severity point
  const REPAIR_DAMAGE_FACTOR = 0.5; // damage while a repair is in progress
  const HEAL_PER_HOUR = 20;       // health regained/hr once resolved
  const DEGRADE_AT = 70;          // health >= => online
  const OFFLINE_AT = 30;          // health < => offline
  const REP_REGEN = 1.1;          // rep/hr when nothing critical is offline
  const CLUE_BOOST = 3;
  const MONITOR_BONUS = 1.5;

  let _slotId = 0;

  function newGame(seedStr, difficulty) {
    const rng = window.RNG(seedStr);
    const world = S.generateWorld(rng, difficulty);
    const diff = world.diff;

    const services = C.SERVICES.map((s) => ({
      ...s,
      health: 100,
      status: "online",
    }));

    const state = {
      rng,
      world,
      diff,
      day: 1,
      hour: 1,
      hoursPerDay: diff.hoursPerDay,
      totalDays: diff.days,
      money: diff.startMoney,
      reputation: diff.startRep,
      services,
      incidents: [],
      team: [],
      upgrades: {},          // id -> true
      diagThisHour: 0,
      idCounter: 1,
      log: [],
      over: false,
      won: false,
    };

    log(state, "info", `🌆 Բարի գալուստ ${world.cityName}։ Դու նոր IT ղեկավարն ես։`, true);
    log(state, "info", `Աշխարհի սերմ՝ ${world.seed} · ${diff.label} ռեժիմ · ${state.totalDays} օր վերապրելու համար։`);
    return state;
  }

  // -------------------------------------------------- helpers
  function absHour(state) { return (state.day - 1) * state.hoursPerDay + state.hour; }
  function capacity(state) { return 2 + state.team.length; }
  function busyRepairs(state) { return state.incidents.filter(i => i.repair && !i.resolved).length; }
  function freeSlots(state) { return capacity(state) - busyRepairs(state) - state.diagThisHour; }

  function log(state, level, msg, toast) {
    const entry = { level, msg, day: state.day, hour: state.hour, toast: !!toast };
    state.log.unshift(entry);
    if (state.log.length > 200) state.log.pop();
    return entry;
  }

  function statusFromHealth(h) {
    if (h < OFFLINE_AT) return "offline";
    if (h < DEGRADE_AT) return "degraded";
    return "online";
  }
  function incomeFactor(status) { return status === "online" ? 1 : status === "degraded" ? 0.4 : 0; }

  function activeIncidentsOn(state, serviceId) {
    return state.incidents.filter(i => !i.resolved && i.serviceId === serviceId);
  }

  // -------------------------------------------------- diagnostics
  function runDiagnostic(state, incidentId, diagId) {
    const inc = state.incidents.find(i => i.id === incidentId);
    const diag = C.diagById(diagId);
    if (!inc || inc.resolved || !diag) return { ok: false };
    if (inc.diagnosticsRun.includes(diagId)) return { ok: false, reason: "already" };
    if (state.money < diag.cost) return { ok: false, reason: "money" };
    if (freeSlots(state) < 1) return { ok: false, reason: "capacity" };

    state.money -= diag.cost;
    state.diagThisHour += 1;
    inc.diagnosticsRun.push(diagId);

    const type = C.typeById(inc.typeId);
    const boost = CLUE_BOOST * (state.upgrades.monitoring ? MONITOR_BONUS : 1);
    let clueText;

    if (diag.detects.includes(inc.typeId)) {
      // positive hit — reveals the real symptom and boosts the true cause
      clueText = "✅ " + type.clues[diagId];
      inc.evidence[inc.typeId] = (inc.evidence[inc.typeId] || 0) + boost;
    } else {
      // negative — rules the inspected categories out
      const ruledOut = diag.detects.map(id => C.typeById(id).name);
      ruledOut.forEach(() => {});
      diag.detects.forEach(id => {
        inc.evidence[id] = (inc.evidence[id] || 0) - boost * 0.8;
      });
      clueText = "🚫 Նորմալ՝ " + ruledOut.join(", ") + " (բացառվում են)։";
    }
    inc.clues.push(clueText);
    log(state, "info", `${inc.id}: ${diag.name} → ${clueText}`);
    checkEnd(state);
    return { ok: true, clue: clueText };
  }

  // Returns sorted suspect list with normalized confidence 0..1
  function suspects(state, inc) {
    const positives = C.INCIDENT_TYPES.map(t => ({
      id: t.id, name: t.name, icon: t.icon,
      score: Math.max(0, inc.evidence[t.id] || 0),
    }));
    const total = positives.reduce((s, p) => s + p.score, 0);
    positives.forEach(p => { p.conf = total > 0 ? p.score / total : 0; });
    return positives.filter(p => p.score > 0).sort((a, b) => b.conf - a.conf);
  }

  // -------------------------------------------------- remediation
  function startRepair(state, incidentId, remId) {
    const inc = state.incidents.find(i => i.id === incidentId);
    const rem = C.remById(remId);
    if (!inc || inc.resolved || !rem || inc.repair) return { ok: false };
    if (state.money < rem.cost) return { ok: false, reason: "money" };
    if (freeSlots(state) < 1) return { ok: false, reason: "capacity" };

    state.money -= rem.cost;
    inc.repair = {
      remId,
      startAbs: absHour(state),
      completeAbs: absHour(state) + rem.hours,
    };
    log(state, "info", `${inc.id}: «${rem.name}» սկսված է (${rem.hours}ժ)։`);
    return { ok: true };
  }

  function resolveRepair(state, inc) {
    const rem = C.remById(inc.repair.remId);
    const correct = rem.fixes === inc.typeId;
    if (correct) {
      inc.resolved = true;
      inc.repair = null;
      const svc = C.serviceById(inc.serviceId);
      log(state, "good", `✅ ${inc.id} լուծված է՝ «${rem.name}»։ ${svc.icon} ${svc.name} վերականգնվում է։`, true);
      state.reputation = Math.min(100, state.reputation + 3);
    } else {
      // wrong fix: money already spent, take penalties, allow retry
      const trueType = C.typeById(inc.typeId);
      const penalty = Math.round(6 * inc.severity * state.diff.wrongPenalty);
      state.reputation = Math.max(0, state.reputation - penalty);
      inc.severity = Math.min(3, inc.severity + 1);
      inc.repair = null;
      log(state, "bad", `❌ ${inc.id}: «${rem.name}» չօգնեց՝ սա ${trueType.name} չէր։ −${penalty} վստահություն, ինցիդենտը սրվեց։`, true);
    }
  }

  // -------------------------------------------------- staff & shop
  function hire(state) {
    if (state.team.length >= C.STAFF.maxTeam) return { ok: false, reason: "max" };
    if (state.money < C.STAFF.hireCost) return { ok: false, reason: "money" };
    state.money -= C.STAFF.hireCost;
    const member = {
      id: "ENG-" + (++_slotId),
      name: state.rng.pick(FIRST_NAMES),
      role: state.rng.pick(ROLES),
    };
    state.team.push(member);
    log(state, "good", `🧑‍💻 Ընդունվեց ${member.name} (${member.role})։ Թիմը՝ ${state.team.length}։`, true);
    return { ok: true, member };
  }

  function buyUpgrade(state, upgradeId) {
    const up = C.UPGRADES.find(u => u.id === upgradeId);
    if (!up || state.upgrades[upgradeId]) return { ok: false };
    if (state.money < up.cost) return { ok: false, reason: "money" };
    state.money -= up.cost;
    state.upgrades[upgradeId] = true;
    log(state, "good", `🛠️ Արդիականացում՝ «${up.name}»։`, true);
    return { ok: true };
  }

  // upgrade-driven auto-prevention of a spawning incident type
  function isPrevented(state, typeId) {
    for (const up of C.UPGRADES) {
      if (!state.upgrades[up.id]) continue;
      const e = up.effect;
      if (!e || e.prob == null) continue;
      if (e.prevent === typeId || e.also === typeId) {
        if (state.rng.chance(e.prob)) return up;
      }
    }
    return null;
  }

  // -------------------------------------------------- the clock
  function advanceHour(state) {
    if (state.over) return { events: [] };
    const events = [];

    // 1) complete any repairs finishing this hour
    state.incidents.forEach(inc => {
      if (inc.repair && !inc.resolved && absHour(state) >= inc.repair.completeAbs) {
        resolveRepair(state, inc);
      }
    });

    // 2) damage from active incidents + healing for clean services
    state.services.forEach(svc => {
      const actives = activeIncidentsOn(state, svc.id);
      if (actives.length) {
        let dmg = 0;
        actives.forEach(inc => {
          const f = inc.repair ? REPAIR_DAMAGE_FACTOR : 1;
          dmg += DAMAGE_PER_HOUR * inc.severity * f;
        });
        svc.health = Math.max(0, svc.health - dmg);
      } else {
        svc.health = Math.min(100, svc.health + HEAL_PER_HOUR);
      }
      const prev = svc.status;
      svc.status = statusFromHealth(svc.health);
      if (prev !== "offline" && svc.status === "offline") {
        log(state, "bad", `⛔ ${svc.icon} ${svc.name} ամբողջությամբ ընկավ։`, true);
      } else if (prev === "offline" && svc.status !== "offline") {
        log(state, "good", `🟢 ${svc.icon} ${svc.name} կրկին առցանց է։`);
      }
    });

    // 3) age incidents
    state.incidents.forEach(inc => { if (!inc.resolved) inc.ageHours += 1; });

    // 4) economy: income & reputation
    let income = 0;
    state.services.forEach(svc => { income += svc.income * incomeFactor(svc.status); });
    income = Math.round(income);
    state.money += income;

    let repLoss = 0;
    state.services.forEach(svc => {
      if (svc.status === "offline") repLoss += svc.critical * 0.8;
      else if (svc.status === "degraded") repLoss += svc.critical * 0.3;
    });
    if (repLoss > 0) {
      state.reputation = Math.max(0, state.reputation - repLoss);
    } else {
      state.reputation = Math.min(100, state.reputation + REP_REGEN);
    }

    // 5) maybe spawn a new incident
    const rate = state.diff.incidentRate + state.day * 0.012;
    if (state.rng.chance(rate)) {
      const onlineIds = state.services.filter(s => s.status !== "offline").map(s => s.id);
      // peek the type to allow upgrade prevention
      const temp = S.spawnIncident(state.rng, state.world, state.day, onlineIds, state.idCounter);
      const blocker = isPrevented(state, temp.typeId);
      if (blocker) {
        log(state, "good", `🛡️ «${blocker.name}» ինքնաշխատ կանխեց ${C.typeById(temp.typeId).name}-ը։`, true);
      } else {
        state.idCounter += 1;
        state.incidents.push(temp);
        const svc = C.serviceById(temp.serviceId);
        log(state, "warn", `🚨 ${temp.id}: նոր ինցիդենտ ${svc.icon} ${svc.name}-ի վրա (severity ${temp.severity})։`, true);
        events.push({ type: "incident", inc: temp });
      }
    }

    // 6) advance clock; day rollover handles salaries
    state.diagThisHour = 0;
    state.hour += 1;
    if (state.hour > state.hoursPerDay) {
      state.hour = 1;
      state.day += 1;
      const salary = state.team.length * C.STAFF.salaryPerDay;
      if (salary > 0) {
        state.money -= salary;
        log(state, "warn", `💸 Օրվա վերջ՝ աշխատավարձեր −$${salary} (${state.team.length} մարդ)։`, true);
      }
      // drop resolved incidents from the board at day end
      state.incidents = state.incidents.filter(i => !i.resolved);
      log(state, "info", `📅 Օր ${state.day} սկսվեց ${state.world.cityName}-ում։`);
    }

    checkEnd(state);
    return { events, income };
  }

  // -------------------------------------------------- win / lose
  function checkEnd(state) {
    if (state.over) return;
    if (state.reputation <= 0) {
      endGame(state, false, "Քաղաքացիների վստահությունը հասավ զրոյի։ Քեզ ազատեցին պաշտոնից։");
    } else if (state.money < 0) {
      endGame(state, false, "Բյուջեն սպառվեց՝ սնանկություն։ Քաղաքը դադարեցրեց պայմանագիրը։");
    } else if (state.day > state.totalDays) {
      endGame(state, true, "Դու վերապրեցիր բոլոր օրերը և պահպանեցիր քաղաքը կենդանի։");
    }
  }

  function endGame(state, won, reason) {
    state.over = true;
    state.won = won;
    state.endReason = reason;
    state.score = Math.max(0, Math.round(state.money + state.reputation * 20 + (won ? 1000 : 0)));
    log(state, won ? "good" : "bad", (won ? "🏆 ՀԱՂԹԱՆԱԿ՝ " : "💀 ՊԱՐՏՈՒԹՅՈՒՆ՝ ") + reason, true);
  }

  window.ENGINE = {
    newGame, advanceHour, runDiagnostic, startRepair, hire, buyUpgrade,
    suspects, capacity, freeSlots, busyRepairs, absHour, activeIncidentsOn,
  };
})();
