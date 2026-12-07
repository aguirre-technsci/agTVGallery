// Menu de configurações na TV. Recebe teclas já traduzidas (Up, Down, Left, Right, Enter, Back).
// Não conhece arquivos nem transições: só mostra valores e avisa o que mudou.
(function () {
  window.Descanso = window.Descanso || {};
  var raiz = null, aoMudar = function () {}, cfg = {}, pastas = null, carregando = false;
  var tela = 'principal', focoPai = 0, telaTecla = null;   // tela: 'principal' ou 'log' (submenu); telaTecla: teclas extras da tela de leitura aberta
  var foco = 0, abertoFlag = false, armado = 0, timerOcioso = null, lista = null, caixa = null, contador = null;
  var fichaFlag = false, fichaEl = null, titulo = null, dica = null;   // ficha "Sobre a imagem": tela de leitura dentro do mesmo painel
  var Menu = { ociosoMs: 30000, ficha: 90000, aoEstado: function () {}, aoTela: function () {}, aoSairTela: function () {}, estado: function () { return ''; } };   // aoEstado(aberto): avisa quem usa o menu que ele abriu ou fechou
  // Altura estável: o teclado da TV encolhe a janela (innerHeight) e tudo o que era em vh encolhia junto.
  // --vh guarda 1% da altura SEM teclado; com um campo em foco a janela só pode crescer, nunca diminuir.
  var alturaEst = 0;
  function fixarAltura() {
    var h = window.innerHeight, a = document.activeElement, campo = !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName));
    if (!(h > 0)) return;
    if (!alturaEst || !campo || h > alturaEst) alturaEst = h;
    document.documentElement.style.setProperty('--vh', (alturaEst / 100) + 'px');
  }
  fixarAltura(); window.addEventListener('resize', fixarAltura);
  var DICA_LISTA = 'Cima e baixo: item · Esquerda e direita: valor · OK: avançar · Voltar: fechar';
  var DICA_SUB = 'Cima e baixo: item · Esquerda e direita: valor · OK: abrir · Voltar: menu';
  var DICA_FICHA = 'Cima e baixo: rolar · OK: lista';

  function nums(base, atual, fmt) {   // lista numérica; insere o valor atual se não estiver nela
    var v = base.slice();
    if (isFinite(atual) && v.indexOf(Number(atual)) < 0) { v.push(Number(atual)); v.sort(function (a, b) { return a - b; }); }
    return v.map(function (x) { return { v: x, t: fmt(x) }; });
  }
  function seg(x) {
    if (x >= 3600 && x % 3600 === 0) return (x / 3600) + ' h';
    return x >= 60 && x % 60 === 0 ? (x / 60) + ' min' : String(x).replace('.', ',') + ' s';
  }
  function min(x) { return x === 0 ? 'Nunca' : (x >= 60 && x % 60 === 0 ? (x / 60) + ' h' : x + ' min'); }
  function sn() { return [{ v: true, t: 'Sim' }, { v: false, t: 'Não' }]; }
  function passos(a, b, s) { var o = []; for (var x = a; x <= b + 1e-9; x += s) o.push(Math.round(x * 10) / 10); return o; }
  function par(l) { return function () { return l.map(function (x) { return { v: x[0], t: x[1] }; }); }; }

  var GRUPOS = [
    { t: 'Imagem atual', itens: [
      { chave: '__sobre__', rot: 'Sobre a imagem', acao: true, txt: 'Abrir' },
      { chave: '__editar__', rot: 'Editar metadados', acao: true, txt: 'Abrir' }
    ] },
    { t: 'Exibição', itens: [
      { chave: 'pasta', rot: 'Pasta', op: function () {
        if (!pastas) return null;
        var o = [{ v: '', t: 'Todas' }].concat(pastas.map(function (p) { return { v: p, t: p }; }));
        if (!o.some(function (x) { return x.v === cfg.pasta; })) o.push({ v: cfg.pasta, t: cfg.pasta + ' (não encontrada)' });
        return o; } },
      { chave: 'incluirSubpastas', rot: 'Incluir subpastas', op: sn },
      { chave: 'ordem', rot: 'Ordem', op: par([['aleatoria', 'Aleatória'], ['nome', 'Por nome']]) },
      { chave: 'intervaloSeg', rot: 'Intervalo', op: function () { return nums([5, 10, 15, 20, 30, 45, 60, 120, 180, 300, 600, 900, 1800, 3600], cfg.intervaloSeg, seg); } },
      { chave: 'fotoEmPe', rot: 'Fotos em pé', op: par([['inteira', 'Inteira'], ['cortar', 'Cortar'], ['desfoque', 'Fundo desfocado']]) }
    ] },
    { t: 'Transição', itens: [
      { chave: 'transicao', rot: 'Transição', op: par([['fade', 'Fade'], ['fadepreto', 'Fade pelo preto'], ['deslizar', 'Deslizar'], ['empurrar', 'Empurrar'],
        ['revelar', 'Revelar'], ['zoom', 'Zoom'], ['mergulho', 'Mergulho'], ['desfocar', 'Foco (desfoque)'], ['virar', 'Virar (3D)'],
        ['folhear', 'Folhear (página)'], ['matrix', 'Matrix'],
        ['kenburns', 'Ken Burns'], ['corte', 'Corte'], ['aleatoria', 'Aleatória']]) },
      { chave: 'duracaoTransicaoSeg', rot: 'Duração', op: function () {
        return nums(passos(0.5, Math.min(10, Math.max(0.5, (cfg.intervaloSeg || 30) - 1)), 0.5), cfg.duracaoTransicaoSeg, seg); } },
      { chave: 'movimento', rot: 'Movimento lento', op: par([['nenhum', 'Nenhum'], ['aproximar', 'Aproximar'], ['afastar', 'Afastar'], ['deriva', 'Aproximar com deriva'], ['panoramica', 'Panorâmica (diagonal)'],
        ['esquerda', 'Para a esquerda'], ['direita', 'Para a direita'], ['subir', 'Para cima'], ['descer', 'Para baixo'], ['respirar', 'Respirar (zoom leve)'], ['aleatorio', 'Aleatório']]) }
    ] },
    { t: 'Tela', itens: [
      { chave: 'filtro', rot: 'Filtro de cor', op: par([['nenhum', 'Nenhum'], ['papel', 'Papel (paperlike)'], ['pb', 'Preto e branco'],
        ['relevo', 'Relevo'], ['contorno', 'Contornos'], ['nitidez', 'Nitidez (detalhes)'], ['valores', 'Luz e sombra (5 tons)'], ['contraste', 'Alto contraste']]) },
      { chave: 'filtroForca', rot: 'Intensidade do filtro', op: function () {
        return cfg.filtro === 'nenhum' ? [] : nums([25, 50, 75, 100], cfg.filtroForca, function (x) { return x + ' %'; }); } },
      { chave: 'brilho', rot: 'Brilho da imagem', op: function () { return nums([20, 30, 40, 50, 60, 70, 80, 90, 100], cfg.brilho, function (x) { return x + ' %'; }); } },
      { chave: 'noturno', rot: 'Modo noturno', op: par([['nao', 'Desligado'], ['22-06', 'Das 22 h às 6 h'], ['20-07', 'Das 20 h às 7 h'], ['00-06', 'Das 0 h às 6 h']]) },
      { chave: 'protetorTV', rot: 'Protetor de tela da TV', op: par([['bloquear', 'Bloquear'], ['permitir', 'Permitir']]) },
      { chave: 'encerrarMin', rot: 'Encerrar sem uso', op: function () { return nums([0, 30, 60, 120, 240, 480], cfg.encerrarMin, min); } }
    ] },
    { t: 'Relógio', itens: [
      { chave: 'relogio', rot: 'Relógio', op: sn },
      { chave: 'relogio24h', rot: 'Formato 24 h', op: sn },
      { chave: 'relogioPos', rot: 'Posição', op: par([['inf-esq', 'Inferior esquerdo'], ['sup-dir', 'Superior direito']]) },
      { chave: 'relogioData', rot: 'Mostrar data', op: sn }
    ] },
    { t: 'Legenda e avisos', itens: [
      { chave: 'legenda', rot: 'Legenda da obra', op: par([['nao', 'Não'], ['sempre', 'Sempre'], ['metade', 'Metade do intervalo'], ['quarto', '1/4 do intervalo'], ['terco', '1/3 do intervalo']]) },
      { chave: 'legendaDescricao', rot: 'Descrição', op: sn },
      { chave: 'alertaMetadados', rot: 'Alerta de metadados', op: sn },
      { chave: 'mostrarStatus', rot: 'Aviso na tela', op: par([['auto', 'Automático'], [true, 'Sempre'], [false, 'Nunca']]) }
    ] },
    { t: 'Manutenção', itens: [
      { chave: '__reler__', rot: 'Reler a pasta agora', acao: true },
      { chave: '__restaurar__', rot: 'Restaurar padrões', acao: true, confirma: true },
      { chave: '__log__', rot: 'Log de diagnóstico', acao: true, txt: 'Abrir', sub: 'log' }
    ] }
  ];
  var GRUPOS_LOG = [
    { t: 'Registro', itens: [
      { chave: 'logModo', rot: 'Gravação', op: par([['nunca', 'Desativado'], ['desligado', 'Só em memória'], ['sempre', 'Sempre ativo']]) },
      { chave: 'logNivel', rot: 'Nível', op: par([['completo', 'Completo'], ['avisos', 'Erros e avisos'], ['erros', 'Só erros']]) },
      { chave: '__logestado__', rot: 'Situação', acao: true, txt: function () { return Menu.estado('log'); } }
    ] },
    { t: 'Ler e enviar', itens: [
      { chave: '__logver__', rot: 'Ver o log', acao: true, txt: 'Abrir' },
      { chave: '__logqr__', rot: 'QR Code do log', acao: true, txt: 'Gerar' }
    ] },
    { t: 'Limpeza', itens: [
      { chave: '__logapagar__', rot: 'Apagar os logs salvos', acao: true, confirma: true }
    ] }
  ];
  var TELAS = { principal: { t: 'Configurações', g: GRUPOS }, log: { t: 'Log de diagnóstico', g: GRUPOS_LOG } };
  var ITENS = [];
  function indexar(nome) { ITENS = []; TELAS[nome].g.forEach(function (g) { g.itens.forEach(function (it, k) { it.grupo = g.t; it.primeiro = k === 0; ITENS.push(it); }); }); }
  indexar('principal');

  function atualIdx(it, ops) {
    for (var i = 0; i < ops.length; i++) if (ops[i].v === cfg[it.chave]) return i;
    return 0;
  }
  function textoValor(it, ops) {
    if (it.acao) return it.confirma && armado > Date.now() ? 'OK de novo' : (typeof it.txt === 'function' ? it.txt() : (it.txt || 'OK'));
    if (!ops) return carregando ? 'carregando…' : 'indisponível';
    return ops.length ? ops[atualIdx(it, ops)].t : '—';
  }
  // Texto maior que o espaço nunca quebra a linha (isso crescia o item e empurrava o painel): fica numa linha só, com "…" no fim.
  // No item em foco o texto que não cabe anda para o lado e volta (vai-e-volta, com pausa nas pontas) para dar para ler tudo.
  function ajustarTexto(el, emFoco) {
    var dentro = el.firstChild, larg = el.clientWidth;
    if (!larg) { el._k = ''; return; }                    // painel escondido: não dá para medir; mede de novo quando abrir
    var chave = dentro.textContent + '|' + (emFoco ? 1 : 0) + '|' + larg;
    if (el._k === chave) return;                          // nada mudou: não reinicia a animação a cada tecla
    el._k = chave;
    if (el._an) { try { el._an.cancel(); } catch (e) { /* já cancelada */ } el._an = null; }
    el.style.textOverflow = '';
    var d = dentro.offsetWidth - larg;
    if (!emFoco || d <= 1) return;
    el.style.textOverflow = 'clip';                       // andando, sem "…" cobrindo a letra
    el._an = dentro.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(0)', offset: .18 },
                             { transform: 'translateX(' + (-d) + 'px)', offset: .82 }, { transform: 'translateX(' + (-d) + 'px)' }],
                            { duration: 1400 + d * 28, iterations: Infinity, direction: 'alternate', easing: 'linear' });
  }
  function desenhar() {
    if (!raiz || fichaFlag) return;
    ITENS.forEach(function (it, i) {
      var li = lista[i], ops = it.acao ? null : it.op(), cv = li.querySelectorAll('.cv'), tem = !!(ops && ops.length > 1);
      li.className = 'item' + (i === foco ? ' foco' : '');
      li.querySelector('.vt .in').textContent = textoValor(it, ops);
      cv[0].style.visibility = cv[1].style.visibility = tem ? 'visible' : 'hidden';
      li.querySelector('.val').style.opacity = (!it.acao && !ops) ? '.55' : '1';
      ajustarTexto(li.querySelector('.rot'), i === foco); ajustarTexto(li.querySelector('.vt'), i === foco);
    });
    contador.textContent = (foco + 1) + ' / ' + ITENS.length;
  }
  function revelar() {               // mantém o item em foco (e o título do grupo, se for o primeiro) dentro da janela
    var el = lista[foco], alvo = ITENS[foco].primeiro ? el.previousElementSibling : el;
    var topo = alvo.offsetTop, base = el.offsetTop + el.offsetHeight;
    if (topo < caixa.scrollTop) caixa.scrollTop = topo;
    else if (base > caixa.scrollTop + caixa.clientHeight) caixa.scrollTop = base - caixa.clientHeight;
  }
  function itensHtml() {
    var h = '';
    ITENS.forEach(function (it) {
      if (it.primeiro) h += '<div class="grp">' + it.grupo + '</div>';
      h += '<div class="item"><span class="rot"><span class="in">' + it.rot + '</span></span><span class="val"><i class="cv e"></i><span class="vt"><span class="in"></span></span><i class="cv d"></i></span></div>';
    });
    return h;
  }
  function trocarTela(nome) { tela = nome; indexar(nome); caixa.innerHTML = itensHtml(); lista = caixa.querySelectorAll('.item'); titulo.textContent = TELAS[nome].t; dica.textContent = nome === 'principal' ? DICA_LISTA : DICA_SUB; }
  function montar() {
    var st = document.createElement('style');
    st.textContent = '#menu{z-index:20;position:absolute;top:0;right:0;bottom:0;width:32vw;box-sizing:border-box;padding:calc(var(--vh,1vh)*3.4) 1.5vw calc(var(--vh,1vh)*2.4);'
      + 'background:rgba(8,12,20,.93);color:#f2efe9;font:400 calc(var(--vh,1vh)*2.5)/1.3 "Helvetica Neue",Arial,sans-serif;display:flex;flex-direction:column}'
      + '#menu[hidden]{display:none}#menu h2{margin:0 0 calc(var(--vh,1vh)*1.4);padding:0 1vw;font:600 calc(var(--vh,1vh)*3)/1 "Helvetica Neue",Arial,sans-serif;letter-spacing:.03em}'
      + '#menu .caixa{position:relative;flex:1;min-height:0;overflow:hidden}'
      + '#menu .grp{margin:calc(var(--vh,1vh)*2) 0 calc(var(--vh,1vh)*.5);padding:0 1vw;font:600 calc(var(--vh,1vh)*1.9)/1 "Helvetica Neue",Arial,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#a9a39a}'
      + '#menu .caixa .grp:first-child{margin-top:calc(var(--vh,1vh)*.4)}'
      + '#menu .item{display:flex;justify-content:space-between;align-items:center;padding:calc(var(--vh,1vh)*.9) 1vw;border-radius:4px}'
      + '#menu .item.foco{background:#f2efe9;color:#14110f}'
      + '#menu .val{display:flex;align-items:center;justify-content:flex-end;min-width:0;max-width:58%;margin-left:1vw;text-align:right}'
      + '#menu .rot,#menu .vt{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#menu .rot{flex:1 1 auto}'
      + '#menu .in{display:inline-block;vertical-align:top;white-space:nowrap}'
      + '#menu .cv{flex:none;display:inline-block;width:calc(var(--vh,1vh)*1.1);height:calc(var(--vh,1vh)*1.1);margin:0 calc(var(--vh,1vh)*.9);border:solid currentColor;border-width:0 0 calc(var(--vh,1vh)*.32) calc(var(--vh,1vh)*.32);opacity:.65}'
      + '#menu .cv.e{transform:rotate(45deg)}#menu .cv.d{transform:rotate(-135deg)}#menu .foco .cv{opacity:1}'
      + '#menu .rodape{display:flex;justify-content:space-between;gap:1vw;margin-top:calc(var(--vh,1vh)*1.6);padding:0 1vw;font-size:calc(var(--vh,1vh)*2);line-height:1.3;color:#b8b2a8}'
      + '#menu .cont{flex:none;font-variant-numeric:tabular-nums}'
      + '#menu.lendo{background:rgba(8,12,20,.985)}'
      + '#menu .ficha{position:relative;flex:1;min-height:0;overflow:hidden}'
      + '#menu .ficha .grp{margin-top:calc(var(--vh,1vh)*3)}#menu .ficha .grp:first-child{margin-top:calc(var(--vh,1vh)*.4)}'
      + '#menu .fr{margin-top:calc(var(--vh,1vh)*1.5);padding:0 1vw;font-size:calc(var(--vh,1vh)*2);line-height:1.2;color:#a9a39a}#menu .grp + .fr{margin-top:calc(var(--vh,1vh)*.6)}'
      + '#menu .fv{margin-top:calc(var(--vh,1vh)*.35);padding:0 1vw;font-size:calc(var(--vh,1vh)*2.5);line-height:1.3;overflow-wrap:anywhere}'
      + '#menu.larga{width:100vw;background:#060a12}'
      + '#menu .qrbox{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%}'
      + '#menu .qrbox canvas{display:block;border-radius:calc(var(--vh,1vh)*.6)}'
      + '#menu .qrcap{margin-top:calc(var(--vh,1vh)*1.6);padding:0 2vw;text-align:center;font-size:calc(var(--vh,1vh)*2.3);line-height:1.3;color:#b8b2a8}'
      + '#menu .lg{padding:0 1vw;font:400 calc(var(--vh,1vh)*2)/1.35 Consolas,Menlo,"DejaVu Sans Mono",monospace;overflow-wrap:anywhere;color:#d8d3ca}'
      + '#menu .lg + .lg{margin-top:calc(var(--vh,1vh)*.8)}#menu .lg.e{color:#ff9d8f}#menu .lg.a{color:#f2c94c}#menu .lg.c{color:#a9a39a}';
    document.head.appendChild(st);
    var h = '<h2>Configurações</h2><div class="caixa">' + itensHtml();
    h += '</div><div class="ficha" hidden></div><div class="rodape"><span class="dica">' + DICA_LISTA + '</span><span class="cont"></span></div>';
    raiz.innerHTML = h;
    caixa = raiz.querySelector('.caixa'); contador = raiz.querySelector('.cont');
    fichaEl = raiz.querySelector('.ficha'); titulo = raiz.querySelector('h2'); dica = raiz.querySelector('.dica');
    lista = raiz.querySelectorAll('.item');
  }
  function reiniciarOcioso() { clearTimeout(timerOcioso); timerOcioso = setTimeout(Menu.fechar, fichaFlag ? Menu.ficha : Menu.ociosoMs); }
  function mostrarLista() {
    var estava = fichaFlag;
    fichaFlag = false; telaTecla = null; titulo.textContent = TELAS[tela].t; dica.textContent = tela === 'principal' ? DICA_LISTA : DICA_SUB; raiz.classList.remove('lendo', 'larga');
    fichaEl.hidden = true; caixa.hidden = false;
    if (estava) Menu.aoSairTela();      // a tela de leitura (ficha, log, editor) foi fechada
  }
  function indicadorFicha() {        // avisa quando há mais texto abaixo
    if (telaTecla) return;
    var max = fichaEl.scrollHeight - fichaEl.clientHeight;
    contador.textContent = max > 4 ? (fichaEl.scrollTop >= max - 4 ? 'fim' : 'mais abaixo') : '';
  }
  function mudar(it, dir) {
    var ops = it.op();
    if (!ops || !ops.length) return;
    var j = (atualIdx(it, ops) + dir + ops.length) % ops.length;
    cfg[it.chave] = ops[j].v; aoMudar(it.chave, ops[j].v);
  }

  function entrar(nome) { focoPai = foco; trocarTela(nome); foco = 0; armado = 0; caixa.scrollTop = 0; Menu.aoTela(nome); }
  function voltar() { trocarTela('principal'); foco = focoPai; armado = 0; desenhar(); revelar(); }

  Menu.iniciar = function (r, fn) { raiz = r; aoMudar = fn || aoMudar; montar(); desenhar(); };
  Menu.definirOpcoes = function (o) { pastas = (o && Array.isArray(o.pastas)) ? o.pastas : null; carregando = !!(o && o.carregando); desenhar(); };
  Menu.atualizar = function (c) { cfg = Object.assign({}, c); desenhar(); };
  Menu.abrir = function () { fixarAltura(); var antes = abertoFlag; abertoFlag = true; if (tela !== 'principal') trocarTela('principal'); mostrarLista(); foco = 0; armado = 0; raiz.hidden = false; caixa.scrollTop = 0; desenhar(); reiniciarOcioso(); if (!antes) Menu.aoEstado(true); };
  Menu.fechar = function () { var antes = abertoFlag; abertoFlag = false; armado = 0; clearTimeout(timerOcioso); if (raiz) { raiz.hidden = true; if (tela !== 'principal') trocarTela('principal'); mostrarLista(); } if (antes) Menu.aoEstado(false); };
  Menu.aberto = function () { return abertoFlag; };
  Menu.redesenhar = function () { desenhar(); };
  Menu.definirContador = function (txt) { contador.textContent = txt; };
  Menu.abrirTela = function (o) {   // tela de leitura própria dentro do menu. o: { titulo, dica, el (elemento a mostrar), larga (usa a tela toda), aoTecla(cod) -> true se tratou a tecla }
    if (!abertoFlag) return;
    fichaEl.textContent = ''; fichaEl.appendChild(o.el);
    telaTecla = o.aoTecla || null; fichaFlag = true;
    titulo.textContent = o.titulo; dica.textContent = o.dica || DICA_FICHA; raiz.classList.add('lendo'); raiz.classList.toggle('larga', !!o.larga);
    caixa.hidden = true; fichaEl.hidden = false; fichaEl.scrollTop = 0; contador.textContent = '';
    reiniciarOcioso(); indicadorFicha();
  };
  Menu.manter = function () { if (abertoFlag) reiniciarOcioso(); };   // quem trata teclas por conta própria (digitação) avisa que há atividade
  Menu.definirDica = function (t) { if (dica) dica.textContent = t; };
  Menu.fichaAberta = function () { return abertoFlag && fichaFlag; };
  Menu.abrirFicha = function (campos) {   // campos: [[rótulo, valor], ...]; [título] sozinho vira cabeçalho de seção. Texto entra como texto (nome de arquivo pode ter < e &)
    if (!abertoFlag) return;
    fichaEl.textContent = '';
    campos.forEach(function (c) {
      var a = document.createElement('div');
      a.textContent = c[0];
      if (c.length === 1) { a.className = 'grp'; fichaEl.appendChild(a); return; }
      a.className = 'fr'; fichaEl.appendChild(a);
      var b = document.createElement('div'); b.className = 'fv';
      b.textContent = String(c[1]).replace(/\//g, '/\u200b');   // permite quebrar o caminho depois de cada barra
      fichaEl.appendChild(b);
    });
    fichaFlag = true; titulo.textContent = 'Sobre a imagem'; dica.textContent = DICA_FICHA; raiz.classList.add('lendo');
    caixa.hidden = true; fichaEl.hidden = false; fichaEl.scrollTop = 0;
    reiniciarOcioso(); indicadorFicha();
  };
  Menu.rotulo = function (chave, valor) {      // texto de um valor, para os avisos das teclas de atalho
    for (var i = 0; i < ITENS.length; i++) if (ITENS[i].chave === chave && ITENS[i].op) {
      var ops = ITENS[i].op() || [];
      for (var k = 0; k < ops.length; k++) if (ops[k].v === valor) return ops[k].t;
    }
    return String(valor);
  };
  Menu.tecla = function (cod) {
    if (!abertoFlag) return false;
    reiniciarOcioso();
    if (fichaFlag) {
      if (telaTecla && telaTecla(cod)) return true;
      if (cod === 'Up' || cod === 'Down') { fichaEl.scrollTop += (cod === 'Down' ? 1 : -1) * fichaEl.clientHeight * 0.7; indicadorFicha(); }
      else if (cod === 'Back' || cod === 'Enter' || cod === 'Left') { mostrarLista(); contador.textContent = ''; desenhar(); }
      return true;
    }
    var it = ITENS[foco];
    if (cod === 'Back') { if (tela !== 'principal') voltar(); else Menu.fechar(); return true; }
    if (cod === 'Up' || cod === 'Down') { foco = (foco + (cod === 'Up' ? -1 : 1) + ITENS.length) % ITENS.length; armado = 0; revelar(); }
    else if (cod === 'Enter') {
      if (it.sub) entrar(it.sub);
      else if (it.acao) {
        if (!it.confirma || armado > Date.now()) { armado = 0; aoMudar(it.chave, true); }
        else { armado = Date.now() + 5000; setTimeout(desenhar, 5100); }
      } else mudar(it, 1);
    } else if ((cod === 'Left' || cod === 'Right') && !it.acao) mudar(it, cod === 'Right' ? 1 : -1);
    desenhar();
    return true;
  };
  window.Descanso.Menu = Menu;
})();
