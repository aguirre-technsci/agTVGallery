# agTVGallery

Galeria de fotos em tela cheia para TV Samsung (Tizen), com transições, movimento lento, filtros, relógio e legenda de museu lida dos metadados da imagem.

Testado na Samsung UN43DU8000GXZD (43" Crystal UHD 4K, série DU8000).

## O que faz

- Lê as imagens de uma pasta `TELA_DESCANSO` (pendrive ou armazenamento da TV), com subpastas opcionais.
- Várias transições (`fade`, `deslizar`, `zoom`, `virar`, `kenburns` e outras) e movimentos lentos durante a foto.
- Filtros de cor, brilho, modo noturno e fotos em pé com fundo escuro, cortadas ou com fundo desfocado.
- Relógio e legenda de museu (título, artista, ano, estilo, museu, descrição) a partir do bloco EXIF do JPEG.
- Menu de configurações na própria TV (tecla **OK**), com edição dos metadados da imagem em exibição.
- Log de diagnóstico, com páginas de QR Code para ler o texto no celular.

Todas as opções e seus valores estão comentados em [`src/config.js`](src/config.js).

## Estrutura

```
src/        pacote do widget (config.xml na raiz, é a pasta que o Tizen Studio importa)
scripts/    build.sh e build.ps1: geram dist/agTVGallery.wgt
dist/       saída do build (ignorada pelo git)
```

## Gerar o pacote

Linux/macOS/WSL (precisa de `zip`):

```bash
bash scripts/build.sh
```

Windows (PowerShell):

```powershell
.\scripts\build.ps1
```

O resultado é `dist/agTVGallery.wgt`.

## Instalar na TV

O caminho geral para apps Tizen (os passos exatos mudam conforme o modelo e a versão do Tizen Studio):

1. Instalar o Tizen Studio e criar um perfil de certificado Samsung.
2. Ativar o **Modo desenvolvedor** na TV e apontar o IP do computador.
3. Conectar a TV pelo Device Manager.
4. Importar a pasta `src/` como projeto Tizen e executar na TV (é o caminho mais simples).

O `.wgt` gerado por `build.sh`/`build.ps1` é um zip da pasta `src/` (com o `config.xml` na raiz), sem assinatura. Se o seu jeito de instalar não assina sozinho, assine com o seu perfil de certificado, por exemplo `tizen package -t wgt -s <seu-perfil> -- src`. O certificado de desenvolvedor é pessoal, então o repositório não traz um `.wgt` pronto.

O certificado de desenvolvedor tem validade. Quando vence, o app instalado pode deixar de abrir até ser reassinado e reinstalado; as fotos e as configurações salvas ficam na TV. Confira o prazo do seu certificado no Certificate Manager do Tizen Studio.

## Uso

1. Crie a pasta `TELA_DESCANSO` no pendrive (ou no armazenamento da TV) e coloque as fotos.
2. Abra o app. **OK** abre o menu; **Voltar** fecha o app.
3. Para mudar opções sem refazer o pacote, coloque um `config.json` dentro de `TELA_DESCANSO`. O que for salvo pelo menu vale mais que o `config.json`, e o `config.json` vale mais que o `config.js`.

Sem pasta e sem lista de imagens, e com `usarInternetSeSemPasta: true` (padrão), o app busca fotos aleatórias em picsum.photos. Para nunca acessar a internet, coloque `false`.

Limites: o app lê até 3000 imagens por vez, em até 5 níveis de subpastas. Formatos de exibição: JPEG, PNG, WebP, GIF, BMP e AVIF. A legenda e a edição de metadados valem só para JPEG.

## Controle remoto

Com a foto na tela:

| Tecla | O que faz |
|---|---|
| Esquerda / Direita (ou Anterior / Próxima) | Foto anterior / próxima (volta até 5 fotos) |
| Cima / Baixo | Troca a subpasta |
| Play/Pause | Pausa e retoma (pausar soma 5 s ao tempo que falta) |
| OK | Abre o menu |
| Info | Mostra o nome do arquivo e revela a legenda por 15 s |
| Vermelha | Liga/desliga o relógio |
| Verde | Liga/desliga a legenda |
| Amarela | Passa para a próxima transição e já a mostra |
| Azul | Alterna o brilho (100, 70, 40, 20 %) |
| Voltar | Fecha o app |

Os filtros escolhidos valem só para a foto em que foram escolhidos.

## Formato dos metadados da legenda

O app lê o bloco EXIF (APP1) do JPEG, dentro dos primeiros 128 KB do arquivo. Quem grava esses campos é o `identificar_obras.py`, que não faz parte deste repositório; qualquer outra ferramenta serve, desde que respeite o formato abaixo.

| Campo da legenda | Onde está no EXIF |
|---|---|
| Título (obrigatório) | `XPTitle`; se faltar, o trecho de `ImageDescription` antes de ` — ` |
| Artista | `Artist`; se faltar, `XPAuthor` |
| Ano | Resumo `Título — Artista, ano` em `XPSubject` (ou, se faltar, em `ImageDescription`): o ano é o que vem depois de `, ` |
| Estilo, museu, descrição | `XPComment`, no formato `Estilo | Museu | Descrição`, separados por ` | ` |
| Fonte (opcional) | No fim do `XPComment`: `[fonte: texto]` |

Sem título, a imagem aparece sem legenda (com o alerta de metadados, se estiver ligado). Estilo, museu e descrição podem ficar vazios, mas as barras ` | ` mantêm a posição de cada um. Os campos também podem ser editados na própria TV: menu (OK), Editar metadados.

## Permissões do widget

`internet`, `filesystem.read`, `filesystem.write` (log e edição de metadados do JPEG), `productinfo` e `tv.inputdevice`. Ver `src/config.xml`.

## Aviso

Este software é fornecido "como está", sem garantia de qualquer tipo. O uso é por sua conta e risco.

Projeto independente, **sem vínculo com a Samsung**. Samsung e Tizen são marcas de seus respectivos titulares e aparecem aqui só para indicar compatibilidade.

Privacidade: o app não envia suas fotos nem seus metadados para lugar nenhum. A única conexão externa é a busca de fotos aleatórias em picsum.photos, quando não há pasta nem lista de imagens e `usarInternetSeSemPasta` está ligado. O log de diagnóstico pode conter nomes de arquivos das suas fotos; ele fica na TV e só sai se você ler os QR Codes do log.

## Segurança

Para relatar uma vulnerabilidade, veja o [`SECURITY.md`](SECURITY.md). Não abra issue pública com detalhes de falha de segurança.

## Licença

MIT, em [`LICENSE`](LICENSE). Componentes de terceiros em [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
