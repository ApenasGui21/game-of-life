// Every row has ten distinct steps. Each track can grow independently.
const tiers = [
  ['em treinamento', 'de bolso', 'com certificado', 'em sua fase rebelde', 'de segunda mão', 'com um plano', 'em liberdade condicional', 'sem manual', 'com licença provisória', 'que passou da introdução'],
  ['de plantão', 'da primeira tentativa', 'de fim de semana', 'em estágio probatório', 'com truques na manga', 'da pequena liga', 'do turno da noite', 'com ficha limpa', 'sob aplausos discretos', 'de carteira assinada'],
  ['da rua principal', 'da torre oeste', 'do salão azul', 'do pelotão dourado', 'do círculo de prata', 'da ponte suspensa', 'da guilda oculta', 'do pátio de cristal', 'da academia lunar', 'da ordem do eclipse'],
  ['dos ventos do norte', 'das cidades gêmeas', 'das sete chaves', 'do lago espelhado', 'da muralha viva', 'dos relógios partidos', 'da biblioteca submersa', 'do vale sem sono', 'do deserto azul', 'das montanhas errantes'],
  ['da chama azul', 'da lua partida', 'da aurora dourada', 'da noite branca', 'do trovão mudo', 'das marés invertidas', 'das coroas de gelo', 'dos sóis dourados', 'da chuva de vidro', 'do eclipse eterno'],
  ['das agulhas do destino', 'do céu subterrâneo', 'dos rios de mercúrio', 'dos dragões de névoa', 'do arquipélago suspenso', 'dos espelhos do futuro', 'dos ciclones gêmeos', 'dos sinos adormecidos', 'da fortaleza invisível', 'da última fronteira'],
  ['da constelação perdida', 'dos gigantes adormecidos', 'dos planetas órfãos', 'dos mapas celestes', 'dos anéis de vidro', 'do cometa negro', 'das luas errantes', 'do sol nascente', 'dos mundos impossíveis', 'da estrela primordial'],
  ['do tempo reverso', 'da realidade vazia', 'dos continentes estelares', 'das mil luas', 'da dimensão fraturada', 'do tempo imóvel', 'da matéria silenciosa', 'das galáxias gêmeas', 'dos universos adormecidos', 'dos horizontes infinitos'],
  ['do impossível', 'da gravidade rebelde', 'dos buracos brancos', 'das supernovas domesticadas', 'do silêncio cósmico', 'dos céus em colisão', 'da eternidade dobrável', 'das realidades paralelas', 'dos universos de bolso', 'dos multiversos rivais'],
  ['do primeiro instante', 'da última centelha', 'do vazio anterior à luz', 'de tudo que respira', 'das leis ainda não escritas', 'daquilo que veio depois do fim', 'das infinitas versões do amanhã', 'do tempo que sonha', 'da existência indivisível', 'de todos os princípios e todos os fins'],
];

const stages = {
  general: ['Ameba', 'Criatura bípede', 'Aventureiro', 'Campeão', 'Guardião', 'Senhor', 'Soberano', 'Monarca', 'Divindade', 'Entidade'],
  intelligence: ['Neurônio', 'Estagiário do raciocínio', 'Pesquisador', 'Decifrador', 'Sábio', 'Arquivista', 'Arquiteto de teoremas', 'Oráculo', 'Consciência', 'Mente primordial'],
  strength: ['Macarrão', 'Levantador de compras', 'Pugilista', 'Colosso', 'Titã', 'Carregador de fortalezas', 'Quebrador de órbitas', 'Escultor de matéria', 'Força fundamental', 'Punho primordial'],
  charisma: ['Sussurro', 'Especialista em oi', 'Orador', 'Emissário', 'Diplomata', 'Maestro de multidões', 'Voz', 'Porta-voz', 'Eco soberano', 'Primeira palavra'],
  creativity: ['Rabisco', 'Catador de ideias', 'Inventor', 'Artífice', 'Tecelão', 'Compositor', 'Forjador de sonhos', 'Escultor de dimensões', 'Criador', 'Centelha original'],
  exploration: ['Turista de calçada', 'Caçador de atalhos', 'Batedor', 'Cartógrafo', 'Viajante', 'Desbravador', 'Navegador', 'Peregrino', 'Descobridor', 'Explorador primordial'],
  vitality: ['Soneca', 'Organizador de meias', 'Alquimista da rotina', 'Mestre do fôlego', 'Curador', 'Cultivador', 'Guardião do pulso', 'Regente do equilíbrio', 'Fonte vital', 'Coração primordial'],
};

const openings = {
  general: ['Ameba', 'Ameba Grande', 'Ameba Evoluída', 'Ameba com CPF', 'Micróbio de Botas', 'Criatura do Rodapé', 'Bípede de Teste', 'Recruta da Calçada', 'Escudeiro do Sofá', 'Herói em Período de Experiência'],
  intelligence: ['Neurônio Solitário', 'Dois Neurônios em Reunião', 'Google de Bolso Furado', 'Leitor de Índice', 'Colecionador de Abas', 'Detetive de Rodapé', 'Domador de Planilhas', 'Aprendiz de Laboratório', 'Caçador de Hipóteses', 'Pesquisador da Madrugada'],
  strength: ['Macarrão Cozido', 'Macarrão Al Dente', 'Palito com Atitude', 'Levantador de Controle Remoto', 'Agachador de Elevador', 'Halter de Um Quilo', 'Carregador de Sacolas', 'Calouro do Tatame', 'Domador de Escadas', 'Espartano de Bairro'],
  charisma: ['Sussurro de Elevador', 'Acenador de Longe', 'Especialista em Oi', 'Sobrevivente do Silêncio', 'Campeão do Tudo Bem', 'Caçador de Assuntos', 'Contador de Causos', 'Mestre de Cerimônia do Churrasco', 'Puxador de Conversas', 'Embaixador da Mesa'],
  creativity: ['Rabisco de Guardanapo', 'Ideia de Chuveiro', 'Pintor de Quadradinho', 'Compositor de Refrão Chiclete', 'Cozinheiro de Micro-Ondas', 'Caçador de Rascunhos', 'Domador de Protótipos', 'Ferreiro de Mecânicas', 'Escultor de Histórias', 'Inventor de Mundos de Bolso'],
  exploration: ['Turista da Própria Sala', 'Caçador de Padaria', 'Aventureiro do Quarteirão', 'Estudioso de Placas', 'Pedestre de Mochila', 'Cartógrafo do Metrô', 'Colecionador de Mirantes', 'Batedor de Parque', 'Peregrino de Fim de Semana', 'Desbravador de Trilhas'],
  vitality: ['Soneca Ambulante', 'Domador do Despertador', 'Lavador de Um Copo', 'Arrumador de Meias', 'Sobrevivente da Segunda', 'Guardião da Garrafa de Água', 'Calendário com Pernas', 'Veterano do Domingo Organizado', 'Alquimista da Rotina', 'Cuidador do Próprio Refúgio'],
};

const finales = {
  general: 'A Última Forma da Ameba',
  intelligence: 'O Pensamento que Inventou o Infinito',
  strength: 'O Pulso que Sustenta o Cosmo',
  charisma: 'A Voz que Convenceu o Universo a Existir',
  creativity: 'A Ideia que Sonhou Todos os Mundos',
  exploration: 'Quem Desbravou a Última Margem do Infinito',
  vitality: 'O Fôlego que Soprou Vida no Nada',
};
export const titles = Object.fromEntries(Object.entries(stages).map(([key, names]) => {
  const track = names.flatMap((name, index) => tiers[index].map(ending => name + ' ' + ending));
  track.splice(0, 10, ...openings[key]);
  track[99] = finales[key];
  return [key, track];
}));
