// Testado na: Samsung UN43DU8000GXZD (43" Crystal UHD 4K, série DU8000, Tizen).
// Legenda de museu: lê os metadados da imagem em exibição e mostra a plaquete.
// Só conhece o elemento da legenda, Pastas.lerInicio (bytes) e Exif.ler. Não mexe na exibição das imagens.
//
// Coreografia (uma foto):
//   1. A legenda sai ANTES da troca (Show avisa quando a próxima acontece): a tela fica limpa quando a transição começa.
//   2. A transição roda sem nada em cima da foto.
//   3. Quando a transição ACABA de verdade (Show.aoFimTransicao), o olho ganha um respiro (RESPIRO) para pousar na foto.
//   4. A plaquete entra: o painel sobe e aparece, e as linhas chegam em cascata (o CSS cuida disso).
// O texto só é trocado com a legenda totalmente invisível, então nunca se vê uma legenda se transformando na outra.
(function () {
  window.Descanso = window.Descanso || {};
  var D = window.Descanso, L = {}, el = null, alerta = null, cfg = { legenda: 'sempre', legendaDescricao: true };
  var tok = 0, uriAtual = null, dados = null, lido = false, fimOk = true, fimEm = 0, visivel = false, saindoAte = 0;
  var cache = {}, nCache = 0, tEntrar = null, tSumir = null, tSaida = null;
  var FRACAO = { metade: 1 / 2, terco: 1 / 3, quarto: 1 / 4 };   // quanto do intervalo entre imagens a legenda fica na tela
  var RESPIRO = 700;    // ms entre o fim da transição e a entrada da legenda
  var SAIDA = 450;      // ms que a legenda leva para sumir (combina com o CSS)
  var ANTES = 250;      // folga: a legenda já terminou de sair esta quantidade de ms antes da próxima transição começar
  var BREVE = 15000;    // duração do modo "tecla Info"
  var LER = 131072;     // bytes lidos do início do arquivo

  function obter(uri) {
    if (Object.prototype.hasOwnProperty.call(cache, uri)) return Promise.resolve(cache[uri]);
    return D.Pastas.lerInicio(uri, LER).then(function (b) { return { d: D.Exif.ler(b) }; }, function () { return null; })
      .then(function (r) {
        if (!r) return null;                                   // falha de leitura não vai para o cache: tenta de novo depois
        if (nCache++ > 300) { cache = {}; nCache = 0; }
        cache[uri] = r.d; return r.d;
      });
  }
  function linha(cls, texto) {
    var p = el.querySelector(cls); p.textContent = texto || ''; p.hidden = !texto;
  }
  function preencher(d) {
    linha('.tit', d.titulo);
    linha('.aut', d.artista);
    linha('.ano', [d.ano, d.estilo].filter(Boolean).join(' · '));
    linha('.mus', d.museu);
    linha('.des', cfg.legendaDescricao ? d.descricao : '');
    el.querySelector('hr').hidden = !(d.museu || (cfg.legendaDescricao && d.descricao));
  }
  function faltas(d) {                                         // o que falta de importante: título, artista e ano
    if (!d) return 'Sem metadados';
    var f = [];
    if (!d.titulo) f.push('título');
    if (!d.artista) f.push('artista');
    if (!d.ano) f.push('ano');
    return f.length ? 'Falta: ' + f.join(', ') : '';
  }

  // Sai (legenda e aviso juntos) e cancela qualquer entrada pendente. Anota até quando a saída dura: nada novo entra antes disso.
  function sair() {
    clearTimeout(tEntrar); clearTimeout(tSumir); clearTimeout(tSaida);
    if (visivel || alerta.classList.contains('on')) saindoAte = Date.now() + SAIDA;
    visivel = false; el.classList.remove('on'); alerta.classList.remove('on');
  }
  // Entra daqui a "atraso" ms. Lê a configuração e os dados na hora de entrar, então uma mudança de menu no meio do caminho vale.
  function aparecer(t, atraso) {
    clearTimeout(tEntrar);
    tEntrar = setTimeout(function () {
      if (t !== tok) return;
      var d = dados, aviso = cfg.alertaMetadados ? faltas(d) : '';
      alerta.querySelector('span').textContent = aviso;
      alerta.classList.toggle('on', !!aviso);
      clearTimeout(tSumir);
      if (!d || cfg.legenda === 'nao') { visivel = false; el.classList.remove('on'); return; }
      preencher(d); visivel = true; el.classList.add('on');
      if (FRACAO[cfg.legenda]) tSumir = setTimeout(sair, FRACAO[cfg.legenda] * cfg.intervaloSeg * 1000);   // some depois da fração do intervalo
    }, Math.max(0, atraso));
  }
  // Só segue quando os dois fatos já aconteceram: metadados lidos e transição terminada.
  function pronto(t) {
    if (t !== tok || !lido || !fimOk) return;
    aparecer(t, Math.max(RESPIRO - (Date.now() - fimEm), saindoAte - Date.now()));
  }

  L.iniciar = function (raiz, c, avisoEl) { el = raiz; cfg = c; alerta = avisoEl; };
  L.mostrar = function (uri, fonte, ms) {                          // chamada a cada imagem nova na tela
    var t = ++tok;
    uriAtual = (fonte === 'lista' || fonte === 'config') ? uri : null;
    dados = null; lido = false; fimOk = false;
    sair();
    if (!uriAtual) return;
    obter(uriAtual).then(function (d) { if (t !== tok) return; dados = d; lido = true; pronto(t); });
    setTimeout(function () { if (t === tok && !fimOk) L.fimTransicao(); }, (isFinite(ms) ? ms : 0) + 1500);   // rede de segurança: se o aviso de fim não vier
  };
  L.fimTransicao = function () {                                   // chamada pela exibição quando a transição acaba de verdade
    if (fimOk) return;
    fimOk = true; fimEm = Date.now(); pronto(tok);
  };
  L.programar = function (ms) {                                    // exibição: "a próxima troca é daqui a ms" (null = pausada, a legenda fica)
    clearTimeout(tSaida);
    if (ms == null || !isFinite(ms)) return;
    tSaida = setTimeout(function () { if (visivel) sair(); }, Math.max(0, ms - SAIDA - ANTES));
  };
  L.aplicar = function (c) {                                       // chamada quando o menu muda uma opção
    cfg = c;
    if (!uriAtual) { sair(); return; }
    if (!fimOk) return;                                            // troca em andamento: a entrada pendente já lê a configuração nova
    var t = ++tok;
    obter(uriAtual).then(function (d) { if (t !== tok) return; dados = d; lido = true; aparecer(t, Math.max(0, saindoAte - Date.now())); });
  };
  L.metadados = function () {                                      // metadados da imagem em exibição (null se não tem), para a ficha "Sobre a imagem"
    return uriAtual ? obter(uriAtual) : Promise.resolve(null);
  };
  L.atualizar = function (uri, d) {                                // os metadados do arquivo mudaram (edição na TV): troca no cache e na legenda em exibição
    cache[uri] = d;
    if (uri !== uriAtual) return;
    dados = d; lido = true;
    if (fimOk) aparecer(++tok, Math.max(0, saindoAte - Date.now()));
  };
  L.revelar = function () {                                        // tecla Info: mostra a legenda por 15 s mesmo no modo "não"
    if (!dados || !el) return;
    clearTimeout(tSumir); preencher(dados); visivel = true; el.classList.add('on');
    tSumir = setTimeout(function () { if (cfg.legenda !== 'sempre') sair(); }, BREVE);
  };
  D.Legenda = L;
})();
