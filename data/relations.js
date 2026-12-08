(function(){
"use strict";

window.TerraOmegaData = window.TerraOmegaData || {};

// Grafo narrativo padrão. O editor pode expandi-lo com personagens, equipes,
// facções, organizações, locais, eventos e entidades personalizadas.
window.TerraOmegaData.defaultGraph = {
  "version": 3,
  "nuclei": [
    {
      "id": "queen",
      "label": "Família Queen",
      "color": "#c45a1c"
    },
    {
      "id": "lobo-cadmus",
      "label": "Projeto Sumdac",
      "color": "#7a4aff"
    },
    {
      "id": "martian",
      "label": "Marcianos",
      "color": "#0a8a4a"
    },
    {
      "id": "salvatierras",
      "label": "Salvatierras",
      "color": "#a24f2d"
    },
    {
      "id": "bloody-mary",
      "label": "Bloody Mary",
      "color": "#a61b36"
    },
    {
      "id": "jlu",
      "label": "Liga da Justiça",
      "color": "#315e9b"
    },
    {
      "id": "gotham",
      "label": "Bat Família",
      "color": "#0064a8"
    },
    {
      "id": "ilha-solara",
      "label": "Ilha Solara",
      "color": "#b58534"
    },
    {
      "id": "a-muralha",
      "label": "A Muralha",
      "color": "#796b62"
    },
    {
      "id": "coral-gate",
      "label": "Coral Gate",
      "color": "#338184"
    },
    {
      "id": "downtown",
      "label": "Downtown",
      "color": "#6976aa"
    },
    {
      "id": "o-dique",
      "label": "O Dique",
      "color": "#517154"
    },
    {
      "id": "vanguard-bay",
      "label": "Vanguard Bay",
      "color": "#9b6f2c"
    }
  ],
  "quadrants": [
    {
      "id": "queen",
      "title": "FAMÍLIA QUEEN",
      "x": 20,
      "y": 20,
      "w": 470,
      "h": 340,
      "color": "#c45a1c",
      "bg": "rgba(196,90,28,.05)"
    },
    {
      "id": "gotham",
      "title": "BAT FAMÍLIA",
      "x": 510,
      "y": 20,
      "w": 470,
      "h": 340,
      "color": "#0064a8",
      "bg": "rgba(0,100,168,.05)"
    },
    {
      "id": "martian",
      "title": "MARCIANOS",
      "x": 20,
      "y": 380,
      "w": 470,
      "h": 320,
      "color": "#0a8a4a",
      "bg": "rgba(10,138,74,.05)"
    },
    {
      "id": "lobo-cadmus",
      "title": "PROJETO SUMDAC",
      "x": 510,
      "y": 380,
      "w": 470,
      "h": 320,
      "color": "#7a4aff",
      "bg": "rgba(122,74,255,.05)"
    },
    {
      "id": "vanguard-bay",
      "title": "VANGUARD BAY · PODER LOCAL",
      "x": 1020,
      "y": 20,
      "w": 760,
      "h": 680,
      "color": "#9b6f2c",
      "bg": "rgba(155,111,44,.05)"
    }
  ],
  "nodes": [
    {
      "id": "oliver",
      "label": "OLIVER",
      "subtitle": "Oliver Queen",
      "kind": "character",
      "ref": "Oliver Queen",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 255,
      "y": 96,
      "color": "#c45a1c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "dinah",
      "label": "DINAH",
      "subtitle": "Dinah Lance",
      "kind": "character",
      "ref": "Dinah Lance",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 76,
      "y": 288,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "tristan",
      "label": "TRISTAN",
      "subtitle": "Tristan Queen",
      "kind": "character",
      "ref": "Tristan Queen",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 255,
      "y": 288,
      "color": "#c45a1c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "connor",
      "label": "CONNOR",
      "subtitle": "Connor Hawke",
      "kind": "character",
      "ref": "Connor Hawke",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 434,
      "y": 288,
      "color": "#3a3028",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "bruce",
      "label": "BRUCE",
      "subtitle": "Bruce Wayne",
      "kind": "character",
      "ref": "Bruce Wayne",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 745,
      "y": 96,
      "color": "#1a1512",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "jlu",
        "gotham"
      ]
    },
    {
      "id": "damian",
      "label": "DAMIAN",
      "subtitle": "Damian Wayne",
      "kind": "character",
      "ref": "Damian Wayne",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 924,
      "y": 195,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "gotham"
      ]
    },
    {
      "id": "jason",
      "label": "JASON",
      "subtitle": "Jason Todd",
      "kind": "character",
      "ref": "Jason Todd",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 566,
      "y": 195,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "gotham"
      ]
    },
    {
      "id": "dick",
      "label": "DICK",
      "subtitle": "Dick Grayson",
      "kind": "character",
      "ref": "Dick Grayson",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 745,
      "y": 195,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "gotham"
      ]
    },
    {
      "id": "tim",
      "label": "TIM",
      "subtitle": "Tim Drake",
      "kind": "character",
      "ref": "Tim Drake",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 745,
      "y": 288,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "gotham"
      ]
    },
    {
      "id": "mgann",
      "label": "M'GANN",
      "subtitle": "M'gann M'orzz",
      "kind": "character",
      "ref": "M'gann M'orzz",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 255,
      "y": 456,
      "color": "#0a8a4a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "martian"
      ]
    },
    {
      "id": "conner2",
      "label": "CONNER",
      "subtitle": "Conner Kent",
      "kind": "character",
      "ref": "Conner Kent",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 434,
      "y": 545,
      "color": "#0064a8",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "martian"
      ]
    },
    {
      "id": "mark",
      "label": "M'ARK",
      "subtitle": "M'ark",
      "kind": "character",
      "ref": "M'ark",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 255,
      "y": 545,
      "color": "#0a8a4a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "martian"
      ]
    },
    {
      "id": "armek",
      "label": "ARMEK",
      "subtitle": "Armek",
      "kind": "custom",
      "ref": "",
      "route": "",
      "icon": "",
      "mediaMode": "library",
      "mediaId": "armek",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 54,
        "y": 0,
        "zoom": 2
      },
      "x": 76,
      "y": 545,
      "color": "#3a3028",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "martian"
      ]
    },
    {
      "id": "jonn",
      "label": "J'ONN",
      "subtitle": "J'onn J'onzz",
      "kind": "character",
      "ref": "J'onn J'onzz",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 255,
      "y": 628,
      "color": "#0a8a4a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "martian",
        "jlu"
      ]
    },
    {
      "id": "lobo",
      "label": "LOBO",
      "subtitle": "Lobo",
      "kind": "character",
      "ref": "Lobo",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 572,
      "y": 545,
      "color": "#3a3028",
      "r": 44,
      "visibility": "public",
      "nuclei": [
        "jlu",
        "lobo-cadmus"
      ]
    },
    {
      "id": "riot",
      "label": "RIOT",
      "subtitle": "Riot",
      "kind": "character",
      "ref": "Riot",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 745,
      "y": 545,
      "color": "#3a3028",
      "r": 44,
      "visibility": "public",
      "nuclei": [
        "lobo-cadmus"
      ]
    },
    {
      "id": "kendra",
      "label": "KENDRA",
      "subtitle": "Kendra Saunders",
      "kind": "character",
      "ref": "Kendra Saunders",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 745,
      "y": 462,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "lobo-cadmus",
        "jlu"
      ]
    },
    {
      "id": "rex-mason",
      "label": "Rex Mason",
      "subtitle": "Metamorpho",
      "kind": "character",
      "ref": "Rex Mason",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 745,
      "y": 628,
      "color": "#8b1a1a",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "lobo-cadmus",
        "jlu"
      ]
    },
    {
      "id": "entidade-19",
      "label": "Michael Carter",
      "subtitle": "Gladiador Dourado",
      "kind": "character",
      "ref": "Michael Carter",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 918,
      "y": 545,
      "color": "#3a3028",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "lobo-cadmus",
        "jlu"
      ]
    },
    {
      "id": "vb-leland",
      "label": "LELAND SHAW",
      "subtitle": "Shaw Innovations",
      "kind": "character",
      "ref": "Leland Shaw",
      "x": 1110,
      "y": 105,
      "color": "#8b1a1a",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "vb-camila",
      "label": "CAMILA VARGAS",
      "subtitle": "Braço direito de Shaw",
      "kind": "character",
      "ref": "Camila Vargas",
      "x": 1110,
      "y": 185,
      "color": "#8b1a1a",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "vb-donovan",
      "label": "DONOVAN MASON",
      "subtitle": "Vanguard-Stagg",
      "kind": "character",
      "ref": "Donovan Mason",
      "x": 1110,
      "y": 265,
      "color": "#8b1a1a",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "vb-matheus",
      "label": "MATHEUS SILVA",
      "subtitle": "O Fantasma",
      "kind": "character",
      "ref": "Matheus Silva",
      "x": 1110,
      "y": 385,
      "color": "#8b1a1a",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "vb-boris",
      "label": "BORIS BORKOV",
      "subtitle": "O Urso",
      "kind": "character",
      "ref": "Boris Borkov",
      "x": 1110,
      "y": 505,
      "color": "#8b1a1a",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "o-dique"
      ]
    },
    {
      "id": "vb-general",
      "label": "GENERAL MARKOV",
      "subtitle": "Irmandade Markoviana",
      "kind": "character",
      "ref": "General Markov",
      "x": 1110,
      "y": 625,
      "color": "#8b1a1a",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "vb-shaw",
      "label": "SHAW INNOVATIONS",
      "subtitle": "Empresa",
      "kind": "organization",
      "ref": "shaw-innovations",
      "route": "/organizacoes/shaw-innovations",
      "x": 1385,
      "y": 105,
      "color": "#a47719",
      "r": 36,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-stagg",
      "label": "VANGUARD-STAGG",
      "subtitle": "Empresa",
      "kind": "organization",
      "ref": "vanguard-stagg-industries",
      "route": "/organizacoes/vanguard-stagg-industries",
      "x": 1385,
      "y": 265,
      "color": "#a47719",
      "r": 36,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-espectros",
      "label": "OS ESPECTROS",
      "subtitle": "Facção de Coral Gate",
      "kind": "faction",
      "ref": "os-espectros",
      "route": "/organizacoes/os-espectros",
      "x": 1385,
      "y": 365,
      "color": "#76578d",
      "r": 36,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-martillo",
      "label": "LOS MARTILLO",
      "subtitle": "Gangue de Coral Gate",
      "kind": "faction",
      "ref": "los-martillo",
      "route": "/organizacoes/los-martillo",
      "x": 1385,
      "y": 435,
      "color": "#76578d",
      "r": 34,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-bratva",
      "label": "BRATVA VOLKOV",
      "subtitle": "Facção de O Dique",
      "kind": "faction",
      "ref": "bratva-volkov",
      "route": "/organizacoes/bratva-volkov",
      "x": 1385,
      "y": 515,
      "color": "#76578d",
      "r": 36,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-irmandade",
      "label": "IRMANDADE MARKOVIANA",
      "subtitle": "Pequena Markóvia",
      "kind": "faction",
      "ref": "irmandade-markoviana",
      "route": "/organizacoes/irmandade-markoviana",
      "x": 1385,
      "y": 625,
      "color": "#76578d",
      "r": 36,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-noface",
      "label": "NO-FACE",
      "subtitle": "Grupo hacker",
      "kind": "faction",
      "ref": "no-face",
      "route": "/organizacoes/no-face",
      "x": 1385,
      "y": 555,
      "color": "#76578d",
      "r": 32,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-shaw-spire",
      "label": "SHAW SPIRE",
      "subtitle": "A Muralha",
      "kind": "location",
      "ref": "Shaw Spire",
      "x": 1655,
      "y": 105,
      "color": "#3f7f53",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-stagg-pinnacle",
      "label": "STAGG PINNACLE",
      "subtitle": "A Muralha",
      "kind": "location",
      "ref": "Vanguard-Stagg Pinnacle",
      "x": 1655,
      "y": 265,
      "color": "#3f7f53",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-rumba",
      "label": "RUMBA & SAMBA ROOM",
      "subtitle": "Coral Gate",
      "kind": "location",
      "ref": "Rumba & Samba Room",
      "x": 1655,
      "y": 385,
      "color": "#3f7f53",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-urso-polar",
      "label": "BAR URSO POLAR",
      "subtitle": "O Dique",
      "kind": "location",
      "ref": "Bar Urso Polar",
      "x": 1655,
      "y": 505,
      "color": "#3f7f53",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-centro-markoviano",
      "label": "CENTRO MARKOVIANO",
      "subtitle": "Downtown",
      "kind": "location",
      "ref": "Centro Cultural Markoviano",
      "x": 1655,
      "y": 625,
      "color": "#3f7f53",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "vb-comutador",
      "label": "O COMUTADOR",
      "subtitle": "A Muralha",
      "kind": "location",
      "ref": "O Comutador",
      "x": 1655,
      "y": 555,
      "color": "#3f7f53",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "registry-millie-reed-hezlbn",
      "label": "Millie Reed",
      "subtitle": "Bloody Mary",
      "kind": "character",
      "ref": "Millie Reed",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1345,
      "y": 820,
      "color": "#a61b36",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "bloody-mary"
      ]
    },
    {
      "id": "registry-personagem-misteriosa-r06s2o",
      "label": "Personagem Misteriosa",
      "subtitle": "",
      "kind": "character",
      "ref": "Personagem Misteriosa",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1590,
      "y": 820,
      "color": "#a61b36",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "bloody-mary"
      ]
    },
    {
      "id": "registry-george-gandenzio-toombs-1nzlh0p",
      "label": "George Gandenzio Toombs",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "George Gandenzio Toombs",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 1110,
      "color": "#6976aa",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "registry-hank-philbin-18w3kr3",
      "label": "Hank Philbin",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Hank Philbin",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 1110,
      "color": "#6976aa",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "registry-malik-barqi-aofjjq",
      "label": "Malik Barqi",
      "subtitle": "Não tem (Ainda)",
      "kind": "character",
      "ref": "Malik Barqi",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 1690,
      "color": "#9b6f2c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "registry-misha-barqi-108y318",
      "label": "Misha Barqi",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Misha Barqi",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 1690,
      "color": "#9b6f2c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "registry-alia-hazari-1bxmfgh",
      "label": "Alia Hazari",
      "subtitle": "Payload",
      "kind": "character",
      "ref": "Alia Hazari",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 120,
      "y": 1848,
      "color": "#796b62",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "registry-antoine-devereaux-1wptx3g",
      "label": "Antoine Devereaux",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Antoine Devereaux",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 365,
      "y": 1848,
      "color": "#796b62",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "registry-dra-anya-petrova-3hilvu",
      "label": "Dra. Anya Petrova",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Dra. Anya Petrova",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 1848,
      "color": "#796b62",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "registry-dra-zara-kovac-1rfdefe",
      "label": "Dra. Zara Kovač",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Dra. Zara Kovač",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 1848,
      "color": "#796b62",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "registry-roxana-roxy-sharpe-16d9her",
      "label": "Roxana \"Roxy\" Sharpe",
      "subtitle": "Roxy",
      "kind": "character",
      "ref": "Roxana \"Roxy\" Sharpe",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 1848,
      "color": "#796b62",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "registry-sofia-navarro-1ff6tos",
      "label": "Sofia Navarro",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Sofia Navarro",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1345,
      "y": 1848,
      "color": "#a61b36",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "bloody-mary",
        "downtown"
      ]
    },
    {
      "id": "registry-dante-rodrigues-146c3yj",
      "label": "Dante Rodrigues",
      "subtitle": "Inferno",
      "kind": "character",
      "ref": "Dante Rodrigues",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1590,
      "y": 1848,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-dra-ana-cruz-uqsvdo",
      "label": "Dra. Ana Cruz",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Dra. Ana Cruz",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 120,
      "y": 1993,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-hector-ramos-157jpvu",
      "label": "Hector Ramos",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Hector Ramos",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 365,
      "y": 1993,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-lina-ramos-1gpz39l",
      "label": "Lina Ramos",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Lina Ramos",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 1993,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-mama-montoya-1bnpj84",
      "label": "Mama Montoya",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Mama Montoya",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 1993,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-oficial-leo-martinez-1r1d5eu",
      "label": "Oficial Leo Martinez",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Oficial Leo Martinez",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1345,
      "y": 1993,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-flinch-archer-ofctya",
      "label": "Flinch Archer",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Flinch Archer",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 120,
      "y": 2138,
      "color": "#6976aa",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "registry-julia-reyes-h9xygm",
      "label": "Julia Reyes",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Julia Reyes",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 2138,
      "color": "#6976aa",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "registry-barbara-gordon-1eni1br",
      "label": "Barbara Gordon",
      "subtitle": "Batgirl (voltou a andar)",
      "kind": "character",
      "ref": "Barbara Gordon",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 2138,
      "color": "#0064a8",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "gotham"
      ]
    },
    {
      "id": "registry-verity-pennyworth-13v7wfo",
      "label": "Verity Pennyworth",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Verity Pennyworth",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 2138,
      "color": "#0064a8",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "gotham"
      ]
    },
    {
      "id": "registry-dr-ahron-nax-j7f5ek",
      "label": "Dr. Ahron Nax",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Dr. Ahron Nax",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1590,
      "y": 2138,
      "color": "#b58534",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-genevieve-lachance-1thp0xp",
      "label": "Geneviève Lachance",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Geneviève Lachance",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 365,
      "y": 2283,
      "color": "#b58534",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-lila-marlowe-18izvr8",
      "label": "Lila Marlowe",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Lila Marlowe",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 2283,
      "color": "#b58534",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-marcos-jimenez-1oqgx4m",
      "label": "Marcos Jimenez",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Marcos Jimenez",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 2283,
      "color": "#b58534",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-silas-rbcr8z",
      "label": "Silas",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Silas",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 2283,
      "color": "#b58534",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-dra-helen-finch-1m0dc8w",
      "label": "Dra. Helen Finch",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Dra. Helen Finch",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1590,
      "y": 2283,
      "color": "#517154",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "o-dique"
      ]
    },
    {
      "id": "registry-osias-osi-rivers-1tztj38",
      "label": "Osias \"Osi\" Rivers",
      "subtitle": "Osi",
      "kind": "character",
      "ref": "Osias \"Osi\" Rivers",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 120,
      "y": 2428,
      "color": "#517154",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "o-dique"
      ]
    },
    {
      "id": "registry-lian-harper-1msmxf9",
      "label": "Lian Harper",
      "subtitle": "Cheshire Cat",
      "kind": "character",
      "ref": "Lian Harper",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 365,
      "y": 2428,
      "color": "#c45a1c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "registry-roselie-sterling-107xwx4",
      "label": "Roselie Sterling",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Roselie Sterling",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 2428,
      "color": "#c45a1c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "registry-roy-harper-4s1dah",
      "label": "Roy Harper",
      "subtitle": "Arsenal",
      "kind": "character",
      "ref": "Roy Harper",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 2428,
      "color": "#c45a1c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "queen"
      ]
    },
    {
      "id": "registry-alonso-salvatierras-a47qwg",
      "label": "Alonso Salvatierras",
      "subtitle": "",
      "kind": "character",
      "ref": "Alonso Salvatierras",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 2428,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-augusto-salvatierras-1wubdhy",
      "label": "Augusto Salvatierras",
      "subtitle": "La Víbora",
      "kind": "character",
      "ref": "Augusto Salvatierras",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1345,
      "y": 2428,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-carlo-duarte-11m6mvr",
      "label": "Carlo Duarte",
      "subtitle": "",
      "kind": "character",
      "ref": "Carlo Duarte",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1590,
      "y": 2428,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-carmen-duarte-frodcu",
      "label": "Carmen Duarte",
      "subtitle": "",
      "kind": "character",
      "ref": "Carmen Duarte",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 120,
      "y": 2573,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-gabriel-salvatierras-ejwhlu",
      "label": "Gabriel Salvatierras",
      "subtitle": "",
      "kind": "character",
      "ref": "Gabriel Salvatierras",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 365,
      "y": 2573,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-isabela-duarte-6d7jj1",
      "label": "isabela Duarte",
      "subtitle": "",
      "kind": "character",
      "ref": "isabela Duarte",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 2573,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-matteo-ferraro-qfhnto",
      "label": "Matteo Ferraro",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Matteo Ferraro",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 855,
      "y": 2573,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-nicola-salvatierras-1yvoa2u",
      "label": "Nicola Salvatierras",
      "subtitle": "",
      "kind": "character",
      "ref": "Nicola Salvatierras",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 2573,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-santiago-salvatierras-1euyaog",
      "label": "Santiago Salvatierras",
      "subtitle": "",
      "kind": "character",
      "ref": "Santiago Salvatierras",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1345,
      "y": 2573,
      "color": "#a24f2d",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "salvatierras"
      ]
    },
    {
      "id": "registry-misty-kilgore-1ve5ow8",
      "label": "Misty Kilgore",
      "subtitle": "Rhiannon",
      "kind": "character",
      "ref": "Misty Kilgore",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1590,
      "y": 2573,
      "color": "#9b6f2c",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "vanguard-bay"
      ]
    },
    {
      "id": "canon-inst-vbn",
      "label": "VBN",
      "subtitle": "",
      "kind": "organization",
      "ref": "vbn",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 120,
      "y": 1500,
      "color": "#b58534",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "ilha-solara",
        "downtown"
      ]
    },
    {
      "id": "canon-inst-hotel",
      "label": "The Starlight Grand Hotel",
      "subtitle": "",
      "kind": "location",
      "ref": "The Starlight Grand Hotel",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 365,
      "y": 1500,
      "color": "#b58534",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "canon-inst-botanica",
      "label": "Botânica Raízes & Ramos",
      "subtitle": "",
      "kind": "location",
      "ref": "Botânica Raízes & Ramos",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 610,
      "y": 1500,
      "color": "#338184",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "canon-inst-bar-toombs",
      "label": "One Bourbon, One Scotch, One Beer",
      "subtitle": "",
      "kind": "location",
      "ref": "One Bourbon, One Scotch, One Beer",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 855,
      "y": 1500,
      "color": "#6976aa",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "canon-inst-galerie",
      "label": "Galerie Vanguard",
      "subtitle": "",
      "kind": "location",
      "ref": "Galerie Vanguard",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1100,
      "y": 1500,
      "color": "#b58534",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "canon-inst-oceanografia",
      "label": "Instituto de Oceanografia",
      "subtitle": "",
      "kind": "organization",
      "ref": "Instituto de Oceanografia",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1345,
      "y": 1500,
      "color": "#b58534",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "canon-inst-argus",
      "label": "A.R.G.U.S.",
      "subtitle": "",
      "kind": "organization",
      "ref": "argus",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1590,
      "y": 1500,
      "color": "#796b62",
      "r": 33,
      "visibility": "spoiler",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "canon-inst-deo",
      "label": "D.E.O.",
      "subtitle": "",
      "kind": "organization",
      "ref": "deo",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 120,
      "y": 1645,
      "color": "#796b62",
      "r": 33,
      "visibility": "spoiler",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "canon-inst-sentinela",
      "label": "A Sentinela Dourada",
      "subtitle": "",
      "kind": "organization",
      "ref": "sentinela-dourada",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 365,
      "y": 1645,
      "color": "#796b62",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "canon-inst-ledger",
      "label": "The Ledger",
      "subtitle": "",
      "kind": "location",
      "ref": "The Ledger",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 610,
      "y": 1645,
      "color": "#796b62",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "a-muralha"
      ]
    },
    {
      "id": "canon-inst-vbpd",
      "label": "V-BPD",
      "subtitle": "",
      "kind": "organization",
      "ref": "V-BPD",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1345,
      "y": 1645,
      "color": "#6976aa",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "downtown",
        "coral-gate"
      ]
    },
    {
      "id": "canon-inst-5distrito",
      "label": "5º Distrito Policial",
      "subtitle": "",
      "kind": "location",
      "ref": "5º Distrito Policial",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1590,
      "y": 1645,
      "color": "#338184",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "canon-inst-ventanita",
      "label": "La Ventanita",
      "subtitle": "",
      "kind": "location",
      "ref": "La Ventanita",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1345,
      "y": 2225,
      "color": "#338184",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "canon-inst-clinica",
      "label": "Clínica da Comunidade",
      "subtitle": "",
      "kind": "location",
      "ref": "Clínica da Comunidade",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 120,
      "y": 2805,
      "color": "#338184",
      "r": 31,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "canon-inst-vipers",
      "label": "Vanguard Bay Vipers",
      "subtitle": "",
      "kind": "team",
      "ref": "Vanguard Bay Vipers",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 365,
      "y": 2805,
      "color": "#338184",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "canon-inst-prefeitura",
      "label": "Prefeitura de Vanguard Bay",
      "subtitle": "",
      "kind": "organization",
      "ref": "Prefeitura de Vanguard Bay",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 610,
      "y": 2805,
      "color": "#6976aa",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "canon-inst-farol",
      "label": "Farol de Vanguard",
      "subtitle": "",
      "kind": "organization",
      "ref": "farol-de-vanguard",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 855,
      "y": 2805,
      "color": "#517154",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "o-dique",
        "a-muralha"
      ]
    },
    {
      "id": "canon-inst-vbpi",
      "label": "Instituto Politécnico de Vanguard Bay (VBPI)",
      "subtitle": "",
      "kind": "organization",
      "ref": "vbpi",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1100,
      "y": 2805,
      "color": "#517154",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "o-dique",
        "downtown"
      ]
    },
    {
      "id": "canon-inst-uvb",
      "label": "Universidade de Vanguard Bay (UVB)",
      "subtitle": "",
      "kind": "organization",
      "ref": "uvb",
      "route": "",
      "icon": "",
      "mediaMode": "none",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 50,
        "zoom": 1
      },
      "x": 1345,
      "y": 2805,
      "color": "#b58534",
      "r": 33,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-lucia-ortega-1r4rr9d",
      "label": "Lucia Ortega",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Lucia Ortega",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 120,
      "y": 2958,
      "color": "#338184",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "coral-gate"
      ]
    },
    {
      "id": "registry-juiza-mariana-sandoval-1pjmmyt",
      "label": "Juíza Mariana Sandoval",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Juíza Mariana Sandoval",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 610,
      "y": 2958,
      "color": "#6976aa",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "downtown"
      ]
    },
    {
      "id": "registry-dr-kenji-tanaka-3x3ghm",
      "label": "Dr. Kenji Tanaka",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Dr. Kenji Tanaka",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1100,
      "y": 2958,
      "color": "#b58534",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "ilha-solara"
      ]
    },
    {
      "id": "registry-brigitte-oliveira-p5tm9u",
      "label": "Brigitte Oliveira",
      "subtitle": "Nenhum",
      "kind": "character",
      "ref": "Brigitte Oliveira",
      "route": "",
      "icon": "",
      "mediaMode": "character",
      "mediaId": "",
      "mediaUrl": "",
      "mediaFraming": {
        "fit": "cover",
        "x": 50,
        "y": 24,
        "zoom": 1
      },
      "x": 1345,
      "y": 2958,
      "color": "#517154",
      "r": 38,
      "visibility": "public",
      "nuclei": [
        "o-dique"
      ]
    }
  ],
  "edges": [
    {
      "id": "oliver-dinah",
      "from": "oliver",
      "to": "dinah",
      "type": "romance",
      "label": "casal",
      "note": "",
      "strength": 5,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "oliver-tristan",
      "from": "oliver",
      "to": "tristan",
      "type": "family",
      "label": "pai",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "dinah-tristan",
      "from": "dinah",
      "to": "tristan",
      "type": "family",
      "label": "mãe",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "oliver-connor",
      "from": "oliver",
      "to": "connor",
      "type": "family",
      "label": "pai",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "tristan-connor",
      "from": "tristan",
      "to": "connor",
      "type": "family",
      "label": "irmãos",
      "note": "",
      "strength": 5,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "bruce-damian",
      "from": "bruce",
      "to": "damian",
      "type": "family",
      "label": "biológico",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "bruce-jason",
      "from": "bruce",
      "to": "jason",
      "type": "family",
      "label": "adotivo",
      "note": "",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "bruce-dick",
      "from": "bruce",
      "to": "dick",
      "type": "family",
      "label": "adotivo",
      "note": "",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "bruce-tim",
      "from": "bruce",
      "to": "tim",
      "type": "family",
      "label": "adotivo",
      "note": "",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "mgann-armek",
      "from": "mgann",
      "to": "armek",
      "type": "tension",
      "label": "vítima",
      "note": "",
      "strength": 5,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "armek-mark",
      "from": "armek",
      "to": "mark",
      "type": "family",
      "label": "pai",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "mgann-mark",
      "from": "mgann",
      "to": "mark",
      "type": "family",
      "label": "mãe",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "mgann-conner2",
      "from": "mgann",
      "to": "conner2",
      "type": "romance",
      "label": "casal",
      "note": "",
      "strength": 5,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "mgann-jonn",
      "from": "mgann",
      "to": "jonn",
      "type": "mentor",
      "label": "mentor",
      "note": "",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "jonn-armek",
      "from": "jonn",
      "to": "armek",
      "type": "enemy",
      "label": "inimigos",
      "note": "",
      "strength": 5,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "conner2-mark",
      "from": "conner2",
      "to": "mark",
      "type": "ally",
      "label": "paterno",
      "note": "",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "jonn-mark",
      "from": "jonn",
      "to": "mark",
      "type": "mentor",
      "label": "mentor",
      "note": "",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "lobo-riot",
      "from": "lobo",
      "to": "riot",
      "type": "origin",
      "label": "origem genética",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "kendra-riot",
      "from": "kendra",
      "to": "riot",
      "type": "family",
      "label": "mãe adotiva",
      "note": "",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "kendra-lobo",
      "from": "kendra",
      "to": "lobo",
      "type": "tension",
      "label": "aliados / inimigos",
      "note": "",
      "strength": 4,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "relacao-rex-mason-kendra-ally",
      "from": "rex-mason",
      "to": "kendra",
      "type": "ally",
      "label": "Parceiro de Missão",
      "note": "Partiparam da mesma missão para salvar Riot quando ele era um bebê",
      "strength": 2,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "relacao-kendra-oliver-ally",
      "from": "kendra",
      "to": "oliver",
      "type": "ally",
      "label": "Parceiro de Missão",
      "note": "Também participou da missão do bebê Riot",
      "strength": 3,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "relacao-jason-tristan-mentor",
      "from": "jason",
      "to": "tristan",
      "type": "mentor",
      "label": "Mentor",
      "note": "",
      "strength": 5,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "relacao-rex-mason-oliver-ally",
      "from": "rex-mason",
      "to": "oliver",
      "type": "ally",
      "label": "Parceiro de Missão",
      "note": "",
      "strength": 2,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "relacao-entidade-19-kendra-ally",
      "from": "entidade-19",
      "to": "kendra",
      "type": "ally",
      "label": "Parceiro de Missão",
      "note": "",
      "strength": 3,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "vb-leland-shaw",
      "from": "vb-leland",
      "to": "vb-shaw",
      "type": "command",
      "label": "CEO",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-camila-shaw",
      "from": "vb-camila",
      "to": "vb-shaw",
      "type": "member",
      "label": "braço direito",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-shaw-spire-edge",
      "from": "vb-shaw",
      "to": "vb-shaw-spire",
      "type": "business",
      "label": "sede",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-donovan-stagg",
      "from": "vb-donovan",
      "to": "vb-stagg",
      "type": "command",
      "label": "diretor",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-stagg-pinnacle-edge",
      "from": "vb-stagg",
      "to": "vb-stagg-pinnacle",
      "type": "business",
      "label": "sede",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-donovan-leland",
      "from": "vb-donovan",
      "to": "vb-leland",
      "type": "rivalry",
      "label": "desprezo / rivalidade",
      "strength": 4,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "vb-matheus-espectros",
      "from": "vb-matheus",
      "to": "vb-espectros",
      "type": "command",
      "label": "líder",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-espectros-rumba",
      "from": "vb-espectros",
      "to": "vb-rumba",
      "type": "business",
      "label": "base",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-espectros-martillo",
      "from": "vb-espectros",
      "to": "vb-martillo",
      "type": "rivalry",
      "label": "conflito territorial",
      "strength": 4,
      "directed": false,
      "visibility": "public"
    },
    {
      "id": "vb-boris-bratva",
      "from": "vb-boris",
      "to": "vb-bratva",
      "type": "command",
      "label": "líder",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-bratva-urso",
      "from": "vb-bratva",
      "to": "vb-urso-polar",
      "type": "business",
      "label": "quartel-general",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-general-irmandade",
      "from": "vb-general",
      "to": "vb-irmandade",
      "type": "command",
      "label": "líder",
      "strength": 5,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-irmandade-centro",
      "from": "vb-irmandade",
      "to": "vb-centro-markoviano",
      "type": "business",
      "label": "base / fachada",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "vb-noface-comutador",
      "from": "vb-noface",
      "to": "vb-comutador",
      "type": "business",
      "label": "ponto de encontro",
      "strength": 4,
      "directed": true,
      "visibility": "public"
    },
    {
      "id": "canon-hank-philbin-tristan-queen",
      "from": "registry-hank-philbin-18w3kr3",
      "to": "tristan",
      "type": "business",
      "label": "segurança do prédio",
      "note": "Hank trabalha para Tristan como segurança de seu prédio.",
      "directed": true,
      "strength": 4,
      "visibility": "public"
    },
    {
      "id": "canon-george-gandenzio-toombs-riot",
      "from": "registry-george-gandenzio-toombs-1nzlh0p",
      "to": "riot",
      "type": "other",
      "label": "respeito mútuo",
      "note": "George e Riot se respeitam mutuamente.",
      "directed": false,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-personagem-misteriosa-millie-reed",
      "from": "registry-personagem-misteriosa-r06s2o",
      "to": "registry-millie-reed-hezlbn",
      "type": "other",
      "label": "conhece (unilateral)",
      "note": "A personagem misteriosa conhece Millie; Millie não a conhece.",
      "directed": true,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-misha-barqi-malik-barqi",
      "from": "registry-misha-barqi-108y318",
      "to": "registry-malik-barqi-aofjjq",
      "type": "family",
      "label": "irmãos / cuidado",
      "note": "Misha exerce uma função materna e de responsável pelo irmão, apesar da maturidade de Malik.",
      "directed": false,
      "strength": 5,
      "visibility": "public"
    },
    {
      "from": "tristan",
      "to": "registry-lian-harper-1msmxf9",
      "type": "ally",
      "label": "amigos de infância",
      "directed": false,
      "note": "Fichas de Tristan e Lian; amizade mantida por mensagens. Não implica romance recíproco.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tristan-queen-lian-harper"
    },
    {
      "from": "registry-roy-harper-4s1dah",
      "to": "registry-lian-harper-1msmxf9",
      "type": "family",
      "label": "pai e filha",
      "directed": true,
      "note": "Fichas de Roy e Lian.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-roy-harper-lian-harper"
    },
    {
      "from": "registry-roy-harper-4s1dah",
      "to": "connor",
      "type": "ally",
      "label": "amigos / parceiros",
      "directed": false,
      "note": "Fichas de Roy e Connor: atuam juntos ocasionalmente.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-roy-harper-connor-hawke"
    },
    {
      "from": "connor",
      "to": "registry-lian-harper-1msmxf9",
      "type": "ally",
      "label": "amizade familiar",
      "directed": false,
      "note": "Fichas de Connor e Lian.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-connor-hawke-lian-harper"
    },
    {
      "from": "registry-roselie-sterling-107xwx4",
      "to": "tristan",
      "type": "business",
      "label": "mordoma / suporte",
      "directed": true,
      "note": "Ficha de Roselie; linha do tempo de 17/10/2024 e 19/11/2026.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-roselie-sterling-tristan-queen"
    },
    {
      "from": "tristan",
      "to": "registry-misty-kilgore-1ve5ow8",
      "type": "romance",
      "label": "ex-namorados",
      "directed": false,
      "note": "Ficha de Misty; namoro de 11/04/2024 a 17/10/2024.",
      "visibility": "public",
      "strength": 4,
      "id": "canon-tristan-queen-misty-kilgore"
    },
    {
      "from": "dinah",
      "to": "connor",
      "type": "family",
      "label": "madrasta / enteado",
      "directed": true,
      "note": "Fichas de Dinah e Connor; gratidão pelo cuidado com Tristan.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-dinah-lance-connor-hawke"
    },
    {
      "from": "oliver",
      "to": "jason",
      "type": "tension",
      "label": "desaprova mentoria",
      "directed": true,
      "note": "Ficha de Oliver: não aprova o treinamento de Tristan por Jason.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-oliver-queen-jason-todd"
    },
    {
      "from": "connor",
      "to": "jason",
      "type": "other",
      "label": "contato por Tristan",
      "directed": false,
      "note": "Ficha de Connor.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-connor-hawke-jason-todd"
    },
    {
      "from": "jason",
      "to": "registry-lian-harper-1msmxf9",
      "type": "command",
      "label": "líder de equipe",
      "directed": true,
      "note": "Fichas de Jason e Lian; Jovens Titãs.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-jason-todd-lian-harper"
    },
    {
      "from": "registry-roselie-sterling-107xwx4",
      "to": "registry-verity-pennyworth-13v7wfo",
      "type": "ally",
      "label": "amizade de longa data",
      "directed": false,
      "note": "Confirmação direta do Mestre.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-roselie-sterling-verity-pennyworth"
    },
    {
      "from": "jason",
      "to": "registry-roselie-sterling-107xwx4",
      "type": "other",
      "label": "apresentou a Tristan",
      "directed": true,
      "note": "Linha do tempo de 17/10/2024: Jason e Verity apresentam Roselie.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-jason-todd-roselie-sterling"
    },
    {
      "from": "bruce",
      "to": "registry-barbara-gordon-1eni1br",
      "type": "mentor",
      "label": "mentor / amigo",
      "directed": true,
      "note": "Fichas de Bruce e Barbara.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-bruce-wayne-barbara-gordon"
    },
    {
      "from": "dick",
      "to": "registry-barbara-gordon-1eni1br",
      "type": "romance",
      "label": "namorados",
      "directed": false,
      "note": "Fichas de Dick e Barbara.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-dick-grayson-barbara-gordon"
    },
    {
      "from": "registry-verity-pennyworth-13v7wfo",
      "to": "bruce",
      "type": "business",
      "label": "mordoma / apoio",
      "directed": true,
      "note": "Fichas de Bruce e Verity; apoio no luto.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-verity-pennyworth-bruce-wayne"
    },
    {
      "from": "dinah",
      "to": "registry-barbara-gordon-1eni1br",
      "type": "ally",
      "label": "melhores amigas",
      "directed": false,
      "note": "Fichas de Dinah e Barbara; Aves de Rapina.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dinah-lance-barbara-gordon"
    },
    {
      "from": "dick",
      "to": "jason",
      "type": "family",
      "label": "irmãos / rivalidade",
      "directed": false,
      "note": "Fichas de Dick e Jason; rivalidade de irmãos adotivos.",
      "visibility": "public",
      "strength": 4,
      "id": "canon-dick-grayson-jason-todd"
    },
    {
      "from": "dick",
      "to": "damian",
      "type": "mentor",
      "label": "mentor",
      "directed": true,
      "note": "Fichas de Dick e Damian.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dick-grayson-damian-wayne"
    },
    {
      "from": "dick",
      "to": "tim",
      "type": "family",
      "label": "irmãos / confiança",
      "directed": false,
      "note": "Ficha de Dick; ambos filhos adotivos de Bruce.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-dick-grayson-tim-drake"
    },
    {
      "from": "jason",
      "to": "tim",
      "type": "family",
      "label": "irmãos / respeito",
      "directed": false,
      "note": "Ficha de Jason.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-jason-todd-tim-drake"
    },
    {
      "from": "jason",
      "to": "damian",
      "type": "rivalry",
      "label": "rivalidade fraterna",
      "directed": false,
      "note": "Fichas de Jason e Damian.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-jason-todd-damian-wayne"
    },
    {
      "from": "tim",
      "to": "damian",
      "type": "rivalry",
      "label": "competição",
      "directed": false,
      "note": "Ficha de Damian.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tim-drake-damian-wayne"
    },
    {
      "from": "tristan",
      "to": "dick",
      "type": "other",
      "label": "conhecidos",
      "directed": false,
      "note": "Ficha de Dick: poucas interações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tristan-queen-dick-grayson"
    },
    {
      "from": "tristan",
      "to": "registry-barbara-gordon-1eni1br",
      "type": "other",
      "label": "conhecidos",
      "directed": false,
      "note": "Ficha de Barbara: conversaram algumas vezes.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tristan-queen-barbara-gordon"
    },
    {
      "from": "tristan",
      "to": "damian",
      "type": "other",
      "label": "conhecidos / divergência",
      "directed": false,
      "note": "Ficha de Damian: não concorda com o treinamento de Jason.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tristan-queen-damian-wayne"
    },
    {
      "from": "registry-santiago-salvatierras-1euyaog",
      "to": "registry-alonso-salvatierras-a47qwg",
      "type": "family",
      "label": "pai e filho",
      "directed": true,
      "note": "Fichas de Alonso e Santiago.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-santiago-salvatierras-alonso-salvatierras"
    },
    {
      "from": "registry-santiago-salvatierras-1euyaog",
      "to": "registry-augusto-salvatierras-1wubdhy",
      "type": "family",
      "label": "avô / sucessão",
      "directed": true,
      "note": "Ficha de Santiago: confiou o Bar e Lounge a Augusto.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-santiago-salvatierras-augusto-salvatierras"
    },
    {
      "from": "registry-alonso-salvatierras-a47qwg",
      "to": "registry-augusto-salvatierras-1wubdhy",
      "type": "family",
      "label": "pai e filho",
      "directed": true,
      "note": "Ficha de Augusto.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-alonso-salvatierras-augusto-salvatierras"
    },
    {
      "from": "registry-alonso-salvatierras-a47qwg",
      "to": "registry-carmen-duarte-frodcu",
      "type": "romance",
      "label": "ex-companheiros",
      "directed": false,
      "note": "Fichas de Alonso e Carmen.",
      "visibility": "public",
      "strength": 4,
      "id": "canon-alonso-salvatierras-carmen-duarte"
    },
    {
      "from": "registry-carmen-duarte-frodcu",
      "to": "registry-augusto-salvatierras-1wubdhy",
      "type": "family",
      "label": "mãe e filho",
      "directed": true,
      "note": "Fichas de Carmen e Augusto.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-carmen-duarte-augusto-salvatierras"
    },
    {
      "from": "registry-carmen-duarte-frodcu",
      "to": "registry-isabela-duarte-6d7jj1",
      "type": "family",
      "label": "mãe e filha",
      "directed": true,
      "note": "Ficha de Carmen.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-carmen-duarte-isabela-duarte"
    },
    {
      "from": "registry-carmen-duarte-frodcu",
      "to": "registry-carlo-duarte-11m6mvr",
      "type": "family",
      "label": "mãe e filho",
      "directed": true,
      "note": "Fichas de Carmen e Carlo.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-carmen-duarte-carlo-duarte"
    },
    {
      "from": "registry-augusto-salvatierras-1wubdhy",
      "to": "registry-nicola-salvatierras-1yvoa2u",
      "type": "family",
      "label": "primos",
      "directed": false,
      "note": "Fichas de Augusto e Nicola.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-augusto-salvatierras-nicola-salvatierras"
    },
    {
      "from": "registry-augusto-salvatierras-1wubdhy",
      "to": "registry-gabriel-salvatierras-ejwhlu",
      "type": "family",
      "label": "primos",
      "directed": false,
      "note": "Fichas de Augusto e Gabriel.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-augusto-salvatierras-gabriel-salvatierras"
    },
    {
      "from": "registry-nicola-salvatierras-1yvoa2u",
      "to": "registry-gabriel-salvatierras-ejwhlu",
      "type": "family",
      "label": "irmãos",
      "directed": false,
      "note": "Fichas de Nicola e Gabriel.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-nicola-salvatierras-gabriel-salvatierras"
    },
    {
      "from": "registry-augusto-salvatierras-1wubdhy",
      "to": "registry-isabela-duarte-6d7jj1",
      "type": "family",
      "label": "meio-irmãos / negócios",
      "directed": false,
      "note": "Fichas de Augusto e Isabela; ela é seu braço esquerdo.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-augusto-salvatierras-isabela-duarte"
    },
    {
      "from": "registry-augusto-salvatierras-1wubdhy",
      "to": "registry-carlo-duarte-11m6mvr",
      "type": "family",
      "label": "meio-irmãos",
      "directed": false,
      "note": "Fichas de Augusto e Carlo; Augusto apoia os estudos de Carlo.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-augusto-salvatierras-carlo-duarte"
    },
    {
      "from": "registry-isabela-duarte-6d7jj1",
      "to": "registry-carlo-duarte-11m6mvr",
      "type": "family",
      "label": "irmãos",
      "directed": false,
      "note": "Fichas de Isabela e Carlo.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-isabela-duarte-carlo-duarte"
    },
    {
      "from": "registry-augusto-salvatierras-1wubdhy",
      "to": "registry-matteo-ferraro-qfhnto",
      "type": "ally",
      "label": "amigos / braço direito",
      "directed": false,
      "note": "Ficha de Matteo: amigos de infância; Matteo gerencia o Lounge.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-augusto-salvatierras-matteo-ferraro"
    },
    {
      "from": "registry-carmen-duarte-frodcu",
      "to": "registry-santiago-salvatierras-1euyaog",
      "type": "business",
      "label": "ex-empregada",
      "directed": true,
      "note": "Ficha de Carmen: contratada por Santiago para cuidar da casa.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-carmen-duarte-santiago-salvatierras"
    },
    {
      "from": "registry-augusto-salvatierras-1wubdhy",
      "to": "vb-matheus",
      "type": "rivalry",
      "label": "rivalidade territorial",
      "directed": false,
      "note": "Confirmada pelo Mestre; ainda não explorada na campanha.",
      "visibility": "spoiler",
      "strength": 3,
      "id": "canon-augusto-salvatierras-matheus-silva"
    },
    {
      "from": "registry-millie-reed-hezlbn",
      "to": "registry-sofia-navarro-1ff6tos",
      "type": "other",
      "label": "passado familiar conturbado",
      "directed": false,
      "note": "Fichas de Millie e Sofia; família Navarro Reed. Não implica amizade atual.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-millie-reed-sofia-navarro"
    },
    {
      "from": "registry-millie-reed-hezlbn",
      "to": "registry-matteo-ferraro-qfhnto",
      "type": "business",
      "label": "contato profissional",
      "directed": true,
      "note": "Sessão Bem vindos a Vanguard Bay, 05/01/2027.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-millie-reed-matteo-ferraro"
    },
    {
      "from": "registry-millie-reed-hezlbn",
      "to": "registry-augusto-salvatierras-1wubdhy",
      "type": "business",
      "label": "trabalha com os Salvatierras",
      "directed": true,
      "note": "Sessão Bem vindos a Vanguard Bay: vínculo profissional com a família, sem presumir subordinação pessoal além do documentado.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-millie-reed-augusto-salvatierras"
    },
    {
      "from": "registry-gabriel-salvatierras-ejwhlu",
      "to": "registry-millie-reed-hezlbn",
      "type": "business",
      "label": "criou o uniforme",
      "directed": true,
      "note": "Sessão Bem vindos a Vanguard Bay.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-gabriel-salvatierras-millie-reed"
    },
    {
      "from": "registry-millie-reed-hezlbn",
      "to": "registry-misha-barqi-108y318",
      "type": "ally",
      "label": "auxílio na busca",
      "directed": true,
      "note": "Sessão Bem vindos a Vanguard Bay: Millie auxilia Misha na busca do irmão.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-millie-reed-misha-barqi"
    },
    {
      "from": "registry-millie-reed-hezlbn",
      "to": "registry-malik-barqi-aofjjq",
      "type": "ally",
      "label": "auxílio durante a crise",
      "directed": true,
      "note": "Sessão Bem vindos a Vanguard Bay: contato e auxílio durante a crise.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-millie-reed-malik-barqi"
    },
    {
      "from": "tristan",
      "to": "riot",
      "type": "ally",
      "label": "aliados em investigação",
      "directed": false,
      "note": "Sessões Dupla Improvável e Bem vindos a Vanguard Bay.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tristan-queen-riot"
    },
    {
      "from": "tristan",
      "to": "registry-malik-barqi-aofjjq",
      "type": "other",
      "label": "contato na investigação",
      "directed": false,
      "note": "Sessão Bem vindos a Vanguard Bay.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-tristan-queen-malik-barqi"
    },
    {
      "from": "riot",
      "to": "registry-malik-barqi-aofjjq",
      "type": "other",
      "label": "contato na investigação",
      "directed": false,
      "note": "Sessão Bem vindos a Vanguard Bay.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-riot-malik-barqi"
    },
    {
      "from": "riot",
      "to": "registry-roselie-sterling-107xwx4",
      "type": "ally",
      "label": "suporte à investigação",
      "directed": false,
      "note": "Sessão Bem vindos a Vanguard Bay.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-riot-roselie-sterling"
    },
    {
      "from": "oliver",
      "to": "riot",
      "type": "ally",
      "label": "resgatador",
      "directed": true,
      "note": "Ficha de Riot: missão de resgate de 2022.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-oliver-queen-riot"
    },
    {
      "from": "rex-mason",
      "to": "riot",
      "type": "ally",
      "label": "resgatador",
      "directed": true,
      "note": "Ficha de Riot: missão de resgate de 2022.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-rex-mason-riot"
    },
    {
      "from": "entidade-19",
      "to": "riot",
      "type": "ally",
      "label": "resgatador / figura próxima",
      "directed": true,
      "note": "Fichas de Michael e Riot; Michael se vê como colega ou tio.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-michael-carter-riot"
    },
    {
      "from": "entidade-19",
      "to": "rex-mason",
      "type": "ally",
      "label": "parceiros de missão",
      "directed": false,
      "note": "Ficha de Michael e missão de resgate de Riot.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-michael-carter-rex-mason"
    },
    {
      "from": "entidade-19",
      "to": "oliver",
      "type": "ally",
      "label": "parceiros de missão",
      "directed": false,
      "note": "Ficha de Michael e missão de resgate de Riot.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-michael-carter-oliver-queen"
    },
    {
      "from": "jonn",
      "to": "conner2",
      "type": "ally",
      "label": "aliados próximos",
      "directed": false,
      "note": "Fichas de J'onn e Conner.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-j-onn-j-onzz-conner-kent"
    },
    {
      "from": "registry-marcos-jimenez-1oqgx4m",
      "to": "canon-inst-vbn",
      "type": "member",
      "label": "âncora",
      "directed": true,
      "note": "Ficha e cadastro público de organizações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-marcos-jimenez-vbn"
    },
    {
      "from": "registry-sofia-navarro-1ff6tos",
      "to": "canon-inst-vbn",
      "type": "member",
      "label": "repórter de campo",
      "directed": true,
      "note": "Ficha e cadastro público de organizações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-sofia-navarro-vbn"
    },
    {
      "from": "registry-dra-zara-kovac-1rfdefe",
      "to": "vb-stagg",
      "type": "member",
      "label": "geneticista",
      "directed": true,
      "note": "Ficha e cadastro público de organizações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dra-zara-kovac-vanguard-stagg-industries"
    },
    {
      "from": "registry-alia-hazari-1bxmfgh",
      "to": "vb-noface",
      "type": "command",
      "label": "líder",
      "directed": true,
      "note": "Cadastro público de No-Face identifica Payload como líder; não estabelece vínculo com os protagonistas.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-alia-hazari-no-face"
    },
    {
      "from": "registry-silas-rbcr8z",
      "to": "canon-inst-hotel",
      "type": "business",
      "label": "concierge",
      "directed": true,
      "note": "Ficha de Silas e cadastro de locais.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-silas-hotel"
    },
    {
      "from": "registry-lila-marlowe-18izvr8",
      "to": "canon-inst-hotel",
      "type": "other",
      "label": "fantasma do hotel",
      "directed": true,
      "note": "Ficha de Lila Marlowe.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-lila-marlowe-hotel"
    },
    {
      "from": "registry-silas-rbcr8z",
      "to": "registry-lila-marlowe-18izvr8",
      "type": "other",
      "label": "sabe da existência",
      "directed": true,
      "note": "Confirmação do Mestre; não presume reciprocidade.",
      "visibility": "spoiler",
      "strength": 3,
      "id": "canon-silas-lila-marlowe"
    },
    {
      "from": "registry-hector-ramos-157jpvu",
      "to": "registry-lina-ramos-1gpz39l",
      "type": "family",
      "label": "tio / sobrinha",
      "directed": true,
      "note": "Ficha de Lina; ajuda na loja do tio.",
      "visibility": "public",
      "strength": 5,
      "id": "canon-hector-ramos-lina-ramos"
    },
    {
      "from": "registry-hector-ramos-157jpvu",
      "to": "canon-inst-botanica",
      "type": "business",
      "label": "proprietário",
      "directed": true,
      "note": "Ficha e cadastro do local.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-hector-ramos-botanica"
    },
    {
      "from": "registry-lina-ramos-1gpz39l",
      "to": "canon-inst-botanica",
      "type": "business",
      "label": "ajuda no atendimento",
      "directed": true,
      "note": "Ficha e cadastro do local.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-lina-ramos-botanica"
    },
    {
      "from": "registry-george-gandenzio-toombs-1nzlh0p",
      "to": "canon-inst-bar-toombs",
      "type": "business",
      "label": "proprietário",
      "directed": true,
      "note": "História de George.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-george-gandenzio-toombs-bar-toombs"
    },
    {
      "from": "registry-genevieve-lachance-1thp0xp",
      "to": "canon-inst-galerie",
      "type": "business",
      "label": "curadora",
      "directed": true,
      "note": "Ficha e cadastro do local.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-genevieve-lachance-galerie"
    },
    {
      "from": "registry-dr-ahron-nax-j7f5ek",
      "to": "canon-inst-oceanografia",
      "type": "command",
      "label": "diretor",
      "directed": true,
      "note": "Ficha de Ahron Nax.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dr-ahron-nax-oceanografia"
    },
    {
      "from": "registry-dr-ahron-nax-j7f5ek",
      "to": "canon-inst-uvb",
      "type": "member",
      "label": "vínculo institucional",
      "directed": true,
      "note": "Cadastro público de organizações relaciona Ahron Nax à UVB.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dr-ahron-nax-uvb"
    },
    {
      "from": "registry-dra-anya-petrova-3hilvu",
      "to": "canon-inst-argus",
      "type": "member",
      "label": "cientista governamental",
      "directed": true,
      "note": "Ficha e organização classificada como Spoiler.",
      "visibility": "spoiler",
      "strength": 3,
      "id": "canon-dra-anya-petrova-argus"
    },
    {
      "from": "registry-dra-anya-petrova-3hilvu",
      "to": "canon-inst-deo",
      "type": "member",
      "label": "cientista governamental",
      "directed": true,
      "note": "Ficha e organização classificada como Spoiler.",
      "visibility": "spoiler",
      "strength": 3,
      "id": "canon-dra-anya-petrova-deo"
    },
    {
      "from": "registry-roxana-roxy-sharpe-16d9her",
      "to": "canon-inst-sentinela",
      "type": "member",
      "label": "colunista",
      "directed": true,
      "note": "Ficha e cadastro público de organizações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-roxana-roxy-sharpe-sentinela"
    },
    {
      "from": "registry-antoine-devereaux-1wptx3g",
      "to": "canon-inst-ledger",
      "type": "business",
      "label": "maître",
      "directed": true,
      "note": "Ficha de Antoine.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-antoine-devereaux-ledger"
    },
    {
      "from": "registry-oficial-leo-martinez-1r1d5eu",
      "to": "canon-inst-vbpd",
      "type": "member",
      "label": "policial",
      "directed": true,
      "note": "Ficha e descrição do 5º Distrito.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-oficial-leo-martinez-vbpd"
    },
    {
      "from": "registry-oficial-leo-martinez-1r1d5eu",
      "to": "canon-inst-5distrito",
      "type": "business",
      "label": "atua no distrito",
      "directed": true,
      "note": "Ficha e cadastro de locais.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-oficial-leo-martinez-5distrito"
    },
    {
      "from": "registry-flinch-archer-ofctya",
      "to": "canon-inst-vbpd",
      "type": "command",
      "label": "chefe de polícia",
      "directed": true,
      "note": "Ficha de Flinch Archer.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-flinch-archer-vbpd"
    },
    {
      "from": "registry-mama-montoya-1bnpj84",
      "to": "canon-inst-ventanita",
      "type": "business",
      "label": "proprietária",
      "directed": true,
      "note": "Ficha e cadastro de locais.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-mama-montoya-ventanita"
    },
    {
      "from": "registry-dra-ana-cruz-uqsvdo",
      "to": "canon-inst-clinica",
      "type": "business",
      "label": "médica",
      "directed": true,
      "note": "Ficha e cadastro de locais.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dra-ana-cruz-clinica"
    },
    {
      "from": "registry-dante-rodrigues-146c3yj",
      "to": "canon-inst-vipers",
      "type": "member",
      "label": "jogador",
      "directed": true,
      "note": "Ficha de Dante.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dante-rodrigues-vipers"
    },
    {
      "from": "registry-julia-reyes-h9xygm",
      "to": "canon-inst-prefeitura",
      "type": "command",
      "label": "prefeita",
      "directed": true,
      "note": "Ficha e descrição do Paço Municipal.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-julia-reyes-prefeitura"
    },
    {
      "from": "registry-osias-osi-rivers-1tztj38",
      "to": "canon-inst-farol",
      "type": "member",
      "label": "repórter investigativo",
      "directed": true,
      "note": "Ficha e cadastro público de organizações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-osias-osi-rivers-farol"
    },
    {
      "from": "registry-dra-helen-finch-1m0dc8w",
      "to": "canon-inst-vbpi",
      "type": "member",
      "label": "chefe de criminologia forense",
      "directed": true,
      "note": "Ficha e cadastro público de organizações.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-dra-helen-finch-vbpi"
    },
    {
      "from": "registry-osias-osi-rivers-1tztj38",
      "to": "vb-leland",
      "type": "investigation",
      "label": "investiga",
      "directed": true,
      "note": "Ficha pública de Osias: pretende provar que Shaw é uma fraude. A iniciativa da investigação parte de Osias.",
      "visibility": "public",
      "strength": 3,
      "id": "canon-osias-osi-rivers-leland-shaw"
    },
    {
      "id": "canon-dr-kenji-tanaka-dr-ahron-nax",
      "from": "registry-dr-kenji-tanaka-3x3ghm",
      "to": "registry-dr-ahron-nax-j7f5ek",
      "type": "rivalry",
      "label": "rivais científicos",
      "note": "Conhecem-se e são rivais no campo científico.",
      "directed": false,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-lucia-ortega-mama-montoya",
      "from": "registry-lucia-ortega-1r4rr9d",
      "to": "registry-mama-montoya-1bnpj84",
      "type": "other",
      "label": "conhecidas",
      "note": "Lucia conhece Mama Montoya; a natureza exata do vínculo não foi definida.",
      "directed": false,
      "strength": 2,
      "visibility": "public"
    },
    {
      "id": "canon-lucia-ortega-donovan-mason",
      "from": "registry-lucia-ortega-1r4rr9d",
      "to": "vb-donovan",
      "type": "tension",
      "label": "oposição à privatização",
      "note": "Lucia lidera protestos contra a privatização da Praia da Concha, pretendida por Donovan Mason.",
      "directed": true,
      "strength": 3,
      "visibility": "spoiler"
    },
    {
      "id": "canon-juiza-mariana-sandoval-julia-reyes",
      "from": "registry-juiza-mariana-sandoval-1pjmmyt",
      "to": "registry-julia-reyes-h9xygm",
      "type": "business",
      "label": "contato profissional",
      "note": "Conhecem-se exclusivamente por causa de suas profissões.",
      "directed": false,
      "strength": 2,
      "visibility": "public"
    },
    {
      "id": "canon-juiza-mariana-sandoval-flinch-archer",
      "from": "registry-juiza-mariana-sandoval-1pjmmyt",
      "to": "registry-flinch-archer-ofctya",
      "type": "business",
      "label": "contato profissional",
      "note": "Conhecem-se exclusivamente por causa de suas profissões.",
      "directed": false,
      "strength": 2,
      "visibility": "public"
    },
    {
      "id": "canon-brigitte-oliveira-dante-rodrigues",
      "from": "registry-brigitte-oliveira-p5tm9u",
      "to": "registry-dante-rodrigues-146c3yj",
      "type": "ally",
      "label": "amigos de escola",
      "note": "São amigos desde a época escolar, quando estudavam na mesma turma que Lucia Ortega.",
      "directed": false,
      "strength": 4,
      "visibility": "public"
    },
    {
      "id": "canon-oliver-queen-roy-harper",
      "from": "oliver",
      "to": "registry-roy-harper-4s1dah",
      "type": "mentor",
      "label": "antigo mentor",
      "note": "Oliver foi mentor de Roy. Não implica uma mentoria atualmente ativa.",
      "directed": true,
      "strength": 4,
      "visibility": "public"
    },
    {
      "id": "canon-marcos-jimenez-sofia-navarro",
      "from": "registry-marcos-jimenez-1oqgx4m",
      "to": "registry-sofia-navarro-1ff6tos",
      "type": "tension",
      "label": "antipatia profissional",
      "note": "Marcos não gosta muito de Sofia por ela ser um prodígio do jornalismo. Não presume reciprocidade.",
      "directed": true,
      "strength": 3,
      "visibility": "spoiler"
    },
    {
      "id": "canon-camila-vargas-leland-shaw",
      "from": "vb-camila",
      "to": "vb-leland",
      "type": "business",
      "label": "vínculo profissional",
      "note": "A relação é exclusivamente profissional; Camila é braço direito de Shaw.",
      "directed": true,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-donovan-mason-dra-zara-kovac",
      "from": "vb-donovan",
      "to": "registry-dra-zara-kovac-1rfdefe",
      "type": "command",
      "label": "chefia rígida",
      "note": "Relação rígida de chefe e empregada.",
      "directed": true,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-mama-montoya-matheus-silva",
      "from": "registry-mama-montoya-1bnpj84",
      "to": "vb-matheus",
      "type": "tension",
      "label": "evita envolvimento",
      "note": "Mama Montoya procura não se envolver com Matheus e outros criminosos. Não implica hostilidade recíproca.",
      "directed": true,
      "strength": 2,
      "visibility": "spoiler"
    },
    {
      "id": "canon-flinch-archer-oficial-leo-martinez",
      "from": "registry-flinch-archer-ofctya",
      "to": "registry-oficial-leo-martinez-1r1d5eu",
      "type": "business",
      "label": "colegas / divergência",
      "note": "Trabalham na delegacia e possuem visões ideológicas muito diferentes, relacionadas à diferença de idade e ao otimismo natural de Leo.",
      "directed": false,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-boris-borkov-general-markov",
      "from": "vb-boris",
      "to": "vb-general",
      "type": "rivalry",
      "label": "rivais",
      "note": "Rivalidade confirmada pelo Mestre, sem detalhes adicionais sobre conflitos específicos.",
      "directed": false,
      "strength": 3,
      "visibility": "spoiler"
    },
    {
      "id": "canon-dra-ana-cruz-mama-montoya",
      "from": "registry-dra-ana-cruz-uqsvdo",
      "to": "registry-mama-montoya-1bnpj84",
      "type": "ally",
      "label": "amigas",
      "note": "Amizade confirmada pelo Mestre.",
      "directed": false,
      "strength": 4,
      "visibility": "public"
    },
    {
      "id": "canon-dante-rodrigues-lucia-ortega",
      "from": "registry-dante-rodrigues-146c3yj",
      "to": "registry-lucia-ortega-1r4rr9d",
      "type": "other",
      "label": "ex-colegas de escola",
      "note": "Estudaram na mesma sala que Brigitte Oliveira.",
      "directed": false,
      "strength": 3,
      "visibility": "public"
    },
    {
      "id": "canon-lucia-ortega-brigitte-oliveira",
      "from": "registry-lucia-ortega-1r4rr9d",
      "to": "registry-brigitte-oliveira-p5tm9u",
      "type": "other",
      "label": "ex-colegas de escola",
      "note": "Estudaram na mesma sala que Dante Rodrigues; não presume amizade atual.",
      "directed": false,
      "strength": 3,
      "visibility": "public"
    }
  ]
};

})();
