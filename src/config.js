// Configuração padrão do pacote. Para mudar SEM refazer o pacote, coloque um arquivo
// config.json dentro da pasta TELA_DESCANSO (ele sobrescreve estes valores).
// Tudo isso também pode ser mudado pelo menu do app (tecla OK). O que você muda no menu fica salvo e vale mais que este arquivo.
window.DESCANSO_CONFIG = {
  pastaRaiz: 'TELA_DESCANSO',   // nome da pasta que o app procura (no pendrive ou no armazenamento da TV)
  pasta: '',                    // '' = lê TUDO (raiz + subpastas). 'Natal' = só essa subpasta. Aceita 'TELA_DESCANSO\\Natal' e 'Natal/2024'
  incluirSubpastas: true,       // false = só os arquivos diretamente na pasta escolhida
  ordem: 'aleatoria',           // 'aleatoria' ou 'nome'
  intervaloSeg: 30,             // segundos entre imagens (mínimo 5)
  transicao: 'fade',            // 'fade', 'fadepreto', 'deslizar', 'empurrar', 'revelar', 'zoom', 'mergulho', 'desfocar', 'virar', 'folhear', 'matrix', 'kenburns', 'corte' ou 'aleatoria'
  transicoesAleatorias: [],     // só no config.json: quais transições a 'aleatoria' sorteia. Ex.: ['fade','zoom','revelar']. Vazio = as leves (todas menos 'desfocar', 'folhear', 'matrix', 'kenburns' e 'corte')
  duracaoTransicaoSeg: 3,       // duração da transição (0,2 a 10, sempre menor que o intervalo)
  movimento: 'nenhum',          // movimento lento durante a foto: 'nenhum', 'aproximar', 'afastar', 'deriva' (aproxima escorregando), 'panoramica' (diagonal), 'esquerda', 'direita', 'subir', 'descer', 'respirar' (zoom leve de ida e volta) ou 'aleatorio' (combina com qualquer transição)
  fotoEmPe: 'inteira',          // fotos em pé: 'inteira' (com fundo escuro), 'cortar' ou 'desfoque' (fundo desfocado; pesa na GPU)
  brilho: 100,                  // 10 a 100. Escurece a imagem (não reduz a luz de fundo da TV)
  filtro: 'nenhum',             // 'nenhum', 'papel' (paperlike) ou 'pb' (preto e branco). Os filtros de estudo (relevo, contornos, nitidez, luz e sombra, alto contraste) só existem pelo menu: valem até trocar de foto e não ficam salvos
  filtroForca: 100,             // 10 a 100. Intensidade do filtro (100 = o filtro inteiro; menos = mais discreto)
  noturno: 'nao',               // 'nao', '22-06', '20-07' ou '00-06': nesse horário o brilho cai para no máximo 35
  protetorTV: 'bloquear',       // 'bloquear' = pede à TV para não ligar o protetor de tela dela enquanto o app roda; 'permitir'
  encerrarMin: 0,               // fecha o app depois de tantos minutos sem apertar tecla (0 = nunca). A TV continua ligada
  relogio: true,
  relogio24h: true,
  relogioPos: 'inf-esq',        // 'inf-esq' ou 'sup-dir'
  relogioData: true,            // false = só a hora
  mostrarStatus: 'auto',        // 'auto' = mostra 8 s ao abrir e fica fixo se houver problema; true = sempre; false = nunca
  legenda: 'sempre',            // legenda de museu com os metadados da obra: 'nao', 'sempre' ou uma fração do intervalo entre imagens: 'metade', 'quarto' (1/4), 'terco' (1/3). Conta a partir do fim da transição
  legendaDescricao: true,       // false = esconde o texto de descrição, mantém título, artista, ano e museu
  alertaMetadados: true,        // triângulo amarelo no canto superior esquerdo quando a imagem não tem metadados ou falta título, artista ou ano
  logModo: 'desligado',         // log de diagnóstico: 'nunca' = desativado (não registra nada); 'desligado' = só na memória enquanto o app roda; 'sempre' = grava também em TELA_DESCANSO/descanso.log (o do dia anterior vira descanso.ontem.log)
  logNivel: 'avisos',           // o que o log registra: 'completo', 'avisos' (erros e avisos) ou 'erros'
  imagens: [],                  // URLs opcionais, usadas se a pasta não existir ou estiver vazia
  usarInternetSeSemPasta: true  // sem pasta nem lista: usa fotos aleatórias do picsum.photos
};
