# Game of Life

Aplicativo de evolução pessoal para cadastrar missões, ganhar XP e acompanhar seis atributos e o nível geral. O mesmo código abre no navegador e pode ser instalado no celular como PWA.

## 1. Testar no computador

Extraia o ZIP. Abra um terminal na pasta que contém `index.html` e rode:

```sh
python -m http.server 8000
```

No Windows, use `py -m http.server 8000` se o comando `python` estiver indisponível. Abra [http://localhost:8000](http://localhost:8000). A PWA precisa de HTTPS ou do endereço local `localhost` para ativar o service worker. Serve abrir o site pelo navegador com o servidor rodando.

Para rodar os testes automatizados de regras e cache, use Node.js 20 ou superior e execute `node --test` na mesma pasta. O app em si é estático e dispensa instalação de dependências ou compilação.

## 2. Publicar gratuitamente no GitHub Pages

1. Entre no GitHub e crie um repositório **público** chamado `game-of-life`. No plano gratuito, o Pages está disponível para repositórios públicos.
2. No repositório, use **Add file → Upload files**. Envie o **conteúdo** da pasta extraída, preservando as subpastas `src` e `icons`. O arquivo `index.html` deve aparecer na raiz do repositório.
3. Se o arquivo oculto `.nojekyll` tiver ficado fora do upload, use **Add file → Create new file**, digite `.nojekyll` como nome e faça o commit. Faça commit dos arquivos na branch `main`. O README e os testes podem ficar no repositório. Mantenha seus arquivos de backup pessoal fora dele.
4. Abra **Settings → Pages**. Em **Build and deployment**, escolha **Deploy from a branch**. Selecione `main` e `/ (root)`, depois clique em **Save**.
5. Aguarde a publicação e abra o endereço HTTPS que aparecer em **Settings → Pages**. Para esse nome de repositório, normalmente será `https://SEU-USUARIO.github.io/game-of-life/`.

[Guia oficial do GitHub Pages](https://docs.github.com/pt/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 3. Instalar no celular

- **Android, no Chrome** — Abra o endereço publicado. No menu **⋮**, toque em **Instalar e criar atalho → Instalar**, ou no equivalente exibido pela sua versão. O botão **Instalar aplicativo** também aparece nas configurações do Game of Life quando o Chrome disponibiliza essa opção.
- **iPhone, no Safari** — Abra o endereço publicado e toque em **Compartilhar → Adicionar à Tela de Início**. Ative **Abrir como App da Web** se a opção aparecer, toque em **Adicionar** e abra pelo ícone criado.
- **Primeira abertura** — Abra pelo ícone com internet e espere **Pronto para usar offline** aparecer em **Configurações**. Em seguida, feche o app, ative o modo avião, reabra e teste o cadastro de uma missão.

[Instruções do Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=pt-BR) · [Instruções do Safari](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

## Dados e regras

- **Salvamento** — Cada alteração é gravada no dispositivo. O progresso está associado ao endereço e ao contexto onde o app foi aberto. Para levar seu progresso ao celular, use **Configurações → Exportar backup** no dispositivo antigo e **Importar backup** no novo. A importação valida o JSON e solicita confirmação antes de substituir os dados. Exporte uma cópia antes de limpar dados do navegador ou trocar de endereço.
- **XP** — Uma missão dá sua recompensa integral a cada atributo selecionado e credita a mesma recompensa uma única vez no geral. A recompensa fica registrada com a missão. Desfazer ou excluir uma conclusão também reverte seu XP. Para editar recompensa ou atributos de uma missão concluída, desfaça a conclusão primeiro. Selecione **Editar** para mudar ou remover o prazo.
- **Prazos** — Missões com prazo para hoje ou para os próximos três dias aparecem em **Próximas do vencimento**. Atrasos ficam disponíveis para reprogramação ou conclusão com a mesma recompensa.
- **Períodos** — A semana começa na segunda-feira. Os totais da tela **Evolução** seguem o período selecionado, com **Tudo** por padrão. O radar usa a mesma escala para os seis eixos dentro do período. Os percentuais dividem o XP atribuído entre os seis atributos.
- **Níveis** — Cada trilha começa no nível 1, com 0 XP. O custo inicial é 100 XP e cresce 25 XP por nível. A primeira versão tem títulos até o nível 100, com XP acumulado mesmo depois de atingir esse nível. O app registra todos os níveis ganhos ao concluir uma missão, inclusive quando o XP atravessa vários níveis. O histórico reflete as conclusões que seguem válidas.

## Manutenção

| Arquivo | Responsabilidade |
| --- | --- |
| `src/config.js` | Dificuldades, recompensas, custo inicial, crescimento, atributos e janela de prazos |
| `src/model.js` | Regras de XP, níveis, histórico, datas e validação de backup |
| `src/storage.js` | Leitura e salvamento local, com serialização das gravações quando o navegador oferece Web Locks |
| `src/view.js` e `src/app.js` | Telas, gráficos e interações |
| `src/titles.js` | Catálogo com spoilers. Cada trilha é um array ordenado por nível, com o nível 1 no índice zero |
| `manifest.webmanifest`, `icons/` e `sw.js` | Instalação, ícones e cache offline |

Para expandir a progressão, acrescente títulos ao fim dos arrays em `src/titles.js` e atualize a contagem do teste. Alterar as recompensas afeta novas missões e as que tiverem a dificuldade trocada. Alterar a curva de níveis recalcula níveis e histórico a partir do XP registrado.

Ao publicar uma atualização, ajuste a versão do cache em `sw.js` e mantenha a lista de arquivos sincronizada com o app. Na próxima visita online, o navegador baixa a versão nova. Feche todas as janelas do app e reabra para ativá-la. Preserve o formato de dados ou inclua uma migração ao mudar a estrutura, incluindo a leitura de backups antigos.
