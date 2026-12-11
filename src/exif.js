// Lê os metadados que o identificar_obras.py grava no início do JPEG (bloco EXIF/APP1).
// Entrada: bytes iniciais do arquivo (Array ou Uint8Array; valores negativos de byte com sinal são aceitos).
// Saída: { titulo, artista, ano, estilo, museu, descricao, fonte } ou null se não houver título.
// Também escreve: Exif.editar(bytesIniciais, dados) monta o bloco EXIF novo (ver mais abaixo).
(function () {
  window.Descanso = window.Descanso || {};
  var TAM = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];   // bytes por item de cada tipo TIFF

  function u16(b, o, le) { return le ? (b[o] | (b[o + 1] << 8)) : ((b[o] << 8) | b[o + 1]); }
  function u32(b, o, le) {
    return le ? (b[o] + b[o + 1] * 256 + b[o + 2] * 65536 + b[o + 3] * 16777216)
              : (b[o] * 16777216 + b[o + 1] * 65536 + b[o + 2] * 256 + b[o + 3]);
  }
  function utf8(b, i, f) {
    while (f > i && b[f - 1] === 0) f--;
    var s = '';
    while (i < f) {
      var c = b[i++];
      if (c < 0x80) s += String.fromCharCode(c);
      else if (c >= 0xC0 && c < 0xE0 && i < f) s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
      else if (c >= 0xE0 && c < 0xF0 && i + 1 < f) { s += String.fromCharCode(((c & 15) << 12) | ((b[i] & 63) << 6) | (b[i + 1] & 63)); i += 2; }
      else if (c >= 0xF0 && i + 2 < f) {
        var cp = ((c & 7) << 18) | ((b[i] & 63) << 12) | ((b[i + 1] & 63) << 6) | (b[i + 2] & 63); i += 3; cp -= 0x10000;
        s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023));
      } else s += '�';
    }
    return s;
  }
  function utf16(b, i, f) {
    var s = '';
    for (; i + 1 < f; i += 2) { var c = b[i] | (b[i + 1] << 8); if (!c) break; s += String.fromCharCode(c); }
    return s;
  }

  function lerTiff(b, t, fim) {
    var le = b[t] === 0x49;
    if (u16(b, t + 2, le) !== 42) return null;
    var o = t + u32(b, t + 4, le);
    if (o + 2 > fim) return null;
    var n = u16(b, o, le), r = {};
    for (var i = 0; i < n; i++) {
      var e = o + 2 + i * 12;
      if (e + 12 > fim) break;
      var tag = u16(b, e, le), tipo = u16(b, e + 2, le), cnt = u32(b, e + 4, le), tam = (TAM[tipo] || 1) * cnt;
      var ini = tam <= 4 ? e + 8 : t + u32(b, e + 8, le);
      if (ini + tam > fim) continue;
      if (tag === 0x010E || tag === 0x013B) r[tag] = utf8(b, ini, ini + tam);                                  // descrição, artista
      else if (tag === 0x9C9B || tag === 0x9C9C || tag === 0x9C9D || tag === 0x9C9F) r[tag] = utf16(b, ini, ini + tam);  // XP*: UTF-16
    }
    return r;
  }

  function montar(r) {
    var desc = r[0x010E] || '', resumo = r[0x9C9F] || desc;
    var titulo = r[0x9C9B] || desc.split(' — ')[0] || '';
    if (!titulo) return null;
    var artista = r[0x013B] || r[0x9C9D] || '';
    var resto = resumo;                                   // resumo = "Título — Artista, ano"
    if (resto.indexOf(titulo) === 0) resto = resto.slice(titulo.length);
    if (artista && resto.indexOf(' — ' + artista) === 0) resto = resto.slice(artista.length + 3);
    var ano = resto.indexOf(', ') === 0 ? resto.slice(2).trim() : '';

    var fonte = '', com = (r[0x9C9C] || '').replace(/\s*\[fonte: ([^\]]*)\]\s*$/, function (_, f) { fonte = f; return ''; });
    com = com.replace(/\s+$/, '');
    var p = com.trim() ? com.split(/\s\|(?=\s|$)/).map(function (x) { return x.trim(); }) : [];   // " | " entre campos; o último pode terminar em " |"
    var estilo = '', museu = '', descricao = '';
    if (p.length >= 3) { estilo = p[0]; museu = p[1]; descricao = p.slice(2).join(' | '); }   // formato novo: 3 posições fixas
    else if (p.length === 2) { estilo = p[0]; descricao = p[1]; }                             // formato antigo
    else if (p.length === 1) descricao = p[0];
    if (!museu && /^NGA /.test(fonte)) museu = 'National Gallery of Art, Washington';
    return { titulo: titulo, artista: artista, ano: ano, estilo: estilo, museu: museu, descricao: descricao, fonte: fonte };
  }


  // ---------- escrita ----------
  // Monta o bloco APP1/EXIF novo. Em vez de reescrever o TIFF, mantém o original intacto (sub-IFDs, miniatura e demais etiquetas
  // continuam nos mesmos endereços) e acrescenta no fim um IFD0 novo: as etiquetas que não são nossas são copiadas, as nossas são recriadas.
  var NOSSAS = [0x010E, 0x013B, 0x9C9B, 0x9C9C, 0x9C9D, 0x9C9F];
  var PONTEIROS = [0x8769, 0x8825, 0xA005, 0x0111, 0x0201];   // ExifIFD, GPS, interoperabilidade, faixas e miniatura: o valor é um endereço
  function enc8(s) {
    var o = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c < 0xDC00 && i + 1 < s.length) { c = 0x10000 + ((c - 0xD800) << 10) + (s.charCodeAt(++i) - 0xDC00); }
      if (c < 0x80) o.push(c);
      else if (c < 0x800) o.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) o.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else o.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    o.push(0); return o;                                  // ASCII/UTF-8 do TIFF termina em zero
  }
  function enc16(s) {
    var o = [];
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o.push(c & 255, c >> 8); }
    o.push(0, 0); return o;
  }
  function limparTxt(s) { return String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s+$/, '').replace(/^\s+/, ''); }
  // dados -> as seis etiquetas, no mesmo formato que o identificar_obras.py grava e que montar() lê de volta
  function etiquetas(d) {
    var t = limparTxt(d.titulo), a = limparTxt(d.artista), y = limparTxt(d.ano), e = limparTxt(d.estilo), m = limparTxt(d.museu), f = limparTxt(d.fonte), c = limparTxt(d.descricao);
    var resumo = t + (a ? ' — ' + a : '') + (y ? ', ' + y : '');
    var com = (e || m || c) ? [e, m, c].join(' | ') : '';
    if (f) com += (com ? ' ' : '') + '[fonte: ' + f + ']';
    var r = {};
    r[0x010E] = { tipo: 2, b: enc8(resumo) };
    if (a) { r[0x013B] = { tipo: 2, b: enc8(a) }; r[0x9C9D] = { tipo: 1, b: enc16(a) }; }
    r[0x9C9B] = { tipo: 1, b: enc16(t) };
    r[0x9C9F] = { tipo: 1, b: enc16(resumo) };
    if (com) r[0x9C9C] = { tipo: 1, b: enc16(com) };
    return r;
  }
  function p16(o, v, le) { if (le) o.push(v & 255, (v >> 8) & 255); else o.push((v >> 8) & 255, v & 255); }
  function p32(o, v, le) { if (le) o.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); else o.push((v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255); }

  // b: bytes iniciais do arquivo. Devolve { inicio: Uint8Array (SOI + demais blocos antes do EXIF + APP1 novo), resto: posição, no arquivo antigo, de onde o resto continua }.
  // O arquivo novo = inicio + arquivo antigo a partir de "resto". Lança Error com .codigo se não der.
  function erroE(c, m) { var e = new Error(m || c); e.codigo = c; return e; }
  function editar(raw, dados) {
    if (!dados || !limparTxt(dados.titulo)) throw erroE('SEM_TITULO', 'O título não pode ficar vazio.');
    var b = raw;
    if (!(b instanceof Uint8Array)) { b = new Uint8Array(raw.length); for (var k = 0; k < raw.length; k++) b[k] = raw[k] & 255; }
    if (b.length < 12 || b[0] !== 0xFF || b[1] !== 0xD8) throw erroE('NAO_JPEG', 'Só dá para editar JPEG.');
    var i = 2, ini = 2, fim = 2, t = -1, tfim = 0, acheiFim = false;
    while (i + 4 <= b.length && b[i] === 0xFF) {
      var m = b[i + 1];
      if (m === 0xDA || m === 0xD9) break;
      var len = u16(b, i + 2, false);
      if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {
        if (i + 2 + len > b.length) throw erroE('LONGO', 'Bloco de metadados maior que a leitura inicial.');
        ini = i; fim = i + 2 + len; t = i + 10; tfim = fim; acheiFim = true; break;
      }
      if (m === 0xE0 && i === 2) { ini = fim = i + 2 + len; }   // JFIF fica primeiro; o EXIF vem logo depois
      i += 2 + len;
    }
    var out = [], le = true, base = [], antigo = null, proximoIfd = 0;
    if (acheiFim) {
      le = b[t] === 0x49;
      if (u16(b, t + 2, le) !== 42) throw erroE('TIFF_RUIM', 'Bloco EXIF com formato desconhecido.');
      var o = t + u32(b, t + 4, le);
      if (o + 2 > tfim) throw erroE('TIFF_RUIM', 'Bloco EXIF com formato desconhecido.');
      var n = u16(b, o, le); antigo = [];
      if (o + 2 + n * 12 + 4 > tfim) throw erroE('TIFF_RUIM', 'Bloco EXIF cortado.');
      var offIfd = o - t, cortavel = true;                   // endereço do IFD0 atual, relativo ao início do TIFF
      for (var q = 0; q < n; q++) {
        var e = o + 2 + q * 12, tag = u16(b, e, le);
        if (NOSSAS.indexOf(tag) < 0) {
          antigo.push(Array.prototype.slice.call(b, e, e + 12));
          var tamE = (TAM[u16(b, e + 2, le)] || 1) * u32(b, e + 4, le);   // valor curto (até 4 bytes) fica dentro da própria entrada: só conta como endereço se a etiqueta for um ponteiro
          if (tag === 0x014A || ((tamE > 4 || PONTEIROS.indexOf(tag) >= 0) && u32(b, e + 8, le) >= offIfd)) cortavel = false;   // algo de fora aponta para depois do IFD0 (sub-IFD, miniatura, dados): não dá para podar
        }
      }
      proximoIfd = u32(b, o + 2 + n * 12, le);
      if (proximoIfd >= offIfd) cortavel = false;
      // Cada edição nossa acrescenta um IFD0 novo no fim. Se o IFD0 atual é esse último bloco (nada de fora aponta para ele ou para depois dele),
      // ele e os textos antigos das nossas etiquetas são descartados: sem isso o bloco crescia a cada edição até estourar os 64 KB.
      for (var z = t; z < (cortavel ? o : tfim); z++) base.push(b[z]);   // o TIFF antigo nos mesmos endereços
    } else {
      base = [0x49, 0x49, 42, 0, 8, 0, 0, 0];                // TIFF novo, só com o cabeçalho; o IFD0 vai logo depois
      antigo = [];
    }
    var novas = etiquetas(dados), tags = Object.keys(novas).map(Number);
    var entradas = antigo.map(function (x) { return { tag: u16(x, 0, le), bruta: x }; });
    // dados longos das etiquetas novas vão depois do IFD0 novo; o IFD0 novo vai no fim do TIFF existente
    if (base.length % 2) base.push(0);
    var pos = base.length, nTot = entradas.length + tags.length, tamIfd = 2 + nTot * 12 + 4;
    var dadosPos = pos + tamIfd, dadosBytes = [];
    tags.forEach(function (tg) {
      var v = novas[tg], ent = [];
      p16(ent, tg, le); p16(ent, v.tipo, le); p32(ent, v.b.length, le);
      if (v.b.length <= 4) { for (var w = 0; w < 4; w++) ent.push(v.b[w] || 0); }
      else { p32(ent, dadosPos + dadosBytes.length, le); for (var w2 = 0; w2 < v.b.length; w2++) dadosBytes.push(v.b[w2]); if (dadosBytes.length % 2) dadosBytes.push(0); }
      entradas.push({ tag: tg, bruta: ent });
    });
    entradas.sort(function (x, y) { return x.tag - y.tag; });   // o TIFF exige as etiquetas em ordem crescente
    var ifd = []; p16(ifd, entradas.length, le);
    entradas.forEach(function (x) { for (var w = 0; w < 12; w++) ifd.push(x.bruta[w]); });
    p32(ifd, proximoIfd, le);
    var tiff = base.slice();
    if (acheiFim) { var off = []; p32(off, pos, le); for (var w3 = 0; w3 < 4; w3++) tiff[4 + w3] = off[w3]; }   // cabeçalho passa a apontar para o IFD0 novo
    else { var off2 = []; p32(off2, pos, le); for (var w4 = 0; w4 < 4; w4++) tiff[4 + w4] = off2[w4]; }
    tiff = tiff.concat(ifd, dadosBytes);
    var segLen = 2 + 6 + tiff.length;
    if (segLen > 65535) throw erroE('GRANDE', 'Metadados grandes demais para caber no bloco EXIF.');
    var seg = [0xFF, 0xE1, (segLen >> 8) & 255, segLen & 255, 0x45, 0x78, 0x69, 0x66, 0, 0].concat(tiff);
    var inicio = new Uint8Array(ini + seg.length);
    for (var s1 = 0; s1 < ini; s1++) inicio[s1] = b[s1];
    for (var s2 = 0; s2 < seg.length; s2++) inicio[ini + s2] = seg[s2];
    // confere: o que acabamos de montar tem que ser lido de volta igual ao que foi pedido
    var volta = window.Descanso.Exif.ler(inicio);
    var chaves = ['titulo', 'artista', 'ano', 'estilo', 'museu', 'fonte', 'descricao'];
    if (!volta) throw erroE('CONFERE', 'Conferência falhou: metadados novos não foram lidos de volta.');
    for (var kk = 0; kk < chaves.length; kk++) {
      if (chaves[kk] === 'museu' && !volta.museu !== !limparTxt(dados.museu) && /^NGA /.test(volta.fonte)) continue;   // o leitor completa o museu das fontes NGA
      if (volta[chaves[kk]] !== limparTxt(dados[chaves[kk]])) throw erroE('CONFERE', 'Conferência falhou no campo ' + chaves[kk] + '.');
    }
    return { inicio: inicio, resto: fim };
  }

  window.Descanso.Exif = {
    editar: editar,
    ler: function (raw) {
      if (!raw || raw.length < 12) return null;
      var b = raw;
      if (!(b instanceof Uint8Array)) { b = new Uint8Array(raw.length); for (var k = 0; k < raw.length; k++) b[k] = raw[k] & 255; }   // bytes com sinal (-128..127)
      if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
      var i = 2;
      while (i + 4 <= b.length && b[i] === 0xFF) {
        var m = b[i + 1];
        if (m === 0xDA || m === 0xD9) break;
        var len = u16(b, i + 2, false);
        if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {   // "Exif"
          var r = lerTiff(b, i + 10, Math.min(b.length, i + 2 + len));
          return r ? montar(r) : null;
        }
        i += 2 + len;
      }
      return null;
    }
  };
})();
