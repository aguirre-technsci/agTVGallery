// Todo o acesso a arquivos da TV (API tizen.filesystem). Lê as imagens; só grava (a) o log e (b) o início de um JPEG, quando o usuário edita os metadados.
(function () {
  window.Descanso = window.Descanso || {};
  var MAX = 3000, EXT = /\.(jpe?g|jfif|png|webp|gif|bmp|avif)$/i, ESPERA = 8000;
  // ignora lixo de pendrive: ._foto.jpg (Mac), .thumbnails (Android), $RECYCLE.BIN, System Volume Information
  function lixo(n) { return /^[.$]/.test(n) || /^(System Volume Information|lost\+found)$/i.test(n); }
  var raiz = null, nomeRaiz = '', rotuloRaiz = '', arquivos = {};   // arquivos: URI -> objeto File, para ler os primeiros bytes (metadados)

  function FS() { return (window.tizen && window.tizen.filesystem) || null; }
  function p(fn) {
    return new Promise(function (ok, err) {
      var t = setTimeout(function () { err(new Error('tempo esgotado')); }, ESPERA);
      try { fn(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); err(e); }); } catch (e) { clearTimeout(t); err(e); }
    });
  }
  function listStorages() { return p(function (ok, err) { FS().listStorages(ok, err); }); }
  function resolve(loc) { return p(function (ok, err) { FS().resolve(loc, ok, err, 'r'); }); }
  function listFiles(dir) { return p(function (ok, err) { dir.listFiles(ok, err); }); }
  function readText(f) { return p(function (ok, err) { f.readAsText(ok, err, 'UTF-8'); }); }
  function L(n, m) { try { window.Descanso.Log[n](m); } catch (e) { /* log é opcional */ } }
  function resolveRW(loc) { return p(function (ok, err) { FS().resolve(loc, ok, err, 'rw'); }); }   // só o log grava (precisa de filesystem.write)
  function same(a, b) { return String(a).toUpperCase() === String(b).toUpperCase(); }
  function erro(codigo) { var e = new Error(codigo); e.codigo = codigo; return e; }
  function segmentos(pasta) {
    var s = String(pasta || '').split(/[\\\/]+/).filter(Boolean);
    if (s.length && same(s[0], nomeRaiz)) s.shift();
    return s;
  }

  async function procurar(nome, procurei) {
    var labels = [];
    try {
      (await listStorages()).forEach(function (s) { if (s.label && !/^wgt-/.test(s.label)) labels.push(s.label); });
    } catch (e) { /* segue com os locais padrão */ }
    ['documents', 'images', 'downloads'].forEach(function (l) { if (labels.indexOf(l) < 0) labels.push(l); });
    procurei.push.apply(procurei, labels);
    L('info', 'Armazenamentos que vou olhar: ' + labels.join(', '));
    for (var i = 0; i < labels.length; i++) {
      try {
        var kids = await listFiles(await resolve(labels[i]));
        for (var k = 0; k < kids.length; k++) if (kids[k].isDirectory && same(kids[k].name, nome)) return { label: labels[i], dir: kids[k] };
      } catch (e) { L('info', 'Armazenamento ' + labels[i] + ' não abriu: ' + (e && e.message || e)); }
    }
    return null;
  }
  async function descer(dir, segs) {
    for (var i = 0; i < segs.length; i++) {
      var kids = await listFiles(dir), hit = null;
      for (var k = 0; k < kids.length; k++) if (kids[k].isDirectory && same(kids[k].name, segs[i])) { hit = kids[k]; break; }
      if (!hit) return null;
      dir = hit;
    }
    return dir;
  }
  async function coletar(dir, recursivo, nivel, saida) {
    var kids = await listFiles(dir);
    for (var i = 0; i < kids.length && saida.length < MAX; i++) {
      var k = kids[i];
      if (lixo(k.name)) continue;
      if (k.isDirectory) { if (recursivo && nivel < 5) await coletar(k, true, nivel + 1, saida); }
      else if (EXT.test(k.name)) { var u = k.toURI(); arquivos[u] = k; saida.push(u); }
    }
  }
  function lerXhr(uri, n) {   // alternativa fora da TV (testes no navegador) ou se o stream falhar
    return new Promise(function (ok, err) {
      var x = new XMLHttpRequest();
      x.open('GET', uri); x.responseType = 'arraybuffer';
      try { x.setRequestHeader('Range', 'bytes=0-' + (n - 1)); } catch (e) { /* sem Range: lê tudo */ }
      x.onload = function () { if (x.response) ok(new Uint8Array(x.response, 0, Math.min(n, x.response.byteLength))); else err(new Error('vazio')); };
      x.onerror = function () { err(new Error('falha ao ler')); };
      x.send();
    });
  }
  function lerStream(f, n) {
    return p(function (ok, err) {
      f.openStream('r', function (s) {
        try { var b = s.readBytes(n); s.close(); ok(b); } catch (e) { try { s.close(); } catch (e2) { /* já fechado */ } err(e); }
      }, err);
    });
  }
  async function listarPastas(dir, prefixo, nivel, saida) {
    var kids = await listFiles(dir);
    for (var i = 0; i < kids.length; i++) {
      if (!kids[i].isDirectory || lixo(kids[i].name)) continue;
      var caminho = prefixo ? prefixo + '/' + kids[i].name : kids[i].name;
      saida.push(caminho);
      if (nivel < 3) await listarPastas(kids[i], caminho, nivel + 1, saida);
    }
  }

  var Pastas = {
    esperar: p,   // usado pelo log: mesma espera com limite de tempo
    pastasLog: async function () {   // onde o log pode gravar, em ordem: a pasta TELA_DESCANSO e depois a memória privada do app (só as que abrem para escrita)
      var c = [];
      if (!FS()) return c;
      if (rotuloRaiz) {
        try {
          var kids = await listFiles(await resolveRW(rotuloRaiz));
          for (var k = 0; k < kids.length; k++) if (kids[k].isDirectory && same(kids[k].name, nomeRaiz)) { c.push({ dir: kids[k], onde: rotuloRaiz + '/' + kids[k].name }); break; }
        } catch (e) { L('aviso', 'A pasta ' + nomeRaiz + ' não abre para gravar: ' + (e && e.message || e)); }
      }
      try { c.push({ dir: await resolveRW('wgt-private'), onde: 'memória do app' }); } catch (e) { /* sem memória privada */ }
      return c;
    },
    abrir: async function (pastaRaiz) {
      raiz = null; arquivos = {}; nomeRaiz = String(pastaRaiz || 'TELA_DESCANSO');
      var r = { label: null, configJson: null, pastas: [], avisos: [] };
      if (!FS()) { r.avisos.push('Sem acesso a pastas (pacote sem permissão de arquivos).'); return r; }
      try {
        var procurei = [], achou = await procurar(nomeRaiz, procurei);
        if (!achou) { r.avisos.push('Pasta ' + nomeRaiz + ' não encontrada (procurei em: ' + procurei.join(', ') + ').'); return r; }
        raiz = achou.dir; rotuloRaiz = achou.label; r.label = achou.label + '/' + achou.dir.name;
        var kids = await listFiles(raiz);
        for (var i = 0; i < kids.length; i++) {
          if (kids[i].isDirectory || String(kids[i].name).toLowerCase() !== 'config.json') continue;
          try { r.configJson = JSON.parse(await readText(kids[i])); } catch (e) { r.avisos.push('config.json inválido: ignorado.'); }
        }
        await listarPastas(raiz, '', 1, r.pastas);
        r.pastas.sort(function (a, b) { return a.localeCompare(b, 'pt-BR', { numeric: true }); });
      } catch (e) { r.avisos.push('Erro ao ler a pasta: ' + (e && e.message || e)); }
      return r;
    },
    lerInicio: function (uri, n) {   // primeiros n bytes do arquivo (onde ficam os metadados EXIF)
      var f = arquivos[uri];
      if (f && typeof f.openStream === 'function') return lerStream(f, n).catch(function () { return lerXhr(uri, n); });
      return lerXhr(uri, n);
    },
    info: function (uri) {   // dados do arquivo (null se a imagem não veio de uma pasta da TV): nome, pasta, caminho real, tamanho, data
      var f = arquivos[uri];
      if (!f) return null;
      var s = String(f.fullPath || '').split(/[\\\/]+/).filter(Boolean), i = -1, real = uri;
      s.pop();                                                     // tira o nome do arquivo: sobra o caminho da pasta
      for (var k = 0; k < s.length; k++) if (same(s[k], nomeRaiz)) { i = k; break; }
      try { real = f.toURI(); } catch (e) { /* fica com o endereço usado na exibição */ }
      return { nome: f.name, pasta: (i >= 0 ? s.slice(i) : s).join('/'), real: real, tamanho: f.fileSize, modificado: f.modified };
    },
    imagens: async function (pasta, incluirSub) {
      if (!raiz) throw erro('SEM_RAIZ');
      var alvo = await descer(raiz, segmentos(pasta));
      if (!alvo) throw erro('SUBPASTA_INEXISTENTE');
      var saida = []; await coletar(alvo, incluirSub !== false, 0, saida);
      return saida;
    }
  };

  // ---------- gravação do início de um JPEG (edição de metadados) ----------
  // Nunca mexe no original até o arquivo novo estar pronto e conferido: copia para "<nome>.tmp" (início novo + o resto do original,
  // em pedaços, sem carregar a imagem inteira na memória), confere tamanho e metadados, e só então troca um pelo outro.
  var PEDACO = 262144;
  function abrirStream(f, modo) { return p(function (ok, err) { f.openStream(modo, ok, err); }); }
  function mover(dir, de, para) { return p(function (ok, err) { dir.moveTo(de, para, true, ok, err); }); }
  function apagar(dir, caminho) { return p(function (ok, err) { dir.deleteFile(caminho, ok, err); }); }
  async function arquivoRW(uri) {
    var f = arquivos[uri], a = Pastas.info(uri);
    if (!f || !a) throw erro('SEM_ARQUIVO');
    var dir = await descer(await resolveRW(rotuloRaiz), [nomeRaiz].concat(segmentos(a.pasta)));
    if (!dir) throw erro('SEM_PASTA');
    return { dir: dir, nome: f.name, kids: await listFiles(dir) };
  }
  function achar(kids, nome) { for (var k = 0; k < kids.length; k++) if (!kids[k].isDirectory && kids[k].name === nome) return kids[k]; return null; }

  // inicio: Uint8Array que passa a abrir o arquivo; pular: quantos bytes do início do original ele substitui; conferir(bytes) -> true se o início gravado está certo.
  Pastas.gravarInicio = async function (uri, inicio, pular, conferir) {
    if (!FS()) throw erro('SEM_API');
    var r = await arquivoRW(uri), orig = achar(r.kids, r.nome), tmpNome = r.nome + '.tmp', tmp = null;
    if (!orig) throw erro('SEM_ARQUIVO');
    var esperado = inicio.length + (orig.fileSize - pular);
    if (!(orig.fileSize > pular)) throw erro('TAMANHO');
    var velho = achar(r.kids, tmpNome);
    if (velho) { try { await apagar(r.dir, velho.fullPath); } catch (e) { /* resto de uma tentativa antiga: o createFile abaixo avisa se não der */ } }
    try {
      tmp = r.dir.createFile(tmpNome);
      var so = await abrirStream(orig, 'r'), st = await abrirStream(tmp, 'w');
      try {
        st.writeBytes(Array.prototype.slice.call(inicio));
        so.position = pular;
        while (!so.eof) { var b = so.readBytes(PEDACO); if (!b || !b.length) break; st.writeBytes(b); }
      } finally { try { so.close(); } catch (e1) { /* já fechado */ } try { st.close(); } catch (e2) { /* já fechado */ } }
      var feito = achar(await listFiles(r.dir), tmpNome);
      if (!feito || feito.fileSize !== esperado) throw erro('COPIA_INCOMPLETA');
      var cab = await lerStream(feito, 131072);
      if (conferir && !conferir(cab)) throw erro('CONFERE');
      await mover(r.dir, feito.fullPath, orig.fullPath);
    } catch (e) {
      L('erro', 'Gravação de metadados falhou (' + (e && (e.codigo || e.message) || e) + '): o arquivo original não foi alterado.');
      try { var sobra = achar(await listFiles(r.dir), tmpNome); if (sobra) await apagar(r.dir, sobra.fullPath); } catch (e3) { /* sem o que limpar */ }
      throw e;
    }
    var novo = achar(await listFiles(r.dir), r.nome);   // o objeto File antigo ficou velho (tamanho e data)
    if (novo) arquivos[uri] = novo;
    L('info', 'Metadados gravados em ' + r.nome + ' (' + esperado + ' bytes).');
    return { tamanho: novo ? novo.fileSize : esperado };
  };

  window.Descanso.Pastas = Pastas;
})();
