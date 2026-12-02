/* ==========================================================================
   Velappky - obsah rozcestníku
   JEDINÉ místo, kde se přidávají složky a appky. Stránka se z toho postaví sama.

   Složka:  { type: "folder", id, name, icon, tone, items: [ ... ] }
   Appka:   { type: "app", id, name, short, url, icon, tone, grades, keywords }

   id        - malými písmeny bez diakritiky, unikátní; u složek tvoří adresu (#/cestina/cteni)
   name      - název pod ikonou (max. ~18 znaků)
   short     - podtitul appky, jedna krátká věta (max. ~24 znaků)
   url       - adresa appky (beze změny oproti dnešku)
   icon      - klíč z icons.js; když chybí, použije se "slozka" nebo "appka"
   tone      - pink | wine | blue | navy | teal | purple | green | orange | yellow
   grades    - ["1", "2"] = pro který stupeň; hledání "2. stupeň" podle toho filtruje
   keywords  - další slova pro hledání (bez diakritiky stačí)

   Pravidlo: max. 2 úrovně složek (téma › podtéma).
   Zobrazení (assets/nav.js): prázdná složka se neukazuje nikde; složka s 1-2 appkami se na úvodu
   neukazuje jako složka, její appky jsou přímo na úvodu (adresa #/id dál funguje); od 3 appek je to složka.
   ========================================================================== */
window.VELAPPKY = [
  {
    type: "folder", id: "cestina", name: "Čeština", icon: "cestina", tone: "pink",
    items: [
      { type: "app", id: "slabiky", name: "Tučné slabiky", short: "Čtení pro dyslektiky",
        url: "/slabiky/", icon: "slabiky", tone: "pink", grades: ["1"],
        keywords: "cteni dyslexie tisk pdf" },
      { type: "app", id: "osmismerka", name: "Osmisměrka", short: "Z vlastních slov",
        url: "/osmismerky/", icon: "osmismerka", tone: "wine", grades: ["1", "2"],
        keywords: "slova tisk reseni pdf" },
      { type: "app", id: "vyjmenovana", name: "Vyjmenovaná slova", short: "Doplň i nebo y",
        url: "/vyjmenovana-slova/", icon: "vyjmenovana", tone: "pink", grades: ["1"],
        keywords: "vyjmenovaná slova pravopis i y tvrdé měkké obojetné souhlásky 1. stupeň 3. třída" }

      /* Příklad podsložky - takhle se vnoří další úroveň:
      ,{ type: "folder", id: "cteni", name: "Čtení", icon: "cteni", tone: "pink",
        items: [ ...appky... ] }
      */
    ]
  },
  {
    type: "folder", id: "matematika", name: "Matematika", icon: "matematika", tone: "blue",
    items: [
      /* Zatím neveřejné (čeká na kontrolu), appka běží na /souctove-ulohy/:
      { type: "app", id: "souctove", name: "Součtové úlohy", short: "Trojúhelníky a řady v PDF",
        url: "/souctove-ulohy/", icon: "souctove", tone: "blue", grades: ["1", "2"],
        keywords: "součtový trojúhelník číselná pyramida řada sčítání odčítání pracovní list 1. stupeň" }
      */
      { type: "app", id: "abaku", name: "Abaku", short: "Pracovní listy v PDF",
        url: "/abaku/", icon: "abaku", tone: "blue", grades: ["1"],
        keywords: "abaku hejný řetězec čísel znaménka rovnost sčítání odčítání násobení dělení pracovní list tisk 1. stupeň" }
      /* Zatím neveřejné (čeká na kontrolu), appka běží na /algebrogramy/:
      { type: "app", id: "algebrogramy", name: "Algebrogramy", short: "Písmena místo číslic",
        url: "/algebrogramy/", icon: "algebrogramy", tone: "blue", grades: ["1", "2"],
        keywords: "algebrogram hejný šifra písmena číslice sčítání pracovní list pdf 1. stupeň 2. stupeň" }
      */
      /* Zatím neveřejné (čeká na kontrolu), appka běží na /indicke-nasobeni/:
      { type: "app", id: "indicke", name: "Indické násobení", short: "Mřížka podle Hejného",
        url: "/indicke-nasobeni/", icon: "indicke", tone: "blue", grades: ["1"],
        keywords: "indické násobení hejný mřížka násobilka pracovní list pdf 1. stupeň šotek" }
      */
    ]
  },
  {
    type: "folder", id: "logika", name: "Hlavolamy", icon: "logika", tone: "teal",
    items: [
      { type: "app", id: "sudoku", name: "Sudoku", short: "Tři obtížnosti",
        url: "/sudoku/", icon: "sudoku", tone: "teal", grades: ["1", "2"],
        keywords: "cisla hra napoveda tisk pdf logika" },
      { type: "app", id: "bludiste", name: "Bludiště", short: "Bludiště v PDF",
        url: "/bludiste/", icon: "bludiste", tone: "purple", grades: ["1", "2"],
        keywords: "logika tisk pdf hra" }
    ]
  },
  {
    type: "folder", id: "prirodoveda", name: "Přírodověda", icon: "prirodoveda", tone: "green",
    items: [
      { type: "app", id: "priroda", name: "Poznáváme přírodu", short: "Kvíz podle fotek",
        url: "/priroda/", icon: "priroda", tone: "green", grades: ["1", "2"],
        keywords: "kviz kartičky stromy kvetiny houby ptaci savci" },
      { type: "app", id: "zvukova", name: "Zvuková mapa", short: "Přístupový kód",
        url: "/zvukova-mapa/", icon: "zvukova", tone: "green", grades: ["1", "2"],
        keywords: "zvuková mapa soundwalking slyšíš vidím hledám nahrávky okolí školy heslo přístupový kód" }
    ]
  },
  {
    type: "folder", id: "zemepis", name: "Zeměpis", icon: "zemepis", tone: "yellow",
    items: [
      { type: "app", id: "slepamapa", name: "Slepá mapa", short: "Kraje, řeky, hory a města",
        url: "/slepa-mapa/", icon: "slepamapa", tone: "yellow", grades: ["1", "2"],
        keywords: "slepá mapa, Česko, ČR, kraje, řeky, pohoří, krajská města, vrcholy, vodní plochy, přehrady, vlastivěda, zeměpis" }
    ]
  },
  {
    type: "folder", id: "prijimacky", name: "Přijímačky", icon: "prijimacky", tone: "navy",
    items: [
      { type: "app", id: "prijimacky", name: "Nanečisto", short: "Čeština a matematika",
        url: "/prijimacky/", icon: "stopky", tone: "navy", grades: ["2"],
        keywords: "cermat test jednotne prijimaci zkousky na cas" }
    ]
  }
];
