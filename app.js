(function () {
  "use strict";

  var D = { cfg: null, atl: {}, res: {}, ini: {} };
  var filtro = "";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
    return parent;
  }
  function getJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url);
      return r.json();
    });
  }

  /* ---------- Motor da chave ---------- */
  function pow2(n) { var s = 2; while (s < n) s *= 2; return s; }
  function seedOrder(S) {
    var o = [1, 2];
    while (o.length < S) {
      var m = o.length * 2 + 1, nx = [];
      o.forEach(function (s, i) { if (i % 2 === 0) nx.push(s, m - s); else nx.push(m - s, s); });
      o = nx;
    }
    return o;
  }
  function isBye(v) { return typeof v === "string" && /^\s*bye\s*$/i.test(v); }
  function info(cat) {
    var pl = D.atl[cat.id] || [];
    // Modo posições: a lista já vem na ordem da chave, com "BYE" nas vagas vazias
    var slots = pl.length > 1 && pl.some(isBye);
    var n = slots ? pl.filter(function (v) { return v && !isBye(v); }).length : (pl.length || cat.n);
    var S = slots ? pow2(pl.length) : pow2(n);
    return { cat: cat, pl: pl, n: n, S: S, R: Math.round(Math.log(S) / Math.LN2), byes: S - n, order: seedOrder(S), hasPlayers: pl.length > 0, slots: slots };
  }
  function slotP(I, pos) {
    var v = I.pl[pos - 1];
    if (v === undefined || isBye(v)) return { bye: true };
    return v ? { name: v, seed: pos } : null;
  }
  function seedP(I, seed) {
    if (seed > I.n) return { bye: true };
    var nm = I.pl[seed - 1];
    return nm ? { name: nm, seed: seed } : null;
  }
  function resKey(I, r, k) { return I.cat.id + "|r" + (r + 1) + "-" + k; }
  function part(I, r, k) {
    if (r === 0) {
      if (I.slots) return [slotP(I, 2 * k - 1), slotP(I, 2 * k)];
      return [seedP(I, I.order[2 * k - 2]), seedP(I, I.order[2 * k - 1])];
    }
    return [winner(I, r - 1, 2 * k - 1), winner(I, r - 1, 2 * k)];
  }
  function winner(I, r, k) {
    var p = part(I, r, k), A = p[0], B = p[1];
    if (A && A.bye && B && B.bye) return { bye: true };
    if (A && A.bye) return B;
    if (B && B.bye) return A;
    var m = D.res[resKey(I, r, k)];
    var w = wOf(m);
    if (w === "a") return A;
    if (w === "b") return B;
    return null;
  }
  function roundName(I, r) {
    var m = I.S / Math.pow(2, r + 1);
    if (m === 1) return "Final";
    if (m === 2) return "Semifinal";
    if (r === 0 && I.byes > 0) return "Pré-rodada";
    if (m === 4) return "Quartas";
    if (m === 8) return "Oitavas";
    return "1ª rodada";
  }
  function gameNums(I) {
    var map = {}, n = 0;
    for (var r = 0; r < I.R; r++) {
      var count = I.S / Math.pow(2, r + 1);
      for (var k = 1; k <= count; k++) {
        var p = part(I, r, k);
        if ((p[0] && p[0].bye) || (p[1] && p[1].bye)) continue;
        map[resKey(I, r, k)] = ++n;
      }
    }
    return map;
  }
  function srcNum(I, nums, r, k) {
    var key = resKey(I, r, k);
    if (nums[key]) return nums[key];
    if (r === 0) return 0;
    var p = part(I, r, k);
    if (p[0] && p[0].bye) return srcNum(I, nums, r - 1, 2 * k);
    if (p[1] && p[1].bye) return srcNum(I, nums, r - 1, 2 * k - 1);
    return 0;
  }
  function pendLabel(I, nums, r, k, side) {
    if (r === 0) return "";
    var n = srcNum(I, nums, r - 1, 2 * k - 1 + side);
    return n ? "Vencedor do Jogo " + n : "";
  }
  function numPos(I, p, idx) {
    if (I.slots) return p && !p.bye ? idx + 1 : 0;
    return I.order[idx] <= I.n ? I.order[idx] : 0;
  }
  function placar(m) { return ((m && (m.p || m.sa)) || "").trim(); }
  function sets(m) {
    var p = placar(m).replace(/[xX\-]/g, "/").replace(/,/g, " ");
    if (!p) return [];
    return p.split(/\s+/).filter(Boolean).map(function (s) {
      var x = s.split("/");
      return [x[0] || "", (x[1] || "")];
    });
  }
  function wOf(m) {
    if (!m) return "";
    if (m.w === "a" || m.w === "b") return m.w;
    var ga = 0, gb = 0;
    sets(m).forEach(function (s) {
      var a = parseInt(s[0], 10), b = parseInt(s[1], 10);
      if (isNaN(a) || isNaN(b)) return;
      if (a > b) ga++; else if (b > a) gb++;
    });
    return ga > gb ? "a" : (gb > ga ? "b" : "");
  }
  function lado(m, i) {
    return sets(m).map(function (s) { return s[i]; }).join("  ");
  }
  function catById(id) {
    for (var i = 0; i < D.cfg.categorias.length; i++) if (D.cfg.categorias[i].id === id) return D.cfg.categorias[i];
    return null;
  }

  /* ---------- Chave ---------- */
  function rowEl(p, score, state, fb, num) {
    var cls = "row";
    var label;
    if (p && p.bye) { cls += " bye"; label = "BYE"; }
    else if (p && p.name) { label = p.name; }
    else { cls += " tbd"; label = fb || "A definir"; }
    if (state) cls += " " + state;
    var d = el("div", cls);
    add(d, el("span", "seed", num ? String(num) : ""), el("span", "name", label), el("span", "score", score || ""));
    return d;
  }

  function bracketEl(I) {
    var wrap = el("div", "bracket");
    wrap.style.setProperty("--n1", String(I.S / 2));
    var nums = gameNums(I);
    for (var r = 0; r < I.R; r++) {
      var rd = el("section", "round");
      var h = el("h3", null, roundName(I, r));
      rd.appendChild(h);
      var slots = el("div", "slots");
      var count = I.S / Math.pow(2, r + 1);
      for (var k = 1; k <= count; k++) {
        var p = part(I, r, k);
        var m = D.res[resKey(I, r, k)] || {};
        var slot = el("div", "slot " + (k % 2 === 1 ? "top" : "bot"));
        var card = el("div", "match");
        card.appendChild(rowEl(p[0], lado(m, 0), wOf(m) === "a" ? "win" : (wOf(m) === "b" ? "lose" : ""), pendLabel(I, nums, r, k, 0), r === 0 ? numPos(I, p[0], 2 * k - 2) : 0));
        card.appendChild(rowEl(p[1], lado(m, 1), wOf(m) === "b" ? "win" : (wOf(m) === "a" ? "lose" : ""), pendLabel(I, nums, r, k, 1), r === 0 ? numPos(I, p[1], 2 * k - 1) : 0));
        var gn = nums[resKey(I, r, k)];
        if (gn) {
          var mt = el("div", "meta");
          var when = [];
          if (m.t) {
            var tk = m.t.trim().split(/\s+/);
            when.push(tk.slice(0, 2).join(" ") + (tk[2] ? " · " + tk[2] : ""));
          }
          var wt = el("span", "mwhen" + (when.length ? "" : " tbd"), when.length ? when.join(" · ") : "Dia e horário a definir");
          add(mt, el("b", "mnum", "Jogo " + gn), wt);
          card.insertBefore(mt, card.firstChild);
        }
        slot.appendChild(card);
        slots.appendChild(slot);
      }
      rd.appendChild(slots);
      wrap.appendChild(rd);
    }
    return wrap;
  }

  function oferEl(aba) {
    var nomes = (D.ini && D.ini.oferecimento && D.ini.oferecimento[aba]) || [];
    var ps = (D.ini && D.ini.patrocinadores) || [];
    var box = el("div", "ofer ofer-" + aba);
    var logos = el("span", "ofer-logos");
    nomes.forEach(function (n) {
      var s = ps.filter(function (x) { return x.nome === n; })[0];
      if (!s) return;
      var src = s.logoEscuro || s.logo;
      var item;
      if (typeof src === "string" && /^logos\//.test(src)) {
        item = el("img");
        item.src = src; item.alt = s.nome;
      } else item = el("b", null, s.nome);
      if (typeof s.site === "string" && /^https:\/\//.test(s.site)) {
        var a = el("a"); a.href = s.site; a.target = "_blank"; a.rel = "noopener";
        a.appendChild(item); item = a;
      }
      logos.appendChild(item);
    });
    if (!logos.childNodes.length) return null;
    add(box, el("span", "ofer-txt", "oferecido por"), logos);
    return box;
  }
  function addOfer(aba) { var o = oferEl(aba); if (o) $("app").appendChild(o); }

  /* Botão "Quero me inscrever": só aparece quando há um número em inicio.json > info.inscricao.whatsapp */
  function waLink(cat) {
    var ins = D.ini && D.ini.info && D.ini.info.inscricao;
    if (!ins) return "";
    var n = String(ins.whatsapp || "").replace(/\D/g, "");
    if (n.length < 10) return "";
    if (n.length <= 11) n = "55" + n;
    var msg = "Olá! Quero me inscrever no " + ((D.cfg && D.cfg.evento) || "Open de Verão") + (cat ? " na categoria " + cat.nome : "") + ".";
    return "https://wa.me/" + n + "?text=" + encodeURIComponent(msg);
  }
  function waBtn(cat, cls) {
    var href = waLink(cat);
    if (!href) return null;
    var ins = D.ini.info.inscricao;
    var a = el("a", "btn " + (cls || ""), ins.botao || "Quero me inscrever");
    a.href = href; a.target = "_blank"; a.rel = "noopener";
    return a;
  }
  /* "Atualizado em …": preenchido em resultados.json > atualizado sempre que o placar muda */
  function atualizEl() {
    var t = String(D.atualizado || "").trim();
    return t ? el("p", "atualiz", "Atualizado em " + t) : null;
  }

  function catPicker(cat, prefix) {
    var cats = D.cfg.categorias;
    var bar = el("div", "pickbar");
    var lab = el("label", null, "Categoria");
    lab.setAttribute("for", "catsel");
    var sel = el("select");
    sel.id = "catsel";
    D.cfg.fins.forEach(function (f) {
      var og = el("optgroup");
      og.label = f.rotulo || (f.titulo + " · " + f.datas);
      cats.filter(function (c) { return c.fim === f.n; }).forEach(function (c) {
        var o = el("option", null, c.nome);
        o.value = c.id;
        if (c.id === cat.id) o.selected = true;
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
    sel.addEventListener("change", function () { location.hash = "#" + prefix + sel.value; });
    add(bar, lab, sel);
    return bar;
  }

  function renderInscritos(id) {
    var app = $("app");
    app.textContent = "";
    addOfer("inscritos");
    var cat = catById(id) || D.cfg.categorias[0];
    app.appendChild(catPicker(cat, "inscritos-"));
    var lista = ((D.insc && D.insc[cat.id]) || []).slice().sort(function (x, y) {
      return String(x).localeCompare(String(y), "pt-BR", { sensitivity: "base" });
    });
    var dupla = cat.tipo === "Duplas";
    var head = el("div", "cathead");
    head.appendChild(el("h2", null, cat.nome));
    var n = lista.length;
    head.appendChild(el("p", "catsub", n === 0 ? "Nenhuma inscrição publicada ainda." :
      n + (dupla ? (n === 1 ? " dupla inscrita" : " duplas inscritas") : (n === 1 ? " atleta inscrito" : " atletas inscritos"))));
    var wb = waBtn(cat, "wa");
    if (wb) head.appendChild(wb);
    app.appendChild(head);
    if (n) {
      var ol = el("ol", "inscritos");
      lista.forEach(function (nm) {
        var li = el("li");
        var sp = el("span");
        String(nm).split(" / ").forEach(function (part, i) {
          if (i) sp.appendChild(document.createTextNode(" / "));
          if (/^a definir$/i.test(part.trim())) sp.appendChild(el("em", "adef", "A definir"));
          else sp.appendChild(document.createTextNode(part));
        });
        li.appendChild(sp);
        ol.appendChild(li);
      });
      app.appendChild(ol);
    }
  }

  function renderChaves(id) {
    var app = $("app");
    app.textContent = "";
    addOfer("chaves");
    var cats = D.cfg.categorias;
    var cat = catById(id) || cats[0];
    var I = info(cat);

    app.appendChild(catPicker(cat, ""));

    var head = el("div", "cathead");
    head.appendChild(el("h2", null, cat.nome));
    var un = cat.tipo === "Duplas" ? " duplas" : " atletas";
    head.appendChild(el("p", "dica", "Arraste para o lado para ver as próximas fases."));
    add(head, atualizEl());
    app.appendChild(head);
    var sc = el("div", "scroller");
    sc.setAttribute("role", "region");
    sc.setAttribute("aria-label", "Chave " + cat.nome);
    sc.tabIndex = 0;
    sc.appendChild(bracketEl(I));
    app.appendChild(sc);
    regEl(app);
  }

  function regEl(app) {
    var R = D.reg; if (!R || !R.secoes) return;
    var s = el("section", "bloco reg");
    s.id = "regulamento";
    s.appendChild(el("h3", null, "Regulamento"));
    R.secoes.forEach(function (sec) {
      var d = el("details");
      d.appendChild(el("summary", null, sec.n + ". " + sec.titulo));
      sec.itens.forEach(function (it) {
        var p = el("p", "ri ri-" + it.tipo);
        if (it.n) add(p, el("b", null, it.n + ". "));
        p.appendChild(document.createTextNode(it.tipo === "b" ? "– " + it.t : it.t));
        d.appendChild(p);
      });
      s.appendChild(d);
    });
    app.appendChild(s);
  }

  /* ---------- Jogos ---------- */
  var diaSel = "";
  function dateKey(t) {
    var tk = t.trim().split(/\s+/);
    var d = (tk[1] || "").split("/");
    return (parseInt(d[1], 10) || 0) * 100 + (parseInt(d[0], 10) || 0);
  }
  function nameOf(p, fb) { return p && p.bye ? "BYE" : (p && p.name ? p.name : (fb || "A definir")); }

  function allGames() {
    var out = [];
    Object.keys(D.res).forEach(function (key) {
      var m = D.res[key];
      if (!m.t) return;
      var parts = key.split("|");
      var cat = catById(parts[0]);
      if (!cat) return;
      var mm = /^r(\d+)-(\d+)$/.exec(parts[1]);
      if (!mm) return;
      var r = parseInt(mm[1], 10) - 1, k = parseInt(mm[2], 10);
      var I = info(cat);
      var p = part(I, r, k);
      var tk = m.t.trim().split(/\s+/);
      var nums = gameNums(I);
      out.push({
        num: nums[key] || 0,
        cat: cat, rodada: roundName(I, r), a: nameOf(p[0], pendLabel(I, nums, r, k, 0)), b: nameOf(p[1], pendLabel(I, nums, r, k, 1)),
        day: tk.slice(0, 2).join(" "), time: tk[2] || "", dk: dateKey(m.t),
        q: m.q || 0, sa: placar(m), w: wOf(m)
      });
    });
    out.sort(function (x, y) {
      return x.dk - y.dk || (x.time < y.time ? -1 : x.time > y.time ? 1 : 0) || x.q - y.q;
    });
    return out;
  }

  function diaLabel(n) {
    return n.replace(/^(Segunda|Terça|Quarta|Quinta|Sexta)\b/, "$1-feira");
  }
  function diaList() {
    var out = [];
    D.cfg.fins.forEach(function (f) {
      (f.dias || []).forEach(function (d) {
        var m = /(\d{2}\/\d{2})/.exec(d.nome);
        if (m) out.push({ key: m[1], label: m[1] + " - " + diaLabel(d.nome).replace(/\s*\d{2}\/\d{2}\s*/, "").trim(), fim: f });
      });
    });
    return out;
  }
  function renderJogos() {
    var app = $("app");
    app.textContent = "";
    addOfer("jogos");
    var au = atualizEl();
    if (au) app.appendChild(au);
    var dias = diaList();
    var dbox = el("div", "pickbar");
    var dlab = el("label", null, "Dia");
    dlab.setAttribute("for", "diasel");
    var dsel = el("select");
    dsel.id = "diasel";
    var o0 = el("option", null, "Todos os dias");
    o0.value = "";
    dsel.appendChild(o0);
    dias.forEach(function (d) {
      var o = el("option", null, d.label);
      o.value = d.key;
      dsel.appendChild(o);
    });
    dsel.value = diaSel;
    if (dsel.value !== diaSel) { diaSel = ""; dsel.value = ""; }
    dsel.addEventListener("change", function () { diaSel = dsel.value; draw(); });
    add(dbox, dlab, dsel);
    app.appendChild(dbox);
    var box = el("div", "searchbox");
    var lab = el("label", null, "Buscar atleta ou categoria");
    lab.setAttribute("for", "busca");
    var inp = el("input");
    inp.type = "search";
    inp.id = "busca";
    inp.value = filtro;
    inp.placeholder = "Digite um nome";
    add(box, lab, inp);
    app.appendChild(box);
    var list = el("div", "gamelist");
    app.appendChild(list);

    function draw() {
      list.textContent = "";
      var q = filtro.trim().toLowerCase();
      var games = allGames().filter(function (g) {
        if (diaSel && g.day.split(" ")[1] !== diaSel) return false;
        if (!q) return true;
        return (g.a + " " + g.b + " " + g.cat.nome).toLowerCase().indexOf(q) >= 0;
      });
      if (!games.length) {
        list.appendChild(el("p", "note", (q || diaSel) ? "Nenhum jogo encontrado para esse filtro." : "A programação dos jogos será publicada aqui."));
        return;
      }
      var lastDay = null, lastTime = null, daySec = null;
      games.forEach(function (g) {
        if (g.day !== lastDay) {
          daySec = el("section", "day");
          var dd = dias.filter(function (x) { return x.key === g.day.split(" ")[1]; })[0];
          daySec.appendChild(el("h3", null, dd ? dd.label : g.day));
          list.appendChild(daySec);
          lastDay = g.day; lastTime = null;
        }
        if (g.time !== lastTime) {
          daySec.appendChild(el("p", "time", g.time));
          lastTime = g.time;
        }
        var row = el("div", "game");
        add(row, el("span", "gcat", g.cat.nome + " · " + g.rodada + (g.num ? " · Jogo " + g.num : "")));
        var vs = el("span", "vs");
        var na = el("span", g.w === "a" ? "w" : "", g.a);
        var nb = el("span", g.w === "b" ? "w" : "", g.b);
        add(vs, na, el("em", null, " x "), nb);
        row.appendChild(vs);
        if (g.sa) row.appendChild(el("span", "gscore", g.sa));
        daySec.appendChild(row);
      });
    }
    inp.addEventListener("input", function () { filtro = inp.value; draw(); });
    draw();
  }

  /* ---------- Circuito ---------- */
  function renderCircuito() {
    var app = $("app");
    app.textContent = "";
    app.appendChild(circuitoEl());
    var C = D.circ || {};
    if ((C.categorias || []).length) {
      var sc = secao("Categorias do circuito", "ccats");
      var ul = el("ul", "chips");
      C.categorias.forEach(function (n) { ul.appendChild(el("li", null, n)); });
      sc.appendChild(ul);
      app.appendChild(sc);
    }
    if ((C.pontos || []).length) {
      var s = secao("Pontuação", "pontos");
      if (C.pontosTexto) s.appendChild(el("p", "ptexto", C.pontosTexto));
      var t = el("table", "ptab");
      var tb = el("tbody");
      C.pontos.forEach(function (r) {
        var tr = el("tr");
        add(tr, el("th", null, r[0]), el("td", null, String(r[1]).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " pts"));
        tb.appendChild(tr);
      });
      t.appendChild(tb);
      s.appendChild(t);
      app.appendChild(s);
    }
    var V = C.vantagens;
    if (V) {
      var v = el("section", "vant");
      v.appendChild(el("h3", null, V.titulo || ""));
      if (V.lead) v.appendChild(el("p", "lead", V.lead));
      (V.paragrafos || []).forEach(function (t) { v.appendChild(el("p", null, t)); });
      if (V.subtitulo) v.appendChild(el("h4", null, V.subtitulo));
      (V.paragrafos2 || []).forEach(function (t) { v.appendChild(el("p", null, t)); });
      if ((V.contatos || []).length) {
        var ul = el("ul", "contatos");
        V.contatos.forEach(function (c) {
          var li = el("li");
          li.appendChild(el("b", null, c.cidade || ""));
          (c.itens || []).forEach(function (x) {
            var row = el("div", "ct");
            var tel = el("a", null, x[1]); tel.href = "tel:+55" + x[1].replace(/\D/g, "");
            add(row, el("span", null, x[0]), tel);
            li.appendChild(row);
          });
          ul.appendChild(li);
        });
        v.appendChild(ul);
      }
      if (V.nota) v.appendChild(el("p", "nota", V.nota));
      app.appendChild(v);
    }
  }
  function circuitoEl() {
    var C = D.circ || {};
    var b = el("section", "bloco circ");
    var l1 = el("img", "circ-logo"); l1.src = "logos/sicoob.png"; l1.alt = "Circuito Sicoob de Tênis"; l1.loading = "lazy";
    var l2 = el("img", "circ-logo escuro"); l2.src = "logos/sicoob-branco.png"; l2.alt = ""; l2.loading = "lazy";
    add(b, l1, l2);
    if (C.selo) b.appendChild(el("p", "selo", C.selo));
    var et = C.etapas || [];
    if (et.length) {
      var ul = el("ul", "etapas");
      et.forEach(function (e) {
        var li = el("li", e.atual ? "atual" : "");
        add(li, el("b", null, e.nome || ""), el("span", null, [e.datas, e.local].filter(Boolean).join(" · ")));
        ul.appendChild(li);
      });
      b.appendChild(ul);
    } else {
      b.appendChild(el("p", "note", "Etapas em breve."));
    }
    return b;
  }

  function renderSpons() {
    var box = $("spons");
    box.textContent = "";
    var spons = (D.ini && D.ini.patrocinadores) || [];
    var ps = el("section", "bloco spons");
    var algum = spons.length > 0;
    TIERS.forEach(function (t) {
      var lista = spons.filter(function (s) { return (s.cota || "").toLowerCase() === t.k; });
      if (algum && !lista.length) return;
      var row = el("div", "tier " + t.k);
      var slots = el("div", "slotsrow");
      if (lista.length) {
        lista.forEach(function (s) { slots.appendChild(slotEl(s, t.k)); });
      } else {
        for (var i = 0; i < t.ph; i++) slots.appendChild(slotEl(null, t.k));
      }
      row.appendChild(slots);
      ps.appendChild(row);
    });
    box.appendChild(ps);
  }

  /* ---------- Início ---------- */
  var TIERS = [
    { k: "platinum", nome: "Platinum", ph: 1 },
    { k: "ouro", nome: "Ouro", ph: 2 },
    { k: "prata", nome: "Prata", ph: 4 },
    { k: "bronze", nome: "Bronze", ph: 4 }
  ];

  function slotEl(s, tier) {
    var link = s && typeof s.site === "string" && /^https:\/\//.test(s.site);
    var box = el(link ? "a" : "div", "logo " + tier + (s ? "" : " vazio"));
    if (link) { box.href = s.site; box.target = "_blank"; box.rel = "noopener"; }
    if (s && typeof s.logo === "string" && /^logos\//.test(s.logo)) {
      var img = el("img");
      img.src = s.logo;
      img.alt = s.nome || "Patrocinador";
      img.loading = "lazy";
      box.appendChild(img);
      if (typeof s.logoEscuro === "string" && /^logos\//.test(s.logoEscuro)) {
        img.className = "claro";
        var im2 = el("img", "escuro");
        im2.src = s.logoEscuro; im2.alt = ""; im2.loading = "lazy";
        box.appendChild(im2);
      }
    } else {
      box.appendChild(el("span", null, s ? s.nome : "Logo"));
    }
    return box;
  }

  function secao(titulo, cls) {
    var s = el("section", "bloco" + (cls ? " " + cls : ""));
    s.appendChild(el("h3", null, titulo));
    return s;
  }

  function renderInicio() {
    var app = $("app");
    app.textContent = "";
    var I = D.ini || {};
    var spons = I.patrocinadores || [];

    var inf = I.info;
    if (inf) {
      var sinf = secao("Informações gerais");
      var gi = el("div", "cards info");
      var ic = {
        local: '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/>',
        datas: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
        regulamento: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
        inscricao: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>'
      };
      ["local", "datas", "inscricao", "regulamento"].forEach(function (k) {
        var it = inf[k]; if (!it) return;
        // O card de inscrições só aparece quando tem valor, prazo ou WhatsApp preenchidos
        if (k === "inscricao" && !it.texto && !(it.linhas || []).length && !waLink(null)) return;
        var c = el("article", "card atr inf");
        var vis = el("div", "atr-vis");
        vis.innerHTML = '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ic[k] + '</svg>';
        var txt = el("div", "atr-txt");
        txt.appendChild(el("h4", null, it.titulo));
        if (it.texto) txt.appendChild(el("p", "forte", it.texto));
        if (it.sub) txt.appendChild(el("p", null, it.sub));
        (it.linhas || []).forEach(function (l) {
          var p = el("p", "linha"); add(p, el("b", null, l[0]), document.createTextNode(" · " + l[1]));
          if (l[2]) p.appendChild(el("span", "ini", l[2]));
          txt.appendChild(p);
        });
        if ((it.regras || []).length) {
          var ul = el("ul", "regras");
          it.regras.forEach(function (r) { ul.appendChild(el("li", null, r)); });
          txt.appendChild(ul);
        }
        if (k === "inscricao") { add(txt, waBtn(null, "")); }
        else if (it.botao && it.link) {
          var a = el("a", "btn", it.botao); a.href = it.link;
          if (!/^#/.test(it.link)) { a.target = "_blank"; a.rel = "noopener"; }
          txt.appendChild(a);
        }
        add(c, vis, txt); gi.appendChild(c);
      });
      sinf.appendChild(gi);
      app.appendChild(sinf);
    }

    var oque = secao("Para comer");
    var itens = I.oque || [];
    if (itens.length) {
      var g = el("div", "cards");
      itens.forEach(function (it) {
        var c = el("article", "card atr");
        var vis = el("div", "atr-vis" + (it.fundo === "branco" ? " branco" : ""));
        if (typeof it.logo === "string" && /^logos\//.test(it.logo)) {
          var im = el("img"); im.src = it.logo; im.alt = it.titulo || ""; im.loading = "lazy"; vis.appendChild(im);
        } else if (it.icone === "talheres") {
          vis.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 2v8M4.5 2v5.5a2.5 2.5 0 0 0 5 0V2M7 10v12"/><path d="M17 2c-2 1.5-3 4-3 7v3h3v10"/></svg>';
        }
        var txt = el("div", "atr-txt");
        add(txt, el("h4", null, it.titulo || ""), it.texto ? el("p", null, it.texto) : null);
        add(c, vis, txt);
        if (it.canto) { c.classList.add("tem-canto"); c.appendChild(el("span", "atr-canto", it.canto)); }
        g.appendChild(c);
      });
      oque.appendChild(g);
    } else {
      oque.appendChild(el("p", "note", "Em breve."));
    }
    app.appendChild(oque);


  }

  /* ---------- Rotas ---------- */
  function setNav(route) {
    var map = { inicio: "nav-inicio", jogos: "nav-jogos" };
    if (route === "inscritos" || route.indexOf("inscritos-") === 0) route = "inscritos";
    map.inscritos = "nav-inscritos";
    map.circuito = "nav-circuito";
    ["nav-inicio", "nav-inscritos", "nav-chaves", "nav-jogos", "nav-circuito"].forEach(function (id) {
      var a = $(id);
      a.classList.remove("on");
      a.removeAttribute("aria-current");
    });
    var id = map[route] || "nav-chaves";
    $(id).classList.add("on");
    $(id).setAttribute("aria-current", "page");
  }
  function route() {
    if (!D.cfg) return;
    var h = (location.hash || "").replace("#", "") || "inicio";
    setNav(h);
    var R = document.documentElement;
    if (h === "circuito") {
      if (!R.hasAttribute("data-aba")) R.setAttribute("data-tema-orig", R.getAttribute("data-theme") || "");
      R.setAttribute("data-aba", "circuito");
      R.setAttribute("data-theme", "dark");
    } else if (R.hasAttribute("data-aba")) {
      var o = R.getAttribute("data-tema-orig");
      R.removeAttribute("data-aba"); R.removeAttribute("data-tema-orig");
      if (o) R.setAttribute("data-theme", o); else R.removeAttribute("data-theme");
    }
    if (h === "inicio") renderInicio();
    else if (h === "jogos") renderJogos();
    else if (h === "circuito") renderCircuito();
    else if (h === "inscritos") renderInscritos(null);
    else if (h.indexOf("inscritos-") === 0) renderInscritos(h.slice(10));
    else if (h === "regulamento") { renderChaves(null); var rg = $("regulamento"); if (rg) { setTimeout(function () { rg.scrollIntoView(); }, 0); return; } }
    else renderChaves(h === "chaves" ? null : h);
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);
  Promise.all([
    getJSON("data/categorias.json"),
    getJSON("data/atletas.json"),
    getJSON("data/resultados.json"),
    getJSON("data/inicio.json"),
    getJSON("data/inscritos.json").catch(function () { return {}; }),
    getJSON("data/circuito.json").catch(function () { return {}; }),
    getJSON("data/regulamento.json").catch(function () { return {}; })
  ]).then(function (res) {
    D.reg = res[6] || {};
    D.insc = res[4] || {};
    D.circ = res[5] || {};
    D.ini = res[3] || {};
    setTimeout(renderSpons, 0);
    D.cfg = res[0];
    D.cfg.categorias = (D.cfg.categorias || []).filter(function (c) { return !c.oculta; });
    D.atl = res[1] || {};
    D.atualizado = res[2].atualizado || "";
    (res[2].jogos || []).forEach(function (j) {
      if (j && j.c && j.m) D.res[j.c + "|" + j.m] = j;
    });
    var ft = $("foot");
    ft.textContent = "";
    var fl = el("img", "foot-logo");
    fl.src = "logos/gtc.png";
    fl.alt = D.cfg.local;
    fl.width = 900; fl.height = 205;
    add(ft, fl);
    route();
  }).catch(function () {
    $("app").textContent = "";
    $("app").appendChild(el("p", "note", "Não foi possível carregar os dados agora. Recarregue a página em instantes."));
  });
})();
