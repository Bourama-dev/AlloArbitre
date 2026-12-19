/*
 * AlloArbitre → FBI
 * Saisit dans FBI (page « Désignation ») les désignations exportées depuis
 * AlloArbitre (bouton « Exporter pour FBI » de la page Matchs).
 *
 * Le script tourne dans la page FBI elle-même et utilise ses propres
 * fonctions (afficherDesignation, verifierExistanceOfficiel, postAjax…), comme
 * si l'utilisateur cliquait. Rien n'est envoyé ailleurs que vers FBI.
 * Les convocations ne sont jamais envoyées automatiquement.
 */
(function () {
  "use strict";
  if (window.__alloArbitreFbi) return;
  window.__alloArbitreFbi = true;

  const STORE = "alloarbitre-fbi-import";
  const $ = window.jQuery;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- utilitaires ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/\.\.\.$/, "")
      .replace(/[^A-Z0-9]+/g, " ")
      .trim();
  const frDate = (iso) => iso.split("-").reverse().join("/"); // 2026-12-20 → 20/12/2026
  const byId = (id) => document.getElementById(id);
  const val = (id) => (byId(id) ? byId(id).value : "");
  const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

  async function waitFor(fn, timeout = 15000, step = 150) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        const v = fn();
        if (v) return v;
      } catch (_) {
        /* on réessaie */
      }
      await sleep(step);
    }
    return null;
  }

  function teamScore(fbi, allo) {
    const a = norm(fbi);
    const b = norm(allo);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const short = a.length < b.length ? a : b;
    const long = a.length < b.length ? b : a;
    if (short.length >= 4 && long.startsWith(short)) return 0.95;
    const ta = new Set(a.split(" "));
    const tb = new Set(b.split(" "));
    let inter = 0;
    ta.forEach((t) => tb.has(t) && inter++);
    return inter / Math.max(ta.size, tb.size);
  }

  // ---------- état ----------
  let state = load() || { data: null, items: [] };
  let running = false;
  let manualResolve = null;

  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORE) || "null");
    } catch (_) {
      return null;
    }
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch (_) {
      /* stockage indisponible : on continue sans */
    }
  }

  // ---------- interface ----------
  const css = `
  #aa-fbi-btn{position:fixed;right:18px;bottom:18px;z-index:99999;background:#1d4ed8;color:#fff;border:0;border-radius:999px;padding:10px 16px;font:600 14px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}
  #aa-fbi{position:fixed;right:18px;bottom:66px;z-index:99999;width:440px;max-height:75vh;display:none;flex-direction:column;background:#fff;color:#111;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.3);font:13px/1.4 system-ui,sans-serif}
  #aa-fbi.open{display:flex}
  #aa-fbi header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700}
  #aa-fbi header button{background:none;border:0;font-size:18px;cursor:pointer}
  #aa-fbi .aa-body{padding:12px 14px;overflow:auto}
  #aa-fbi .aa-drop{border:2px dashed #94a3b8;border-radius:10px;padding:18px;text-align:center;color:#475569;cursor:pointer}
  #aa-fbi .aa-drop.over{border-color:#1d4ed8;background:#eff6ff}
  #aa-fbi .aa-btn{background:#1d4ed8;color:#fff;border:0;border-radius:8px;padding:7px 12px;font-weight:600;cursor:pointer;margin:4px 4px 0 0}
  #aa-fbi .aa-btn.sec{background:#e2e8f0;color:#111}
  #aa-fbi .aa-btn:disabled{opacity:.5;cursor:default}
  #aa-fbi ul{list-style:none;margin:10px 0 0;padding:0}
  #aa-fbi li{border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px;margin-bottom:6px}
  #aa-fbi li.cur{border-color:#1d4ed8;box-shadow:0 0 0 2px #bfdbfe}
  #aa-fbi .aa-st{float:right;font-size:11px;font-weight:700;border-radius:999px;padding:1px 8px;background:#e2e8f0}
  #aa-fbi .st-ok{background:#dcfce7;color:#166534}#aa-fbi .st-err{background:#fee2e2;color:#991b1b}
  #aa-fbi .st-warn{background:#fef3c7;color:#92400e}#aa-fbi .st-run{background:#dbeafe;color:#1e40af}
  #aa-fbi .aa-sub{color:#64748b;font-size:12px}
  #aa-fbi .aa-msg{margin-top:4px;font-size:12px;color:#334155}
  #aa-fbi .aa-note{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-top:10px;font-size:12px;color:#334155}
  #aa-fbi .aa-ask{background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px;margin-top:10px}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const btn = document.createElement("button");
  btn.id = "aa-fbi-btn";
  btn.textContent = "AlloArbitre → FBI";
  document.body.appendChild(btn);

  const panel = document.createElement("div");
  panel.id = "aa-fbi";
  panel.innerHTML = `<header><span>Import des désignations AlloArbitre</span><button title="Fermer">×</button></header><div class="aa-body"></div>`;
  document.body.appendChild(panel);
  const body = panel.querySelector(".aa-body");
  btn.onclick = () => panel.classList.toggle("open");
  panel.querySelector("header button").onclick = () => panel.classList.remove("open");

  const STATUS = {
    todo: ["À saisir", ""],
    run: ["En cours…", "st-run"],
    wait: ["À vérifier", "st-warn"],
    ok: ["Enregistré", "st-ok"],
    already: ["Déjà à jour", "st-ok"],
    skip: ["Passé", "st-warn"],
    notfound: ["Introuvable", "st-err"],
    err: ["Erreur", "st-err"],
  };

  function render() {
    if (!state.data) {
      body.innerHTML = `
        <div class="aa-drop" tabindex="0">Déposez ici le fichier <b>designations-fbi-….json</b><br><span class="aa-sub">exporté depuis AlloArbitre (page Matchs → « Exporter pour FBI »)<br>ou cliquez pour le choisir</span></div>
        <input type="file" accept=".json,application/json" style="display:none">
        <div class="aa-note">Avant de commencer : dans FBI, lancez la recherche des rencontres sur la période du fichier (tous états) pour que l'extension puisse retrouver les matchs.</div>`;
      const drop = body.querySelector(".aa-drop");
      const input = body.querySelector("input");
      drop.onclick = () => input.click();
      input.onchange = () => input.files[0] && readFile(input.files[0]);
      drop.ondragover = (e) => {
        e.preventDefault();
        drop.classList.add("over");
      };
      drop.ondragleave = () => drop.classList.remove("over");
      drop.ondrop = (e) => {
        e.preventDefault();
        drop.classList.remove("over");
        const f = e.dataTransfer.files[0];
        if (f) readFile(f);
      };
      return;
    }

    const d = state.data;
    const counts = {};
    state.items.forEach((it) => (counts[it.status] = (counts[it.status] || 0) + 1));
    const done = (counts.ok || 0) + (counts.already || 0);
    const cur = state.items.findIndex((it) => it.status === "run" || it.status === "wait");

    body.innerHTML = `
      <div><b>${d.rencontres.length} rencontre(s)</b> du ${esc(frDate(d.periode.du))} au ${esc(frDate(d.periode.au))}
      <span class="aa-sub">· ${done} faite(s)</span></div>
      <label style="display:block;margin-top:8px"><input type="checkbox" id="aa-auto" ${state.auto ? "checked" : ""} ${running ? "disabled" : ""}>
        Enregistrer sans m'arrêter sur chaque rencontre</label>
      <div class="aa-sub">Décoché : l'extension remplit chaque rencontre puis attend votre validation.</div>
      <div style="margin-top:6px">
        <button class="aa-btn" id="aa-start" ${running ? "disabled" : ""}>${done || counts.skip || counts.err ? "Reprendre" : "Démarrer"}</button>
        <button class="aa-btn sec" id="aa-stop" ${running ? "" : "disabled"}>Arrêter</button>
        <button class="aa-btn sec" id="aa-reset" ${running ? "disabled" : ""}>Changer de fichier</button>
      </div>
      <div id="aa-ask-slot"></div>
      <ul>${state.items
        .map((it, i) => {
          const r = d.rencontres[i];
          const [label, cls] = STATUS[it.status] || STATUS.todo;
          const arb = r.arbitres.map((a) => `${esc(a.nom)} ${esc(a.prenom)}`).join(", ");
          const conv =
            it.status === "ok" && it.fbiId
              ? ` <a href="#" data-conv="${esc(it.fbiId)}">Envoyer les convocations</a>`
              : "";
          return `<li class="${i === cur ? "cur" : ""}"><span class="aa-st ${cls}">${label}</span>
            <b>${esc(frDate(r.date))} ${esc(r.heure)}</b> · ${esc(r.division || "")}<br>
            ${esc(r.equipe1)} – ${esc(r.equipe2)}<br>
            <span class="aa-sub">${arb}</span>${it.msg ? `<div class="aa-msg">${esc(it.msg)}</div>` : ""}${conv}</li>`;
        })
        .join("")}</ul>
      <div class="aa-note">Les convocations ne sont pas envoyées automatiquement : utilisez le lien « Envoyer les convocations » sous chaque rencontre enregistrée, ou le bouton habituel de FBI.</div>`;

    body.querySelector("#aa-auto").onchange = (e) => {
      state.auto = e.target.checked;
      save();
    };
    body.querySelector("#aa-start").onclick = () => run();
    body.querySelector("#aa-stop").onclick = () => {
      running = false;
      if (manualResolve) manualResolve("stop");
    };
    body.querySelector("#aa-reset").onclick = () => {
      if (!confirm("Oublier ce fichier et son suivi ?")) return;
      state = { data: null, items: [] };
      save();
      render();
    };
    body.querySelectorAll("[data-conv]").forEach((a) => {
      a.onclick = async (e) => {
        e.preventDefault();
        const id = a.getAttribute("data-conv");
        if (!(await openRencontre(id))) return alert("Impossible d'ouvrir la rencontre dans FBI.");
        if (typeof window.afficherDestinatairesConvocation === "function") window.afficherDestinatairesConvocation();
      };
    });
    if (manualAsk) showAsk(manualAsk);
  }

  function readFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try {
        data = JSON.parse(reader.result);
      } catch (_) {
        return alert("Ce fichier n'est pas un JSON valide.");
      }
      if (data.format !== "alloarbitre-designations-fbi" || !Array.isArray(data.rencontres)) {
        return alert("Ce fichier ne vient pas de l'export « Exporter pour FBI » d'AlloArbitre.");
      }
      if (data.version !== 1) return alert("Version de fichier non prise en charge. Mettez l'extension à jour.");
      state = { data, auto: false, items: data.rencontres.map(() => ({ status: "todo", msg: "", fbiId: null })) };
      save();
      render();
    };
    reader.readAsText(file, "utf-8");
  }

  // ---------- validation manuelle ----------
  let manualAsk = null;
  function showAsk(ask) {
    const slot = body.querySelector("#aa-ask-slot");
    if (!slot) return;
    slot.innerHTML = `<div class="aa-ask"><b>Vérifiez la rencontre affichée dans FBI</b>
      <div class="aa-msg">${esc(ask.msg)}</div>
      <button class="aa-btn" data-a="save">Enregistrer et continuer</button>
      <button class="aa-btn sec" data-a="skip">Passer</button></div>`;
    slot.querySelectorAll("button").forEach((b) => (b.onclick = () => manualResolve && manualResolve(b.dataset.a)));
  }
  function askUser(msg) {
    manualAsk = { msg };
    render();
    return new Promise((resolve) => {
      manualResolve = (a) => {
        manualResolve = null;
        manualAsk = null;
        resolve(a);
      };
    });
  }

  // ---------- lecture du tableau de résultats FBI ----------
  async function readFbiRows() {
    const table = byId("rechercherRepartitionDesignationAjax");
    if (!table) return null;
    try {
      const dt = $(table).DataTable();
      if (dt.page.info().pages > 1) {
        const drawn = new Promise((r) => $(table).one("draw.dt", r));
        dt.page.len(1000).draw();
        await Promise.race([drawn, sleep(20000)]);
      }
    } catch (_) {
      /* on lit ce qui est affiché */
    }
    const rows = [];
    table.querySelectorAll("tbody tr").forEach((tr) => {
      const m = (tr.innerHTML.match(/afficherDesignation\((\d+)\)/) || [])[1];
      if (!m) return;
      const cells = [...tr.querySelectorAll("td")].map(text);
      const di = cells.findIndex((c) => /^\d{2}\/\d{2}\/\d{4}$/.test(c));
      if (di < 0) return;
      rows.push({
        id: m,
        equipe1: cells[di - 5] || "",
        equipe2: cells[di - 4] || "",
        date: cells[di],
        heure: (cells[di + 1] || "").replace("h", ":"),
      });
    });
    return rows;
  }

  function matchRow(r, rows) {
    if (r.fbiIdRencontre) return { id: String(r.fbiIdRencontre) };
    const cands = rows.filter((x) => x.date === frDate(r.date) && x.heure.slice(0, 5) === r.heure);
    const scored = cands
      .map((x) => ({ x, s: teamScore(x.equipe1, r.equipe1) + teamScore(x.equipe2, r.equipe2) }))
      .sort((a, b) => b.s - a.s);
    if (!scored.length) return null;
    const best = scored[0];
    const second = scored[1];
    if (best.s >= 1.2 && (!second || best.s - second.s >= 0.3)) return { id: best.x.id };
    if (scored.length === 1 && best.s >= 0.6) return { id: best.x.id };
    return null;
  }

  // ---------- saisie d'une rencontre ----------
  async function openRencontre(id) {
    if (typeof window.afficherDesignation !== "function") return false;
    window.afficherDesignation(id);
    const ok = await waitFor(() => val("idRencontre") === String(id) && byId("officielsNombre"), 20000);
    await sleep(600);
    return !!ok;
  }

  function officialLines() {
    const n = parseInt(val("officielsNombre"), 10) || 0;
    const lines = [];
    for (let i = 0; i < n; i++) {
      if (!byId("numLicence" + i)) continue;
      const sel = byId("fonction" + i);
      lines.push({
        i,
        num: val("numLicence" + i).trim(),
        nom: norm(val("nom" + i) || text(byId("tdNom" + i))),
        prenom: norm(val("prenom" + i) || text(byId("tdPrenom" + i))),
        fonction: sel && sel.selectedIndex >= 0 ? text(sel.options[sel.selectedIndex]) : "",
        ordre: val("ordre" + i),
      });
    }
    return lines;
  }

  function setFonctionArbitre(i) {
    const sel = byId("fonction" + i);
    if (!sel) return false;
    const opt = [...sel.options].find((o) => text(o).toLowerCase() === "arbitre");
    if (!opt) return false;
    $(sel).val(opt.value);
    try {
      $(sel).selectpicker("refresh");
    } catch (_) {
      /* selectpicker absent */
    }
    return true;
  }

  async function fillLine(i, arbitre, ordre) {
    if (!setFonctionArbitre(i)) throw new Error("fonction « Arbitre » introuvable dans FBI");
    byId("ordre" + i).value = String(ordre);
    byId("numLicence" + i).value = arbitre.numeroNational || arbitre.licence || "";
    window.verifierExistanceOfficiel(i);
    const ok = await waitFor(() => val("nom" + i), 12000);
    if (!ok) throw new Error(`${arbitre.nom} ${arbitre.prenom} : N° national refusé par FBI`);
    // calcul des kilomètres / indemnités (non bloquant)
    await waitFor(() => val("km" + i) !== "", 8000);
    await sleep(300);
  }

  function saveRencontre() {
    return new Promise((resolve) => {
      const data = $("#formDesignation").serialize();
      const done = (resp) => {
        const msg = String(resp ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        resolve(msg);
      };
      if (typeof window.postAjax === "function") {
        window.postAjax("enregistrerRepartitionDesignation.fbi?avecHistorisation=true", data, done);
      } else {
        $.post("enregistrerRepartitionDesignation.fbi?avecHistorisation=true", data).done(done).fail(() => done("échec de l'enregistrement"));
      }
    });
  }

  async function processOne(idx, rows) {
    const r = state.data.rencontres[idx];
    const it = state.items[idx];
    const set = (status, msg) => {
      it.status = status;
      it.msg = msg || "";
      save();
      render();
    };

    set("run", "");
    const found = matchRow(r, rows);
    if (!found) return set("notfound", "Rencontre non trouvée dans les résultats FBI (vérifiez la recherche : période, division, état).");
    it.fbiId = found.id;

    if (!(await openRencontre(found.id))) return set("err", "La fiche de désignation FBI ne s'est pas ouverte.");
    if (val("dateRencontre") && val("dateRencontre") !== frDate(r.date)) {
      return set("err", `Date différente dans FBI (${val("dateRencontre")}) : rencontre non modifiée.`);
    }

    const wanted = r.arbitres.slice().sort((a, b) => a.position - b.position);
    let lines = officialLines();
    const isSame = (l, a) =>
      (a.numeroNational && l.num === String(a.numeroNational)) ||
      (l.nom && l.nom === norm(a.nom) && l.prenom === norm(a.prenom));

    const toAdd = wanted.filter((a) => !lines.some((l) => isSame(l, a)));
    const others = lines.filter(
      (l) => l.num && l.fonction.toLowerCase() === "arbitre" && !wanted.some((a) => isSame(l, a))
    );
    if (!toAdd.length) return set("already", others.length ? `Autre(s) arbitre(s) aussi présent(s) dans FBI : ${others.map((o) => o.nom).join(", ")}` : "");

    const notes = [];
    if (others.length) {
      notes.push(`FBI a déjà d'autre(s) arbitre(s) : ${others.map((o) => `${o.nom} ${o.prenom}`).join(", ")}.`);
      if (state.auto) return set("skip", notes[0] + " Rencontre laissée telle quelle : à traiter à la main.");
    }

    try {
      const usedOrdres = new Set(lines.filter((l) => l.num && l.fonction.toLowerCase() === "arbitre").map((l) => String(l.ordre)));
      for (const a of toAdd) {
        lines = officialLines();
        let free = lines.find((l) => !l.num);
        if (!free) {
          window.ajouterLigneOfficiel();
          await sleep(400);
          lines = officialLines();
          free = lines.find((l) => !l.num);
          if (!free) throw new Error("impossible d'ajouter une ligne d'officiel");
        }
        let ordre = wanted.indexOf(a) + 1;
        while (usedOrdres.has(String(ordre))) ordre++;
        usedOrdres.add(String(ordre));
        await fillLine(free.i, a, ordre);
      }
    } catch (e) {
      return set("err", e.message);
    }

    const added = toAdd.map((a) => `${a.nom} ${a.prenom}`).join(", ");
    if (!state.auto) {
      set("wait", `Ajouté(s) : ${added}. ${notes.join(" ")}`);
      const action = await askUser(`${frDate(r.date)} ${r.heure} · ${r.equipe1} – ${r.equipe2}. Ajouté(s) : ${added}. ${notes.join(" ")}`);
      if (action === "stop") return set("todo", "");
      if (action === "skip") return set("skip", "Passée sans enregistrer.");
    }

    const err = await saveRencontre();
    if (err) return set("err", `FBI a refusé l'enregistrement : ${err.slice(0, 300)}`);
    if (typeof window.rafraichirOfficielsRencontre === "function") window.rafraichirOfficielsRencontre();
    set("ok", `Ajouté(s) : ${added}.`);
  }

  async function run() {
    if (running) return;
    if (!$ || typeof window.afficherDesignation !== "function") {
      return alert("Ouvrez la page FBI « Désignation » (Rechercher une rencontre pour la désignation).");
    }
    const rows = await readFbiRows();
    const needSearch = state.data.rencontres.some((r) => !r.fbiIdRencontre);
    if (needSearch && (!rows || !rows.length)) {
      return alert(
        `Lancez d'abord la recherche dans FBI sur la période du ${frDate(state.data.periode.du)} au ${frDate(state.data.periode.au)} (tous états), puis cliquez à nouveau sur « Démarrer ».`
      );
    }
    running = true;
    render();
    try {
      for (let i = 0; i < state.items.length && running; i++) {
        if (["ok", "already"].includes(state.items[i].status)) continue;
        await processOne(i, rows || []);
      }
    } finally {
      running = false;
      manualAsk = null;
      save();
      render();
    }
  }

  // si la page a été rechargée en pleine saisie
  state.items.forEach((it) => {
    if (it.status === "run" || it.status === "wait") it.status = "todo";
  });
  render();
})();
