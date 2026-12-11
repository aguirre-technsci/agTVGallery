// Edição dos metadados da imagem em exibição, pela própria TV.
// Conhece o menu (tela de leitura própria), Exif.editar (monta o bloco novo), Pastas.gravarInicio (grava com segurança) e Legenda (atualiza o que está na tela).
// Só JPEG que veio de uma pasta da TV. Os campos são os que a legenda mostra; as demais etiquetas EXIF do arquivo ficam como estão.
(function () {
  window.Descanso = window.Descanso || {};
  var D = window.Descanso, Ed = {}, deps = null;
  var CAMPOS = [
    { k: 'titulo', rot: 'Título', obrig: true },
    { k: 'artista', rot: 'Artista' },
    { k: 'ano', rot: 'Ano' },
    { k: 'estilo', rot: 'Estilo' },
    { k: 'museu', rot: 'Museu' },
    { k: 'fonte', rot: 'Fonte' },
    { k: 'descricao', rot: 'Descrição', longo: true }
  ];
  var EXT = /\.(jpe?g|jfif)$/i;
  var DICA_NAV = 'Cima e baixo: campo · OK: digitar · Voltar: sair';
  var DICA_DIG = 'Teclado aberto · Voltar ou Cima e baixo: concluir o campo';
  var st = null;   // estado da edição aberta: { uri, ini, linhas, foco, digitando, ocupado, armado, sair }
  var cssFeito = false;

  function css() {
    if (cssFeito) return; cssFeito = true;
    var e = document.createElement('style');
    e.textContent = '.ed{max-width:72vw;margin:0 auto;padding:calc(var(--vh,1vh)*.6) 0 calc(var(--vh,1vh)*2)}'
      + '.ed .er{display:grid;grid-template-columns:17vw 1fr;align-items:baseline;gap:1.4vw;padding:calc(var(--vh,1vh)*1.1) 1.2vw;border-radius:4px}'
      + '.ed .er .rt{font:600 calc(var(--vh,1vh)*1.9)/1.2 "Helvetica Neue",Arial,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#a9a39a}'
      + '.ed .er input,.ed .er textarea{display:block;width:100%;box-sizing:border-box;margin:0;padding:0 0 calc(var(--vh,1vh)*.3);border:0;border-bottom:calc(var(--vh,1vh)*.3) solid transparent;border-radius:0;background:transparent;'
      + 'color:#f2efe9;caret-color:currentColor;font:400 calc(var(--vh,1vh)*2.7)/1.35 "Helvetica Neue",Arial,sans-serif;outline:0;resize:none}'
      + '.ed .er textarea{height:calc(var(--vh,1vh)*12.6);overflow:hidden}'
      + '.ed .er input::placeholder,.ed .er textarea::placeholder{color:#8f8a82;opacity:1}'
      + '.ed .er input::selection,.ed .er textarea::selection{background:#c9a24a;color:#14110f}'
      + '.ed .er.f{background:#f2efe9}.ed .er.f .rt{color:#5f5951}.ed .er.f input,.ed .er.f textarea{color:#14110f}'
      + '.ed .er.f input::placeholder,.ed .er.f textarea::placeholder{color:#6b655c}'
      + '.ed .er.dig input,.ed .er.dig textarea{border-bottom-color:#14110f}'
      + '.ed .er.mud .rt::after{content:" ·";color:#c9a24a}.ed .er.f.mud .rt::after{color:#8a6a1f}'
      + '.ed .ac{display:flex;gap:1.4vw;margin-top:calc(var(--vh,1vh)*2.2)}'
      + '.ed .bt{flex:0 0 auto;padding:calc(var(--vh,1vh)*1.2) 2vw;border-radius:4px;border:calc(var(--vh,1vh)*.25) solid #5d5850;font:600 calc(var(--vh,1vh)*2.4)/1.2 "Helvetica Neue",Arial,sans-serif;color:#f2efe9}'
      + '.ed .bt.f{background:#f2efe9;color:#14110f;border-color:#f2efe9}'
      + '.ed .bt.off{opacity:.45}'
      + '.ed .msg{min-height:calc(var(--vh,1vh)*3.4);margin-top:calc(var(--vh,1vh)*1.6);padding:0 1.2vw;font:400 calc(var(--vh,1vh)*2.2)/1.35 "Helvetica Neue",Arial,sans-serif;color:#b8b2a8}'
      + '.ed .msg.e{color:#ff9d8f}.ed .msg.a{color:#f2c94c}.ed .msg.o{color:#9fd7a4}';
    document.head.appendChild(e);
  }
  function limpo(v) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').replace(/^\s+|\s+$/g, ''); }
  function valores() { var o = {}; CAMPOS.forEach(function (c, i) { o[c.k] = st.linhas[i].inp.value; }); return o; }
  function mudou(i) { return limpo(st.linhas[i].inp.value) !== limpo(st.ini[CAMPOS[i].k]); }
  function algumMudou() { for (var i = 0; i < CAMPOS.length; i++) if (mudou(i)) return true; return false; }
  function msg(txt, cls) { if (!st) return; st.msgEl.textContent = txt || ''; st.msgEl.className = 'msg' + (cls ? ' ' + cls : ''); }

  function pintar() {
    var n = CAMPOS.length;
    st.linhas.forEach(function (l, i) {
      l.el.className = 'er' + (st.foco === i ? ' f' : '') + (st.foco === i && st.digitando ? ' dig' : '') + (mudou(i) ? ' mud' : '');
    });
    st.btSalvar.className = 'bt' + (st.foco === n ? ' f' : '') + (algumMudou() ? '' : ' off');
    st.btCancelar.className = 'bt' + (st.foco === n + 1 ? ' f' : '');
    st.btSalvar.textContent = st.armado > Date.now() ? 'OK de novo para gravar' : 'Gravar no arquivo';
    st.btCancelar.textContent = algumMudou() ? 'Descartar e voltar' : 'Voltar';
    deps.Menu.definirContador(algumMudou() ? 'Alterado' : '');
    deps.Menu.definirDica(st.digitando ? DICA_DIG : DICA_NAV);
    var alvo = st.foco < n ? st.linhas[st.foco].el : (st.foco === n ? st.btSalvar : st.btCancelar), cx = st.caixa;
    if (!cx) return;
    var topo = (st.foco === 0 ? 0 : alvo.offsetTop - cx.clientHeight * 0.25), base = alvo.offsetTop + alvo.offsetHeight;
    if (alvo.offsetTop < cx.scrollTop || base > cx.scrollTop + cx.clientHeight) cx.scrollTop = Math.max(0, topo);
  }
  function mover(dir) {
    var n = CAMPOS.length + 2;
    st.foco = (st.foco + dir + n) % n; st.armado = 0; st.sair = 0; msg('');
    pintar();
  }
  function focarCampo() {
    if (st.foco >= CAMPOS.length || st.ocupado) return;
    var inp = st.linhas[st.foco].inp;
    try { inp.focus(); var l = inp.value.length; if (inp.setSelectionRange) inp.setSelectionRange(l, l); } catch (e) { /* sem foco */ }
  }
  function soltarCampo() { if (document.activeElement && document.activeElement.blur && st && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) document.activeElement.blur(); }

  function textoErro(e) {
    var c = e && (e.codigo || e.message);
    if (c === 'SEM_TITULO') return 'Preencha o título: sem ele a imagem fica sem legenda.';
    if (c === 'NAO_JPEG') return 'Só dá para editar JPEG.';
    if (c === 'GRANDE') return 'Os metadados ficaram grandes demais para o bloco EXIF (limite de 64 KB). Encurte a descrição. O arquivo não foi alterado.';
    if (c === 'LONGO' || c === 'TIFF_RUIM') return 'Os metadados atuais desta imagem não permitem edição aqui. O arquivo não foi alterado.';
    if (c === 'COPIA_INCOMPLETA' || c === 'CONFERE' || c === 'TAMANHO') return 'A gravação não passou na conferência. O arquivo original ficou como estava.';
    if (c === 'SEM_API' || c === 'SEM_ARQUIVO' || c === 'SEM_PASTA') return 'Não consegui abrir o arquivo para gravar. O arquivo não foi alterado.';
    return 'Não consegui gravar (o pendrive ou a pasta pode estar protegido contra gravação). O arquivo não foi alterado.';
  }
  async function gravar() {
    if (st.ocupado) return;
    var dados = valores(), uri = st.uri;
    if (!limpo(dados.titulo)) { msg('Preencha o título: sem ele a imagem fica sem legenda.', 'e'); st.foco = 0; pintar(); return; }
    if (!algumMudou()) { msg('Nada foi alterado.', 'a'); return; }
    st.ocupado = true; msg('Gravando… não desligue a TV nem retire o pendrive.', 'a'); pintar();
    await new Promise(function (ok) { setTimeout(ok, 60); });   // deixa a mensagem aparecer antes do trabalho pesado
    try {
      var ini = await deps.Pastas.lerInicio(uri, 131072);
      var r = deps.Exif.editar(ini, dados), alvo = limpo(dados.titulo);
      await deps.Pastas.gravarInicio(uri, r.inicio, r.resto, function (cab) { var d = deps.Exif.ler(cab); return !!d && d.titulo === alvo; });
      var novo = deps.Exif.ler(r.inicio);
      deps.Legenda.atualizar(uri, novo);
      deps.Log.info('Metadados editados na TV: ' + limpo(dados.titulo));
      limparEstado(); deps.aoGravar(novo);
    } catch (e) {
      deps.Log.erro('Edição de metadados: ' + (e && (e.codigo || e.message) || e));
      if (st) { st.ocupado = false; msg(textoErro(e), 'e'); pintar(); }
    }
  }

  // Teclas com a navegação da tela (o campo não está em digitação).
  function aoTecla(cod) {
    if (!st) return false;
    if (st.ocupado) return true;
    var n = CAMPOS.length;
    if (cod === 'Up') { mover(-1); return true; }
    if (cod === 'Down') { mover(1); return true; }
    if (cod === 'Left' || cod === 'Right') return true;
    if (cod === 'Enter') {
      if (st.foco < n) { focarCampo(); return true; }
      if (st.foco === n) {
        if (st.armado > Date.now()) { st.armado = 0; gravar(); }
        else if (!algumMudou()) msg('Nada foi alterado.', 'a');
        else if (!limpo(valores().titulo)) msg('Preencha o título: sem ele a imagem fica sem legenda.', 'e');
        else { st.armado = Date.now() + 6000; msg('Isto altera o arquivo da imagem. Aperte OK de novo para gravar.', 'a'); setTimeout(function () { if (st) pintar(); }, 6100); }
        pintar(); return true;
      }
      sair(true); return true;
    }
    if (cod === 'Back') {
      if (algumMudou() && st.sair < Date.now()) { st.sair = Date.now() + 5000; msg('Há alterações não gravadas. Aperte Voltar de novo para descartar.', 'a'); return true; }
      sair(true); return true;
    }
    return false;
  }
  // Teclas enquanto um campo tem o foco (o teclado da TV pode estar aberto). Devolve true se tratou (o chamador cancela a ação padrão).
  Ed.teclaDigitando = function (cod, codigoBruto) {
    if (!st) return false;
    deps.Menu.manter();
    if (cod === 'Back' || codigoBruto === 65376 || codigoBruto === 65385) { soltarCampo(); return true; }   // Voltar, e "Concluído"/"Cancelar" do teclado da Samsung
    if (cod === 'Up' || cod === 'Down') { soltarCampo(); mover(cod === 'Up' ? -1 : 1); return true; }
    return false;                                                                                           // setas laterais e OK seguem para o campo (cursor, abrir o teclado)
  };
  Ed.digitando = function () { return !!(st && st.digitando); };
  Ed.aberto = function () { return !!st; };

  function limparEstado() {
    if (!st) return;
    var s = st; st = null;
    try { if (document.activeElement && s.caixa && s.caixa.contains(document.activeElement)) document.activeElement.blur(); } catch (e) { /* sem foco */ }
  }
  function sair(refazFicha) { limparEstado(); if (refazFicha) deps.aoSair(); }
  Ed.fechado = function () { limparEstado(); };   // o menu fechou a tela por conta própria (tempo parado, Voltar)

  Ed.iniciar = function (d) {
    deps = d;
    // o teclado da TV muda a altura da janela: refaz a rolagem para o campo em foco ficar acima dele
    window.addEventListener('resize', function () { if (st) pintar(); });
  };
  // i: { uri, nome } da imagem em exibição (Show.info). Abre a tela ou devolve o motivo de não poder.
  Ed.abrir = async function (i) {
    if (!i || !i.uri) return { erro: 'Nenhuma imagem na tela agora.' };
    var a = deps.Pastas.info(i.uri);
    if (!a) return { erro: 'Esta imagem não vem de uma pasta da TV ou do pendrive (é da internet ou de uma lista de endereços): não dá para gravar metadados nela.' };
    if (!EXT.test(a.nome)) return { erro: 'Só é possível editar metadados de arquivos JPEG. Este é ' + ((/\.([a-z0-9]+)$/i.exec(a.nome) || [, '?'])[1]).toUpperCase() + '.' };
    var atual = null;
    try { atual = await deps.Legenda.metadados(); } catch (e) { /* sem metadados: campos vazios */ }
    css();
    var ini = {}; CAMPOS.forEach(function (c) { ini[c.k] = (atual && atual[c.k]) || ''; });
    var caixa = document.createElement('div'), box = document.createElement('div'), linhas = [];
    box.className = 'ed'; caixa.appendChild(box);
    st = { uri: i.uri, ini: ini, linhas: linhas, foco: 0, digitando: false, ocupado: false, armado: 0, sair: 0, caixa: null, msgEl: null };
    // com o menu aberto a exibição já fica parada (Show.parado), então a foto não troca enquanto se edita
    CAMPOS.forEach(function (c, k) {
      var el = document.createElement('div'), rt = document.createElement('span'), inp = document.createElement(c.longo ? 'textarea' : 'input');
      el.className = 'er'; rt.className = 'rt'; rt.textContent = c.rot;
      if (!c.longo) inp.type = 'text'; else inp.rows = 3;
      inp.value = ini[c.k]; inp.maxLength = c.longo ? 1200 : 300; inp.placeholder = c.obrig ? 'Obrigatório' : '—';
      inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('spellcheck', 'false'); inp.setAttribute('aria-label', c.rot);
      inp.addEventListener('focus', function () { if (!st) return; st.foco = k; st.digitando = true; pintar(); });
      inp.addEventListener('blur', function () { if (!st) return; st.digitando = false; pintar(); });
      inp.addEventListener('input', function () { if (!st) return; st.armado = 0; deps.Menu.manter(); pintar(); });
      el.appendChild(rt); el.appendChild(inp); box.appendChild(el); linhas.push({ el: el, inp: inp });
    });
    var ac = document.createElement('div'); ac.className = 'ac';
    st.btSalvar = document.createElement('div'); st.btCancelar = document.createElement('div');
    ac.appendChild(st.btSalvar); ac.appendChild(st.btCancelar); box.appendChild(ac);
    st.msgEl = document.createElement('div'); st.msgEl.className = 'msg'; box.appendChild(st.msgEl);
    msg(atual ? '' : 'Esta imagem não tem metadados. Preencha ao menos o título.', atual ? '' : 'a');
    deps.Menu.abrirTela({ titulo: 'Editar metadados · ' + a.nome, dica: DICA_NAV, el: caixa, larga: true, aoTecla: aoTecla });
    st.caixa = caixa.parentNode;   // a área rolável é a tela de leitura do menu
    pintar();
    return { ok: true };
  };
  D.Editor = Ed;
})();
