// Bienestar y vida de la oficina: Pomodoro con descansos que sí alertan, pausas activas a horas fijas,
// cierre del día, racha de bienestar (privada), premios del muñeco, cumpleaños y celebraciones.
// Todo corre en cada PC con reglas fijas; nada usa inteligencia artificial ni internet.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks, q, act } = L;
  const { useState, useEffect, useRef } = hooks;
  const PX = window.PIXCORE;

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bloqueado */ } },
  };
  const pad = (n) => String(n).padStart(2, "0");
  const toMin = (h) => { const [a, b] = String(h || "").split(":").map(Number); return (a || 0) * 60 + (b || 0); };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const weekday = () => { const d = new Date().getDay(); return d >= 1 && d <= 5; };
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ":" + pad(s % 60); };
  const live = () => !!L.state.me && L.state.mode === "live" && L.state.me.role !== "pantalla";

  /* ================= alertas propias ================= */
  // Los descansos son clave: suenan aunque el sonido esté silenciado y su globito no se cierra solo.
  // big: aviso grande en el centro de la pantalla (pausas activas y descansos), con dos botones.
  function alertUser({ id, title, body = "", soundKind = "descanso", actions = [], route = "", big = "" }) {
    if (!L.state.screenBusy) L.sound(soundKind);
    if (L.desk && L.desk.notify) L.desk.notify(title, body, route, true);
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ id, title, body, route, kind: "bienestar", sticky: true, actions });
    if (big) { L.set({ bigAlert: { id, kind: big, title, body, actions, at: Date.now() } }); fullScreen(); }
    else L.set({ wellAlert: { id, title, body, actions } });
  }
  // En el escritorio el aviso grande sale a pantalla completa, encima de cualquier programa.
  function fullScreen() {
    const a = L.state.bigAlert;
    if (!a || !L.desk || !L.desk.bigAlertShow) return;
    const me = L.state.me;
    const team = a.kind === "pausa" ? q.staff().filter((u) => q.presence(u) === "pausa" && q.online(u) && u.id !== me.id).map((u) => L.first(u.name)) : [];
    L.desk.bigAlertShow({ id: a.id, kind: a.kind, title: a.title, body: a.body, actions: a.actions, team, me: { id: me.id, name: me.name, muneco: me.muneco || null, premios: me.premios || [] } }).catch(() => {});
  }
  function clearAlert(id) {
    if (L.desk && L.desk.bigAlertHide && L.state.bigAlert && (!id || L.state.bigAlert.id === id)) L.desk.bigAlertHide(L.state.bigAlert.id);
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ clear: id });
    if (L.state.wellAlert && (!id || L.state.wellAlert.id === id)) L.set({ wellAlert: null });
    if (L.state.bigAlert && (!id || L.state.bigAlert.id === id)) L.set({ bigAlert: null });
  }
  function nag(id) {
    if (!L.state.screenBusy) L.sound("descanso");
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ nag: id });
    if (L.state.bigAlert && L.state.bigAlert.id === id) { L.set({ bigAlert: { ...L.state.bigAlert, at: Date.now() } }); fullScreen(); }
  }
  const showApp = () => { if (L.desk && L.desk.showApp) L.desk.showApp(); };

  /* ================= celebraciones ================= */
  function confetti(big) {
    const cv = document.createElement("canvas");
    cv.className = "confetti";
    cv.width = innerWidth; cv.height = innerHeight;
    document.body.appendChild(cv);
    const ctx = cv.getContext("2d");
    const cols = ["#0057ff", "#ea0029", "#e8c100", "#1f9d55", "#7c4dff", "#f08c00", "#5fb4ff"];
    const n = big ? 160 : 70;
    const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.5, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 10 - 3, c: cols[(Math.random() * cols.length) | 0], s: 4 + ((Math.random() * 4) | 0) }));
    const t0 = performance.now();
    const step = (t) => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const p of ps) { p.vy += 0.32; p.x += p.vx; p.y += p.vy; ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
      if (t - t0 < 2600) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }
  function celebrate(text, big = false) {
    L.toast(text);
    if (document.visibilityState === "visible") confetti(big);
    if (!L.state.muted && !L.state.screenBusy) L.sound("fiesta");
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ celebrate: text, big });
  }

  /* ================= bienestar (privado) ================= */
  const META = 8; // pausas activas + descansos por semana
  const todayIso = () => L.todayIso();
  const mine = () => (L.state.bienestar || []).filter((b) => b.user === (L.state.me && L.state.me.id));
  let wellQueue = Promise.resolve();
  function addWell(field) {
    wellQueue = wellQueue.then(async () => {
      if (!live()) return;
      const f = todayIso();
      const rec = mine().find((b) => b.fecha === f);
      const data = rec ? { [field]: (Number(rec[field]) || 0) + 1 } : { user: L.state.me.id, fecha: f, pausas: 0, descansos: 0, bloques: 0, agua: 0, [field]: 1 };
      await act.save("bienestar", rec ? rec.id : null, data);
      // Para el ranking de la oficina: solo los totales de la semana (lo demás sigue privado).
      if (field === "pausas" || field === "descansos") {
        const [a, b] = weekRange(0);
        const wk = mine().filter((x) => x.fecha >= a && x.fecha <= b);
        const old = L.state.me.puntos || {};
        const anterior = old.semana && old.semana !== a ? { semana: old.semana, pausas: Number(old.pausas) || 0, descansos: Number(old.descansos) || 0 } : old.anterior || null;
        await act.movePresence({ puntos: { anterior, semana: a, pausas: wk.reduce((s2, x) => s2 + (Number(x.pausas) || 0), 0), descansos: wk.reduce((s2, x) => s2 + (Number(x.descansos) || 0), 0) } });
      }
    }).catch(() => {});
    return wellQueue;
  }
  const weekRange = (offset = 0) => { const m = L.addDays(L.monday(L.today()), 7 * offset); return [L.iso(m), L.iso(L.addDays(m, 6))]; };
  const sumWeek = (offset = 0) => { const [a, b] = weekRange(offset); return mine().filter((x) => x.fecha >= a && x.fecha <= b).reduce((s, x) => s + (Number(x.pausas) || 0) + (Number(x.descansos) || 0), 0); };
  function streak() {
    let n = 0;
    const cur = sumWeek(0) >= META;
    for (let w = cur ? 0 : -1; w > -60; w--) { if (sumWeek(w) >= META) n++; else break; }
    return n;
  }
  function weeksOk() {
    const by = {};
    for (const x of mine()) { const k = L.iso(L.monday(L.parse(x.fecha))); by[k] = (by[k] || 0) + (Number(x.pausas) || 0) + (Number(x.descansos) || 0); }
    return Object.values(by).filter((v) => v >= META).length;
  }

  /* ================= premios del muñeco ================= */
  const onTime = (uid) => L.state.tareas.filter((t) => (t.assignees || []).includes(uid) && t.status === "terminado" && t.due && t.doneAt && t.doneAt <= t.due).length;
  const totalPausas = () => mine().reduce((s, x) => s + (Number(x.pausas) || 0), 0);
  // Semanales: se ganan con lo de la semana en curso y se reinician cada lunes.
  // Para siempre: una vez ganados, no se pierden.
  const semanaActual = () => weekRange(0);
  const enSemana = (iso) => { const [a, b] = semanaActual(); return !!iso && String(iso).slice(0, 10) >= a && String(iso).slice(0, 10) <= b; };
  const onTimeSemana = (uid) => L.state.tareas.filter((t) => (t.assignees || []).includes(uid) && t.status === "terminado" && t.due && t.doneAt && t.doneAt <= t.due && enSemana(t.doneAt)).length;
  const graciasSemana = (uid) => (L.state.reconocimientos || []).filter((r) => r.para === uid && enSemana(r.created)).length;
  const aguaSemana = () => { const meta = aguaCfg().meta || 8; return mine().filter((x) => enSemana(x.fecha) && (Number(x.agua) || 0) >= meta).length; };
  const PREMIOS = [
    { id: "trofeo", label: "Trofeo de la semana", how: `Cumplir la meta de bienestar: ${META} pausas o descansos esta semana`, goal: META, val: () => sumWeek(0), weekly: true },
    { id: "rayo", label: "Rayo de puntualidad", how: "3 entregas a tiempo esta semana", goal: 3, val: () => onTimeSemana(L.state.me.id), weekly: true },
    { id: "estrella", label: "Estrella del equipo", how: "Recibir 2 agradecimientos esta semana", goal: 2, val: () => graciasSemana(L.state.me.id), weekly: true },
    { id: "gota", label: "Gota de agua", how: "Cumplir la meta de agua 3 días esta semana", goal: 3, val: aguaSemana, weekly: true },
    { id: "planta", label: "Planta en tu puesto", how: "5 entregas a tiempo", goal: 5, val: () => onTime(L.state.me.id) },
    { id: "taza", label: "Taza propia", how: "10 pausas activas", goal: 10, val: totalPausas },
    { id: "cuadro", label: "Cuadro en tu puesto", how: "20 entregas a tiempo", goal: 20, val: () => onTime(L.state.me.id) },
    { id: "gafas", label: "Gafas para tu muñeco", how: "25 pausas activas", goal: 25, val: totalPausas },
    { id: "lampara", label: "Lámpara de escritorio", how: "3 semanas cumpliendo la meta de bienestar", goal: 3, val: weeksOk },
    { id: "medalla", label: "Medalla de compañerismo", how: "Recibir 5 agradecimientos del equipo", goal: 5, val: () => (L.state.reconocimientos || []).filter((r) => r.para === L.state.me.id).length },
    { id: "bufanda", label: "Bufanda para tu muñeco", how: "10 semanas cumpliendo la meta de bienestar", goal: 10, val: weeksOk },
    { id: "gorra", label: "Gorra para tu muñeco", how: "40 entregas a tiempo", goal: 40, val: () => onTime(L.state.me.id) },
  ];
  let premiosSig = "", premiosBusy = false;
  async function syncPremios() {
    if (!live() || premiosBusy) return;
    const me = L.state.me;
    const had = Array.isArray(me.premios) ? me.premios : [];
    const next = PREMIOS.filter((p) => (p.weekly ? p.val() >= p.goal : had.includes(p.id) || p.val() >= p.goal)).map((p) => p.id);
    const sig = next.join(",");
    if (sig === had.join(",") || sig === premiosSig) return;
    premiosSig = sig;
    premiosBusy = true;
    const nuevos = next.filter((id) => !had.includes(id));
    const ok = await act.movePresence({ premios: next });
    premiosBusy = false;
    if (ok && nuevos.length) {
      const p = PREMIOS.find((x) => x.id === nuevos[0]);
      celebrate(p.weekly ? `¡Premio de la semana: ${p.label}! Se reinicia el lunes.` : `¡Ganaste: ${p.label}! Es tuyo para siempre y ya se ve en la oficina.`, true);
    }
  }

  /* ================= Pomodoro ================= */
  const PRESETS = [{ id: "25", label: "25 / 5", trabajo: 25, descanso: 5, largo: 15 }, { id: "50", label: "50 / 10", trabajo: 50, descanso: 10, largo: 20 }, { id: "90", label: "90 / 20", trabajo: 90, descanso: 20, largo: 30 }];
  const POMO_KEY = "lap-cerebro-pomodoro", POMO_CFG = "lap-cerebro-pomodoro-cfg";
  const cfg = () => PRESETS.find((p) => p.id === ls.get(POMO_CFG, "50")) || PRESETS[1];
  let pomo = ls.get(POMO_KEY, null);
  // Al abrir la app, un Pomodoro de hace horas ya no sigue.
  if (pomo && pomo.endsAt && Date.now() - pomo.endsAt > 2 * 3600e3) pomo = null;
  const savePomo = () => { ls.set(POMO_KEY, pomo); L.set({ pomo }); L.syncBubble(); };
  const BREAK_ID = "pomo-descanso", BACK_ID = "pomo-vuelta";

  function pomoStart() {
    const c = cfg();
    const pres = q.presence(L.state.me);
    pomo = { phase: "trabajo", endsAt: Date.now() + c.trabajo * 60e3, ciclo: 1, prev: pres === "no_molestar" ? "disponible" : pres === "fuera" ? "disponible" : pres, snoozed: false };
    act.setPresence("no_molestar");
    clearAlert(BACK_ID);
    savePomo();
    L.toast(`Pomodoro: ${c.trabajo} min de trabajo en No molestar. Te aviso al descanso.`);
  }
  function pomoStop() {
    if (!pomo) return;
    const prev = pomo.prev || "disponible";
    const pres = q.presence(L.state.me);
    pomo = null;
    savePomo();
    clearAlert(BREAK_ID); clearAlert(BACK_ID);
    if (pres === "no_molestar" || pres === "pausa") act.setPresence(prev);
    L.toast("Pomodoro terminado");
  }
  function pomoBreak() {
    if (!pomo) return;
    const c = cfg();
    const mins = pomo.ciclo % 4 === 0 ? c.largo : c.descanso;
    pomo = { ...pomo, phase: "descanso", endsAt: Date.now() + mins * 60e3, nags: 0 };
    clearAlert(BREAK_ID);
    act.setPresence("pausa");
    savePomo();
    L.toast(`Descanso de ${mins} minutos. Levántate, estira y mira lejos de la pantalla.`);
  }
  function pomoNext() {
    if (!pomo) return pomoStart();
    const c = cfg();
    pomo = { ...pomo, phase: "trabajo", endsAt: Date.now() + c.trabajo * 60e3, ciclo: pomo.ciclo + 1, snoozed: false };
    clearAlert(BACK_ID);
    act.setPresence("no_molestar");
    savePomo();
  }
  function pomoTick() {
    if (!pomo || !live()) return;
    const t = Date.now();
    if (pomo.phase === "trabajo" && t >= pomo.endsAt && ls.get(EN_CURSO, null)) { pomo = { ...pomo, endsAt: t + 60e3 }; savePomo(); return; } // espera a que termine la pausa activa
    if (pomo.phase === "trabajo" && t >= pomo.endsAt) {
      addWell("bloques");
      pomo = { ...pomo, phase: "espera", endsAt: 0, dueAt: t, nagAt: t + 120e3, nags: 0 };
      savePomo();
      const c = cfg();
      const mins = pomo.ciclo % 4 === 0 ? c.largo : c.descanso;
      alertUser({ id: BREAK_ID, big: "descanso", title: "Hora de descansar", body: `Llevas ${c.trabajo} minutos concentrado. Tómate ${mins} minutos lejos de la pantalla: es parte del trabajo.`,
        actions: [{ a: "pomo-descanso", label: "Tomar el descanso" }, { a: "pomo-mas:5", label: "+5 min" }, { a: "pomo-mas:10", label: "+10 min" }, { a: "pomo-omitir", label: "Omitir descanso" }] });
    } else if (pomo.phase === "espera" && t >= pomo.nagAt && pomo.nags < 5) {
      // Si no lo atiende, insiste cada 2 minutos (hasta 5 veces).
      pomo = { ...pomo, nagAt: t + 120e3, nags: pomo.nags + 1 };
      savePomo();
      nag(BREAK_ID);
    } else if (pomo.phase === "descanso" && t >= pomo.endsAt) {
      addWell("descansos");
      pomo = { ...pomo, phase: "listo", endsAt: 0 };
      act.setPresence(pomo.prev || "disponible");
      savePomo();
      alertUser({ id: BACK_ID, title: "Terminó el descanso", body: `Bloque ${pomo.ciclo} listo. ¿Sigues con otro?`, soundKind: "vuelta",
        actions: [{ a: "pomo-seguir", label: "Otro bloque" }, { a: "pomo-terminar", label: "Terminar" }] });
    }
  }
  // Para la burbuja: qué mostrar debajo del muñeco.
  L.bubbleTimer = () => {
    if (!pomo) return null;
    if (pomo.phase === "trabajo") return { label: "Trabajo", endsAt: pomo.endsAt, color: "#e5484d" };
    if (pomo.phase === "descanso") return { label: "Descanso", endsAt: pomo.endsAt, color: "#0e9aa7" };
    if (pomo.phase === "espera") return { label: "¡A descansar!", endsAt: 0, color: "#0e9aa7", blink: true };
    return null;
  };

  /* ================= pausas activas ================= */
  const PAUSA_MINE = "lap-cerebro-pausas-mias";
  const studioPausas = () => { const a = (L.state.ajustes || []).find((x) => x.clave === "pausas"); return (a && a.valor) || { horas: [], min: 5 }; };
  const myPausas = () => ls.get(PAUSA_MINE, { horas: [] });
  const allHours = () => [...new Set([...(studioPausas().horas || []), ...(myPausas().horas || [])])].sort();
  const pausaMin = () => Number(studioPausas().min) || 5;
  const pkey = (h) => "lap-cerebro-pausa-" + todayIso() + "-" + h;
  // ¿Está en una reunión ahora? Por su estado («En reunión») o porque tiene una agendada en este momento.
  function enReunionAhora() {
    const me = L.state.me;
    if (q.presence(me) === "reunion") return true;
    const t = todayIso(), m = nowMin();
    return (L.state.eventos || []).some((e) => e.date === t && e.kind !== "entrega" && e.time && (e.attendees || []).includes(me.id) && !e.allDay
      && m >= toMin(e.time) - 2 && m < toMin(e.time) + (Number(e.duration) || 60));
  }
  L.enReunionAhora = enReunionAhora;
  function pausasTick() {
    if (!live() || !weekday() || q.absent(L.state.me.id)) return;
    const pres = q.presence(L.state.me);
    const reunion = enReunionAhora();
    const m = nowMin();
    for (const h of allHours()) {
      const st = ls.get(pkey(h), null);
      const due = st && st.snoozeTo ? st.snoozeTo : toMin(h);
      if (m < due || m > toMin(h) + 180) continue;
      if (st && (st.done || st.skip || (st.shown && !st.snoozeTo))) {
        if (!reunion && st.shown && !st.done && !st.skip && st.nags < 3 && Date.now() - st.shownAt > (st.nags + 1) * 180e3) { ls.set(pkey(h), { ...st, nags: st.nags + 1 }); nag("pausa-" + h); }
        continue;
      }
      if (reunion) continue; // se corre a cuando termine la reunión (también si está agendada en el calendario)
      if (pres === "fuera" || (pomo && pomo.phase === "descanso") || q.presence(L.state.me) === "pausa") { ls.set(pkey(h), { skip: true }); continue; }
      ls.set(pkey(h), { shown: true, shownAt: Date.now(), nags: 0, snoozed: !!(st && st.snoozeTo) });
      alertUser({ id: "pausa-" + h, big: "pausa", title: "Es hora de la pausa activa", body: `${pausaMin()} minutos para todo el equipo: cuello, hombros, espalda y vista.`,
        actions: [{ a: "pausa-empezar:" + h, label: "Asistir" }, { a: "pausa-omitir:" + h, label: "Omitir pausa activa" }] });
      break;
    }
  }
  let pausaPrev = null, pausaHour = "";
  // Pausa activa en curso: se guarda en el computador para que, si la app se recarga a mitad de la pausa,
  // al terminar se sepa a qué estado volver.
  const EN_CURSO = "lap-cerebro-pausa-en-curso";
  const descansoPomo = () => !!(pomo && pomo.phase === "descanso" && pomo.endsAt > Date.now());
  function pausaStart(h) {
    pausaHour = h || "";
    const bloqueada = !!(L.desk && L.desk.bigAlertPausa);
    if (h) {
      const st = ls.get(pkey(h), {}); ls.set(pkey(h), { ...st, started: true });
      if (bloqueada) { // las pantallas siguen bloqueadas: solo se quita el aviso de la burbuja
        if (L.desk.bubbleNotify) L.desk.bubbleNotify({ clear: "pausa-" + h });
        if (L.state.bigAlert && L.state.bigAlert.id === "pausa-" + h) L.set({ bigAlert: null });
      } else clearAlert("pausa-" + h);
    }
    const pres = q.presence(L.state.me);
    const antes = ls.get(EN_CURSO, null);
    pausaPrev = pres === "pausa" ? pausaPrev || (antes && antes.prev) || "disponible" : pres;
    ls.set(EN_CURSO, { prev: pausaPrev, hora: pausaHour, desde: Date.now() });
    if (pres !== "pausa") act.setPresence("pausa");
    if (bloqueada) {
      // La rutina sale en todas las pantallas, bloqueadas hasta que termine y la persona toque "Terminar".
      const me = L.state.me;
      const EJ = rutina();
      L.desk.bigAlertPausa({ id: "pausa-rutina-" + (h || Date.now()), kind: "pausa", hora: h || "", total: pausaMin() * 60e3, startedAt: Date.now(),
        ejercicios: EJ.map((e) => ({ t: e.t, d: e.d, poses: e.poses })),
        me: { id: me.id, name: me.name, muneco: me.muneco || null, premios: premiosDe(me) } }).catch(() => { showApp(); L.go("#pausa"); });
      return;
    }
    showApp();
    L.go("#pausa");
  }
  // Seguro: si quedó una pausa activa "en curso" pero ya no hay pantalla de pausa (la app se cerró o se reinició
  // a mitad de la pausa), el estado vuelve al de antes en vez de quedarse en "En pausa".
  async function pausaHuerfana() {
    const marca = ls.get(EN_CURSO, null);
    if (!marca || !live()) return;
    let visible = false;
    try { visible = L.desk && L.desk.bigAlertVisible ? await L.desk.bigAlertVisible() : L.state.route && L.state.route.name === "pausa"; } catch (e) { return; }
    if (visible) return;
    if (Date.now() - (marca.desde || 0) < 60e3) return; // recién empezada: la ventana aún puede estar abriendo
    pausaEnd(false, true);
  }
  function pausaEnd(done, quieto) {
    const marca = ls.get(EN_CURSO, null) || {};
    const hora = pausaHour || marca.hora || "";
    if (hora) { const st = ls.get(pkey(hora), {}); ls.set(pkey(hora), { ...st, done: !!done, skip: !done }); }
    const volver = pausaPrev || marca.prev || "disponible";
    pausaHour = ""; pausaPrev = null;
    ls.set(EN_CURSO, null);
    if (done) { addWell("pausas"); celebrate("¡Pausa activa hecha!"); }
    // Vuelve al estado de antes (salvo que esté en medio del descanso de un Pomodoro). Si el cambio no quedó
    // en el servidor, se intenta otra vez.
    const restaurar = () => { if (q.presence(L.state.me) === "pausa" && !descansoPomo()) act.setPresence(volver === "pausa" ? "disponible" : volver); };
    restaurar();
    setTimeout(restaurar, 4000);
    setTimeout(restaurar, 15000);
    if (!quieto) L.go("#inicio");
  }

  /* ================= cierre del día ================= */
  const CIERRE_CFG = "lap-cerebro-cierre";
  const cierreCfg = () => ls.get(CIERRE_CFG, { on: true, hora: "18:00" });
  const ckey = () => "lap-cerebro-cierre-" + todayIso();
  const cierreHoy = () => (L.state.cierres || []).find((c) => c.user === L.state.me.id && c.fecha === todayIso());
  function cierreTick() {
    const c = cierreCfg();
    if (!live() || !c.on || !weekday() || q.absent(L.state.me.id) || cierreHoy()) return;
    const st = ls.get(ckey(), null);
    const due = st && st.snoozeTo ? st.snoozeTo : toMin(c.hora);
    if (nowMin() < due || (st && st.shown && !st.snoozeTo) || (st && st.done)) return;
    ls.set(ckey(), { shown: true });
    alertUser({ id: "cierre", title: "Cierre del día", body: "Dos minutos: cuánto avanzaste y qué sigue mañana. Llena solo tu avance del comité.", soundKind: "normal", route: "#cierre",
      actions: [{ a: "cierre-abrir", label: "Hacer el cierre" }, ...(st && st.snoozeTo ? [] : [{ a: "cierre-30", label: "En 30 min" }])] });
  }

  /* ================= acciones desde la burbuja o los avisos ================= */
  function runAction(a) {
    const str = String(a || ""), cut = str.indexOf(":");
    const name = cut < 0 ? str : str.slice(0, cut), arg = cut < 0 ? "" : str.slice(cut + 1);
    if (name === "pomo-start") pomoStart();
    else if (name === "pomo-stop" || name === "pomo-terminar") pomoStop();
    else if (name === "pomo-descanso") pomoBreak();
    else if (name === "pomo-seguir") pomoNext();
    else if (name === "pomo-5" && pomo) { pomo = { ...pomo, phase: "trabajo", endsAt: Date.now() + 5 * 60e3, snoozed: true }; clearAlert(BREAK_ID); savePomo(); L.toast("Cinco minutos más. Después, a descansar."); }
    else if (name === "pausa-ahora") pausaStart("");
    else if (name === "pausa-empezar") pausaStart(arg);
    else if (name === "pausa-fin") pausaEnd(true); // tocó "Terminar" con la pausa completa
    else if (name === "pausa-salir") pausaEnd(false); // salió sin terminar: no suma
    else if (name === "pomo-mas" && pomo) {
      const m = Number(arg) === 10 ? 10 : 5;
      pomo = { ...pomo, phase: "trabajo", endsAt: Date.now() + m * 60e3, snoozed: true };
      clearAlert(BREAK_ID); savePomo();
      L.toast(`${m} minutos más. Después, a descansar.`);
    }
    else if (name === "pomo-omitir") { clearAlert(BREAK_ID); pomoNext(); L.toast("Descanso omitido: no cuenta para tu racha ni el ranking."); }
    else if (name === "pausa-omitir") { const st = ls.get(pkey(arg), {}); ls.set(pkey(arg), { ...st, skip: true }); clearAlert("pausa-" + arg); L.toast("Pausa activa omitida"); }
    else if (name === "pausa-10") { ls.set(pkey(arg), { snoozeTo: nowMin() + 10 }); clearAlert("pausa-" + arg); L.toast("Te aviso en 10 minutos"); }
    else if (name === "agua-tome") aguaTome();
    else if (name === "cierre-abrir") { clearAlert("cierre"); showApp(); L.go("#cierre"); }
    else if (name === "cierre-30") { ls.set(ckey(), { snoozeTo: nowMin() + 30 }); clearAlert("cierre"); L.toast("Te recuerdo el cierre en 30 minutos"); }
  }
  L.onBubbleCustom = (a) => runAction(a.act);

  /* ================= enganches con el resto de la app ================= */
  L.onTaskDone = (t) => { if (t.due && t.doneAt && t.doneAt <= t.due) celebrate("¡Entregado a tiempo! " + t.title); };
  L.onNotif = (n) => {
    if (n.kind === "plan_aprobado") celebrate("¡" + n.title + "!", true);
    else if (n.kind === "gracias") celebrate(n.title + ": «" + n.body + "»");
  };

  /* ================= agua ================= */
  const AGUA_CFG = "lap-cerebro-agua", AGUA_LAST = "lap-cerebro-agua-ultimo";
  const aguaCfg = () => ls.get(AGUA_CFG, { on: false, cada: 90, meta: 8 });
  const aguaHoy = () => { const r = mine().find((b) => b.fecha === todayIso()); return (r && Number(r.agua)) || 0; };
  L.bubbleAgua = () => { const c = aguaCfg(); return c.on ? { n: aguaHoy(), meta: c.meta } : null; };
  function aguaTick() {
    const c = aguaCfg();
    if (!c.on || !live() || !weekday()) return;
    const m = nowMin();
    if (m < 8 * 60 || m > 18 * 60 + 30) return;
    const pres = q.presence(L.state.me);
    if (pres === "reunion" || pres === "fuera" || L.state.screenBusy) return;
    const n = aguaHoy();
    if (n >= c.meta) return;
    const last = ls.get(AGUA_LAST, 0);
    if (!last || new Date(last).toDateString() !== new Date().toDateString()) { ls.set(AGUA_LAST, Date.now()); return; }
    if (Date.now() - last < c.cada * 60e3) return;
    ls.set(AGUA_LAST, Date.now());
    // Suave: sin aviso de Windows y respeta el silencio.
    if (!L.state.muted && pres !== "no_molestar") L.sound("normal");
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ id: "agua-" + Date.now(), kind: "bienestar", title: "¿Un vaso de agua?", body: `Llevas ${n} de ${c.meta} hoy.`, actions: [{ a: "agua-tome", label: "Tomé un vaso" }] });
    else L.toast(`¿Un vaso de agua? Llevas ${n} de ${c.meta} hoy.`);
  }
  async function aguaTome() {
    ls.set(AGUA_LAST, Date.now());
    await addWell("agua");
    const n = aguaHoy(), c = aguaCfg();
    if (n >= c.meta) celebrate(`¡Meta de agua cumplida: ${n} vasos!`); else L.toast(`Vaso ${n} de ${c.meta}`);
    L.syncBubble();
  }
  // Próximos cumpleaños del equipo: faltan 1 a 10 días (sin contar el propio).
  function proximosCumples() {
    const hoy = L.today(), out = [];
    for (const u of q.staff()) {
      if (!u.cumple || !/^\d{2}-\d{2}$/.test(u.cumple) || (L.state.me && u.id === L.state.me.id)) continue;
      const [m, d] = u.cumple.split("-").map(Number);
      let f = new Date(hoy.getFullYear(), m - 1, d);
      if (f < hoy) f = new Date(hoy.getFullYear() + 1, m - 1, d);
      const n = L.diff(hoy, f);
      if (n >= 1 && n <= 10) out.push({ u, n, fecha: L.iso(f) });
    }
    return out.sort((a, b) => a.n - b.n);
  }
  // Anuncio para todos al abrir la app, desde 10 días antes: ventana grande en el centro con el muñeco de
  // quien cumple. No bloquea: se cierra con "Entendido", Esc o clic afuera, y vuelve a salir al otro día.
  function MunecoDe({ u, k = 8, globos = true }) {
    const ref = useRef(null);
    useEffect(() => {
      const cv = ref.current; if (!cv || !L.PIX) return;
      const ctx = cv.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      // globos detrás del muñeco
      const g = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x * k, y * k, 3 * k, 4 * k); ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillRect((x + 0.5) * k, (y + 0.5) * k, k, k); ctx.fillStyle = "#8a8f98"; ctx.fillRect((x + 1.4) * k, (y + 4) * k, Math.max(1, k / 4), 4 * k); };
      if (globos) { g(0, 1, "#ea0029"); g(12.5, 0, "#0057ff"); g(13.5, 5, "#e8c100"); }
      L.PIX.drawFigure(ctx, 2 * k, 4 * k, L.PIX.withExtra(L.PIX.config(u), "", u.premios || []), "front", 0, false, false, k, Math.max(1, Math.round(k * 0.35)));
    });
    return html`<canvas ref=${ref} width=${16 * k} height=${26 * k} class="cumple-doll" aria-hidden="true"></canvas>`;
  }
  function CumpleBanner() {
    L.useStore();
    const [, force] = useState(0);
    const key = (c) => "lap-cerebro-cumple-aviso-" + todayIso() + "-" + c.u.id;
    const lista = L.state.me && L.state.me.role !== "pantalla" ? proximosCumples().filter((c) => !ls.get(key(c), false)) : [];
    const ok = () => { for (const c of lista) ls.set(key(c), true); force((n) => n + 1); };
    useEffect(() => {
      if (!lista.length) return;
      const onKey = (e) => { if (e.key === "Escape") ok(); };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    });
    if (!lista.length) return null;
    const c = lista[0];
    return html`<div class="cumple-wrap" onClick=${(e) => { if (e.target === e.currentTarget) ok(); }}>
      <div class="cumple-modal glass" role="dialog" aria-labelledby="cumple-t">
        <${MunecoDe} u=${c.u} />
        <div class="cumple-body">
          <span class="eyebrow">🎂 Cumpleaños del equipo</span>
          <h1 id="cumple-t">No olvides el cumpleaños de ${c.u.name}</h1>
          <p class="cumple-cuando">${c.n === 1 ? "¡Es mañana!" : `Es en ${c.n} días`} · ${L.fmtDay(c.fecha)}</p>
          ${lista.length > 1 && html`<p class="cumple-mas">También: ${lista.slice(1).map((x) => `${x.u.name} (${x.n === 1 ? "mañana" : "en " + x.n + " días"})`).join(", ")}.</p>`}
          <div class="inline"><button type="button" class="btn primary" onClick=${ok} autofocus>Entendido</button></div>
        </div>
      </div>
    </div>`;
  }

  // Cumpleaños: la persona lo celebra al abrir la app ese día.
  function birthdayCheck() {
    if (!live()) return;
    const md = todayIso().slice(5);
    if (L.state.me.cumple !== md) return;
    const k = "lap-cerebro-cumple-" + todayIso();
    if (ls.get(k, false)) return;
    ls.set(k, true);
    setTimeout(() => celebrate(`¡Feliz cumpleaños, ${L.first(L.state.me.name)}! Todo el estudio lo sabe: tienes globos en tu puesto.`, true), 1500);
  }

  let ticks = 0;
  setInterval(() => {
    ticks++;
    try {
      pomoTick();
      if (ticks % 20 === 0) { pausasTick(); cierreTick(); aguaTick(); pausaHuerfana(); }
      if (ticks % 15 === 3) { syncPremios(); birthdayCheck(); }
      if (ticks % 60 === 7) premioTick();
    } catch (e) { /* sigue */ }
  }, 1000);
  L.set({ pomo });

  /* ================= componentes ================= */
  // Botón del Pomodoro en la barra superior.
  function PomodoroChip() {
    const s = L.useStore();
    const [open, setOpen] = useState(false);
    const [, force] = useState(0);
    const box = useRef(null);
    useEffect(() => { const id = setInterval(() => force((n) => n + 1), 1000); return () => clearInterval(id); }, []);
    useEffect(() => {
      const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
      document.addEventListener("mousedown", away);
      return () => document.removeEventListener("mousedown", away);
    }, []);
    const p = s.pomo;
    const label = !p ? "Pomodoro" : p.phase === "trabajo" ? "Trabajo " + mmss(p.endsAt - Date.now()) : p.phase === "descanso" ? "Descanso " + mmss(p.endsAt - Date.now()) : p.phase === "espera" ? "¡A descansar!" : "Bloque listo";
    const c = cfg();
    const pick = (fn) => { setOpen(false); fn(); };
    return html`<div class="pres pomo" ref=${box}>
      <button type="button" class=${L.cx("btn pres-btn", p && "on", p && p.phase === "espera" && "blink")} onClick=${() => setOpen(!open)} title="Trabajar y descansar por bloques"><span class="pomo-ico" aria-hidden="true">◷</span><span class="mono">${label}</span></button>
      ${open && html`<div class="pop pres-pop glass" role="menu">
        ${!p && html`${PRESETS.map((x) => html`<button type="button" key=${x.id} role="menuitem" onClick=${() => pick(() => { ls.set(POMO_CFG, x.id); pomoStart(); })}><span><b>Empezar ${x.label}</b><small>${x.trabajo} min de trabajo en No molestar, ${x.descanso} de descanso; cada 4 bloques, ${x.largo}.</small></span></button>`)}`}
        ${p && p.phase === "trabajo" && html`<button type="button" onClick=${() => pick(pomoBreak)}><span><b>Descansar ya</b><small>Empieza el descanso ahora.</small></span></button>`}
        ${p && p.phase === "espera" && html`<button type="button" onClick=${() => pick(pomoBreak)}><span><b>Empezar el descanso</b><small>Es parte del trabajo.</small></span></button>`}
        ${p && p.phase === "listo" && html`<button type="button" onClick=${() => pick(pomoNext)}><span><b>Otro bloque de ${c.trabajo} min</b></span></button>`}
        ${p && html`<button type="button" onClick=${() => pick(pomoStop)}><span><b>Terminar el Pomodoro</b><small>Vuelves a tu estado de antes.</small></span></button>`}
        <button type="button" onClick=${() => pick(() => pausaStart(""))}><span><b>Pausa activa ahora</b><small>${pausaMin()} minutos de ejercicios guiados.</small></span></button>
      </div>`}
    </div>`;
  }

  // Aviso dentro de la app (por si la burbuja está oculta).
  function WellAlert() {
    const s = L.useStore();
    const a = s.wellAlert;
    if (!a) return null;
    return html`<div class="banner glass well-banner" role="alert"><p><strong>${a.title}.</strong> ${a.body}</p>
      <div class="inline">${(a.actions || []).map((x, i) => html`<button type="button" key=${x.a} class=${L.cx("btn sm", i === 0 && "primary")} onClick=${() => runAction(x.a)}>${x.label}</button>`)}
      ${a.id === BREAK_ID && html`<button type="button" class="btn sm ghost" onClick=${() => { if (confirm("¿Saltar el descanso? Descansar 10 minutos mejora la concentración del siguiente bloque.")) { clearAlert(BREAK_ID); pomoNext(); } }}>Saltar</button>`}
      ${a.id !== BREAK_ID && a.id !== BACK_ID && html`<button type="button" class="btn sm ghost" onClick=${() => clearAlert(a.id)}>Cerrar</button>`}</div></div>`;
  }

  // Muñeco grande animado (pausa activa, premios).
  function BigDoll({ pose = "", view = "front", frame = 0, flip = false, k = 10, cfgOver }) {
    const ref = useRef(null);
    const me = L.state.me;
    useEffect(() => {
      const cv = ref.current; if (!cv) return;
      const ctx = cv.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const c = { ...PX.withExtra(PX.config(me), "", premiosDe(me)), ...(cfgOver || {}), pose };
      ctx.fillStyle = "rgba(40,30,35,0.14)"; ctx.fillRect(3 * k, 24 * k, 10 * k, k);
      PX.drawFigure(ctx, 2 * k, 4 * k, c, view, frame, false, flip, k, Math.max(1, Math.round(k * 0.35)));
    });
    return html`<canvas ref=${ref} width=${16 * k} height=${26 * k} class="big-doll" aria-hidden="true"></canvas>`;
  }

  // Pausa activa guiada.
  const EJERCICIOS = [
    { t: "Cuello", d: "Inclina la cabeza despacio hacia un hombro y luego hacia el otro. Sin forzar.", poses: [{}, { pose: "cuelloI" }, { pose: "cuelloI" }, {}, { pose: "cuelloD" }, { pose: "cuelloD" }] },
    { t: "Brazos arriba", d: "Entrelaza los dedos, estira los brazos hacia el techo y respira hondo.", poses: [{}, { pose: "medio" }, { pose: "estira" }, { pose: "estira" }, { pose: "estira" }, { pose: "medio" }] },
    { t: "Hombros", d: "Sube los hombros hacia las orejas, sostén un segundo y suéltalos. Diez veces.", poses: [{}, { pose: "hombros" }, { pose: "hombros" }, {}] },
    { t: "Espalda", d: "De pie, estira los brazos hacia arriba y gira el tronco a cada lado.", poses: [{ pose: "medio" }, { pose: "estira" }, { pose: "giroI" }, { pose: "giroI" }, { pose: "estira" }, { pose: "giroD" }, { pose: "giroD" }, { pose: "estira" }] },
    { t: "Vista 20-20-20", d: "Mira algo a unos 6 metros durante 20 segundos y parpadea varias veces.", poses: [{ look: -1 }, { look: -1 }, { look: -1, blink: true }, { look: 1 }, { look: 1 }, { look: 1, blink: true }] },
    { t: "Camina", d: "Da una vuelta corta: sirve un vaso de agua o pásale a saludar a alguien.", poses: [{ frame: 1 }, { frame: 0 }, { frame: 3 }, { frame: 0 }] },
    { t: "Estiramiento lateral", d: "Brazos arriba, inclínate despacio hacia un lado, sostén y cambia de lado.", poses: [{ pose: "estira" }, { pose: "inclinaI" }, { pose: "inclinaI" }, { pose: "estira" }, { pose: "inclinaD" }, { pose: "inclinaD" }] },
    { t: "Sentadillas", d: "Pies al ancho de la cadera, baja como si te sentaras y vuelve a subir. Diez veces, sin prisa.", poses: [{}, { pose: "sentadilla" }, { pose: "sentadilla" }, {}] },
    { t: "Marcha en el puesto", d: "Sube una rodilla y luego la otra, como si marcharas, durante 30 segundos.", poses: [{ pose: "rodillaI" }, {}, { pose: "rodillaD" }, {}] },
    { t: "Muñecas y manos", d: "Junta las manos frente al pecho y gira las muñecas; luego abre y cierra los dedos. Ideal después del mouse.", poses: [{ pose: "manos" }, { pose: "manos", blink: true }, { pose: "manos" }, {}] },
    { t: "Brazo cruzado", d: "Cruza un brazo sobre el pecho y sostenlo con el otro 15 segundos. Cambia de brazo.", poses: [{ pose: "cruzaI" }, { pose: "cruzaI" }, { pose: "cruzaI" }, {}, { pose: "cruzaD" }, { pose: "cruzaD" }, { pose: "cruzaD" }, {}] },
    { t: "Puntillas", d: "Sube en puntas de pie con los brazos arriba, sostén dos segundos y baja. Mejora la circulación de las piernas.", poses: [{}, { pose: "puntillas" }, { pose: "puntillas" }, {}] },
  ];
  // Rutina de cada pausa: 6 ejercicios que cambian según el día y la hora (siempre termina caminando).
  function rutina() {
    const ahora = new Date();
    const semilla = ahora.getDate() * 7 + ahora.getHours();
    const camina = EJERCICIOS.find((e) => e.t === "Camina");
    const resto = EJERCICIOS.filter((e) => e !== camina);
    const out = [];
    for (let i = 0; out.length < 5; i++) { const e = resto[(semilla * 5 + i * 3) % resto.length]; if (!out.includes(e)) out.push(e); }
    return [...out, camina];
  }
  function PausaView() {
    const [EJ] = useState(rutina);
    const total = pausaMin() * 60e3;
    const per = total / EJ.length;
    const [t0] = useState(() => Date.now());
    const [, force] = useState(0);
    useEffect(() => { const id = setInterval(() => force((n) => n + 1), 150); return () => clearInterval(id); }, []);
    const el = Date.now() - t0;
    const i = Math.min(EJ.length - 1, Math.floor(el / per));
    const ex = EJ[i];
    const pz = ex.poses[Math.floor(el / 600) % ex.poses.length];
    const doneAll = el >= total;
    return html`
      <div class="pausa-view glass">
        <div class="pausa-doll"><${BigDoll} pose=${pz.pose || ""} view=${pz.view || "front"} frame=${pz.frame || 0} flip=${!!pz.flip} cfgOver=${{ look: pz.look || 0, blink: !!pz.blink }} /></div>
        <div class="pausa-body">
          <span class="eyebrow">Pausa activa · ejercicio ${i + 1} de ${EJ.length}</span>
          <h1>${doneAll ? "¡Listo!" : ex.t}</h1>
          <p>${doneAll ? "Pausa terminada. Vuelve con calma." : ex.d}</p>
          <div class="pausa-bar"><i style=${{ width: Math.min(100, (el / total) * 100) + "%" }}></i></div>
          <span class="mono muted">${doneAll ? "0:00" : mmss(total - el)} restantes</span>
          <div class="pausa-steps">${EJ.map((e, k) => html`<span key=${k} class=${L.cx(k < i || doneAll ? "done" : k === i && "now")}>${e.t}</span>`)}</div>
          <div class="inline">
            <button type="button" class="btn primary" disabled=${!doneAll} onClick=${() => pausaEnd(true)}>${doneAll ? "Terminar" : "Terminar (cuando se acabe el tiempo)"}</button>
            ${!doneAll && html`<button type="button" class="btn ghost" onClick=${() => pausaEnd(false)}>Salir sin terminar (no suma)</button>`}
          </div>
          <p class="hint">Cuenta para tu racha, tus premios y el ranking solo si haces la pausa completa y tocas Terminar.</p>
        </div>
      </div>`;
  }

  // Cierre del día.
  function CierreView() {
    const s = L.useStore();
    const me = s.me, t = L.todayIso(), tomorrow = L.iso(L.addDays(L.today(), 1));
    const prev = cierreHoy();
    const tasks = q.myTasks(me.id).filter((x) => x.status !== "terminado" && (x.status === "en_curso" || x.status === "revision" || (x.due && x.due <= tomorrow) || q.activas(me).includes(x.id))).sort(L.byDue);
    const [vals, setVals] = useState(() => Object.fromEntries(tasks.map((x) => [x.id, { progress: Number(x.progress) || 0, status: x.status }])));
    const doneToday = s.tareas.filter((x) => (x.assignees || []).includes(me.id) && x.doneAt === t);
    const [hice, setHice] = useState(prev ? prev.hice : doneToday.map((x) => "• Terminé: " + x.title).join("\n"));
    const [manana, setManana] = useState(prev ? prev.manana : "");
    const [busy, setBusy] = useState(false);
    const upd = (id, k, v) => setVals({ ...vals, [id]: { ...vals[id], [k]: v, ...(k === "progress" && v === 100 ? { status: "terminado" } : {}) } });
    const save = async () => {
      setBusy(true);
      const items = [];
      for (const x of tasks) {
        const v = vals[x.id]; if (!v) continue;
        const ch = v.progress !== (Number(x.progress) || 0) || v.status !== x.status;
        if (ch) { await act.saveTask(x.id, { progress: v.status === "terminado" ? 100 : v.progress, status: v.status }); items.push({ task: x.id, title: x.title, de: Number(x.progress) || 0, a: v.progress, status: v.status }); }
      }
      const lines = items.filter((i) => i.status !== "terminado").map((i) => `• ${i.title}: ${i.de}% → ${i.a}%`);
      const hiceTxt = [hice.trim(), ...lines.filter((l) => !hice.includes(l))].filter(Boolean).join("\n");
      if (L.guardarCierreJornada) await L.guardarCierreJornada();
      const r = await act.save("cierres", prev ? prev.id : null, { user: me.id, fecha: t, hice: hiceTxt.slice(0, 3000), manana: manana.trim().slice(0, 3000), items });
      setBusy(false);
      if (r) { ls.set(ckey(), { done: true }); clearAlert("cierre"); celebrate("Cierre del día guardado. ¡Buen trabajo!"); L.go("#inicio"); }
    };
    return html`
      <${L.PageHead} eyebrow=${L.cap(L.fmtLong(t))} title="Cierre del día" sub="Dos minutos para dejar el día ordenado. Esto llena solo tu avance para el próximo comité." />
      <div class="grid">
        <${L.Panel} title="Tus tareas de hoy" cls="span-12">
          <div class="cierre-list">${tasks.length ? tasks.map((x) => { const v = vals[x.id] || { progress: 0, status: x.status }; const p = q.project(x.project); return html`
            <div class="cierre-row" key=${x.id}>
              <div class="ct"><b>${x.title}</b><small>${[p && (p.code || p.name), x.due && "entrega " + L.relDay(x.due).toLowerCase()].filter(Boolean).join(" · ")}</small></div>
              <label class="cp"><input type="range" min="0" max="100" step="10" value=${v.status === "terminado" ? 100 : v.progress} onInput=${(e) => upd(x.id, "progress", Number(e.target.value))} aria-label=${"Avance de " + x.title} /><span class="mono">${v.status === "terminado" ? 100 : v.progress}%</span></label>
              <${L.Pills} options=${L.STATUSES} value=${v.status} onChange=${(st) => upd(x.id, "status", st)} />
            </div>`; }) : html`<p class="note">No tienes tareas en curso ni por entregar mañana.</p>`}</div>
        <//>
        ${L.CierreProyectos && html`<${L.CierreProyectos} />`}
        <${L.Panel} title="Qué hice hoy" cls="span-6"><textarea class="cierre-txt" value=${hice} onInput=${(e) => setHice(e.target.value)} placeholder="Lo principal que avanzaste. Lo que muevas arriba se agrega solo."></textarea><//>
        <${L.Panel} title="Qué sigue mañana" cls="span-6"><textarea class="cierre-txt" value=${manana} onInput=${(e) => setManana(e.target.value)} placeholder="Lo primero que harás mañana, o lo que te bloquea."></textarea><//>
        <div class="span-12 inline"><button type="button" class="btn primary" disabled=${busy} onClick=${save}>${prev ? "Actualizar el cierre" : "Guardar el cierre"}</button><button type="button" class="btn ghost" onClick=${() => L.go("#inicio")}>Ahora no</button></div>
      </div>`;
  }
  // Para el avance del comité: junta los cierres desde hace una semana.
  L.cierresParaComite = (evDate) => {
    const me = L.state.me;
    const desde = L.iso(L.addDays(L.parse(evDate) || L.today(), -7));
    const list = (L.state.cierres || []).filter((c) => c.user === me.id && c.fecha >= desde && c.fecha <= (evDate || "9999")).sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (!list.length) return null;
    return { done: list.map((c) => L.cap(L.fmtDay(c.fecha)) + ":\n" + (c.hice || "").trim()).filter((x) => x.trim()).join("\n\n"), next: (list[list.length - 1].manana || "").trim(), n: list.length };
  };

  // Racha de bienestar (privada) y premios: van en Mi semana.
  function Bienestar() {
    const s = L.useStore();
    const [a] = weekRange(0);
    const days = Array.from({ length: 5 }, (_, i) => L.iso(L.addDays(L.parse(a), i)));
    const recs = mine();
    const tot = sumWeek(0), st = streak();
    const max = Math.max(3, ...days.map((d) => { const r = recs.find((x) => x.fecha === d) || {}; return (Number(r.pausas) || 0) + (Number(r.descansos) || 0); }));
    return html`<${L.Panel} title="Tu bienestar" cls="span-5" action=${html`<span class="tag">Solo lo ves tú</span>`}>
      <div class="well">
        <div class="well-top"><b class=${tot >= META ? "ok" : ""}>${tot}<small>/${META}</small></b><span>pausas y descansos esta semana${tot >= META ? " · ¡meta cumplida! Trofeo en tu puesto" : ""}</span></div>
        <div class="well-days">${days.map((d) => { const r = recs.find((x) => x.fecha === d) || {}; const v = (Number(r.pausas) || 0) + (Number(r.descansos) || 0); return html`<div key=${d} class=${L.cx("wd", d === L.todayIso() && "today")}><i style=${{ height: (v / max) * 100 + "%" }}></i><span>${L.DIAS_C[L.parse(d).getDay()]}</span><small>${v || ""}</small></div>`; })}</div>
        ${aguaCfg().on && html`<p class="agua-line">Agua hoy: <b>${aguaHoy()} de ${aguaCfg().meta} vasos</b> <button type="button" class="link" onClick=${aguaTome}>Tomé un vaso</button></p>`}
        <p class="hint">${st ? `Racha: ${L.plural(st, "semana", "semanas")} seguidas cumpliendo la meta.` : "Haz pausas activas o usa el Pomodoro: cada descanso cuenta."} Bloques de trabajo esta semana: ${recs.filter((x) => x.fecha >= a).reduce((m, x) => m + (Number(x.bloques) || 0), 0)}.</p>
      </div>
    <//>`;
  }
  // Íconos de los premios en pixel art (8×8).
  const ICONS = {
    planta: [[3, 0, 2, 1, "#6aa34a"], [2, 1, 4, 2, "#4f8a36"], [1, 2, 6, 1, "#6aa34a"], [3, 3, 2, 1, "#3b6e2a"], [2, 4, 4, 3, "#c9a77d"], [3, 7, 2, 1, "#a98760"]],
    taza: [[1, 1, 5, 1, "#8b5a2b"], [1, 2, 5, 5, "#ea0029"], [6, 3, 2, 1, "#ea0029"], [7, 4, 1, 2, "#ea0029"], [6, 5, 1, 1, "#ea0029"], [2, 7, 3, 1, "#a3001a"]],
    medalla: [[2, 0, 1, 3, "#0057ff"], [5, 0, 1, 3, "#ea0029"], [3, 2, 2, 1, "#e8e2da"], [2, 3, 4, 4, "#f2c94c"], [3, 4, 2, 2, "#d9a925"], [3, 7, 2, 1, "#c08f12"]],
    trofeo: [[1, 0, 6, 1, "#f2c94c"], [2, 1, 4, 3, "#f2c94c"], [0, 1, 1, 2, "#d9a925"], [7, 1, 1, 2, "#d9a925"], [3, 4, 2, 2, "#d9a925"], [2, 6, 4, 2, "#c08f12"]],
    cuadro: [[0, 1, 8, 6, "#8b5a2b"], [1, 2, 6, 4, "#5fb4ff"], [1, 4, 4, 2, "#6aa34a"], [5, 2, 1, 1, "#f2c94c"]],
    lampara: [[2, 0, 4, 2, "#f3d77f"], [1, 2, 6, 1, "#e9c968"], [3, 3, 1, 4, "#4a4650"], [2, 7, 4, 1, "#4a4650"]],
    gorra: [[2, 2, 4, 2, "#ea0029"], [1, 4, 6, 1, "#ea0029"], [5, 5, 3, 1, "#b8001f"]],
    rayo: [[4, 0, 3, 1, "#f2c94c"], [3, 1, 3, 1, "#f2c94c"], [2, 2, 3, 1, "#f2c94c"], [1, 3, 5, 1, "#e8b923"], [3, 4, 3, 1, "#f2c94c"], [3, 5, 2, 1, "#f2c94c"], [2, 6, 2, 1, "#d9a925"], [2, 7, 1, 1, "#d9a925"]],
    estrella: [[3, 0, 2, 2, "#f2c94c"], [0, 2, 8, 2, "#f2c94c"], [1, 4, 6, 1, "#e8b923"], [1, 5, 2, 2, "#d9a925"], [5, 5, 2, 2, "#d9a925"], [3, 4, 2, 2, "#fff2a8"]],
    gota: [[3, 0, 2, 1, "#4aa8ff"], [2, 1, 4, 2, "#4aa8ff"], [1, 3, 6, 3, "#2f8de4"], [2, 6, 4, 1, "#1f6fc0"], [2, 3, 1, 2, "#bfe2ff"]],
    gafas: [[0, 2, 8, 1, "#1d1d22"], [0, 3, 3, 3, "#1d1d22"], [5, 3, 3, 3, "#1d1d22"], [1, 3, 1, 1, "#5a6b8c"], [6, 3, 1, 1, "#5a6b8c"]],
    bufanda: [[1, 1, 6, 2, "#c0392b"], [1, 2, 6, 1, "#e8584a"], [4, 3, 2, 4, "#c0392b"], [4, 5, 2, 1, "#e8584a"], [4, 7, 1, 1, "#8f2a20"], [5, 7, 1, 1, "#8f2a20"]],
  };
  const PremioIcon = ({ id, on }) => html`<svg class=${L.cx("premio-ico", !on && "off")} viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">${(ICONS[id] || []).map(([x, y, w, h, c], i) => html`<rect key=${i} x=${x} y=${y} width=${w} height=${h} fill=${c} />`)}</svg>`;
  function Premios() {
    const s = L.useStore();
    const had = s.me.premios || [];
    const grupo = (lista) => html`<div class="premios">${lista.map((p) => { const on = had.includes(p.id); const v = Math.min(p.goal, p.val()); return html`
        <div class=${L.cx("premio", on && "on")} key=${p.id}><${PremioIcon} id=${p.id} on=${on} /><span><b>${p.label}</b><small>${on ? (p.weekly ? "Ganado esta semana" : "Ganado") : p.how}</small>
          ${!on && html`<span class="bar-track wide"><i style=${{ width: (v / p.goal) * 100 + "%" }}></i></span><small class="mono">${v} de ${p.goal}</small>`}</span></div>`; })}</div>`;
    return html`<${L.Panel} title="Premios de tu muñeco" cls="span-7" action=${html`<a class="link" href="#oficina">Ver en la oficina</a>`}>
      <h3 class="premios-h">De la semana <small>se reinician cada lunes</small></h3>
      ${grupo(PREMIOS.filter((p) => p.weekly))}
      <h3 class="premios-h">Para siempre <small>una vez ganados, no se pierden</small></h3>
      ${grupo(PREMIOS.filter((p) => !p.weekly))}
      <p class="hint">Se ven en tu puesto de la oficina (gorra, gafas y bufanda, en tu muñeco). Entregas a tiempo = tareas terminadas antes de su fecha.</p>
    <//>`;
  }

  // Ajustes en el perfil: Pomodoro, pausas activas (las de Dirección para todo el estudio), cierre y cumpleaños.
  function WellSettings() {
    const s = L.useStore();
    const [mineH, setMineH] = useState(myPausas().horas || []);
    const [newH, setNewH] = useState("");
    const [cc, setCc] = useState(cierreCfg());
    const studio = studioPausas();
    const [stH, setStH] = useState(studio.horas || []);
    const [stNew, setStNew] = useState("");
    const director = q.isDirector();
    const saveMine = (h) => { setMineH(h); ls.set(PAUSA_MINE, { horas: h }); };
    const saveCc = (c) => { setCc(c); ls.set(CIERRE_CFG, c); };
    const [ag, setAg] = useState(aguaCfg());
    const saveAg = (c) => { setAg(c); ls.set(AGUA_CFG, c); L.syncBubble(); };
    const saveStudio = async (h) => {
      setStH(h);
      const rec = (s.ajustes || []).find((x) => x.clave === "pausas");
      if (await act.save("ajustes", rec ? rec.id : null, { clave: "pausas", valor: { horas: h, min: pausaMin() } })) L.toast("Pausas del estudio guardadas: le llegan a todo el equipo");
    };
    const [cum, setCum] = useState(() => { const [m, d] = (s.me.cumple || "").split("-"); return { m: m || "", d: d || "" }; });
    const setCumple = (m, d) => {
      setCum({ m, d });
      if (m && d) act.saveUser(s.me.id, { cumple: m + "-" + d }).then((r) => r && L.toast("Cumpleaños guardado"));
      else if (!m && !d) act.saveUser(s.me.id, { cumple: "" });
    };
    const cm = cum.m, cd = cum.d;
    const hourChips = (list, onRemove) => list.map((h) => html`<span class="hchip" key=${h}>${h}<button type="button" aria-label=${"Quitar " + h} onClick=${() => onRemove(h)}>×</button></span>`);
    return html`
      <div class="fld"><span class="lbl">Pomodoro</span>
        <${L.Seg} label="Pomodoro" value=${ls.get(POMO_CFG, "50")} onChange=${(v) => { ls.set(POMO_CFG, v); L.set({}); }} options=${PRESETS} />
        <span class="hint">Minutos de trabajo / descanso. Se empieza desde la burbuja o el botón Pomodoro de arriba. El descanso suena aunque silencies los avisos.</span></div>
      <div class="fld"><span class="lbl">Pausas activas</span>
        <div class="inline wrap">${studio.horas && studio.horas.length ? html`<span class="muted">Del estudio: ${studio.horas.join(", ")}</span>` : html`<span class="muted">El estudio aún no tiene horas de pausa.</span>`}</div>
        <div class="inline wrap">${hourChips(mineH, (h) => saveMine(mineH.filter((x) => x !== h)))}
          <input type="time" class="time-in" value=${newH} onInput=${(e) => setNewH(e.target.value)} aria-label="Hora de pausa personal" />
          <button type="button" class="btn sm" disabled=${!newH} onClick=${() => { if (newH && !mineH.includes(newH)) saveMine([...mineH, newH].sort()); setNewH(""); }}>Agregar mía</button></div>
        <span class="hint">De lunes a viernes. Si estás en una reunión, la pausa espera a que termine.</span></div>
      ${director && html`<div class="fld"><span class="lbl">Pausas activas de todo el estudio</span>
        <div class="inline wrap">${hourChips(stH, (h) => saveStudio(stH.filter((x) => x !== h)))}
          <input type="time" class="time-in" value=${stNew} onInput=${(e) => setStNew(e.target.value)} aria-label="Hora de pausa del estudio" />
          <button type="button" class="btn sm" disabled=${!stNew} onClick=${() => { if (stNew && !stH.includes(stNew)) saveStudio([...stH, stNew].sort()); setStNew(""); }}>Agregar al estudio</button></div>
        <span class="hint">Solo Dirección. Le llegan a todo el equipo.</span></div>`}
      <label class="check"><input type="checkbox" checked=${ag.on} onChange=${(e) => saveAg({ ...ag, on: e.target.checked })} />
        <span><b>Recordatorio de agua</b><small>De 8 a. m. a 6:30 p. m., un globito suave cada <select class="mini-sel" value=${ag.cada} onClick=${(e) => e.preventDefault()} onChange=${(e) => saveAg({ ...ag, cada: Number(e.target.value) })}>${[45, 60, 90, 120].map((m) => html`<option key=${m} value=${m}>${m} min</option>`)}</select>
          · meta <select class="mini-sel" value=${ag.meta} onClick=${(e) => e.preventDefault()} onChange=${(e) => saveAg({ ...ag, meta: Number(e.target.value) })}>${[6, 8, 10].map((m) => html`<option key=${m} value=${m}>${m} vasos</option>`)}</select>. En la burbuja se llena tu vaso.</small></span></label>
      <label class="check"><input type="checkbox" checked=${cc.on} onChange=${(e) => saveCc({ ...cc, on: e.target.checked })} />
        <span><b>Cierre del día</b><small>A esta hora te pregunto cuánto avanzaste y qué sigue mañana: <input type="time" class="time-in" value=${cc.hora} onClick=${(e) => e.preventDefault()} onInput=${(e) => saveCc({ ...cc, hora: e.target.value || "18:00" })} /></small></span></label>
      <div class="fld"><span class="lbl">Cumpleaños</span><div class="inline">
        <select aria-label="Día" value=${cd || ""} onChange=${(e) => setCumple(cm, e.target.value)}><option value="">Día</option>${Array.from({ length: 31 }, (_, i) => pad(i + 1)).map((d) => html`<option key=${d} value=${d}>${Number(d)}</option>`)}</select>
        <select aria-label="Mes" value=${cm || ""} onChange=${(e) => setCumple(e.target.value, cd)}><option value="">Mes</option>${L.MES_L.map((m, i) => html`<option key=${m} value=${pad(i + 1)}>${m}</option>`)}</select></div>
        <span class="hint">Solo día y mes. Ese día tu puesto tiene globos y el equipo recibe un aviso.</span></div>`;
  }

  // Aviso grande en el centro (sin tapar el resto: lo de alrededor sigue funcionando).
  function BigAlert() {
    const s = L.useStore();
    const a = s.bigAlert;
    // En el escritorio se muestra a pantalla completa (ventana aparte); aquí solo sin escritorio.
    if (!a || (L.desk && L.desk.bigAlertShow)) return null;
    const team = a.kind === "pausa" ? q.staff().filter((u) => q.presence(u) === "pausa" && q.online(u) && u.id !== s.me.id) : [];
    return html`<div class="big-alert-wrap" role="alertdialog" aria-labelledby="ba-t">
      <div class=${L.cx("big-alert glass", a.kind)} key=${a.at}>
        <${BigDoll} k=${7} pose=${a.kind === "pausa" ? "estira" : ""} />
        <div class="ba-body">
          <span class="eyebrow">${a.kind === "pausa" ? "Pausa activa del equipo" : "Pomodoro"}</span>
          <h2 id="ba-t">${a.title}</h2>
          <p>${a.body}</p>
          ${team.length > 0 && html`<p class="ba-team"><${L.Faces} ids=${team.map((u) => u.id)} max=${6} /> Ya se sumaron ${team.map((u) => L.first(u.name)).join(", ")}</p>`}
          <div class="ba-acts">${(a.actions || []).map((x, i) => html`<button type="button" key=${x.a} class=${L.cx("btn", i === 0 ? "primary" : "ghost")} onClick=${() => runAction(x.a)}>${x.label}</button>`)}</div>
          <span class="hint">${a.kind === "pausa" ? "Asistir cuenta para tu racha, tus premios y el ranking de la oficina." : "Tomar el descanso cuenta para tu racha, tus premios y el ranking."}</span>
        </div>
      </div>
    </div>`;
  }

  /* ================= ranking de la oficina ================= */
  // Puntos de la semana: entrega a tiempo 3, agradecimiento recibido 2, pausa activa asistida 1, descanso tomado 1.
  function ranking(offset = 0) {
    const [a, b] = weekRange(offset);
    return q.staff().map((u) => {
      const p0 = u.puntos || {};
      const pt = p0.semana === a ? p0 : p0.anterior && p0.anterior.semana === a ? p0.anterior : {};
      const entregas = L.state.tareas.filter((t) => (t.assignees || []).includes(u.id) && t.status === "terminado" && t.doneAt >= a && t.doneAt <= b && t.due && t.doneAt <= t.due).length;
      const gracias = (L.state.reconocimientos || []).filter((r) => r.para === u.id && String(r.created).slice(0, 10) >= a && String(r.created).slice(0, 10) <= b).length;
      const pausas = Number(pt.pausas) || 0, descansos = Number(pt.descansos) || 0;
      return { u, entregas, gracias, pausas, descansos, premios: (u.premios || []).length, total: entregas * 3 + gracias * 2 + pausas + descansos };
    }).sort((x, y) => y.total - x.total || y.premios - x.premios || (x.u.name || "").localeCompare(y.u.name || "", "es"));
  }
  /* ================= premio del ranking (semana o mes) ================= */
  // Administración o Dirección ponen el premio de cada semana o de cada mes; el que más puntos tenga al
  // cerrar el período lo gana y lleva corona durante el período siguiente. Al cerrar cada semana se
  // guardan los puntos de cada persona (puntos_semana) para poder sumar el mes.
  const puedePremio = () => q.isDirector() || ((L.state.me && L.state.me.areas) || []).includes("administracion");
  const premios = () => L.state.premiosSemana || [];
  const lunesDe = (off) => weekRange(off)[0];
  const mesDe = (off = 0) => { const d = L.today(); const m = new Date(d.getFullYear(), d.getMonth() + off, 1); return m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0"); };
  const perOf = (p) => p.periodo || "semana";
  const claveOf = (p) => p.clave || p.semana || "";
  const premioDe = (periodo, clave) => premios().find((p) => perOf(p) === periodo && claveOf(p) === clave) || null;
  // El período que se usa ahora es el del último premio que se definió (semana si nunca se ha puesto uno).
  const modo = () => { const def = premios().filter((p) => p.premio).sort((a, b) => (b.created || "").localeCompare(a.created || ""))[0]; return def ? perOf(def) : "semana"; };
  const claveActual = (m = modo()) => (m === "mes" ? mesDe(0) : lunesDe(0));
  const premioActual = () => premioDe(modo(), claveActual());
  const campeon = () => {
    const r = modo() === "mes" ? premioDe("mes", mesDe(-1)) : premioDe("semana", lunesDe(-1));
    return r && r.user ? r : null;
  };
  const premiosDe = (u) => { const c = campeon(); const base = (u && u.premios) || []; return c && u && c.user === u.id ? [...base, "corona"] : base; };
  // Lunes de las semanas que empiezan en un mes "AAAA-MM".
  const lunesDelMes = (mes) => { const out = []; let d = L.monday(L.parse(mes + "-01")); if (L.iso(d) < mes + "-01") d = L.addDays(d, 7); for (; L.iso(d).slice(0, 7) === mes; d = L.addDays(d, 7)) out.push(L.iso(d)); return out; };
  // Puntos del mes: semanas cerradas del mes más la semana en curso si empezó en este mes.
  function rankingMes(mes = mesDe(0)) {
    const semanas = lunesDelMes(mes);
    const guardados = (L.state.puntosSemana || []).filter((p) => semanas.includes(p.semana));
    const actual = lunesDe(0);
    const vivo = semanas.includes(actual) ? ranking(0) : [];
    return q.staff().map((u) => {
      const cerradas = guardados.filter((p) => p.user === u.id && p.semana !== actual).reduce((a, p) => a + (Number(p.total) || 0), 0);
      const r = vivo.find((x) => x.u.id === u.id);
      return { ...(r || { u, entregas: 0, gracias: 0, pausas: 0, descansos: 0, premios: (u.premios || []).length }), total: cerradas + (r ? r.total : 0), mes: true };
    }).sort((x, y) => y.total - x.total || (x.u.name || "").localeCompare(y.u.name || "", "es"));
  }
  let premioBusy = false;
  async function premioTick() {
    if (!live() || premioBusy || !L.state.premiosSemana) return;
    premioBusy = true;
    try {
      const prev = lunesDe(-1);
      // 1) Puntos de cada persona de la semana que cerró (una sola vez; el servidor no deja repetir).
      const yaGuardados = (L.state.puntosSemana || []).some((p) => p.semana === prev);
      if (!yaGuardados) for (const r of ranking(-1).filter((x) => x.total > 0)) await act.silencioso("puntos_semana", null, { user: r.u.id, semana: prev, total: r.total });
      // 2) Ganador de la semana pasada (modo semanal).
      if (modo() === "semana") {
        const top = ranking(-1)[0];
        const rec = premioDe("semana", prev);
        if (top && top.total > 0) {
          if (!rec) await act.silencioso("premios_semana", null, { periodo: "semana", clave: prev, semana: prev, user: top.u.id, puntos: top.total });
          else if (!rec.user) await act.silencioso("premios_semana", rec.id, { user: top.u.id, puntos: top.total });
        }
      }
      // 3) Ganador del mes pasado (modo mensual), cuando ya cerró su última semana.
      if (modo() === "mes") {
        const pm = mesDe(-1), semanas = lunesDelMes(pm);
        const cerrado = semanas.length && lunesDe(0) > semanas[semanas.length - 1];
        const rec = premioDe("mes", pm);
        if (cerrado && (!rec || !rec.user)) {
          const tot = {};
          for (const p of (L.state.puntosSemana || []).filter((x) => semanas.includes(x.semana))) tot[p.user] = (tot[p.user] || 0) + (Number(p.total) || 0);
          const best = Object.entries(tot).sort((a, b) => b[1] - a[1])[0];
          if (best && best[1] > 0) {
            if (!rec) await act.silencioso("premios_semana", null, { periodo: "mes", clave: pm, user: best[0], puntos: best[1] });
            else await act.silencioso("premios_semana", rec.id, { user: best[0], puntos: best[1] });
          }
        }
      }
    } finally { premioBusy = false; }
    const c = campeon();
    const k = "lap-cerebro-corona-" + (c ? perOf(c) + claveOf(c) : "");
    if (c && c.user === L.state.me.id && !ls.get(k, false)) {
      ls.set(k, true);
      const cuando = perOf(c) === "mes" ? "del mes pasado" : "de la semana pasada";
      setTimeout(() => celebrate(`¡Ganaste el ranking ${cuando} con ${c.puntos} puntos!${c.premio ? " Tu premio: " + c.premio + "." : ""} Llevas corona.`, true), 2500);
    }
  }
  // Definir el premio del período en curso (Administración y Dirección).
  async function guardarPremio(periodo, texto) {
    const clave = claveActual(periodo);
    const rec = premioDe(periodo, clave);
    const data = { premio: String(texto || "").trim().slice(0, 200), definidoPor: L.state.me.id };
    if (!data.premio) return null;
    return rec ? act.save("premios_semana", rec.id, data) : act.save("premios_semana", null, { periodo, clave, semana: periodo === "semana" ? clave : "", ...data });
  }
  function PremioForm({ onDone }) {
    const s = L.useStore();
    const actual = premioActual();
    const [periodo, setPeriodo] = useState(modo());
    const [texto, setTexto] = useState(actual && actual.premio ? actual.premio : "");
    const ok = async (e) => { e.preventDefault(); if (await guardarPremio(periodo, texto)) { L.toast("Premio guardado"); if (onDone) onDone(); } };
    return html`<form class="premio-form" onSubmit=${ok}>
      <${L.Seg} label="Cada cuánto" value=${periodo} onChange=${setPeriodo} options=${[{ id: "semana", label: "Esta semana" }, { id: "mes", label: "Este mes" }]} />
      <input value=${texto} onInput=${(e) => setTexto(e.target.value)} placeholder="Ej.: almuerzo pagado, salir temprano el viernes…" maxlength="200" aria-label="Premio" />
      <button type="submit" class="btn sm primary" disabled=${!texto.trim()}>Guardar premio</button>
    </form>`;
  }
  // Franja en Inicio para Administración y Dirección mientras el período no tenga premio.
  function PremioBanner() {
    L.useStore();
    if (!L.state.me || !puedePremio()) return null;
    const p = premioActual();
    if (p && p.premio) return null;
    return html`<div class="banner glass premio-banner"><p><strong>🏆 Falta el premio ${modo() === "mes" ? "de este mes" : "de esta semana"}.</strong> El equipo ve en el ranking por qué compite. Lo pueden poner Administración y Dirección.</p><${PremioForm} /></div>`;
  }
  function Campeon() {
    L.useStore();
    const c = campeon();
    const p = premioActual();
    const [edit, setEdit] = useState(false);
    const cuando = modo() === "mes" ? "de este mes" : "de esta semana";
    return html`<div class="rk-head">
      <div class="rk-premio"><span aria-hidden="true">🏆</span><span>${p && p.premio ? html`Premio ${cuando}: <b>${p.premio}</b>` : html`Premio ${cuando}: <i>por definir</i>`}</span>
        ${puedePremio() && html`<button type="button" class="btn sm ghost" onClick=${() => setEdit(!edit)}>${p && p.premio ? "Cambiar" : "Poner premio"}</button>`}</div>
      ${edit && html`<${PremioForm} onDone=${() => setEdit(false)} />`}
      ${c && html`<div class="rk-champ"><span class="crown" aria-hidden="true">👑</span><span>Ganó ${perOf(c) === "mes" ? "el mes pasado" : "la semana pasada"}: <b>${q.name(c.user)}</b> · ${c.puntos} pts${c.premio ? " · " + c.premio : ""}</span></div>`}
    </div>`;
  }
  function Ranking({ big = false, limit = 10 }) {
    L.useStore();
    const list = (modo() === "mes" ? rankingMes() : ranking()).slice(0, limit);
    const medal = ["#f2c94c", "#c0c6cf", "#c8874a"];
    const camp = campeon();
    return html`<div class=${L.cx("ranking", big && "big")}><${Campeon} />
      ${list.map((r, i) => html`<div class=${L.cx("rk-row", r.u.id === L.state.me.id && "me")} key=${r.u.id}>
        <span class="rk-pos" style=${i < 3 && r.total ? { background: medal[i], color: "#1f1f1f" } : null}>${i + 1}</span>
        <${L.Avatar} id=${r.u.id} cls=${big ? "lg" : ""} />
        <span class="rk-name"><b>${big ? r.u.name : L.first(r.u.name)}${camp && camp.user === r.u.id ? html` <span class="crown" title="Ganó el período pasado">👑</span>` : ""}</b><small>${[r.entregas && L.plural(r.entregas, "entrega a tiempo", "entregas a tiempo"), r.gracias && L.plural(r.gracias, "gracias", "gracias"), (r.pausas + r.descansos) && L.plural(r.pausas + r.descansos, "pausa", "pausas")].filter(Boolean).join(" · ") || (r.mes ? (r.total ? "Puntos de semanas anteriores del mes" : "Aún sin puntos este mes") : "Aún sin puntos esta semana")}</small></span>
        <span class="rk-prem">${(r.u.premios || []).slice(0, big ? 7 : 4).map((p) => html`<${PremioIcon} key=${p} id=${p} on=${true} />`)}</span>
        <span class="rk-pts"><b>${r.total}</b><small>pts</small></span>
      </div>`)}
    </div>`;
  }

  Object.assign(L, { BigAlert, Ranking, ranking, rankingMes, PremioIcon, BigDoll, campeon, premiosDe, Campeon, PremioBanner, premioActual, puedePremio, guardarPremio, premioModo: modo, premioTick });
  Object.assign(L, { PREMIO_ICONS: ICONS, MunecoDe, CumpleBanner, proximosCumples, celebrate, PomodoroChip, WellAlert, PausaView, CierreView, Bienestar, Premios, WellSettings, PREMIOS, wellRun: runAction });
})();
