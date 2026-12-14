(function(){
"use strict";

window.TerraOmegaData = window.TerraOmegaData || {};

// Histórico vivo da campanha.
window.TerraOmegaData.sessions = [
  {
    "id": "2026-09-27-dupla-improvavel",
    "title": "Dupla Improvável",
    "realDate": "2026-09-27",
    "inWorldDate": "4 de Janeiro de 2027",
    "summary": "Riot faz seu ultimo treinamento com Kendra em Midway City antes de partir para Vanguard Bay.\nTristan tem um flashback de quando era criança sobre a discussão de Oliver e Dinah em 2019 quando ela vai para Gotham.\nEm uma das suas primeiras missões, Tristan acaba encontrando Riot no Dique achando que é o Lobo, os dois enfrentam capangas que estavam fazendo tráfico humano para Sumdac. \nO celular hackeado de Tristan marca uma reunião dele e de Riot com a misteriosa senhorita C, que pede a ajuda deles para encontrar um alienigena telepata.",
    "characters": [
      "Tristan Queen",
      "Riot"
    ],
    "locations": [
      "Dique",
      "Downtown",
      "Muralha"
    ],
    "consequences": [],
    "visibility": "public",
    "links": []
  },
  {
    "id": "2026-12-06-bem-vindos-a-vanguard-bay",
    "title": "Bem vindos a Vanguard Bay",
    "realDate": "2026-12-06",
    "inWorldDate": "5 de Janeiro de 2027",
    "summary": "Somos introduzidos a uma nova personagem, Millie Reed que após o evento de sua história de origem conhece Matteo Ferraro e escolhe trabalhar junto com os Salvatierra por um período extendido, conhecendo demais membros da família, ela ganha não só moradia, transporte, alimentação e proteção, mas um uniforme criado pelo genial Gabriel Salvatierra e com sua nova identidade, ela inicia a busca por uma jovem mulher perdida em busca de seu irmão, enquanto isso, Riot e Tristan com a ajuda de Roselie Sterling investigam o caso do desaparecimento das pessoas resgatas e acabam conhecendo o jovem Malik o irmão da mulher que Millie conheceu e durante eventos e introduções confusos, o grupo lida com uma equipa da Sumdac atrás do garoto que se revela um velocista. Após lidarem com a crise, Millie desaparece com Malik e Misha e Riot e Tristan precisam descobrir muitas coisas ainda.",
    "characters": [
      "Tristan Queen",
      "Riot",
      "Millie Reed"
    ],
    "locations": [
      "O Dique",
      "Downtown",
      "Coral Gate"
    ],
    "consequences": [
      "Millie é colocada em uma casa misteriosa no Emaranhado por obra de uma mulher de cabelos rubros."
    ],
    "visibility": "public",
    "links": []
  },
  {
    "id": "2026-12-13-a-festa",
    "title": "A Festa",
    "realDate": "2026-12-13",
    "inWorldDate": "6 de Janeiro de 2027",
    "summary": "Após o desaparecimento de Millie Reed e gêmeos Barqi, Tristan e Riot interrogam sem sucesso um membro da Sumdac e junto da policia lidam com um problema de mutação surpresa. Após lidarem com a situação e tirarem o resto da noite para descansar, eles são convidados para a festa de gala do Starlight Grand Hotel na Ilha Solara e naquele ambiente, se deparam com diversas figuras interessantes incluindo o próprio Alden Mitchel, o Zenit, entretanto, um evento estranho no banheiro feminino coloca eles em uma situação arriscada para sair do lugar sem serem vistos e salvarem a vida dos envolvidos.",
    "characters": [
      "Tristan Queen",
      "Riot"
    ],
    "locations": [
      "Downtown",
      "Ilha Solara"
    ],
    "consequences": [
      "Um policial sofre uma mutação e é morto por Riot, mas os policiais na cena respeitam a decisão dele.",
      "Gotham City entra no evento Bad Seeds, selada do mundo.",
      "Identidades da senhora C como Camila Vargas, Alia Hazari como Payload e Briggite Oliveira como uma atlante são revelados."
    ],
    "visibility": "public",
    "links": []
  }
];

window.TerraOmegaData.sessionSchema = {
  id: "slug-estavel-da-sessao",
  title: "Título da sessão",
  realDate: "YYYY-MM-DD",
  inWorldDate: "texto livre, ex.: Janeiro de 2027",
  summary: "Resumo curto",
  characters: ["Nome do personagem"],
  locations: ["Nome do local"],
  consequences: ["Consequência"],
  visibility: "public",
  links: []
};

})();
