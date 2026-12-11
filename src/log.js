// Registro de diagnóstico (log).
// - Sempre guarda as últimas linhas na memória (some ao fechar o app).
// - Com "Gravação do log = Sempre ativo", grava também em arquivo: TELA_DESCANSO/descanso.log. Na primeira gravação de cada dia o arquivo
//   anterior vira descanso.ontem.log (fica só essa cópia). Se a pasta não aceitar gravação, usa a memória privada do app.
// - Gera páginas de QR Code com o texto do log, para ler no celular.
// Nada aqui pode derrubar o app: tudo é protegido por try/catch.
(function () {
  window.Descanso = window.Descanso || {};
  var VERSAO = '1.0.2', ARQ = 'descanso.log', ARQ_ONTEM = 'descanso.ontem.log';
  var MAX = 600, LIM = 300, MAX_ARQ = 1048576, PAG = 600, MAX_PAG = 10, SEMENTE = 200;
  var NIV = { erros: 'E', avisos: 'EA', completo: 'EAI' };   // letras de gravidade que cada nível deixa passar (C = cabeçalho, passa sempre)
  var cfg = { logModo: 'desligado', logNivel: 'avisos' };
  var anel = [], pendentes = [], cab = [], resumoCab = '', seq = 0, fila = 0, cont = { E: 0, A: 0 }, inicio = '';
  var alvo = null, arq = null, falhou = false, falhas = 0, timer = null, cadeia = Promise.resolve(), diaArq = '', tam = 0;
  var Log = {};

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dia(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hora(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function texto(m) { var s = (m && m.message) ? m.message : String(m); return s.replace(/\s+/g, ' ').slice(0, LIM); }
  function msg(e) { return e ? (((e.name && e.name !== 'Error') ? e.name + ': ' : '') + (e.message || e.codigo || '')) || String(e) : 'erro'; }
  function bytes(s) { return unescape(encodeURIComponent(s)).length; }
  function passa(s) { return s === 'C' || NIV[cfg.logNivel].indexOf(s) >= 0; }
  function modo(c) { return c && (c.logModo === 'sempre' || c.logModo === 'nunca') ? c.logModo : 'desligado'; }
  function p(fn) { return window.Descanso.Pastas.esperar(fn); }   // mesma espera com limite de tempo das outras leituras de arquivo

  // ---------- memória ----------
  function descartar() {   // anel cheio: sai primeiro a informação mais antiga; erros e avisos ficam
    for (var i = 0; i < anel.length; i++) if (anel[i].s === 'I') { anel.splice(i, 1); return; }
    anel.shift();
  }
  function enfileirar(e) {
    fila = e.n;
    if (!passa(e.s)) return;
    pendentes.push(e.l);
    if (pendentes.length > MAX) pendentes.shift();
    agendar(e.s === 'E');
  }
  function ent(s, l) {
    var e = { n: ++seq, s: s, l: l };
    anel.push(e);
    if (anel.length > MAX) descartar();
    if (cfg.logModo === 'sempre') enfileirar(e);
    return e;
  }
  function add(s, m) {
    if (cfg.logModo === 'nunca') return;   // log desativado: nada é registrado
    try {
      var d = new Date();
      ent(s, dia(d) + ' ' + hora(d) + ' ' + s + ' ' + texto(m));   // 20 caracteres de data e hora, depois a letra da gravidade
      if (s === 'E' || s === 'A') cont[s]++;
    } catch (e) { /* o log nunca derruba o app */ }
  }

  // ---------- arquivo ----------
  function listar(dir) { return p(function (ok, err) { dir.listFiles(ok, err); }); }
  function diaDe(f, hoje) { return (f.modified instanceof Date && !isNaN(f.modified)) ? dia(f.modified) : hoje; }
  async function abrirArquivo(dir) {
    if (arq) return arq;
    try { arq = dir.createFile(ARQ); }
    catch (e) {   // já existe
      var kids = await listar(dir);
      for (var k = 0; k < kids.length; k++) if (!kids[k].isDirectory && kids[k].name === ARQ) arq = kids[k];
      if (!arq) throw e;
    }
    return arq;
  }
  async function anexar(dir, txt) {
    var f = await abrirArquivo(dir);
    var s = await p(function (ok, err) { f.openStream('a', ok, err, 'UTF-8'); });
    try { if (txt) s.write(txt); } finally { try { s.close(); } catch (e) { /* já fechado */ } }
  }
  async function rotacionar(dir) {   // o log de hoje vira o de ontem (substitui o que já era de ontem)
    try { await p(function (ok, err) { dir.moveTo(dir.fullPath + '/' + ARQ, dir.fullPath + '/' + ARQ_ONTEM, true, ok, err); }); }
    catch (e) { add('A', 'Não consegui guardar o log de ontem: ' + msg(e)); }
  }
  function semear(t) {   // linhas de execuções anteriores de hoje entram na frente da memória, para "Ver o log" mostrar o que veio antes
    var ls = String(t).split(/\r?\n/).filter(Boolean).slice(-SEMENTE).map(function (l) {
      return { n: 0, s: l.charAt(0) === '#' ? 'C' : l.charAt(20), l: l };
    });
    anel.unshift.apply(anel, ls);
    if (anel.length > MAX) anel.splice(0, anel.length - MAX);
  }
  async function preparar(dir) {
    var hoje = dia(new Date()), kids = await listar(dir), atual = null;
    for (var k = 0; k < kids.length; k++) if (!kids[k].isDirectory && kids[k].name === ARQ) atual = kids[k];
    arq = null; tam = 0;
    if (atual && (diaDe(atual, hoje) !== hoje || atual.fileSize > MAX_ARQ)) { await rotacionar(dir); atual = null; }
    if (atual) { arq = atual; tam = atual.fileSize || 0; semear(await p(function (ok, err) { atual.readAsText(ok, err, 'UTF-8'); })); }
    await anexar(dir, '');   // cria o arquivo se faltar e prova que dá para gravar
    diaArq = hoje;
  }
  async function obterAlvo() {
    if (alvo) return alvo;
    var cands = await window.Descanso.Pastas.pastasLog();
    for (var i = 0; i < cands.length; i++) {
      try { await preparar(cands[i].dir); alvo = cands[i]; return alvo; }
      catch (e) { add('A', 'Não consegui gravar o log em ' + cands[i].onde + ': ' + msg(e)); }
    }
    falhou = true;
    add('E', 'Log em arquivo indisponível: nenhuma pasta aceita gravação (falta a permissão filesystem.write?).');
    return null;
  }
  async function gravar() {
    if (cfg.logModo !== 'sempre' || falhou || !pendentes.length) return;
    var lote = pendentes.splice(0);
    try {
      var A = await obterAlvo();
      if (!A) return;
      var hoje = dia(new Date()), prefixo = '';
      if (diaArq !== hoje) { await rotacionar(A.dir); arq = null; tam = 0; diaArq = hoje; prefixo = cab.join('\n') + '\n'; }   // virou o dia com o app aberto
      if (tam > MAX_ARQ) lote = lote.filter(function (l) { return l.charAt(0) === '#' || /^.{20}[EA] /.test(l); });   // arquivo grande demais: só erros e avisos até virar o dia
      if (tam > 2 * MAX_ARQ) lote = [];
      if (!lote.length && !prefixo) return;
      var t = prefixo + lote.join('\n') + (lote.length ? '\n' : '');
      await anexar(A.dir, t);
      tam += bytes(t); falhas = 0;
    } catch (e) {
      falhas++;
      pendentes = lote.concat(pendentes).slice(-MAX);
      if (falhas >= 3) { falhou = true; add('E', 'Gravação do log falhou: ' + msg(e)); }
    }
  }
  function flush() { cadeia = cadeia.then(gravar, gravar); return cadeia; }
  function agendar(rapido) {   // erro grava logo (o app pode cair em seguida); o resto, em lotes a cada 5 s
    if (timer && !rapido) return;
    clearTimeout(timer);
    timer = setTimeout(function () { timer = null; flush(); }, rapido ? 700 : 5000);
  }

  // ---------- dados da TV ----------
  function dispositivo() {
    var o = {}, pi = window.webapis && window.webapis.productinfo;
    function t(k, f) { try { var v = f(); if (v) o[k] = String(v); } catch (e) { o[k] = 'indisponível (' + msg(e) + ')'; } }
    if (pi) {
      t('real', function () { return pi.getRealModel(); });
      t('modelo', function () { return pi.getModel(); });
      t('fw', function () { return pi.getFirmware(); });
      t('codigo', function () { return pi.getModelCode(); });
    } else o.real = 'API de TV ausente (fora da TV?)';
    var ua = navigator.userAgent || '', m = /Tizen ([\d.]+)/.exec(ua);
    o.tizen = m ? m[1] : '?'; o.ua = ua;
    o.tela = screen.width + 'x' + screen.height; o.janela = window.innerWidth + 'x' + window.innerHeight;
    o.dpr = window.devicePixelRatio || 1; o.idioma = navigator.language || '?'; o.online = navigator.onLine ? 'online' : 'offline';
    return o;
  }

  // ---------- API ----------
  Log.erro = function (m) { add('E', m); };
  Log.aviso = function (m) { add('A', m); };
  Log.info = function (m) { add('I', m); };
  Log.flush = function () { try { return flush(); } catch (e) { return Promise.resolve(); } };
  Log.parar = function (cb) {   // grava o que falta e só então chama cb (com limite de tempo)
    var feito = false;
    function f() { if (!feito) { feito = true; cb(); } }
    try { setTimeout(f, 1500); flush().then(f, f); } catch (e) { f(); }
  };

  Log.iniciar = function (c) {
    try {
      cfg = { logModo: modo(c), logNivel: (c && NIV.hasOwnProperty(c.logNivel)) ? c.logNivel : 'avisos' };
      var d = new Date(), o = dispositivo();
      inicio = dia(d).slice(5) + ' ' + hora(d).slice(0, 5);
      cab = [
        '# ==== agTVGallery ' + VERSAO + ' · iniciado em ' + dia(d) + ' ' + hora(d) + ' ====',
        '# TV: ' + (o.real || '?') + ' · modelo ' + (o.modelo || '?') + ' · firmware ' + (o.fw || '?') + ' · código ' + (o.codigo || '?'),
        '# Tizen ' + o.tizen + ' · tela ' + o.tela + ' (janela ' + o.janela + ', escala ' + o.dpr + ') · ' + o.idioma + ' · ' + o.online,
        '# UA: ' + o.ua
      ];
      resumoCab = 'agTVGallery ' + VERSAO + ' | ' + (o.real || o.modelo || '?') + ' | fw ' + (o.fw || '?') + ' | Tizen ' + o.tizen + ' | ' + o.tela;
      if (cfg.logModo !== 'nunca') cab.forEach(function (l) { ent('C', l); });
      add('I', 'App iniciado.');
      window.addEventListener('error', function (e) {
        add('E', 'Erro de script: ' + texto(e.message) + ' (' + String(e.filename || '').replace(/^.*\//, '') + ':' + (e.lineno || 0) + ')');
      });
      window.addEventListener('unhandledrejection', function (e) { add('E', 'Promessa rejeitada: ' + msg(e.reason)); });
    } catch (e) { /* segue sem log */ }
  };
  Log.configurar = function (c) {   // chamada de novo sempre que a configuração muda
    try {
      var antes = cfg.logModo;
      cfg = { logModo: modo(c), logNivel: (c && NIV.hasOwnProperty(c.logNivel)) ? c.logNivel : 'avisos' };
      if (cfg.logModo === 'nunca') { anel = []; pendentes = []; cont.E = cont.A = 0; fila = seq; return; }   // desativou: esvazia a memória
      if (antes === 'nunca') cab.forEach(function (l) { ent('C', l); });   // reativou: o cabeçalho da TV volta
      if (cfg.logModo === 'sempre' && antes !== 'sempre') {   // acabou de ligar: o que já está na memória vai para o arquivo
        falhou = false; falhas = 0;
        anel.forEach(function (e) { if (e.n > fila) enfileirar(e); });
      }
    } catch (e) { /* mantém a configuração anterior */ }
  };

  Log.cabecalho = function () { return cab.slice(); };
  Log.linhas = function (max) {   // do mais novo para o mais antigo, só o que o nível deixa passar
    var o = [];
    for (var i = anel.length - 1; i >= 0 && o.length < max; i--) if (anel[i].s !== 'C' && passa(anel[i].s)) o.push(anel[i]);
    return o;
  };
  Log.estado = function () {   // curto, cabe na linha do menu
    if (cfg.logModo === 'nunca') return 'Desativado';
    if (cfg.logModo !== 'sempre') return 'Memória · ' + anel.length + ' linhas';
    if (falhou) return 'Sem permissão para gravar';
    if (!alvo) return 'Preparando…';
    return 'Gravando · ' + (tam >= 1048576 ? (tam / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(tam / 1024)) + ' KB');
  };
  Log.onde = function () { return (cfg.logModo === 'sempre' && alvo) ? alvo.onde + '/' + ARQ + ' (ontem: ' + ARQ_ONTEM + ')' : ''; };
  Log.atualizarEstado = function (cb) {
    try { if (cfg.logModo === 'sempre' && !alvo && !falhou) flush().then(cb, cb); else cb(); } catch (e) { cb(); }
  };
  Log.apagar = async function () {   // apaga descanso.log e descanso.ontem.log de todos os lugares onde o log pode estar; devolve quantos arquivos saíram
    var n = 0;
    await cadeia;
    var cands = await window.Descanso.Pastas.pastasLog();
    for (var i = 0; i < cands.length; i++) {
      try {
        var kids = await listar(cands[i].dir);
        for (var k = 0; k < kids.length; k++) {
          if (kids[k].isDirectory || (kids[k].name !== ARQ && kids[k].name !== ARQ_ONTEM)) continue;
          var f = kids[k], dir = cands[i].dir;
          await p(function (ok, err) { dir.deleteFile(f.fullPath, ok, err); });
          n++;
        }
      } catch (e) { add('A', 'Não consegui apagar em ' + cands[i].onde + ': ' + msg(e)); }
    }
    anel = []; pendentes = []; cont.E = cont.A = 0; fila = seq; alvo = null; arq = null; diaArq = ''; tam = 0; falhou = false; falhas = 0;
    if (cfg.logModo !== 'nunca') cab.forEach(function (l) { ent('C', l); });
    add('I', 'Log apagado.');
    return n;
  };

  // ---------- QR Code ----------
  Log.paginasQR = function () {
    // Tela 1: dados da TV + últimos erros e avisos. Telas seguintes: o resto do mais novo para o mais antigo. Cada tela cabe em PAG bytes.
    var ls = [], usados = {}, pgs = [], lim = PAG - 9, i, k, l, atual = '';
    for (i = anel.length - 1; i >= 0; i--) if (anel[i].s !== 'C' && passa(anel[i].s)) ls.push(anel[i]);
    function curta(e) { return e.l.slice(5); }   // sem o ano
    var p1 = resumoCab + '\nErros ' + cont.E + ' · avisos ' + cont.A + ' desde ' + inicio;
    for (k = 0; k < ls.length; k++) {
      if (ls[k].s !== 'E' && ls[k].s !== 'A') continue;
      l = curta(ls[k]);
      if (bytes(p1) + bytes(l) + 1 > lim) break;
      p1 += '\n' + l; usados[k] = 1;
    }
    pgs.push(p1);
    for (k = 0; k < ls.length; k++) {
      if (usados[k]) continue;
      l = curta(ls[k]);
      if (atual && bytes(atual) + bytes(l) + 1 > lim) { pgs.push(atual); atual = ''; }
      atual += (atual ? '\n' : '') + l;
    }
    if (atual) pgs.push(atual);
    var omitidas = Math.max(0, pgs.length - MAX_PAG);
    pgs.length = Math.min(pgs.length, MAX_PAG);
    var n = pgs.length, r = pgs.map(function (t, j) { return '[' + (j + 1) + '/' + n + ']\n' + t; });
    r.omitidas = omitidas;
    return r;
  };
  Log.qr = function (txt, px) {   // devolve um <canvas> com o QR (preto no branco, com a margem exigida) em módulos de tamanho inteiro
    var q = window.qrcode(0, 'L');
    q.addData(txt, 'Byte'); q.make();
    var n = q.getModuleCount(), c = Math.max(2, Math.floor(px / (n + 8))), cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = cv.height = (n + 8) * c;
    x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + 4) * c, (r + 4) * c, c, c);
    return cv;
  };
  if (window.qrcode && window.qrcode.stringToBytesFuncs) window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];   // acentos

  window.Descanso.Log = Log;
})();
