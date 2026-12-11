// Testado na: Samsung UN43DU8000GXZD (43\" Crystal UHD 4K, série DU8000, Tizen).
// Exibição: camadas, transições, movimento lento, anterior/próxima, pausa e pré-carregamento.
// Cada camada tem 3 níveis: camada (entra/sai) > _c (contra-movimento e zoom da transição) > _w (movimento lento) > fundo + foto.
(function () {
  window.Descanso = window.Descanso || {};
  var cfg = null, camadas = [], cur = 0, lista = [], idx = 0, iCfg = 0, netUrl = null, pre = null;
  var HIST_VOLTAR = 5;   // quantas fotos dá para voltar; o histórico guarda essas mais a da tela
  var hist = [], pos = -1, atual = null, timer = null, onPhoto = false, fails = 0, tok = 0;
  var fimTrans = 0;   // instante (ms) em que a transição da foto atual termina: o intervalo só começa a contar daí
  var sentido = 1;   // 1 = avançando, -1 = voltando: transições com lado (empurrar, deslizar, virar) espelham
  var pausado = false, suspenso = false, menuAberto = false, ultTrans = '', ultMov = '';
  var restInt = 0, venceEm = 0;   // contagem até a próxima troca (veja "contagem" mais abaixo)
  var BONUS_PAUSA = 5000;         // ao pausar, a foto ganha +5 s no tempo que falta
  var filtroPx = '';              // id de um filtro SVG aplicado nos pixels da foto ('' = nenhum)
  var peli = null;                // película de cor atual {tom, modo, cor, sat} (papel, preto e branco) ou null. Cada camada tem a sua, para a foto que sai manter o filtro e a que entra já vir sem ele
  // Uma camada só leva filtro enquanto está à vista (style.opacity === '1', posto pelo mostrar()). A camada escondida, a que vai entrar, fica SEMPRE limpa.
  // A dessaturação (preto e branco, papel) é um filtro CSS saturate() direto na foto, não mais uma película com mix-blend-mode: 'saturation'.
  // O mix-blend-mode obrigava a camada inteira a virar uma superfície isolada, e na TV, quando a camada nova entrava por cima, essa superfície era refeita
  // e aparecia um quadro branco/cinza com o efeito. Com o filtro na própria foto não existe mistura com o que está atrás.
  function visivel(el) { return el.style.opacity === '1'; }
  var BG_BASE = 'blur(40px) brightness(.7)';   // o fundo desfocado das fotos em pé
  function pintarPx(el) {   // filtro SVG de estudo e/ou dessaturação da película, só na camada à vista
    if (!el || !el._fg) return;
    var vis = visivel(el), sat = (peli && vis && peli.sat > 0) ? ' saturate(' + (1 - peli.sat) + ')' : '';
    el._fg.style.filter = ((filtroPx && vis) ? 'url(#' + filtroPx + ')' : '') + sat;
    el._bg.style.filter = BG_BASE + sat;
  }
  function pintarPeli(el, seco) {   // seco = sem o fade de 1,2 s (troca de foto)
    if (!el || !el._fc) return;
    var fc = el._fc, ativo = !!peli && visivel(el);
    clearTimeout(el._pt);
    if (peli && !ativo) seco = true;                    // camada escondida: nada de fade, já fica limpa
    el._fg.style.transition = el._bg.style.transition = seco ? 'none' : 'filter 1.2s ease';
    fc.style.transition = seco ? 'none' : 'opacity 1.2s ease';
    pintarPx(el);
    if (ativo && peli.cor > 0) {                        // tom por cima (papel); o preto e branco não tem tom (cor 0) e não usa essa camada
      if (fc.style.display === 'none') { fc.style.display = ''; void fc.offsetWidth; }   // reflow: o fade parte de 0
      fc.style.background = peli.tom; fc.style.mixBlendMode = peli.modo === 'normal' ? '' : peli.modo;
      fc.style.opacity = String(peli.cor);
      return;
    }
    fc.style.opacity = '0';
    if (seco) fc.style.display = 'none';
    else el._pt = setTimeout(function () { fc.style.display = 'none'; }, 1300);   // some depois do fade de saída
  }
  var FILL = 'position:absolute;top:0;left:0;right:0;bottom:0;';
  var COBRE = FILL + 'background-position:center;background-repeat:no-repeat;background-size:cover;';
  var IO = 'cubic-bezier(.45,0,.25,1)', OUT = 'cubic-bezier(.16,1,.3,1)', SLIDE = 'cubic-bezier(.65,0,.2,1)';
  // "Aleatória" sorteia só entre as que são leves. "Foco" (desfoque), "Corte", "Folhear" e "Matrix" só entram se você pedir em transicoesAleatorias.
  var SORTEIO = ['fade', 'fadepreto', 'deslizar', 'empurrar', 'revelar', 'zoom', 'mergulho', 'virar'];
  var ORIGENS = ['50% 50%', '30% 35%', '70% 35%', '35% 65%', '65% 65%'];
  var Show = { aoFalhar: function () {}, aoExibir: function () {}, aoFimTransicao: function () {}, aoProgramar: function () {} };

  function cancelar(a) { try { a.cancel(); } catch (e) { /* já cancelada */ } }
  function concluir(a) { try { a.finish(); } catch (e) { /* já concluída */ } }
  function sortear(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function ordenar(arr) {
    var a = arr.slice();
    if (cfg.ordem === 'nome') return a.sort(function (x, y) { return x.localeCompare(y, 'pt-BR', { numeric: true }); });
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function fallbackBg() {
    var h = Math.floor(Math.random() * 360);
    return 'linear-gradient(135deg, hsl(' + h + ',35%,18%), hsl(' + ((h + 60) % 360) + ',40%,8%))';
  }
  function cssUrl(u) {
    return 'url("' + u.replace(/[\\"\n\r]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); }) + '")';
  }
  function estruturar(el) {
    if (el._fg) return;
    var c = document.createElement('div'), w = document.createElement('div'), bg = document.createElement('div'), fg = document.createElement('div');
    c.style.cssText = FILL; w.style.cssText = FILL;
    bg.style.cssText = COBRE + 'display:none;filter:blur(40px) brightness(.7);transform:scale(1.15);';
    fg.style.cssText = COBRE;
    w.appendChild(bg); w.appendChild(fg); c.appendChild(w); el.appendChild(c);
    var fc = document.createElement('div');   // tom da película (papel): normal, por cima da foto; a dessaturação é filtro na foto (pintarPx)
    fc.style.cssText = FILL + 'z-index:90;pointer-events:none;opacity:0;';
    el.appendChild(fc);
    el.style.overflow = 'hidden';
    el._c = c; el._w = w; el._bg = bg; el._fg = fg; el._fc = fc; el._ent = []; el._mov = null;
    pintarPeli(el, true);
  }
  function ajustar(el, retrato) {
    var modo = cfg.fotoEmPe;
    el._fg.style.backgroundSize = (retrato && modo !== 'cortar') ? 'contain' : 'cover';
    el._bg.style.display = (retrato && modo === 'desfoque') ? 'block' : 'none';
    el.style.backgroundColor = (retrato && modo === 'inteira') ? '#0b0f14' : '#000';
  }

  // ---- transições: cada uma monta animações para a camada nova (n) e/ou a antiga (p) ----
  // fill 'both' sempre: a animação segura o quadro final até concluir() desmontar tudo de uma vez (nada é devolvido ao estilo base no meio do caminho,
  // que era a brecha do quadro piscando). O estado final da entrada é igual ao natural, então cancelar no fim não muda nada na tela.
  function A(cam, alvo, kf, dur, ease, atraso, fill) {
    var a = alvo.animate(kf, { duration: dur, easing: ease, delay: atraso || 0, fill: fill || 'both' });
    cam._ent.push(a); return a;
  }
  // Elementos extras de uma transição (sombras, chuva do Matrix): vivem dentro da camada e saem sempre, mesmo se a troca for interrompida.
  function extra(el, css) {
    var o = document.createElement('div');
    o.style.cssText = FILL + 'pointer-events:none;z-index:5;' + css;
    el.appendChild(o); (el._extra = el._extra || []).push(o); return o;
  }
  function limpar(el) {
    (el._extra || []).forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
    el._extra = [];
    if (el._c) { el._c.style.clipPath = ''; el._c.style.visibility = ''; }   // o recorte do folhear e a foto escondida não podem ficar presos
    if (el._bgc != null) { el.style.backgroundColor = el._bgc; el._bgc = null; }   // devolve o fundo que o folhear tornou transparente
  }
  var CHUVA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.=*+-<>|';
  function mMul(M, N) { return [M[0] * N[0] + M[2] * N[1], M[1] * N[0] + M[3] * N[1], M[0] * N[2] + M[2] * N[3], M[1] * N[2] + M[3] * N[3], M[0] * N[4] + M[2] * N[5] + M[4], M[1] * N[4] + M[3] * N[5] + M[5]]; }
  function mInv(M) { var det = M[0] * M[3] - M[1] * M[2], a = M[3] / det, b = -M[1] / det, c = -M[2] / det, d = M[0] / det; return [a, b, c, d, -(a * M[4] + c * M[5]), -(b * M[4] + d * M[5])]; }
  // ---- folhear: dobra de canto. O canto inferior direito (P) é puxado até Q; a linha de dobra é a mediatriz de P-Q. ----
  function recortar(poly, mx, my, ux, uy, lado) {      // Sutherland-Hodgman contra o semiplano da dobra
    var out = [], i, a, b, fa, fb, t;
    for (i = 0; i < poly.length; i++) {
      a = poly[i]; b = poly[(i + 1) % poly.length];
      fa = lado * ((a[0] - mx) * ux + (a[1] - my) * uy); fb = lado * ((b[0] - mx) * ux + (b[1] - my) * uy);
      if (fa <= 0) out.push(a);
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function caminhoCanto(s, W, H) {   // 0..0,22: dobra pequena na diagonal ("orelha"); depois puxa para a esquerda, subindo um pouco
    var D = [W * .83, H * .74], C = [W * .2, H * .55], E = [-W * 1.3, H * .58], k, m;
    if (s <= .22) {   // a velocidade no fim da orelha iguala a do início do puxão: sem parada e arranque no meio do gesto
      var v1 = Math.sqrt((D[0] - W) * (D[0] - W) + (D[1] - H) * (D[1] - H)) / .22, v2 = 2 * Math.sqrt((C[0] - D[0]) * (C[0] - D[0]) + (C[1] - D[1]) * (C[1] - D[1])) / .78;
      var a = Math.max(0, Math.min(1, 2 - v2 / v1));
      k = s / .22; k = a * k + (1 - a) * k * k;
      return [W + (D[0] - W) * k, H + (D[1] - H) * k];
    }
    k = (s - .22) / .78; m = 1 - k;
    return [m * m * D[0] + 2 * m * k * C[0] + k * k * E[0], m * m * D[1] + 2 * m * k * C[1] + k * k * E[1]];
  }
  function folhear(T, R, d, dir) {   // T = camada que se dobra (a antiga ao avançar, a nova ao voltar); R = a que aparece por baixo
    // O recorte da dobra não é mais um clip-path recalculado a cada quadro (repintava a foto inteira): são caixas giradas com overflow:hidden,
    // e a foto vai contra-girada dentro delas. Por quadro só mudam transforms, que a placa de vídeo move sem repintar.
    var W = T.clientWidth || window.innerWidth, H = T.clientHeight || window.innerHeight, L = 2 * Math.sqrt(W * W + H * H), PR = Math.sqrt(W * W + H * H) + 160;
    if (T._bgc == null) T._bgc = T.style.backgroundColor;
    T.style.backgroundColor = 'transparent';                                  // senão o fundo da camada tapa a foto que aparece por baixo
    if (T._mov) { try { T._mov.pause(); } catch (e) { /* já concluída */ } }  // congela o movimento lento para foto e verso ficarem iguais
    var trW = ''; try { var tr = getComputedStyle(T._w).transform; if (tr && tr !== 'none') trW = tr; } catch (e) { /* sem estilo calculado */ }
    function foto() {   // cópia da foto para a dobra. O filtro de estudo (SVG) vem junto na cópia (cloneNode copia o estilo): a foto que sai mantém o efeito até sumir
      var c = T._c.cloneNode(true); if (trW) c.firstChild.style.transform = trW;
      return c;
    }
    var BOX = 'position:absolute;top:0;left:0;transform-origin:0 0;will-change:transform;';
    function recorte(pai) {   // caixa (PR de fundo x L de comprimento) que recorta um semiplano + folha W x H que desfaz a rotação
      var c = document.createElement('div'), w = document.createElement('div');
      c.style.cssText = BOX + 'width:' + PR + 'px;height:' + L + 'px;overflow:hidden;';
      w.style.cssText = BOX + 'width:' + W + 'px;height:' + H + 'px;';
      c.appendChild(w); pai.appendChild(c); return { c: c, w: w };
    }
    function mat(M) { return 'matrix(' + M.map(function (v, q) { return v.toFixed(q < 4 ? 6 : 2); }).join(',') + ')'; }
    var base = extra(T, 'display:none;'), rb = recorte(base);                 // o que sobrou da folha
    rb.w.appendChild(foto());
    var flap = extra(T, 'transform-origin:0 0;display:none;will-change:transform;'), rf = recorte(flap);   // a parte levantada, espelhada pela dobra
    rf.w.appendChild(foto());
    var veil = document.createElement('div'); veil.style.cssText = FILL + 'background:rgba(247,244,236,.32);'; rf.w.appendChild(veil);
    var luz = document.createElement('div');
    luz.style.cssText = 'position:absolute;top:0;left:0;width:300px;height:' + L + 'px;transform-origin:0 0;will-change:transform;' +
      'background:linear-gradient(to right, rgba(0,0,0,.42), rgba(255,255,255,.16) 130px, rgba(255,255,255,0) 300px);';
    rf.w.appendChild(luz);
    var sombra = extra(R, 'right:auto;bottom:auto;width:120px;height:' + L + 'px;transform-origin:0 0;display:none;will-change:transform;' +
      'background:linear-gradient(to right, rgba(0,0,0,.45), rgba(0,0,0,0) 120px);');
    var clk = A(T, extra(T, 'opacity:0'), [{ opacity: 0 }, { opacity: 1 }], d, SLIDE, 0, 'both');   // relógio da transição (segue pausa/pulo/cancelamento)
    function desenhar(s) {
      var q = caminhoCanto(s, W, H), dx = W - q[0], dy = H - q[1], len = Math.sqrt(dx * dx + dy * dy), ux, uy, mx, my, Tc, Tb, k;
      if (len < .5) { T._c.style.visibility = ''; base.style.display = 'none'; flap.style.display = 'none'; sombra.style.display = 'none'; return; }
      ux = dx / len; uy = dy / len; mx = (W + q[0]) / 2; my = (H + q[1]) / 2;
      T._c.style.visibility = 'hidden'; base.style.display = 'block'; flap.style.display = 'block';
      Tc = mMul([1, 0, 0, 1, mx, my], mMul([ux, uy, -uy, ux, 0, 0], [1, 0, 0, 1, 0, -L / 2]));   // origem no vinco, x ao longo de u: semiplano da aba (x >= 0)
      Tb = mMul(Tc, [1, 0, 0, 1, -PR, 0]);                                                         // semiplano que fica (x <= 0)
      rf.c.style.transform = mat(Tc); rf.w.style.transform = mat(mInv(Tc));
      rb.c.style.transform = mat(Tb); rb.w.style.transform = mat(mInv(Tb));
      k = mx * ux + my * uy;
      flap.style.transform = mat([1 - 2 * ux * ux, -2 * ux * uy, -2 * ux * uy, 1 - 2 * uy * uy, 2 * k * ux, 2 * k * uy]);   // espelha pela dobra
      luz.style.transform = mat(Tc); sombra.style.transform = mat(Tc); sombra.style.display = 'block'; sombra.style.opacity = Math.min(1, len / 220);
    }
    function quadro() {
      var pr = 0, st = clk.playState;
      if (st === 'idle') return;                        // cancelada: quem cancelou já limpou, não redesenha por cima
      try { pr = clk.effect.getComputedTiming().progress || 0; } catch (e) { pr = st === 'finished' ? 1 : 0; }
      if (st === 'finished') pr = 1;
      desenhar(dir > 0 ? pr : 1 - pr);
      if (st !== 'finished' && st !== 'idle') requestAnimationFrame(quadro);
    }
    desenhar(dir > 0 ? 0 : 1); requestAnimationFrame(quadro);
  }

  function escolherTransicao() {
    var t = cfg.transicao;
    if (t !== 'aleatoria') return t;
    var pool = (cfg.transicoesAleatorias && cfg.transicoesAleatorias.length) ? cfg.transicoesAleatorias : SORTEIO;
    var p = pool.filter(function (x) { return x !== ultTrans; });
    ultTrans = sortear(p.length ? p : pool);
    return ultTrans;
  }
  function transicao(t, n, p, d, dir) {
    var h = d / 2, e, s, L = 100 * dir, G = 90 * dir;   // dir: 1 avançando, -1 voltando
    switch (t) {
      case 'fadepreto':        // a antiga some até o preto, a nova nasce do preto
        A(p, p, [{ opacity: 1 }, { opacity: 0 }], h, IO, 0, 'both');
        A(n, n, [{ opacity: 0 }, { opacity: 1 }], h, IO, h);
        break;
      case 'deslizar':         // a nova entra pela direita (ao voltar, pela esquerda) por cima da antiga
        A(n, n, [{ transform: 'translateX(' + L + '%)' }, { transform: 'translateX(0)' }], d, SLIDE);
        break;
      case 'empurrar':         // a nova empurra a antiga para a esquerda (ao voltar, para a direita)
        A(n, n, [{ transform: 'translateX(' + L + '%)' }, { transform: 'translateX(0)' }], d, SLIDE);
        A(p, p, [{ transform: 'translateX(0)' }, { transform: 'translateX(' + (-L) + '%)' }], d, SLIDE, 0, 'both');
        break;
      case 'revelar':          // cortina: a foto nova fica parada e a janela abre da direita para a esquerda (ao voltar, o inverso)
        e = 'X'; s = L;
        A(n, n, [{ transform: 'translate' + e + '(' + s + '%)' }, { transform: 'translate' + e + '(0%)' }], d, SLIDE);
        A(n, n._c, [{ transform: 'translate' + e + '(' + (-s) + '%)' }, { transform: 'translate' + e + '(0%)' }], d, SLIDE);
        break;
      case 'zoom':             // a nova chega de perto e assenta
        A(n, n, [{ opacity: 0 }, { opacity: 1 }], d, IO);
        A(n, n._c, [{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], d, OUT);
        break;
      case 'mergulho':         // a antiga avança e some, revelando a nova por baixo
        A(p, p, [{ opacity: 1 }, { opacity: 0 }], d, IO, 0, 'both');
        A(p, p._c, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }], d, IO, 0, 'both');
        A(n, n._c, [{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], d, OUT);
        break;
      case 'virar':            // giro em 3D: a antiga gira até sumir de lado, a nova gira até aparecer
        A(p, p, [{ transform: 'perspective(1800px) rotateY(0deg)' }, { transform: 'perspective(1800px) rotateY(' + (-G) + 'deg)' }], h, IO, 0, 'both');
        A(n, n, [{ transform: 'perspective(1800px) rotateY(' + G + 'deg)' }, { transform: 'perspective(1800px) rotateY(0deg)' }], h, IO, h);
        break;
      case 'desfocar':         // a nova entra desfocada e ganha foco (mais pesada para a GPU)
        A(n, n, [{ opacity: 0 }, { opacity: 1 }], d, IO);
        A(n, n._c, [{ filter: 'blur(26px)', transform: 'scale(1.06)' }, { filter: 'blur(0px)', transform: 'scale(1)' }], d, OUT);
        break;
      case 'folhear':          // dobra de canto: o canto inferior direito dobra e é puxado (ao voltar, a folha se desdobra de volta)
        if (dir > 0) folhear(p, n, d, 1); else folhear(n, p, d, -1);
        break;
      case 'matrix':           // chuva de caracteres verdes varre a tela e a foto nova aparece por onde ela passa
        var ov = extra(n, 'overflow:hidden;'), COLS = 26, i, k, col, len, txt, dur, atr, a = dir > 0 ? -90 : 105, b = dir > 0 ? 105 : -90;
        A(n, extra(n, 'background:#00170a;opacity:0'), [{ opacity: 0, offset: 0 }, { opacity: .55, offset: .5 }, { opacity: 0, offset: 1 }], d, 'linear', 0, 'both');
        A(n, n, [{ clipPath: dir > 0 ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)' }], d * .6, 'linear', d * .18);
        for (i = 0; i < COLS; i++) {
          len = 12 + Math.floor(Math.random() * 12); txt = '';
          for (k = 0; k < len; k++) txt += CHUVA.charAt(Math.floor(Math.random() * CHUVA.length)) + (k < len - 1 ? '\n' : '');
          col = document.createElement('div'); col.textContent = txt;
          col.style.cssText = 'position:absolute;top:0;left:' + (i * 100 / COLS) + '%;width:' + (100 / COLS) + '%;text-align:center;white-space:pre;' +
            'font:700 3.3vh/1.15 "Courier New",monospace;color:transparent;-webkit-background-clip:text;background-clip:text;' +
            'background-image:linear-gradient(to ' + (dir > 0 ? 'bottom' : 'top') + ',rgba(0,255,70,0),#9dffb4);';
          ov.appendChild(col);
          dur = d * (.55 + Math.random() * .1); atr = Math.random() * d * .35;   // atraso + duração nunca passam de d
          A(n, col, [{ transform: 'translate3d(0,' + a + 'vh,0)' }, { transform: 'translate3d(0,' + b + 'vh,0)' }], dur, 'linear', atr, 'both');
        }
        break;
      default:                 // 'fade' e 'kenburns'
        A(n, n, [{ opacity: 0 }, { opacity: 1 }], d, IO);
    }
  }
  // ---- movimento lento durante toda a exibição ----
  // Nomes pelo que a FOTO faz: esquerda = a foto desliza para a esquerda. As panorâmicas retas usam o centro como origem e ±4 % com zoom de 1,1
  // (folga de 5 % de cada lado), então a borda nunca aparece. 'panoramica' é a diagonal de sempre (o nome fica para não quebrar o que já foi salvo).
  var MOV_SORTEIO = ['aproximar', 'afastar', 'deriva', 'panoramica', 'esquerda', 'direita', 'subir', 'descer', 'respirar'];
  var MOV_KENBURNS = ['aproximar', 'afastar', 'panoramica'];
  function movimento(n, tipo, ms) {
    var kf, sinal, reta = null;
    if (tipo === 'kenburns') tipo = sortear(MOV_KENBURNS);
    else if (tipo === 'aleatorio') { do { tipo = sortear(MOV_SORTEIO); } while (tipo === ultMov); }
    ultMov = tipo;
    n._w.style.transformOrigin = sortear(ORIGENS);
    if (tipo === 'aproximar') kf = [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }];
    else if (tipo === 'afastar') kf = [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }];
    else if (tipo === 'deriva') {   // aproxima enquanto escorrega um pouco para um canto
      sinal = sortear([-1, 1]);
      kf = [{ transform: 'translate3d(0,0,0) scale(1)' }, { transform: 'translate3d(' + (-1.5 * sinal) + '%,' + (-1 * sinal) + '%,0) scale(1.12)' }];
    } else if (tipo === 'respirar') {   // vai e volta, bem de leve (zoom de 6 %), com as pontas suaves
      kf = [{ transform: 'scale(1)', easing: 'ease-in-out' }, { transform: 'scale(1.06)', offset: .5, easing: 'ease-in-out' }, { transform: 'scale(1)' }];
    } else if (tipo === 'esquerda' || tipo === 'direita' || tipo === 'subir' || tipo === 'descer') {
      reta = { esquerda: ['4%', '0%', '-4%', '0%'], direita: ['-4%', '0%', '4%', '0%'], subir: ['0%', '4%', '0%', '-4%'], descer: ['0%', '-4%', '0%', '4%'] }[tipo];
      n._w.style.transformOrigin = '50% 50%';
      kf = [{ transform: 'translate3d(' + reta[0] + ',' + reta[1] + ',0) scale(1.1)' }, { transform: 'translate3d(' + reta[2] + ',' + reta[3] + ',0) scale(1.1)' }];
    } else {   // 'panoramica': diagonal
      sinal = sortear([-1, 1]);
      kf = [{ transform: 'translate3d(' + (-2.6 * sinal) + '%,' + (-0.8 * sinal) + '%,0) scale(1.1)' },
            { transform: 'translate3d(' + (2.6 * sinal) + '%,' + (0.8 * sinal) + '%,0) scale(1.1)' }];
    }
    n._mov = n._w.animate(kf, { duration: ms, easing: 'linear', fill: 'forwards' });
  }

  // ---- fim da transição: UM ponto só, sempre nesta ordem ----
  // Antes eram três temporizadores soltos (+60 ms a legenda, +120 ms a limpeza, +150 ms esconder a foto antiga) que se atropelavam: no intervalo
  // entre eles a foto antiga (ou o que a transição escondera) podia reaparecer por 1 ou 2 quadros. Agora quem manda é o relógio da própria animação.
  var trans = 0;   // número da troca em curso: o fim atrasado de uma troca já substituída não faz nada
  function fimDaTroca(meu, prev, next) {
    if (meu !== trans) return;                          // outra troca começou e já limpou as duas camadas
    prev.style.opacity = '0';                           // 1) a antiga sai de cena, escondida de verdade, ainda com as animações dela seguras
    prev._ent.forEach(cancelar); prev._ent = [];
    (prev._fim || []).forEach(cancelar); prev._fim = [];   // a escondida de verdade: sem animação segurando opacity 1
    if (prev._mov) { cancelar(prev._mov); prev._mov = null; }   // camada escondida não gasta GPU
    prev.style.zIndex = '3'; next.style.zIndex = '2';   // 1a) repouso: a escondida por cima da visível (a que sai já não aparece)
    pintarPeli(prev, true);                             // 1b) a que saiu esteve com o filtro até aqui; escondida, adota o estado atual dos filtros
    limpar(prev);                                       // 2) só agora devolve o que a transição mexeu (recorte, visibilidade, fundo): ninguém vê
    prev._fg.style.backgroundImage = 'none'; prev._bg.style.backgroundImage = 'none';   // 3) a camada escondida não guarda foto: nunca mais pisca uma imagem velha
    next._ent.forEach(cancelar); next._ent = [];        // 4) a nova larga as animações: o quadro final delas já era o natural
    limpar(next);
    try { Show.aoFimTransicao(); } catch (e) { /* legenda é opcional */ }
  }
  function aposPintar(fn) { requestAnimationFrame(function () { requestAnimationFrame(fn); }); }   // espera o último quadro ser pintado antes de desmontar

  function mostrar(bg, retrato, dir) {
    var meu = ++trans, next = camadas[1 - cur], prev = camadas[cur], d = cfg.duracaoTransicaoSeg * 1000, t = escolherTransicao();
    dir = dir || 1;
    // pulo rápido: conclui a entrada ainda em curso da foto atual (sem isso abria um buraco preto)
    prev._ent.forEach(concluir); prev._fim = (prev._fim || []).concat(prev._ent); prev._ent = [];   // concluída segura o quadro final (fill) até a camada sair de cena: cancelada no fimDaTroca
    next._ent.forEach(cancelar); next._ent = [];
    (next._fim || []).forEach(cancelar); next._fim = [];   // sobras concluídas de quando esta camada saiu: sem isso a escondida seguia com opacity 1 (só ficava invisível por estar por baixo)
    if (next._mov) { cancelar(next._mov); next._mov = null; }
    limpar(next); limpar(prev);                          // sobras de sombra/chuva de uma transição interrompida
    next.style.transformOrigin = prev.style.transformOrigin = ''; next.style.backfaceVisibility = prev.style.backfaceVisibility = '';
    var topo = t === 'mergulho' || (t === 'folhear' && dir > 0);   // a que sai fica por cima
    // Empilhamento: a camada que sai (e pode estar com filtro) NÃO muda de z-index no começo da troca; refazer a ordem de uma camada com filtro na TV a fazia piscar.
    // Em repouso a escondida já fica por cima (z 3) da visível (z 2); o fimDaTroca refaz isso com a camada que acabou de sumir. Só mergulho e folhear (a que sai fica por cima) mudam a ordem.
    var zn = +next.style.zIndex || 0, zp = +prev.style.zIndex || 0;
    if (topo) { if (zp <= zn) { prev.style.zIndex = '4'; next.style.zIndex = '3'; } }
    else if (zn <= zp) { next.style.zIndex = '3'; prev.style.zIndex = '2'; }
    next._fg.style.backgroundImage = bg; next._bg.style.backgroundImage = bg;
    pintarPeli(next, true);                              // a que vai entrar nasce limpa
    next._w.style.transformOrigin = '50% 50%';
    ajustar(next, retrato);
    next.style.opacity = '1'; next.style.transform = 'none';
    cur = 1 - cur; atual = { retrato: retrato, u: null };
    if (t !== 'corte') transicao(t, next, prev, d, dir);   // antes do movimento: o folhear congela o movimento só da camada que sai
    var mov = cfg.movimento;
    if (mov === 'nenhum' && t === 'kenburns') mov = 'kenburns';          // "Ken Burns" continua valendo como era
    if (mov && mov !== 'nenhum') movimento(next, mov, cfg.intervaloSeg * 1000 + d + 1500);
    if (t === 'corte') { aposPintar(function () { fimDaTroca(meu, prev, next); }); return 0; }
    // relógio mestre: dura exatamente a transição e é o único que decide quando ela acabou (segue pausa, pulo e cancelamento do navegador)
    var rel = A(next, extra(next, 'opacity:0'), [{ opacity: 0 }, { opacity: 1 }], d, 'linear', 0, 'both');
    rel.finished.then(function () { aposPintar(function () { fimDaTroca(meu, prev, next); }); }, function () { /* cancelado: a troca seguinte já limpou */ });
    return d;
  }

  // ---- de onde vem a próxima imagem (consumir=false só espia, para pré-carregar) ----
  function proximaFonte(consumir) {
    var u;
    if (lista.length) {
      if (idx >= lista.length) {
        if (!consumir) return null;
        var ult = lista[lista.length - 1];
        lista = ordenar(lista);
        if (lista.length > 1 && lista[0] === ult) lista.push(lista.shift());   // não repete a mesma foto na virada
        idx = 0;
      }
      u = lista[idx]; if (consumir) idx++;
      return { u: u, fonte: 'lista' };
    }
    if (cfg.imagens.length) { u = cfg.imagens[iCfg % cfg.imagens.length]; if (consumir) iCfg++; return { u: u, fonte: 'config' }; }
    if (cfg.usarInternetSeSemPasta) {
      if (!netUrl) netUrl = 'https://picsum.photos/1920/1080?random=' + Date.now();
      u = netUrl; if (consumir) netUrl = null;
      return { u: u, fonte: 'internet' };
    }
    return null;
  }
  function carregar(u, ok, falha) {
    var img = (pre && pre.u === u) ? pre.img : null;
    if (img) pre = null;
    function fim() { if (img.naturalWidth > 0) ok(img); else falha(); }
    if (!img) { img = new Image(); img.onload = fim; img.onerror = falha; img.src = u; return; }
    if (img.complete) fim(); else { img.onload = fim; img.onerror = falha; }
  }
  function precarregar() {
    var u = null;
    if (pos < hist.length - 1) u = hist[pos + 1].u;
    else { var p = proximaFonte(false); if (p) u = p.u; }
    if (!u || (pre && pre.u === u)) return;
    var img = new Image(); img.src = u; pre = { u: u, img: img };
  }
  function decodificar(img, fn) {   // a foto já decodificada antes da transição: o primeiro quadro não engasga
    if (img.decode) img.decode().then(fn, fn); else fn();
  }
  function exibir(u, fonte, nova, tentativa) {
    var meu = ++tok, dir = sentido;                     // resposta atrasada de uma escolha antiga é descartada
    tentativa = tentativa || 0;
    carregar(u, function (img) { decodificar(img, function () {
      if (meu !== tok) return;
      fails = 0; onPhoto = true;
      if (nova) { hist.push({ u: u, f: fonte }); if (hist.length > HIST_VOLTAR + 1) hist.shift(); pos = hist.length - 1; }
      var d = mostrar(cssUrl(u), img.naturalHeight > 1.1 * img.naturalWidth, dir);
      atual.u = u; atual.f = fonte; atual.w = img.naturalWidth; atual.h = img.naturalHeight; fimTrans = Date.now() + d;
      try { Show.aoExibir(u, fonte, d); } catch (e) { /* legenda é opcional */ }
      precarregar();
      reiniciarTimer();                                 // a contagem do intervalo recomeça agora e só corre depois da transição
    }); }, function () {
      if (meu !== tok) return;
      fails++;
      try { Show.aoFalhar(fails, fonte, u); } catch (e) { /* aviso é opcional */ }
      if (fonte === 'lista') { var k = lista.indexOf(u); if (k >= 0) { lista.splice(k, 1); if (k < idx) idx--; } }   // arquivo ruim sai da rodada
      if (fonte !== 'internet' && tentativa < 4) {      // pula na hora para a próxima em vez de esperar o intervalo inteiro
        var p2 = proximaFonte(true);
        sentido = 1;                                    // pulo de arquivo ruim sempre segue adiante
        if (p2) { exibir(p2.u, p2.fonte, true, tentativa + 1); return; }
      }
      if (!onPhoto) mostrar(fallbackBg(), false);       // com foto na tela, mantém a foto
    });
  }
  // ---- contagem até a próxima troca ----
  // restInt = quanto do intervalo ainda falta. Rodando, vira um setTimeout (venceEm = quando dispara). Parado (pausa, menu aberto ou app em segundo plano),
  // o timeout é desligado e restInt guarda o que faltava: ao soltar, a contagem segue dali. Foto nova ou intervalo novo volta ao intervalo inteiro.
  // Pausar soma +5 s a esse restante; abrir o menu só congela, sem somar.
  function parado() { return pausado || suspenso || menuAberto; }
  function guardarRestante() {   // chame ANTES de mudar o estado de parado: anota quanto falta e desliga o timeout
    if (!timer) return;
    restInt = Math.max(0, venceEm - Math.max(Date.now(), fimTrans));   // transição em curso não conta: o intervalo só corre depois dela
    clearTimeout(timer); timer = null;
  }
  function agendar() {
    guardarRestante();
    if (parado()) { try { Show.aoProgramar(null); } catch (e) { /* legenda é opcional */ } return; }
    var total = Math.max(0, fimTrans - Date.now()) + restInt;
    venceEm = Date.now() + total;
    timer = setTimeout(function () { timer = null; Show.proxima(); }, total);
    try { Show.aoProgramar(total); } catch (e) { /* a legenda usa isto para sair ANTES da próxima troca */ }
  }
  function reiniciarTimer() {   // foto nova: intervalo inteiro
    clearTimeout(timer); timer = null;
    restInt = cfg.intervaloSeg * 1000;
    agendar();
  }

  Show.iniciar = function (c, cams) {
    cfg = c; camadas = cams; cur = 0; lista = []; idx = 0; iCfg = 0; netUrl = null; pre = null;
    hist = []; pos = -1; onPhoto = false; fails = 0; pausado = false; suspenso = false; menuAberto = false; fimTrans = 0;
    clearTimeout(timer); timer = null; restInt = cfg.intervaloSeg * 1000;
    camadas.forEach(estruturar);
    mostrar(fallbackBg(), false);           // fundo suave já na abertura
  };
  Show.definirLista = function (uris, reiniciar) {
    lista = ordenar(uris || []); idx = 0; pre = null; hist = []; pos = -1;
    if (reiniciar !== false) Show.proxima();
  };
  Show.proxima = function () {
    sentido = 1;
    if (pos < hist.length - 1) { pos++; exibir(hist[pos].u, hist[pos].f, false); }
    else { var p = proximaFonte(true); if (p) exibir(p.u, p.fonte, true); }
    reiniciarTimer();
  };
  Show.anterior = function () {
    if (pos <= 0) return;                               // sem foto anterior: nada muda, a contagem segue
    sentido = -1; pos--; exibir(hist[pos].u, hist[pos].f, false);
    reiniciarTimer();
  };
  Show.aplicar = function (c) {
    var ordemMudou = c.ordem !== cfg.ordem, intervaloMudou = c.intervaloSeg !== cfg.intervaloSeg;
    cfg = c;
    if (ordemMudou && lista.length) { lista = ordenar(lista); idx = 0; pre = null; }
    if (atual) ajustar(camadas[cur], atual.retrato);
    if (intervaloMudou) reiniciarTimer(); else agendar();   // mexer em outra opção não zera a contagem
  };
  Show.pausar = function (p) {
    p = !!p;
    if (p === pausado) return pausado;
    if (p) { var contando = !!timer; guardarRestante(); if (contando) restInt += BONUS_PAUSA; }   // pausou: +5 s no que faltava
    pausado = p; agendar(); return pausado;
  };
  Show.menu = function (aberto) {   // menu aberto: congela a contagem, sem somar nada; ao fechar segue de onde estava
    aberto = !!aberto;
    if (aberto === menuAberto) return;
    guardarRestante(); menuAberto = aberto; agendar();
  };
  // naTroca = true: a foto nova já está na tela (a transição começou). Só ela muda; a que está saindo segue com o filtro até desaparecer.
  Show.filtroPixels = function (id, naTroca) {
    id = id || '';
    if (naTroca) { filtroPx = id; pintarPx(camadas[cur]); return; }
    if (id === filtroPx) return;
    filtroPx = id;
    camadas.forEach(pintarPx);
  };
  Show.pelicula = function (p, naTroca) {
    peli = p || null;
    if (naTroca) pintarPeli(camadas[cur], true); else camadas.forEach(function (el) { pintarPeli(el, false); });
  };
  Show.pausado = function () { return pausado; };
  Show.suspender = function (s) { guardarRestante(); suspenso = !!s; agendar(); };   // app em segundo plano: para de trocar foto
  Show.info = function () {
    if (!atual || !atual.u) return null;
    var nome = String(atual.u).split('/').pop();
    try { nome = decodeURIComponent(nome); } catch (e) { /* mantém como veio */ }
    var i = lista.indexOf(atual.u);
    return { nome: nome, n: i >= 0 ? i + 1 : 0, total: lista.length, uri: atual.u, fonte: atual.f, w: atual.w, h: atual.h };
  };
  window.Descanso.Show = Show;
})();
