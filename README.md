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
- **XP** — Uma missão divide sua recompensa igualmente entre os atributos selecionados e credita a recompensa integral uma única vez no geral. Cada parte é arredondada para cima. Por exemplo, uma missão de 25 XP em dois atributos credita 13 XP a cada um e 25 XP no geral. Progresso e histórico existentes são recalculados com a nova divisão. A recompensa fica registrada com a missão. Desfazer ou excluir uma conclusão também reverte seu XP. Para editar recompensa ou atributos de uma missão concluída, desfaça a conclusão primeiro. Selecione **Editar** para mudar ou remover o prazo.
- **Visualizações de missões** — Em **Por prazo**, as próximas aparecem da data mais próxima à mais distante. As atrasadas, as sem prazo e as concluídas têm grupos próprios. Em **Por categoria**, cada missão pendente aparece nos atributos associados. Toque no título de um grupo para recolher ou expandir. Atrasos continuam disponíveis com a mesma recompensa.
- **Períodos** — A semana começa na segunda-feira. Os totais da tela **Evolução** seguem o período selecionado, com **Tudo** por padrão. O radar usa a mesma escala para os seis eixos dentro do período. Os percentuais dividem o XP atribuído entre os seis atributos.
- **Níveis** — Cada trilha começa no nível 1, com 0 XP. O custo começa em 75 XP e aumenta 5 XP por nível nos atributos. O nível geral custa 2,5 vezes o equivalente do atributo, arredondado para cima. A primeira versão tem títulos até o nível 100, com XP acumulado mesmo depois de atingir esse nível. O app registra todos os níveis ganhos ao concluir uma missão, inclusive quando o XP atravessa vários níveis. O histórico reflete as conclusões que seguem válidas. Subidas de nível são celebradas uma por vez. As barras do Status animam desde o último progresso visto, com efeitos reduzidos conforme a preferência de acessibilidade do sistema.

## Manutenção

| Arquivo | Responsabilidade |
| --- | --- |
| `src/config.js` | Dificuldades, recompensas, custo inicial, crescimento, atributos e janela de prazos |
| `src/model.js` | Regras de XP, níveis, histórico, datas e validação de backup |
| `src/storage.js` | Leitura e salvamento local, com serialização das gravações quando o navegador oferece Web Locks |
| `src/view.js` e `src/app.js` | Telas, gráficos e interações |
| `src/titles.js` | Catálogo com spoilers. Cada trilha é um array ordenado por nível, com o nível 1 no índice zero |
| `manifest.webmanifest`, `icons/` e `sw.js` | Instalação, ícones e cache offline |

Para expandir a progressão, acrescente títulos ao fim dos arrays em `src/titles.js` e atualize a contagem do teste. Os formulários usam a tabela de recompensas em `missionXpOptions`. Missões antigas preservam seu XP até que a recompensa seja alterada. Alterar a curva de níveis recalcula níveis e histórico a partir do XP registrado.

Ao publicar uma atualização, ajuste a versão do cache em `sw.js` e mantenha a lista de arquivos sincronizada com o app. Na próxima visita online, o navegador baixa a versão nova. Feche todas as janelas do app e reabra para ativá-la. Preserve o formato de dados ou inclua uma migração ao mudar a estrutura, incluindo a leitura de backups antigos.

## Registro rápido de missões fixas

Em **Status** ou **Missões**, toque em **Registro rápido** e escolha um atributo.
Toque em **Concluir** para registrar uma atividade já feita. Use **Criar fixa e concluir**
para salvar um modelo próprio e registrar a primeira conclusão na mesma operação.

Cada registro soma XP e aparece em **Concluídas** e **Evolução**. O modelo continua
disponível para repetir quando você fizer a atividade de novo. Desfazer apaga o
registro do histórico e reverte seu XP, mantendo o modelo. Backups antigos continuam
compatíveis e os novos incluem as missões fixas personalizadas.

### Atualizar uma instalação da primeira versão

No mesmo repositório, substitua `index.html`, `style.css`, `sw.js` e os arquivos
`app.js`, `config.js`, `model.js` e `view.js` na pasta `src`. Faça
commit na branch usada pelo Pages. Abra o app online depois da publicação e feche
e reabra todas as janelas do app para ativar a nova versão. Use o mesmo endereço
para acessar seus dados já salvos.

## Projetos, diárias e subcategorias

- Em **Registro rápido**, selecione a data da atividade antes de concluir ou criar uma missão fixa.
- Em **Projetos**, cadastre o nome, os atributos e o bônus. As tarefas começam com os atributos do projeto sugeridos, e você pode escolher atributos e XP próprios. O bônus fica disponível após concluir todas as
  tarefas e é creditado ao clicar em **Concluir projeto**.
- Em **Missões → Diárias de hoje**, cadastre, edite ou cancele modelos. Uma diária pode
  ser registrada uma vez por dia no calendário local. Apenas conclusões entram no histórico.
- No formulário, selecione os atributos e escolha uma subcategoria por atributo, se
  quiser. Ao criar uma subcategoria, digite o nome e salve junto com a missão.

A **Missão aleatória** aparece no Status e no filtro **Aleatório**. A seleção roda
entre 122 sugestões e vale 5 XP. Só as conclusões ficam no histórico. O filtro **Diárias** abre sua lista específica. Projetos têm aba própria. Ao registrar uma missão
pelo Status, as barras de XP atualizam na própria tela.

## Sono

Registre horas e minutos pela data em que acordou. O app credita cada hora completa
em Vitalidade e no nível geral. Editar corrige o registro do dia existente.
Acompanhe o gráfico e a média em 7 dias, 30 dias ou no mês e ano escolhidos. Dias
sem registro ficam fora da média. Em **Meta e diária vinculada**, ajuste a duração
da meta e, se quiser, vincule uma diária de Vitalidade para marcar ao bater a
meta. A conclusão por vínculo não cria uma segunda recompensa.

## Diário

Navegue pelo calendário com as setas. Cada dia mostra o número de atividades
concluídas e o XP. Ao filtrar uma categoria ou subcategoria, o calendário usa a
parte do XP creditada àquele atributo. Toque em um dia para salvar uma anotação,
até duas emoções ou ambos. Anotações e emoções integram o backup local.

## Missões recorrentes e próxima ação

Em **Missões → Recorrentes**, as séries são agrupadas pela frequência.
Para semanais e quinzenais, escolha o dia da semana. Nas quinzenais, você pode
começar na semana seguinte. Para o primeiro ou último dia do mês, o prazo
é calculado automaticamente. No modo mensal, a data inicial define o dia
preferido. Se o mês for mais curto, usa-se o último dia disponível.
Você pode concluir a ocorrência
até o dia previsto. O XP entra no dia em que você concluiu, e o próximo prazo
segue o calendário da série. Se o prazo passar em aberto, a ocorrência sai da
lista sem XP e a próxima aparece automaticamente.
Encerrar a série mantém as conclusões já registradas.

Nos projetos, a primeira tarefa aberta aparece como próxima ação. Você pode fixar
outra tarefa pendente. Ao concluí-la, o cartão destaca a próxima tarefa disponível.
