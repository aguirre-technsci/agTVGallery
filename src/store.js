// Configuração efetiva = config.js < config.json da pasta < escolhas salvas no menu (só as chaves alteradas).
(function () {
  window.Descanso = window.Descanso || {};
  var CHAVE = 'descanso.v1';   // mesma chave da versão anterior: as escolhas já salvas continuam valendo
  var D = {
    pastaRaiz: 'TELA_DESCANSO', pasta: '', incluirSubpastas: true, ordem: 'aleatoria',
    imagens: [], usarInternetSeSemPasta: true,
    intervaloSeg: 30, transicao: 'fade', duracaoTransicaoSeg: 3, movimento: 'nenhum', transicoesAleatorias: [],
    fotoEmPe: 'inteira',
    brilho: 100, filtro: 'nenhum', filtroForca: 100, noturno: 'nao', protetorTV: 'bloquear', encerrarMin: 0,
    relogio: true, relogio24h: true, relogioPos: 'inf-esq', relogioData: true, mostrarStatus: 'auto',
    legenda: 'sempre', legendaDescricao: true, alertaMetadados: true,
    logModo: 'desligado', logNivel: 'avisos'
  };
  var LEGENDAS = ['nao', 'sempre', 'metade', 'quarto', 'terco'];
  var LEG_ALIAS = { breve: 'metade', '1/2': 'metade', '1/4': 'quarto', '1/3': 'terco' };   // 'breve' (15 s) das versões antigas vira 'metade'
  var TRANSICOES = ['fade', 'fadepreto', 'deslizar', 'empurrar', 'revelar', 'zoom', 'mergulho', 'desfocar', 'virar', 'folhear', 'matrix', 'kenburns', 'corte', 'aleatoria'];
  var MOVIMENTOS = ['nenhum', 'aproximar', 'afastar', 'deriva', 'panoramica', 'esquerda', 'direita', 'subir', 'descer', 'respirar', 'aleatorio'];
  var NOTURNOS = ['nao', '22-06', '20-07', '00-06'];
  var FILTROS = ['nenhum', 'papel', 'pb'];   // só estes ficam salvos; os de estudo (relevo, contorno...) são temporários e vivem só no index.html
  var FOTOS = ['inteira', 'cortar', 'desfoque'];
  var base = null, overrides = null;

  function normalizar(r) {
    var c = Object.assign({}, D, r);
    c.pastaRaiz = String(c.pastaRaiz || D.pastaRaiz);
    c.pasta = String(c.pasta || '');
    c.incluirSubpastas = c.incluirSubpastas !== false;
    c.ordem = c.ordem === 'nome' ? 'nome' : 'aleatoria';
    c.imagens = Array.isArray(c.imagens) ? c.imagens.filter(function (u) { return typeof u === 'string' && u; }) : [];
    c.usarInternetSeSemPasta = c.usarInternetSeSemPasta !== false;
    c.intervaloSeg = Math.max(5, Number(c.intervaloSeg) || D.intervaloSeg);
    c.transicao = TRANSICOES.indexOf(c.transicao) >= 0 ? c.transicao : 'fade';
    c.movimento = MOVIMENTOS.indexOf(c.movimento) >= 0 ? c.movimento : 'nenhum';
    c.transicoesAleatorias = Array.isArray(c.transicoesAleatorias)
      ? c.transicoesAleatorias.filter(function (x) { return TRANSICOES.indexOf(x) >= 0 && x !== 'aleatoria'; }) : [];
    c.fotoEmPe = FOTOS.indexOf(c.fotoEmPe) >= 0 ? c.fotoEmPe : 'inteira';
    var dur = Number(c.duracaoTransicaoSeg);
    if (!isFinite(dur) || c.duracaoTransicaoSeg === '' || c.duracaoTransicaoSeg === null) dur = D.duracaoTransicaoSeg;
    c.duracaoTransicaoSeg = Math.min(Math.max(0.2, dur), 10, c.intervaloSeg - 1);
    var br = Number(c.brilho);
    if (!isFinite(br) || c.brilho === '' || c.brilho === null) br = 100;
    c.brilho = Math.min(100, Math.max(10, Math.round(br)));
    c.filtro = FILTROS.indexOf(c.filtro) >= 0 ? c.filtro : 'nenhum';
    var fo = Number(c.filtroForca);
    if (!isFinite(fo) || c.filtroForca === '' || c.filtroForca === null) fo = 100;
    c.filtroForca = Math.min(100, Math.max(10, Math.round(fo)));
    c.noturno = NOTURNOS.indexOf(c.noturno) >= 0 ? c.noturno : 'nao';
    c.protetorTV = c.protetorTV === 'permitir' ? 'permitir' : 'bloquear';
    var em = Number(c.encerrarMin);
    c.encerrarMin = (isFinite(em) && em > 0 && c.encerrarMin !== null) ? Math.round(em) : 0;
    c.relogio = c.relogio !== false;
    c.relogio24h = c.relogio24h !== false;
    c.relogioPos = c.relogioPos === 'sup-dir' ? 'sup-dir' : 'inf-esq';
    c.relogioData = c.relogioData !== false;
    if (Object.prototype.hasOwnProperty.call(LEG_ALIAS, c.legenda)) c.legenda = LEG_ALIAS[c.legenda];
    c.legenda = LEGENDAS.indexOf(c.legenda) >= 0 ? c.legenda : 'sempre';
    c.legendaDescricao = c.legendaDescricao !== false;
    c.alertaMetadados = c.alertaMetadados !== false;
    c.logModo = (c.logModo === 'sempre' || c.logModo === 'nunca') ? c.logModo : 'desligado';   // nunca = log desativado; desligado = só na memória; sempre = também em arquivo
    c.logNivel = ['completo', 'avisos', 'erros'].indexOf(c.logNivel) >= 0 ? c.logNivel : 'avisos';
    c.mostrarStatus = c.mostrarStatus === true ? true : (c.mostrarStatus === false ? false : 'auto');
    return c;
  }

  function lerSalvo() {
    try {
      var t = localStorage.getItem(CHAVE);
      if (!t) return {};
      var o = JSON.parse(t);
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  }
  function ov() { if (overrides === null) overrides = lerSalvo(); return overrides; }

  var Store = {
    salvoOk: true,
    TRANSICOES: TRANSICOES,
    normalizar: normalizar,
    efetiva: function () { return normalizar(Object.assign({}, window.DESCANSO_CONFIG || {}, base || {}, ov())); },
    definirBase: function (obj) { base = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : null; },
    definir: function (chave, valor) {
      var n = normalizar(Object.assign({}, Store.efetiva(), (function () { var o = {}; o[chave] = valor; return o; })()));
      ov()[chave] = n[chave];                       // grava o valor já validado
      try { localStorage.setItem(CHAVE, JSON.stringify(ov())); Store.salvoOk = true; } catch (e) { Store.salvoOk = false; }
      return Store.efetiva();
    },
    descartar: function (chave) {
      delete ov()[chave];
      try {
        if (Object.keys(ov()).length) localStorage.setItem(CHAVE, JSON.stringify(ov())); else localStorage.removeItem(CHAVE);
        Store.salvoOk = true;
      } catch (e) { Store.salvoOk = false; }
      return Store.efetiva();
    },
    restaurar: function () {
      overrides = {};
      try { localStorage.removeItem(CHAVE); } catch (e) { /* sem armazenamento: nada a apagar */ }
      return Store.efetiva();
    }
  };
  window.Descanso.Store = Store;
})();
