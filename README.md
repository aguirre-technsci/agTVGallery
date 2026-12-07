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
./scripts/build.sh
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
4. Importar a pasta `src/` como projeto Tizen (ou gerar o `.wgt` e instalar por `tizen install`) e executar na TV.

## Uso

1. Crie a pasta `TELA_DESCANSO` no pendrive (ou no armazenamento da TV) e coloque as fotos.
2. Abra o app. **OK** abre o menu; **Voltar** fecha o app.
3. Para mudar opções sem refazer o pacote, coloque um `config.json` dentro de `TELA_DESCANSO`. O que for salvo pelo menu vale mais que o `config.json`, e o `config.json` vale mais que o `config.js`.

Sem pasta e sem lista de imagens, e com `usarInternetSeSemPasta: true` (padrão), o app busca fotos aleatórias em picsum.photos. Para nunca acessar a internet, coloque `false`.

Os metadados da legenda são gravados por um script à parte (`identificar_obras.py`), que não faz parte deste repositório.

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
