// Contenu du musée : SOURCE UNIQUE. `npm run data` (et `npm run build`) génère src/data/musee/*.json.
//
// Règle d'honnêteté :
// - futur: false => réussite RÉELLE (2006-2026). Uniquement des faits et dates vérifiables.
// - futur: true  => souvenir du futur IMAGINÉ (2027-2046), affiché partout comme fiction.
//   Aucune personne ni organisation réelle n'y est citée.
// Le test test/musee.test.mjs vérifie ces règles (années, références des visites, identifiants).

export const salles = [
  {
    id: 'vivant',
    nom: 'Soigner et comprendre le vivant',
    court: 'Le vivant',
    picto: 'helix',
    intro:
      'Des cellules reprogrammées aux vaccins conçus en quelques mois : vingt ans de découvertes qui ont changé la façon de soigner.',
  },
  {
    id: 'climat',
    nom: 'Climat et énergie',
    court: 'Climat',
    picto: 'sun',
    intro:
      'Des accords entre nations, des énergies nouvelles et une couche d’ozone qui guérit : la preuve que l’on peut réparer.',
  },
  {
    id: 'espace',
    nom: 'L’espace, de plus en plus près',
    court: 'Espace',
    picto: 'orbit',
    intro:
      'Se poser sur une comète, voir un trou noir, voler sur Mars : l’Univers ne nous a jamais semblé aussi proche.',
  },
  {
    id: 'numerique',
    nom: 'Intelligences et numérique',
    court: 'Numérique',
    picto: 'chip',
    intro: 'Le smartphone dans la poche, puis des machines qui apprennent : la révolution numérique en marche.',
  },
  {
    id: 'partage',
    nom: 'Le savoir pour tout le monde',
    court: 'Savoir partagé',
    picto: 'people',
    intro:
      'Un Web accessible, des connexions sûres, des ordinateurs à petit prix : des réussites qui ouvrent les portes.',
  },
  {
    id: 'curiosites',
    insolite: true, // la collection insolite du sujet : présentée à part sur le plan
    nom: 'Cabinet de curiosités',
    court: 'Curiosités',
    picto: 'star',
    intro: 'La collection insolite du musée : des moments étonnants, drôles ou improbables, mais tous authentiques.',
  },
];

export const oeuvres = [
  // ---------- Le vivant ----------
  {
    id: 'cellules-ips',
    salle: 'vivant',
    annee: 2006,
    titre: 'Les cellules souches reprogrammées',
    qui: 'Shinya Yamanaka et Kazutoshi Takahashi, université de Kyoto',
    resume: 'Quatre gènes suffisent pour rajeunir une cellule.',
    texte:
      'L’équipe de Shinya Yamanaka transforme des cellules de peau de souris en cellules capables de devenir n’importe quel tissu, avec seulement quatre gènes. La recherche sur les maladies dispose d’un outil qui ne nécessite pas d’embryon. Prix Nobel de médecine 2012.',
  },
  {
    id: 'crispr',
    salle: 'vivant',
    annee: 2012,
    titre: 'Les ciseaux génétiques CRISPR-Cas9',
    qui: 'Emmanuelle Charpentier et Jennifer Doudna',
    resume: 'Couper l’ADN à l’endroit exact que l’on a choisi.',
    texte:
      'Elles montrent qu’un mécanisme de défense des bactéries peut être programmé pour couper l’ADN à un endroit précis. En quelques années, les laboratoires du monde entier l’adoptent, et en 2023 un premier traitement fondé sur cette technique est autorisé contre la drépanocytose. Prix Nobel de chimie 2020.',
  },
  {
    id: 'vaccins-arnm',
    salle: 'vivant',
    annee: 2020,
    titre: 'Les vaccins à ARN messager',
    qui: 'Katalin Karikó, Drew Weissman et de nombreuses équipes',
    resume: 'Un vaccin autorisé moins d’un an après l’identification d’un virus.',
    texte:
      'Fruits de décennies de recherche sur l’ARN messager, les premiers vaccins de ce type sont autorisés en décembre 2020 contre la Covid-19, moins d’un an après l’identification du virus. Prix Nobel de médecine 2023.',
  },
  {
    id: 'alphafold',
    salle: 'vivant',
    annee: 2020,
    titre: 'Prédire la forme des protéines',
    qui: 'Demis Hassabis, John Jumper et l’équipe AlphaFold',
    resume: 'Un problème vieux de cinquante ans résolu par un programme.',
    texte:
      'Au concours international CASP14, le programme AlphaFold prédit la structure en trois dimensions de protéines à partir de leur seule séquence, avec une précision proche des mesures en laboratoire. Prix Nobel de chimie 2024, partagé avec David Baker.',
  },
  {
    id: 'vaccin-grippe-universel',
    salle: 'vivant',
    annee: 2033,
    futur: true,
    titre: 'Le vaccin universel contre la grippe',
    resume: 'Une seule injection pour toutes les grippes.',
    texte:
      'Dans nos souvenirs de 2046, il n’y a plus de campagne de vaccination chaque automne : un vaccin visant les parties du virus qui ne changent jamais protège contre toutes les grippes saisonnières et pandémiques.',
  },
  {
    id: 'organes-imprimes',
    salle: 'vivant',
    annee: 2041,
    futur: true,
    titre: 'Les reins imprimés sur mesure',
    resume: 'La fin des listes d’attente pour une greffe.',
    texte:
      'Nous nous souvenons d’hôpitaux où l’on imprime un rein à partir des propres cellules du patient. Sans rejet et sans attente, la greffe devient une opération ordinaire.',
  },

  // ---------- Climat et énergie ----------
  {
    id: 'accord-de-paris',
    salle: 'climat',
    annee: 2015,
    titre: 'L’Accord de Paris',
    qui: 'Les pays réunis à la COP21',
    resume: 'Le monde entier s’accorde sur un même objectif.',
    texte:
      'Le 12 décembre 2015, les pays réunis à la COP21 adoptent un accord pour contenir le réchauffement nettement en dessous de 2 °C et poursuivre les efforts pour le limiter à 1,5 °C. Pour la première fois, presque tous les pays s’engagent ensemble.',
  },
  {
    id: 'solar-impulse',
    salle: 'climat',
    annee: 2016,
    titre: 'Le tour du monde à l’énergie solaire',
    qui: 'Bertrand Piccard et André Borschberg',
    resume: 'Un avion sans carburant boucle le tour de la planète.',
    texte:
      'L’avion Solar Impulse 2, alimenté uniquement par l’énergie du Soleil, achève son tour du monde en juillet 2016 à Abu Dhabi. Il vole aussi la nuit grâce à l’énergie stockée dans ses batteries pendant la journée.',
  },
  {
    id: 'fusion-ignition',
    salle: 'climat',
    annee: 2022,
    titre: 'L’ignition de la fusion nucléaire',
    qui: 'National Ignition Facility, laboratoire national Lawrence Livermore',
    resume: 'Plus d’énergie produite que reçue par la cible.',
    texte:
      'Le 5 décembre 2022, pour la première fois, une réaction de fusion produit plus d’énergie que celle apportée à la cible par les lasers. Une étape historique sur un chemin encore long vers une énergie abondante.',
  },
  {
    id: 'couche-ozone',
    salle: 'climat',
    annee: 2023,
    titre: 'La couche d’ozone se reconstitue',
    qui: 'Évaluation scientifique des Nations unies',
    resume: 'La preuve qu’une décision mondiale peut réparer la planète.',
    texte:
      'En 2023, les scientifiques confirment que la couche d’ozone est en voie de se reconstituer au cours des prochaines décennies, grâce à l’interdiction des gaz qui la détruisaient, décidée par le protocole de Montréal en 1987.',
  },
  {
    id: 'ceinture-solaire-sahara',
    salle: 'climat',
    annee: 2036,
    futur: true,
    titre: 'La ceinture solaire du Sahara',
    resume: 'Le désert devient la centrale électrique d’un continent.',
    texte:
      'Nos souvenirs montrent une ligne de centrales solaires traversant le Sahara, de l’Atlantique à la mer Rouge, reliée aux villes par un réseau électrique continental. Les pays du désert, dont la Mauritanie, comptent parmi les premiers exportateurs d’énergie propre.',
  },
  {
    id: 'recifs-restaures',
    salle: 'climat',
    annee: 2044,
    futur: true,
    titre: 'Le grand retour des récifs coralliens',
    resume: 'Des coraux qui résistent à la chaleur repeuplent les océans.',
    texte:
      'En 2046, des récifs que l’on croyait perdus sont de nouveau colorés. Des coraux plus résistants à la chaleur, replantés par des milliers de plongeurs bénévoles, ont reconstitué des écosystèmes entiers.',
  },

  // ---------- Espace ----------
  {
    id: 'philae',
    salle: 'espace',
    annee: 2014,
    titre: 'Se poser sur une comète',
    qui: 'Agence spatiale européenne, mission Rosetta',
    resume: 'Un robot atterrit sur un noyau de comète.',
    texte:
      'Le 12 novembre 2014, après dix ans de voyage, le petit atterrisseur Philae, largué par la sonde européenne Rosetta, se pose sur la comète 67P/Tchourioumov-Guérassimenko. C’est la première fois qu’un engin se pose sur une comète.',
  },
  {
    id: 'ondes-gravitationnelles',
    salle: 'espace',
    annee: 2015,
    titre: 'Entendre l’espace-temps vibrer',
    qui: 'Collaborations LIGO et Virgo',
    resume: 'Une prédiction d’Einstein confirmée cent ans plus tard.',
    texte:
      'Le 14 septembre 2015, les détecteurs LIGO captent des ondes gravitationnelles émises par la fusion de deux trous noirs il y a plus d’un milliard d’années. Einstein les avait prédites un siècle plus tôt. Prix Nobel de physique 2017.',
  },
  {
    id: 'image-trou-noir',
    salle: 'espace',
    annee: 2019,
    titre: 'La première image d’un trou noir',
    qui: 'Collaboration Event Horizon Telescope',
    resume: 'Un télescope de la taille de la Terre.',
    texte:
      'Le 10 avril 2019, un réseau de radiotélescopes répartis sur toute la planète dévoile l’ombre du trou noir situé au cœur de la galaxie M87. Personne n’avait encore jamais vu de trou noir.',
  },
  {
    id: 'ingenuity',
    salle: 'espace',
    annee: 2021,
    titre: 'Le premier vol motorisé sur une autre planète',
    qui: 'NASA, hélicoptère Ingenuity',
    resume: 'Prévu pour cinq vols, il en réalise soixante-douze.',
    texte:
      'Le 19 avril 2021, le petit hélicoptère Ingenuity décolle dans l’atmosphère très fine de Mars. Conçu pour cinq vols d’essai, il en effectue finalement soixante-douze.',
  },
  {
    id: 'james-webb',
    salle: 'espace',
    annee: 2021,
    titre: 'Le télescope spatial James-Webb',
    qui: 'NASA, Agence spatiale européenne et Agence spatiale canadienne',
    resume: 'Voir les premières galaxies de l’Univers.',
    texte:
      'Lancé le 25 décembre 2021, le télescope James-Webb observe l’Univers en infrarouge depuis un point situé à 1,5 million de kilomètres de la Terre. Ses premières images, publiées en juillet 2022, montrent des galaxies parmi les plus lointaines jamais observées.',
  },
  {
    id: 'village-lunaire',
    salle: 'espace',
    annee: 2039,
    futur: true,
    titre: 'Le village de recherche lunaire',
    resume: 'Des scientifiques de tous les pays vivent sur la Lune.',
    texte:
      'Nous nous souvenons d’une base partagée au pôle Sud de la Lune, où des équipes de nombreux pays se relaient pour étudier l’Univers depuis la face cachée, à l’abri du bruit radio de la Terre.',
  },
  {
    id: 'premier-pas-mars',
    salle: 'espace',
    annee: 2045,
    futur: true,
    titre: 'Les premiers pas sur Mars',
    resume: 'Un équipage international foule le sol martien.',
    texte:
      'Dans nos souvenirs, la retransmission arrive sur Terre avec vingt minutes de décalage : un équipage international descend sur Mars, près du cratère où roulaient les robots du début du siècle.',
  },

  // ---------- Numérique ----------
  {
    id: 'smartphone',
    salle: 'numerique',
    annee: 2007,
    titre: 'L’ordinateur dans la poche',
    qui: 'Présentation de l’iPhone par Apple',
    resume: 'L’écran tactile et l’Internet mobile pour le grand public.',
    texte:
      'En janvier 2007, la présentation de l’iPhone popularise l’écran tactile multipoint. En quelques années, le smartphone devient l’ordinateur le plus répandu au monde, et l’Internet mobile change la façon de communiquer, de s’informer et de s’orienter.',
  },
  {
    id: 'alexnet',
    salle: 'numerique',
    annee: 2012,
    titre: 'Les machines apprennent à voir',
    qui: 'Alex Krizhevsky, Ilya Sutskever et Geoffrey Hinton',
    resume: 'Le début de l’essor de l’apprentissage profond.',
    texte:
      'Le réseau de neurones AlexNet remporte le concours de reconnaissance d’images ImageNet avec une large avance sur les méthodes classiques. L’apprentissage profond devient en quelques années la base de la vision par ordinateur. Geoffrey Hinton reçoit le prix Nobel de physique 2024, avec John Hopfield.',
  },
  {
    id: 'alphago',
    salle: 'numerique',
    annee: 2016,
    titre: 'Une machine bat un champion de go',
    qui: 'DeepMind, programme AlphaGo',
    resume: 'Un jeu réputé trop subtil pour les ordinateurs.',
    texte:
      'En mars 2016 à Séoul, le programme AlphaGo bat le champion Lee Sedol par quatre parties à une. Son 37e coup de la deuxième partie, jugé d’abord comme une erreur, est aujourd’hui étudié par les joueurs.',
  },
  {
    id: 'transformer',
    salle: 'numerique',
    annee: 2017,
    titre: 'L’architecture Transformer',
    qui: 'Une équipe de chercheurs de Google',
    resume: 'Le socle des grands modèles de langage.',
    texte:
      'Un article de recherche présente le Transformer, une architecture de réseau de neurones fondée sur un mécanisme d’« attention ». La plupart des grands modèles de langage apparus ensuite reposent sur elle.',
  },
  {
    id: 'ia-frugale',
    salle: 'numerique',
    annee: 2030,
    futur: true,
    titre: 'L’intelligence artificielle frugale',
    resume: 'Des assistants qui tiennent dans quelques mégaoctets.',
    texte:
      'Nos souvenirs gardent la trace d’une course à la légèreté : des modèles assez sobres pour fonctionner sans connexion, sur de petits appareils alimentés par le soleil. Un peu comme ce musée, qui tient sous 300 mégaoctets.',
  },
  {
    id: 'quantique-utile',
    salle: 'numerique',
    annee: 2040,
    futur: true,
    titre: 'Les ordinateurs quantiques utiles',
    resume: 'Concevoir des médicaments et des matériaux atome par atome.',
    texte:
      'En 2046, des ordinateurs quantiques simulent des molécules impossibles à calculer autrement. Les nouvelles batteries et plusieurs médicaments de nos souvenirs ont été conçus ainsi.',
  },

  // ---------- Savoir partagé ----------
  {
    id: 'nuit-de-l-info',
    salle: 'partage',
    annee: 2007,
    titre: 'La première Nuit de l’Info',
    qui: 'Étudiants, enseignants et partenaires en France',
    resume: 'Une nuit entière pour coder, du coucher au lever du soleil.',
    texte:
      'Des étudiants relèvent en une seule nuit des défis proposés par des entreprises et des associations. Vingt éditions plus tard, des milliers de « Nuitudiants » perpétuent la tradition, dont l’équipe qui a construit ce musée.',
  },
  {
    id: 'wcag-2',
    salle: 'partage',
    annee: 2008,
    titre: 'Un Web pour tout le monde',
    qui: 'W3C, règles WCAG 2.0',
    resume: 'Des règles communes pour l’accessibilité des sites.',
    texte:
      'En décembre 2008, le W3C publie les règles pour l’accessibilité des contenus Web (WCAG 2.0). Elles deviennent la référence mondiale pour que les personnes en situation de handicap puissent utiliser les sites, et inspirent les lois de nombreux pays.',
  },
  {
    id: 'raspberry-pi',
    salle: 'partage',
    annee: 2012,
    titre: 'Un ordinateur à 35 dollars',
    qui: 'Fondation Raspberry Pi',
    resume: 'Apprendre l’informatique sans se ruiner.',
    texte:
      'La fondation Raspberry Pi lance un ordinateur de la taille d’une carte de crédit, vendu 35 dollars, pour que les élèves apprennent la programmation. Il équipe aujourd’hui des écoles, des laboratoires et des projets amateurs partout dans le monde.',
  },
  {
    id: 'lets-encrypt',
    salle: 'partage',
    annee: 2015,
    titre: 'Des connexions chiffrées gratuites',
    qui: 'Let’s Encrypt, Internet Security Research Group',
    resume: 'Le cadenas du navigateur pour tous les sites.',
    texte:
      'Let’s Encrypt commence à délivrer gratuitement et automatiquement les certificats nécessaires au chiffrement HTTPS. Protéger les échanges de ses visiteurs n’est plus réservé aux sites qui peuvent payer.',
  },
  {
    id: 'traducteur-langue-des-signes',
    salle: 'partage',
    annee: 2037,
    futur: true,
    titre: 'Le traducteur des langues des signes',
    resume: 'Parler, signer et être compris partout.',
    texte:
      'Dans nos souvenirs, une simple paire de lunettes traduit en temps réel entre langues des signes et langues parlées. Dans les écoles, les cinémas et les services publics, la barrière disparaît.',
  },
  {
    id: 'bibliotheque-hors-ligne',
    salle: 'partage',
    annee: 2043,
    futur: true,
    titre: 'La bibliothèque du monde hors connexion',
    resume: 'Tout le savoir libre, même sans Internet.',
    texte:
      'Nous nous souvenons de petites bornes solaires installées dans les villages, contenant les encyclopédies, les cours et les manuels libres du monde entier, consultables sans aucune connexion.',
  },

  // ---------- Cabinet de curiosités ----------
  {
    id: 'paul-le-poulpe',
    salle: 'curiosites',
    annee: 2010,
    titre: 'Paul, le poulpe devin',
    qui: 'Aquarium d’Oberhausen, Allemagne',
    resume: 'Huit pronostics, huit réussites.',
    texte:
      'Pendant la Coupe du monde de football 2010, un poulpe d’aquarium « choisit » le vainqueur de huit matchs en allant vers l’une de deux boîtes de nourriture. Il ne se trompe pas une seule fois. Pure chance, mais succès planétaire.',
  },
  {
    id: 'hadfield-space-oddity',
    salle: 'curiosites',
    annee: 2013,
    titre: 'Un astronaute chante dans l’espace',
    qui: 'Chris Hadfield, Agence spatiale canadienne',
    resume: 'Le premier clip musical tourné en orbite.',
    texte:
      'En mai 2013, juste avant son retour sur Terre, l’astronaute Chris Hadfield publie sa reprise de « Space Oddity » de David Bowie, enregistrée à bord de la Station spatiale internationale. Des millions de personnes la regardent.',
  },
  {
    id: 'salade-spatiale',
    salle: 'curiosites',
    annee: 2015,
    titre: 'La première salade de l’espace',
    qui: 'Équipage de la Station spatiale internationale',
    resume: 'Des laitues cultivées et mangées en orbite.',
    texte:
      'En août 2015, des astronautes goûtent pour la première fois une laitue romaine cultivée à bord de la Station spatiale internationale. Un petit repas, mais une étape pour les futurs voyages lointains.',
  },
  {
    id: 'cassini',
    salle: 'curiosites',
    annee: 2017,
    titre: 'Le grand plongeon de Cassini',
    qui: 'NASA, Agence spatiale européenne et Agence spatiale italienne',
    resume: 'Une sonde qui se sacrifie pour protéger des lunes.',
    texte:
      'Le 15 septembre 2017, après treize ans en orbite autour de Saturne, la sonde Cassini plonge volontairement dans la planète pour ne pas risquer de contaminer ses lunes, en envoyant des données jusqu’au dernier instant.',
  },
  {
    id: 'dart',
    salle: 'curiosites',
    annee: 2022,
    titre: 'Pousser un astéroïde',
    qui: 'NASA, mission DART',
    resume: 'Le premier essai de défense planétaire.',
    texte:
      'Le 26 septembre 2022, la sonde DART percute volontairement le petit astéroïde Dimorphos et modifie son orbite autour de son compagnon. Pour la première fois, l’humanité change la trajectoire d’un corps céleste.',
  },
  {
    id: 'concert-terre-mars',
    salle: 'curiosites',
    annee: 2042,
    futur: true,
    titre: 'Le duo Terre-Mars',
    resume: 'Le concert le plus lent de l’histoire.',
    texte:
      'Nos souvenirs gardent un concert improbable : une musicienne sur Terre et un musicien en route vers Mars jouent en duo. Chaque note met plusieurs minutes à arriver, et le public adore attendre.',
  },
];

export const visites = [
  {
    id: 'express',
    titre: 'La visite express',
    pour: 'Première visite, peu de temps',
    description: 'Une œuvre par salle pour découvrir tout le musée.',
    etapes: ['crispr', 'accord-de-paris', 'image-trou-noir', 'alphago', 'wcag-2', 'hadfield-space-oddity'],
  },
  {
    id: 'premieres-spatiales',
    titre: 'Premières fois dans l’espace',
    pour: 'Curieux du ciel',
    description: 'Comète, ondes gravitationnelles, trou noir, Mars : les grandes premières, dans l’ordre.',
    etapes: ['philae', 'ondes-gravitationnelles', 'cassini', 'image-trou-noir', 'ingenuity', 'james-webb', 'dart'],
  },
  {
    id: 'soigner',
    titre: 'Soigner autrement',
    pour: 'Santé et sciences du vivant',
    description: 'Des cellules reprogrammées aux reins imprimés de nos souvenirs.',
    etapes: ['cellules-ips', 'crispr', 'alphafold', 'vaccins-arnm', 'vaccin-grippe-universel', 'organes-imprimes'],
  },
  {
    id: 'pour-tous',
    titre: 'Le savoir pour tous',
    pour: 'Accessibilité et partage',
    description: 'Les réussites qui ont ouvert le numérique et le savoir au plus grand nombre.',
    etapes: [
      'wcag-2',
      'smartphone',
      'raspberry-pi',
      'lets-encrypt',
      'traducteur-langue-des-signes',
      'bibliotheque-hors-ligne',
    ],
  },
  {
    id: 'souvenirs-du-futur',
    titre: 'Souvenirs du futur',
    pour: 'Exposition éphémère',
    ephemere: true,
    // Pas de date inventée : l'exposition dure le temps de la nuit, comme La Nuit de l'Info.
    fin: 'jusqu’au lever du soleil',
    description:
      'Tout ce que nous avons aperçu en 2046, avant que ces souvenirs ne s’effacent. Ces œuvres sont imaginées.',
    etapes: 'futur', // toutes les œuvres imaginées, dans l'ordre chronologique
  },
];
