import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { Appearance, Platform } from "react-native";

/**
 * ===============================================================
 * LINCIN v2 — papier en inkt, één kleur per vriend, en drie thema's
 * ===============================================================
 *
 * Het palet uit `HANDOFF.md` en `WIJZIGINGEN-2.2.md`. Twee standen,
 * "licht" en "donker", en drie thema's die de héle app veranderen:
 *
 *   KLEUR     papier #F2EFE8 / inkt #141414, kaders 1.5px
 *             inkt, koppen Archivo 900 smal kapitaal, geen ronding,
 *             vriendbanden gevuld, actieve tab = inktvlak, het blad tint
 *             mee met de vriend in beeld — als kleur van boven (2.2 §4).
 *   MAGAZINE  papier #F7F4EE / #14120E, haarlijnen 1px inkt, koppen
 *             Instrument Serif (geen kapitaal), poster-spreads met een
 *             naad van 6px, accent #F06A2B / #D9A05B (2.2 §2).
 *   MODERN    (standaard, 0071) papier #F4F1EB / #0C0C0D, een bento-rooster van tegels op
 *             een zachte kleurhaze, koppen in gewone Archivo (2.2 §1).
 *
 * Wat een thema vastlegt staat in `SPEC` (maten, stijlen) en in
 * `paletteFor()` (kleuren). Sinds 2.2 kennen álle drie de thema's een
 * lichte én een donkere stand; in 2.1 stond magazine nog op licht vast.
 *
 *   PAPER    het blad         #F2EFE8 / #1A1917
 *   PAPER 2  tweede vlak      #E7E3D8 / #232220   (media, metakolom)
 *   INK      de inkt          #141414 / #EDE8DD
 *   DIM      inkt op 58%/62%  — bijschriften, meta
 *   RULE     inkt op 20%      — haarlijnen bínnen een kaart
 *   LINE     de kaderlijn     — inkt
 *   ACID     #E5FF3A / #D9F04A — de oproep-kaart, actieve tab in een blad
 *   RED      #D8321F / #E4553F — ongelezen, nieuw
 *
 * En zes vriendkleuren. Elke vriend (of groep) bezit er één; die kleur
 * draagt zijn band in de feed, de titelstrook van zijn kaart, zijn
 * avatar, en tint het hele blad zodra hij in beeld is (`pageTint`).
 *
 * ---------------------------------------------------------------
 * DE OUDE NAMEN BESTAAN NOG
 * ---------------------------------------------------------------
 * Zo'n duizend klassen en props in de rest van de app wijzen naar `page`,
 * `panel`, `shell`, `cream`, `flame`, `announce`… Die namen blijven
 * bestaan en krijgen hier de v2-waarden — dezelfde zet als bij de v3- en
 * v4-uitrol: de namen houden, de waarden verplaatsen. Zo kleurt élk
 * scherm meteen mee, ook wat nog niet herbouwd is.
 *
 * ---------------------------------------------------------------
 * WAAROM TRIPLETS EN GEEN HEX
 * ---------------------------------------------------------------
 * De waarden staan als `"R G B"`. Dat is de vorm die CSS nodig heeft om
 * `rgb(var(--c-ink) / 0.58)` te kunnen schrijven — één variabele die zowel
 * dekkend als doorzichtig gebruikt kan worden. Native leest dezelfde
 * triplets en zet ze zelf om naar `rgba(...)`.
 */

export type Scheme = "light" | "dark";

/** Wat de gebruiker koos. `system` volgt het besturingssysteem. */
export type ThemePreference = "system" | "light" | "dark";

/**
 * Het thema: magazine of modern. Per gebruiker bewaard.
 *
 * Kleur is vervallen (handoff okt 2026). Een oude bewaarde waarde
 * `"kleur"` — in het profiel of op een toestel — is daarom geen thema meer
 * en telt als "nooit gekozen": wie hem had krijgt de standaard.
 */
export type LincinTheme = "magazine" | "modern" | "catalogus";

export const THEMES: LincinTheme[] = ["magazine", "modern", "catalogus"];

export function isLincinTheme(v: unknown): v is LincinTheme {
  return v === "magazine" || v === "modern" || v === "catalogus";
}

/**
 * Het raster van 2.2 (WIJZIGINGEN-2.2 §1 en §2).
 *
 * Eén set maten die modern (bento) en magazine (poster-spreads) delen: de
 * naad tussen twee vlakken, de ronding en de binnenpadding van een tegel,
 * en de breedte van de verticale metarail. Ze staan hier en niet in de
 * onderdelen zelf, zodat een tegel in de feed en een tegel in Instellingen
 * dezelfde maat houden.
 */
export const RASTER = {
  /** De naad tussen twee tegels én de buitenmarge. */
  seam: 6,
  /** De ronding van een tegel (modern). Magazine-spreads hebben er geen. */
  tileRadius: 18,
  /** De binnenpadding van een tegel: 18 gewoon, 22 voor een titeltegel. */
  tilePad: 18,
  tilePadLarge: 22,
  /** De verticale metarail naast een magazine-spread. */
  rail: 26,
} as const;

type Token =
  // ---- v2 ----
  | "paper"
  | "paper2"
  | "acid"
  | "red"
  | "line"
  // ---- 2.2: het vlak van een bento-tegel (modern) ----
  | "tile"
  // ---- okt 2026: het getinte blok (antwoorden in een draad, de
  // linkerbel in een gesprek, je eigen emoji in de lade) ----
  | "tint"
  // ---- de oude namen, met v2-waarden ----
  | "page"
  | "panel"
  | "paperWarm"
  | "paperLight"
  | "shell"
  | "shellSoft"
  | "desk"
  | "deskInk"
  | "deskSoft"
  | "deskMuted"
  | "deskPanel"
  | "ink"
  | "inkSoft"
  | "inkMuted"
  | "cream"
  | "creamSoft"
  | "creamMuted"
  | "post"
  | "postText"
  | "postFill"
  | "flame"
  | "flameDeep"
  | "announce"
  | "announceDeep"
  | "teal"
  | "gold"
  | "brand";

/** Doorzichtigheden die per stand of thema verschillen. */
type AlphaToken =
  | "postDim"
  | "postRule"
  | "linePaper"
  | "inkDim"
  | "onDark"
  | "pill"
  | "pillSoft"
  | "cardEdge"
  /** De dekking van een bento-tegel: .82 op licht, .9 op donker. */
  | "tileFill"
  /** Een gestippelde scheiding bínnen een tegel: inkt op 26%. */
  | "dash"
  /** Het glas van de zwevende navigatie in modern: papier op 72%. */
  | "glass";

type Palette = Record<Token, string>;
type Alphas = Record<AlphaToken, number>;

/**
 * Alle tokennamen, in volgorde. `app/+html.tsx` loopt hier doorheen om de
 * `--p-*`-variabelen uit te schrijven; zie `color()` onderaan.
 */
const TOKENS: Token[] = [
  "paper", "paper2", "acid", "red", "line", "tile", "tint",
  "page", "panel", "paperWarm", "paperLight",
  "shell", "shellSoft",
  "desk", "deskInk", "deskSoft", "deskMuted", "deskPanel",
  "ink", "inkSoft", "inkMuted",
  "cream", "creamSoft", "creamMuted",
  "post", "postText", "postFill",
  "flame", "flameDeep", "announce", "announceDeep",
  "teal", "gold", "brand",
];

const ALPHA_TOKENS: AlphaToken[] = [
  "postDim", "postRule", "linePaper", "inkDim", "onDark", "pill", "pillSoft", "cardEdge",
  "tileFill", "dash", "glass",
];

/**
 * LICHT.
 *
 * `inkMuted` is de "dim" (inkt op 58%) plat op papier gelegd, voor de
 * plekken die een dekkende kleur nodig hebben. `shellSoft` en
 * `announceDeep` zijn de inkt "ingedrukt": één stap lichter.
 */
const LIGHT: Palette = {
  paper: "246 243 237", // #F6F3ED
  paper2: "239 235 227", // #EFEBE3
  acid: "229 255 58", // #E5FF3A
  red: "216 50 31", // #D8321F
  line: "35 31 26", // = ink
  tile: "255 255 255", // het tegelvlak van modern
  tint: "236 231 220", // #ECE7DC

  page: "246 243 237", // = paper
  panel: "246 243 237", // = paper — een kaart heeft geen eigen vulling
  paperWarm: "239 235 227", // = paper2
  paperLight: "246 243 237", // = paper
  shell: "35 31 26", // = ink — een gevuld vlak
  shellSoft: "56 52 46", // ink, ingedrukt
  desk: "246 243 237",
  deskInk: "35 31 26",
  deskSoft: "71 67 62",
  deskMuted: "123 120 115",
  deskPanel: "239 235 227",
  ink: "35 31 26", // #231F1A
  inkSoft: "71 67 62",
  inkMuted: "123 120 115", // dim op papier
  cream: "246 243 237", // = paper — tekst óp inkt
  creamSoft: "239 235 227",
  creamMuted: "188 184 177",
  post: "246 243 237",
  postText: "35 31 26",
  postFill: "239 235 227", // = paper2
  flame: "216 50 31", // = red
  flameDeep: "181 41 26", // rood voor kleine tekst
  announce: "35 31 26", // de primaire actie is een inktvlak
  announceDeep: "56 52 46",
  teal: "76 154 99", // = vriendgroen
  gold: "224 182 74", // = oker
  brand: "47 91 255", // = blauw
};

const LIGHT_ALPHA: Alphas = {
  postDim: 0.56,
  postRule: 0.13,
  linePaper: 0.13,
  inkDim: 0.56,
  onDark: 0.22,
  pill: 0.35,
  pillSoft: 0.28,
  // Elk kader is inkt, dekkend. Geen zachte afsluitlijn meer.
  cardEdge: 1,
  tileFill: 0.82,
  dash: 0.26,
  glass: 0.72,
};

/** DONKER. */
const DARK: Palette = {
  paper: "26 25 23", // #1A1917
  paper2: "33 31 27", // #211F1B
  acid: "217 240 74", // #D9F04A
  red: "228 85 63", // #E4553F
  line: "237 232 220",
  tile: "24 24 26",
  tint: "36 33 27",

  page: "26 25 23",
  panel: "26 25 23",
  paperWarm: "33 31 27",
  paperLight: "26 25 23",
  shell: "237 232 220", // = ink
  shellSoft: "214 209 198",
  desk: "26 25 23",
  deskInk: "237 232 220",
  deskSoft: "201 196 185",
  deskMuted: "157 153 146",
  deskPanel: "33 31 27",
  ink: "237 232 220", // #EDE8DC
  inkSoft: "201 196 185",
  inkMuted: "157 153 146", // dim op donker papier
  cream: "26 25 23", // = paper
  creamSoft: "33 31 27",
  creamMuted: "110 106 98",
  post: "26 25 23",
  postText: "237 232 220",
  postFill: "33 31 27",
  flame: "228 85 63",
  flameDeep: "228 85 63",
  announce: "237 232 220",
  announceDeep: "214 209 198",
  teal: "94 156 114",
  gold: "201 169 79",
  brand: "95 127 230",
};

const DARK_ALPHA: Alphas = {
  postDim: 0.56,
  postRule: 0.13,
  linePaper: 0.13,
  inkDim: 0.56,
  onDark: 0.22,
  pill: 0.35,
  pillSoft: 0.28,
  cardEdge: 1,
  tileFill: 0.9,
  dash: 0.26,
  glass: 0.72,
};

const PALETTE: Record<Scheme, Palette> = { dark: DARK, light: LIGHT };
const ALPHA: Record<Scheme, Alphas> = { dark: DARK_ALPHA, light: LIGHT_ALPHA };

// ===============================================================
// DE THEMA'S — wat magazine anders doet
// ===============================================================

/**
 * Wat een thema aan maten en stijlen vastlegt. De kleuren staan in
 * `paletteFor()`; dit is de rest: kaderdikte, de letter van de
 * koppen, en de dingen die de feed en de omlijsting anders tekenen.
 */
export type ThemeSpec = {
  id: LincinTheme;
  /** Kaderdikte: 1.5 (kleur) of 1 (magazine, modern). */
  border: number;
  /** Koppen in Instrument Serif (regular, geen kapitaal) in plaats van Archivo. */
  serifHeads: boolean;
  /**
   * De letter van de koppen: `serif` de Instrument Serif van magazine, `archivo` de gewone Archivo
   * van modern (400–600, onderkast, strak gespatieerd). `serifHeads`
   * blijft ernaast bestaan: de rest van de app leest hem nog.
   */
  heads: "serif" | "archivo";
  /** Het blad kleurt mee met de vriend in beeld. Alleen kleur. */
  tint: boolean;
  /**
   * Het blad draagt een zachte kleurhaze van de vriend in beeld: drie
   * radiale verlopen in plaats van het verticale verloop van kleur.
   * Alleen modern.
   */
  haze: boolean;
  /** De vriendband in de feed gevuld met zijn kleur. Anders papier met kleurbalk. */
  bandFilled: boolean;
  /** Titelstrook van een kaart gevuld met de vriendkleur; anders papier met 6px balk. */
  stripFilled: boolean;
  /** De kop "Lincin · teller · ◉ · +" boven de feed. Magazine en modern dragen hun eigen. */
  feedHeader: boolean;
  /** Maat van de kaarttitel: 22 (Archivo), 24 (serif) of 20 (modern). */
  cardTitle: number;
  /** De ronding van een tegel of kaart: 0 (kleur, magazine) of 18 (modern). */
  radius: number;
  /**
   * De vorm van een scherm.
   *   `lijst`   kaders en lijsten op papier — kleur.
   *   `spread`  volvlaks kleurvlakken met een naad van 6 — magazine.
   *   `bento`   een raster van tegels van twee kolommen — modern.
   *   `catalogus` vakken op een grijs vlak met een naad van 2 — catalogus.
   */
  layout: "spread" | "bento" | "catalogus";
  /** De navigatie: de rugstrook (1d), de zwevende pil, of de tabbalk van catalogus. */
  nav: "rugstrook" | "pil" | "tabbalk";

  // ---- de vorm, vooral voor desktop (2.2 §9) ----
  /** De naad in een raster: 10 in kleur, 6 in magazine en modern. */
  gap: number;
  /** De ronding van een kaart op desktop: 0, 0, 14. Tegels op de telefoon houden 18. */
  cardRadius: number;
  /** Het vlak van een kaart: papier, of het halfdoorzichtige tegelvlak van modern. */
  cardFill: "paper" | "tile";
  /** De rand om een kaart: de dikte, of 0 als een kaart er geen heeft. */
  cardBorder: number;
  /** De kaderlijn: de inkt zelf (kleur, magazine) of de haarlijn (modern). */
  borderTone: "ink" | "rule";
  /** Tussen twee lijstrijen: een haarlijn van 1, of een naad van 6 zonder lijn. */
  listGap: number;
  /** De kleurrug naast een kaart op desktop: 34, of 26 in modern. */
  spine: number;
  /** Het blad is donker — voor de statusbalk en de navigatie. */
  dark: boolean;
};

const SPEC: Record<LincinTheme, Omit<ThemeSpec, "dark">> = {
  magazine: {
    id: "magazine",
    border: 1,
    serifHeads: true,
    heads: "serif",
    tint: false,
    haze: false,
    bandFilled: false,
    stripFilled: false,
    feedHeader: false,
    cardTitle: 24,
    radius: 0,
    layout: "spread",
    nav: "rugstrook",
    gap: 6,
    cardRadius: 0,
    cardFill: "paper",
    cardBorder: 1,
    borderTone: "ink",
    listGap: 1,
    spine: 34,
  },
  modern: {
    id: "modern",
    border: 1,
    serifHeads: false,
    heads: "archivo",
    tint: false,
    haze: true,
    bandFilled: false,
    stripFilled: false,
    feedHeader: false,
    cardTitle: 20,
    radius: RASTER.tileRadius,
    layout: "bento",
    nav: "pil",
    gap: 6,
    cardRadius: 14,
    cardFill: "tile",
    cardBorder: 0,
    borderTone: "rule",
    listGap: 6,
    spine: 26,
  },
  catalogus: {
    id: "catalogus",
    border: 1,
    serifHeads: false,
    heads: "archivo",
    tint: false,
    haze: false,
    bandFilled: false,
    stripFilled: false,
    feedHeader: false,
    cardTitle: 26,
    radius: 0,
    layout: "catalogus",
    nav: "tabbalk",
    gap: 2,
    cardRadius: 0,
    cardFill: "tile",
    cardBorder: 0,
    borderTone: "rule",
    listGap: 2,
    spine: 26,
  },
};

function mix(a: string, b: string, wA: number): string {
  const A = a.split(" ").map(Number);
  const B = b.split(" ").map(Number);
  return A.map((v, i) => Math.round(v * wA + B[i] * (1 - wA))).join(" ");
}

/**
 * Het palet van een thema, afgeleid van een basisstand.
 *
 * Magazine zet papier, inkt en accent. De oude namen
 * volgen de v2-tokens (papier → page, panel, cream…; inkt → shell,
 * deskInk…), en de tussenwaarden (inkSoft, inkMuted, shellSoft…) zijn de
 * inkt op het papier gelegd, net als in de basisstand.
 */
function derive(
  base: Palette,
  o: { paper: string; paper2: string; ink: string; acid: string; red: string; line: string; tile: string; tint: string },
): Palette {
  return {
    ...base,
    paper: o.paper,
    paper2: o.paper2,
    acid: o.acid,
    red: o.red,
    line: o.line,
    tile: o.tile,
    tint: o.tint,
    page: o.paper,
    panel: o.paper,
    paperWarm: o.paper2,
    paperLight: o.paper,
    shell: o.ink,
    shellSoft: mix(o.ink, o.paper, 0.9),
    desk: o.paper,
    deskInk: o.ink,
    deskSoft: mix(o.ink, o.paper, 0.83),
    deskMuted: mix(o.ink, o.paper, 0.58),
    deskPanel: o.paper2,
    ink: o.ink,
    inkSoft: mix(o.ink, o.paper, 0.83),
    inkMuted: mix(o.ink, o.paper, 0.58),
    cream: o.paper,
    creamSoft: o.paper2,
    creamMuted: mix(o.paper, o.ink, 0.72),
    post: o.paper,
    postText: o.ink,
    postFill: o.paper2,
    flame: o.red,
    flameDeep: o.red,
    announce: o.ink,
    announceDeep: mix(o.ink, o.paper, 0.9),
  };
}

/**
 * MAGAZINE — de OMSLAG (handoff 24 sep, magazine-overzicht.dc.html).
 *
 * Een tijdschriftcover op élke pagina: papier en inkt, en één rood dat
 * alles draagt wat groot is — het woordmerk LINCIN, de paginatitels, de
 * nummers, de primaire actie. Het oranje (#F06A2B) en oker (#D9A05B) van
 * 2.2 zijn weg; `acid` en `red` zijn in magazine allebei dat rood.
 *
 *   licht  papier #F7F4EE / #F1EDE3, inkt #16160F, rood #E5271C
 *   donker papier #14120E / #1B1813, inkt #EFE7D6, rood #F0533E
 *
 * `inkSoft` is de `--i2` van het prototype (inkt op 80%). De rest van de
 * vorm — lijnen van 2 tussen secties, de rug van 5 — staat in `OMSLAG`.
 */
const MAGAZINE_LIGHT: Palette = {
  ...derive(LIGHT, {
    paper: "247 244 238", // #F7F4EE
    paper2: "241 237 227", // #F1EDE3
    ink: "22 22 15", // #16160F
    acid: "229 39 28", // #E5271C — het rood van de omslag
    red: "229 39 28",
    line: "22 22 15",
    tile: "255 255 255",
    tint: "236 231 220", // #ECE7DC — Bijdrage/Gesprek Voorbeeld
  }),
  inkSoft: mix("22 22 15", "247 244 238", 0.8),
};
const MAGAZINE_DARK: Palette = {
  ...derive(DARK, {
    paper: "20 18 14", // #14120E
    paper2: "27 24 19", // #1B1813
    ink: "239 231 214", // #EFE7D6
    acid: "240 83 62", // #F0533E
    red: "240 83 62",
    line: "239 231 214",
    tile: "27 24 19",
    // Het prototype kent geen donkere tint: één stap boven paper2, zoals
    // #ECE7DC één stap onder paper2 ligt op licht.
    tint: "36 32 25", // #242019
  }),
  inkSoft: mix("239 231 214", "20 18 14", 0.82),
};

/**
 * De vorm van de omslag, naast het palet. Alleen magazine leest dit.
 *
 *   rule       de lijn tussen twee secties: 2 px inkt
 *   hairline   de lijn bínnen een blok: 1 px, inkt op 16%
 *   seam       de naad tussen twee blokken
 *   spine      de rug van een vriend, links langs zijn blok
 *   red…       het rood ingedrukt (hover) en op een foto
 */
export const OMSLAG = {
  rule: 2,
  hairline: 1,
  seam: RASTER.seam,
  spine: 5,
  /** De rug van een draad of citaat: in de kleur van de oorspronkelijke schrijver. */
  threadSpine: 3,
  /** De rug van een eventdatum op de telefoon. */
  eventSpine: 4,
  /** Hoe sterk een vriendblok met iets nieuws getint is (color-mix 12%). */
  tintNew: 0.12,
  redPressed: { light: "#C41E14", dark: "#FF5A43" } as Record<Scheme, string>,
  /** Rood op een foto: de namen onder "Ook nieuw", de naam in de covertekst. */
  redOnImage: "#FF5A43",
  /** Wit op een foto. */
  onImage: "#FFFFFF",
  /** De sluier over een foto: bijna-zwart, warm. */
  scrim: "16 16 12",
} as const;

/**
 * MODERN — de vormen van het bento-rooster, naast `RASTER`.
 *
 * De tinten van een vriendrij worden gemengd over de tegel (wit op 82%),
 * niet over het papier: zo staat het in desktop-modern-home.
 */
export const MODERN = {
  tileRadius: RASTER.tileRadius,
  innerRadius: 14,
  pill: 999,
  /** Een vriendrij met iets nieuws / al gezien (color-mix over de tegel). */
  tintNew: 0.22,
  tintSeen: 0.1,
  /** De drie radiale vlekken van de haze, in procent. */
  haze: [40, 36, 26] as const,
  /** Het glas van de zwevende navigatie: papier op 72%. */
  glass: 0.72,
} as const;

/**
 * De breedtes en de omslag (HANDOFF "Breed scherm").
 *
 *   desktopMin  vanaf hier de desktopvorm met de balk bovenaan
 *   wideMin     vanaf hier kop en omslag over de volle breedte
 *   column      de kolom waarin alles onder de omslag blijft staan
 */
export const LAYOUT = {
  desktopMin: 1024,
  wideMin: 1680,
  column: 1440,
  headerH: 56,
  /** Omslag: 960 hoog; breed = vensterhoogte − kop, minstens 960. */
  cover: { h: 960, wideOffset: 56 },
  /** Het woordmerk op de omslag. */
  mast: { mobile: 112, desktop: 340, wide: 440 },
  /** De covertitel in serif italic. */
  coverTitle: { desktop: 84, wide: 112 },
} as const;

/**
 * MODERN — het bento-rooster (2.2 §1).
 *
 * Bijna neutraal papier, tegels van halfdoorzichtig wit (licht) of bijna
 * zwart (donker) op een zachte kleurhaze van de vriend in beeld. `acid` is
 * hier geen zuurgeel maar de inkt zelf: modern kent geen derde kleur
 * naast papier, inkt en de vriendkleuren.
 */
const MODERN_LIGHT: Palette = derive(LIGHT, {
  paper: "244 241 235", // #F4F1EB
  paper2: "234 231 223", // #EAE7DF
  ink: "23 23 15", // #17170F
  acid: "23 23 15", // #17170F — = inkt
  red: "192 80 58", // #C0503A
  line: "23 23 15",
  tile: "255 255 255", // op .82 → rgba(255,255,255,.82)
  tint: "234 231 223", // = paper2: modern kent geen aparte tint
});
const MODERN_DARK: Palette = derive(DARK, {
  paper: "12 12 13", // #0C0C0D
  paper2: "21 21 23", // #151517
  ink: "239 236 230", // #EFECE6
  acid: "233 230 224", // #E9E6E0
  red: "228 103 78", // #E4674E
  line: "239 236 230",
  tile: "24 24 26", // op .9 → rgba(24,24,26,.9)
  tint: "21 21 23", // = paper2
});

/**
 * CATALOGUS — ontwerp 3e (design_handoff_lincin_3e/tokens.json).
 *
 * Elk stuk ligt als voorwerp op een grijs vlak, met een naad van 2 tussen
 * de vakken. De naad is in licht wit en in donker dónkerder dan het vlak;
 * een kaart (bericht, paneel, invoer) is in donker juist lichter. De
 * onderdelen in `components/lincin/catalogus/` lezen deze waarden als hex
 * (`CATALOGUS`); het palet hieronder zet dezelfde kleuren op de gedeelde
 * tokens, zodat een scherm dat (nog) geen catalogusvorm heeft erbij past.
 */
export const CATALOGUS = {
  light: {
    vlak: "#EDECE8",
    naad: "#FFFFFF",
    kaart: "#FFFFFF",
    inkt: "#141210",
    tekstOpInkt: "#FFFFFF",
    label: "#77756F",
    tekstTweede: "#5E5C57",
    plaatshouder: "#D9D7D1",
    balkInactief: "#C9C7C1",
    accent: "#E0705A",
    gevaar: "#B3432E",
    dimlaag: "rgba(20,18,16,.45)",
    schaduw: "rgba(20,18,16,.35)",
    kaartLand: "#DDDBD4",
    /** Kop en tabbalk zweven: hun naden laten de inhoud erachter wazig zien. */
    glas: "rgba(255,255,255,.5)",
    /** Een blad over het scherm (de reacties). */
    bladGlas: "rgba(255,255,255,.58)",
    bladDim: "rgba(20,18,16,.3)",
    /** Een lijn binnen het blad, en de draad onder antwoorden. */
    haarlijn: "rgba(20,18,16,.1)",
    draad: "rgba(20,18,16,.22)",
    /** Een vakje in een emojirij. */
    emojiVak: "rgba(255,255,255,.4)",
    /** Knoppen en labels op een foto of video. */
    beeldGlas: "rgba(237,236,232,.66)",
  },
  dark: {
    vlak: "#1B1A18",
    naad: "#0C0B0A",
    kaart: "#2B2926",
    inkt: "#EDE8DD",
    tekstOpInkt: "#1B1A18",
    label: "#8E8A82",
    tekstTweede: "#A8A39A",
    plaatshouder: "#34312D",
    balkInactief: "#4A4742",
    accent: "#E0705A",
    gevaar: "#E0705A",
    dimlaag: "rgba(0,0,0,.62)",
    schaduw: "rgba(0,0,0,.6)",
    kaartLand: "#2E2C29",
    glas: "rgba(12,11,10,.5)",
    bladGlas: "rgba(43,41,38,.58)",
    bladDim: "rgba(0,0,0,.4)",
    haarlijn: "rgba(255,255,255,.12)",
    draad: "rgba(255,255,255,.25)",
    emojiVak: "rgba(255,255,255,.08)",
    beeldGlas: "rgba(27,26,24,.66)",
  },
  /** De kleuren van een linc, in vaste volgorde. Tekst erop is altijd #141210. */
  linc: ["#C1724E", "#8A9273", "#6E8A97", "#C9B77F", "#A9503F", "#DDEE3C", "#34C47A"],
  lincInkt: "#141210",
} as const;

export type CatalogusKleuren = { -readonly [K in keyof (typeof CATALOGUS)["light"]]: string };

const CATALOGUS_LIGHT: Palette = {
  ...derive(LIGHT, {
    paper: "237 236 232", // #EDECE8 vlak
    paper2: "217 215 209", // #D9D7D1 plaatshouder
    ink: "20 18 16", // #141210
    acid: "20 18 16",
    red: "224 112 90", // #E0705A accent
    line: "20 18 16",
    tile: "255 255 255", // kaart
    tint: "255 255 255",
  }),
  inkSoft: "94 92 87", // #5E5C57
  inkMuted: "119 117 111", // #77756F label
  deskSoft: "94 92 87",
  deskMuted: "119 117 111",
};
const CATALOGUS_DARK: Palette = {
  ...derive(DARK, {
    paper: "27 26 24", // #1B1A18
    paper2: "52 49 45", // #34312D
    ink: "237 232 221", // #EDE8DD
    acid: "237 232 221",
    red: "224 112 90",
    line: "237 232 221",
    tile: "43 41 38", // #2B2926
    tint: "43 41 38",
  }),
  inkSoft: "168 163 154", // #A8A39A
  inkMuted: "142 138 130", // #8E8A82
  deskSoft: "168 163 154",
  deskMuted: "142 138 130",
};

/**
 * De doorzichtigheden per thema en stand. `postDim`/`inkDim` is de `--dim`
 * uit het prototype, `postRule`/`linePaper` de `--rule`.
 */
// De haarlijn volgt de Voorbeeld-bestanden (.18); mobile-app had .16.
const MAGAZINE_LIGHT_ALPHA: Alphas = { ...LIGHT_ALPHA, postDim: 0.62, inkDim: 0.62, postRule: 0.18, linePaper: 0.18 };
const MAGAZINE_DARK_ALPHA: Alphas = { ...DARK_ALPHA, postDim: 0.54, inkDim: 0.54, postRule: 0.14, linePaper: 0.14 };
const MODERN_LIGHT_ALPHA: Alphas = { ...LIGHT_ALPHA, postDim: 0.56, inkDim: 0.56, postRule: 0.12, linePaper: 0.12 };
const MODERN_DARK_ALPHA: Alphas = { ...DARK_ALPHA, postDim: 0.58, inkDim: 0.58, postRule: 0.14, linePaper: 0.14 };
const CATALOGUS_LIGHT_ALPHA: Alphas = { ...LIGHT_ALPHA, postDim: 0.6, inkDim: 0.6, tileFill: 1 };
const CATALOGUS_DARK_ALPHA: Alphas = { ...DARK_ALPHA, postDim: 0.6, inkDim: 0.6, tileFill: 1 };

const THEME_PALETTE: Record<LincinTheme, Record<Scheme, Palette>> = {
  magazine: { light: MAGAZINE_LIGHT, dark: MAGAZINE_DARK },
  modern: { light: MODERN_LIGHT, dark: MODERN_DARK },
  catalogus: { light: CATALOGUS_LIGHT, dark: CATALOGUS_DARK },
};

const THEME_ALPHA: Record<LincinTheme, Record<Scheme, Alphas>> = {
  magazine: { light: MAGAZINE_LIGHT_ALPHA, dark: MAGAZINE_DARK_ALPHA },
  modern: { light: MODERN_LIGHT_ALPHA, dark: MODERN_DARK_ALPHA },
  catalogus: { light: CATALOGUS_LIGHT_ALPHA, dark: CATALOGUS_DARK_ALPHA },
};

/** De kleuren die gelden voor een stand én een thema. */
function paletteFor(s: Scheme, t: LincinTheme): Palette {
  return THEME_PALETTE[t][s];
}

function alphaFor(s: Scheme, t: LincinTheme): Alphas {
  return THEME_ALPHA[t][s];
}

/**
 * De per-thema-overschrijvingen als CSS; `app/+html.tsx` zet dit in de
 * <head>. Sinds 2.2 kennen magazine en modern allebei een lichte én een
 * donkere stand, dus er zijn zes blokken.
 *
 * De selectors staan hier al met `html` ervoor: `html:root.dark[…]` wint
 * op specificiteit van `html:root[…]`, en die twee winnen allebei van
 * `.dark:root` in global.css. Zo bepaalt de volgorde in het document niets
 * en kan er geen regel per ongeluk overheen vallen.
 */
export function themeVarCss(): string {
  const block = (selector: string, p: Palette, a: Alphas) => {
    const lines: string[] = [];
    for (const token of TOKENS) lines.push(`  ${varName(token)}: ${p[token]};`);
    for (const al of ALPHA_TOKENS) lines.push(`  ${alphaVarName(al)}: ${a[al]};`);
    return `${selector} {\n${lines.join("\n")}\n}`;
  };
  const out: string[] = [];
  // De basis in global.css is het oude palet; elk thema zet er zijn eigen
  // waarden overheen, en `data-lincin-theme` staat altijd op een thema.
  for (const t of THEMES) {
    for (const s of ["light", "dark"] as Scheme[]) {
      const sel = s === "dark" ? `html:root.dark[data-lincin-theme="${t}"]` : `html:root[data-lincin-theme="${t}"]`;
      out.push(block(sel, THEME_PALETTE[t][s], THEME_ALPHA[t][s]));
    }
  }
  out.push(block("html:root", LIGHT, LIGHT_ALPHA));
  out.push(block("html:root.dark", DARK, DARK_ALPHA));
  return out.join("\n");
}

// ===============================================================
// VRIENDKLEUREN
// ===============================================================

export type Hue = "orange" | "blue" | "ochre" | "green" | "red" | "acid";

export const HUES: Hue[] = ["orange", "blue", "ochre", "green", "red", "acid"];

/** Het vlak en de inkt erop. */
type FriendColor = { fill: string; ink: string };

/**
 * Het gedempte palet van de handoff van 23 sep (HANDOFF.md §Kleur van de
 * vriend, mobile-app.dc.html `C`): in alle drie de thema's hetzelfde. Het
 * felle palet van eerder (#F06A2B, #2F5BFF…) heet in het prototype "hard"
 * en is niet meer de standaard.
 */
const FRIEND: Record<Scheme, Record<Hue, FriendColor>> = {
  light: {
    orange: { fill: "#B4623F", ink: "#F4F1E8" },
    blue: { fill: "#3F5E86", ink: "#F4F1E8" },
    ochre: { fill: "#C6B26A", ink: "#1A1208" },
    green: { fill: "#7C8A63", ink: "#1A1208" },
    red: { fill: "#9C3B2E", ink: "#F4F1E8" },
    acid: { fill: "#D8C67A", ink: "#1A1208" },
  },
  dark: {
    orange: { fill: "#C1724E", ink: "#17120F" },
    blue: { fill: "#6E8A97", ink: "#17120F" },
    ochre: { fill: "#C9B77F", ink: "#17120F" },
    green: { fill: "#8A9273", ink: "#17120F" },
    red: { fill: "#A9503F", ink: "#17120F" },
    acid: { fill: "#C9B77F", ink: "#17120F" },
  },
};

/**
 * Welke kleur iemand bezit.
 *
 * De kleur die hij zelf koos bij het aanmaken van zijn account (0082, zie
 * `rememberHues` hieronder). Koos hij er geen, dan komt de kleur uit het id
 * zelf, zodat hij op élk toestel en in élke sessie dezelfde is. Groepen
 * zijn altijd groen (README §01).
 *
 * Een scherm dat hiermee tekent roept `useHueChoices()` aan, zodat het
 * hertekent zodra er een kleur binnenkomt.
 */
export function hueFor(id: string | null | undefined): Hue {
  if (!id) return "orange";
  return ownHues[id] ?? defaultHueFor(id);
}

/** De kleur die iemand krijgt als je zelf niets koos. */
export function defaultHueFor(id: string): Hue {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  // Zuur is de kleur van de oproep; als vriendkleur is hij de zesde en
  // komt hij het minst vaak voor.
  return HUES[h % 5];
}

/**
 * De inkt die op een vriendkleur hoort, gegeven alleen het vlak (hex).
 * Voor wie een kleur doorkreeg zonder zijn tint — het actieve tabblad
 * (HANDOFF 2.1 §Footer tabs). Onbekend vlak → de inkt van de stand.
 */
export function inkOn(fill: string, s: Scheme = getScheme()): string {
  const f = fill.toLowerCase();
  for (const scheme_ of [s, s === "dark" ? "light" : "dark"] as Scheme[]) {
    for (const hue of HUES) {
      if (FRIEND[scheme_][hue].fill.toLowerCase() === f) return FRIEND[s][hue].ink;
    }
  }
  return inkHex(s);
}

/**
 * De vriendkleuren volgen de stand (licht of donker), ook in magazine.
 */
export function friendColor(hue: Hue, s: Scheme = getScheme()): FriendColor {
  return FRIEND[s][hue];
}

// ---------------------------------------------------------------
// De tint van het blad: color-mix(in oklch, vriend 42%, papier)
// ---------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function fromLinear(v: number): number {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

/** sRGB → OKLCH. */
function toOklch(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.sqrt(A * A + B * B);
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return [L, C, H];
}

/** OKLCH → sRGB hex. */
function fromOklch(L: number, C: number, H: number): string {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const [R, G, B] = [r, g, bl].map(fromLinear);
  return "#" + [R, G, B].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function tripletToHex(triplet: string): string {
  return "#" + triplet.split(" ").map((v) => Number(v).toString(16).padStart(2, "0")).join("");
}

/**
 * Het blad in de kleur van de vriend in beeld.
 *
 * Licht: 42% vriendkleur op papier; donker: 18%. Gemengd in OKLCH, zoals
 * de CSS `color-mix(in oklch, …)` uit het ontwerp, zodat de tint dezelfde
 * is als in het prototype.
 *
 * De tint houdt de kleurtoon van de vriend. Het papier is bijna grijs, en
 * de browser behandelt zijn toon in `color-mix` als machteloos: hij mengt
 * alleen lichtheid en verzadiging. Nagemeten in Chrome — groen #4C9A63 op
 * #F2EFE8 geeft oklch(0.814 0.053 151.4), precies de toon van het groen.
 * Mengden we de toon van het papier mee, dan trok elke tint naar geel.
 */
export function pageTint(fill: string, s: Scheme = getScheme(), weight?: { light: number; dark: number }): string {
  // Desktop mengt zachter (Lincin Desktop.dc.html: 26% licht, 14% donker).
  const w = weight ? (s === "dark" ? weight.dark : weight.light) : s === "dark" ? 0.18 : 0.42;
  const [Lf, Cf, Hf] = toOklch(fill);
  const [Lp, Cp] = toOklch(paperHex(s));
  const L = Lf * w + Lp * (1 - w);
  const C = Cf * w + Cp * (1 - w);
  const H = Hf;
  return fromOklch(L, C, H);
}

/** Het papier als hex, voor wie een echte waarde nodig heeft. */
export function paperHex(s: Scheme = getScheme()): string {
  return tripletToHex(paletteFor(s, theme).paper);
}

function inkHex(s: Scheme = getScheme()): string {
  return tripletToHex(paletteFor(s, theme).ink);
}

// ===============================================================
// VARIABELEN
// ===============================================================

/** `paperWarm` → `--c-paper-warm`. */
function varName(token: Token): string {
  return `--c-${token.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`).replace(/([a-z])(\d)/g, "$1-$2")}`;
}

function alphaVarName(token: AlphaToken): string {
  return `--a-${token.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
}

/**
 * De naam van de kant-en-klare kleurvariabele voor een prop.
 *
 * react-native-web haalt élke kleur-prop door `normalizeColor`, en dat
 * laat maar één soort CSS-uitdrukking ongemoeid: een waarde die letterlijk
 * met `var(` begínt. `--p-ink` is gedefinieerd áls `rgb(var(--c-ink) / 1)`
 * en een prop leest `var(--p-ink)`. De definities staan in `app/+html.tsx`.
 */
function propVarName(token: Token, alpha?: AlphaToken): string {
  const base = token.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`).replace(/([a-z])(\d)/g, "$1-$2");
  if (!alpha) return `--p-${base}`;
  return `--p-${base}--${alpha.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
}

// ===============================================================
// DE STAND EN HET THEMA — waar ze vandaan komen en wie het hoort
// ===============================================================

const STORAGE_KEY = "lincin.theme";
/** Dezelfde sleutel als het prototype, zodat een export ervan overeenkomt. */
const THEME_KEY = "lincin-thema";

const isWeb = Platform.OS === "web";

function systemScheme(): Scheme {
  return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

function readLocal(key: string): string | null {
  if (isWeb && typeof localStorage !== "undefined") {
    try {
      return localStorage.getItem(key);
    } catch {
      // Private mode of een browser die opslag blokkeert.
    }
  }
  return null;
}

function writeLocal(key: string, value: string) {
  AsyncStorage.setItem(key, value).catch(() => {});
  if (isWeb && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Opslag mag falen; de keuze werkt dan alleen niet meer na een herlaad.
    }
  }
}

/**
 * De voorkeur bij het allereerste beeld.
 *
 * Op web staat hij in `localStorage` en lezen we hem synchroon, want het
 * script in `app/+html.tsx` heeft dezelfde waarde al gelezen en de klasse
 * al gezet vóórdat de browser iets tekende.
 */
function initialPreference(): ThemePreference {
  const raw = readLocal(STORAGE_KEY);
  if (raw === "light" || raw === "dark" || raw === "system") return raw;
  return "system";
}

/**
 * Het thema dat lokaal bewaard staat, of `null` als er nooit een keuze is
 * gemaakt. Er schrijft maar één ding naar deze sleutel — `setTheme()` — dus
 * een waarde hier ís een keuze van de gebruiker, geen standaardwaarde.
 */
function storedTheme(): LincinTheme | null {
  const raw = readLocal(THEME_KEY);
  return isLincinTheme(raw) ? raw : null;
}

let preference: ThemePreference = initialPreference();
let scheme: Scheme = preference === "system" ? systemScheme() : preference;
/**
 * Wie nooit een thema koos, krijgt catalogus (Tom, 30 dec 2026: de app
 * richt zich nu eerst op deze vorm; wisselen kan nog in Instellingen).
 * Tot dan was het modern (0071).
 */
export const DEFAULT_THEME: LincinTheme = "catalogus";
let theme: LincinTheme = storedTheme() ?? DEFAULT_THEME;
/**
 * Heeft de gebruiker op dít toestel zelf een thema gekozen? (2.2 §6)
 *
 * Zo ja, dan wint die keuze van de waarde uit het profiel. In 2.1 deed hij
 * dat niet: `ThemeProvider` haalde `profiles.theme` op en zette die zonder
 * meer, dus wie net gewisseld was zag zijn keuze een tel later terugspringen.
 */
let themeChosen = storedTheme() !== null;

const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}


/**
 * Zet de klasse en het thema op `<html>`. De variabelen onder `.dark:root`
 * en `[data-lincin-theme]` in `global.css` nemen het over en élke klasse
 * en élke prop die eruit leest schuift mee.
 */
function applyWeb() {
  if (!isWeb || typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", scheme === "dark");
  root.dataset.theme = scheme;
  root.dataset.lincinTheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", paperHex(scheme));
}

function resolve() {
  const next: Scheme = preference === "system" ? systemScheme() : preference;
  if (next === scheme) return;
  scheme = next;
  applyWeb();
  emit();
}

Appearance.addChangeListener(() => {
  if (preference === "system") resolve();
});

/** Wat er nú op het scherm staat. */
function getScheme(): Scheme {
  return scheme;
}

export function getPreference(): ThemePreference {
  return preference;
}

/**
 * Heeft de gebruiker in déze sessie zelf licht/donker gekozen? Dan wint die
 * keuze van wat er later uit `user_prefs` binnenkomt — dezelfde regel als
 * bij het thema (2.2 §6). Het lokaal bewaarde `lincin.theme` telt niet als
 * keuze van deze sessie: dat is alleen de kopie voor het eerste beeld.
 */
let preferenceChosen = false;
/** Kwam de stand al uit `user_prefs`? Dan is de lokale kopie (native, trager) te oud. */
let preferenceFromServer = false;
const choiceListeners = new Set<(next: ThemePreference) => void>();

/** Zet de stand en bewaar hem lokaal, zonder te zeggen wie hem koos. */
function applyPreference(next: ThemePreference) {
  if (next === preference) return;
  preference = next;
  writeLocal(STORAGE_KEY, next);
  const before = scheme;
  scheme = next === "system" ? systemScheme() : next;
  if (scheme !== before) applyWeb();
  emit();
}

/**
 * De gebruiker koos licht, donker of toestel. Lokaal meteen (voor het eerste
 * beeld bij de volgende start), en `lib/lincin/prefs.ts` luistert mee om hem
 * per gebruiker in `user_prefs` te bewaren.
 */
export function setPreference(next: ThemePreference) {
  preferenceChosen = true;
  if (next === preference) return;
  applyPreference(next);
  for (const fn of choiceListeners) fn(next);
}

/**
 * De stand zoals hij in `user_prefs` staat (een ander toestel koos hem).
 * Geweigerd zodra je in deze sessie zelf koos. Geeft terug of hij geldt.
 */
export function setPreferenceFromServer(next: ThemePreference): boolean {
  if (preferenceChosen) return false;
  preferenceFromServer = true;
  applyPreference(next);
  return true;
}

/** Luister naar keuzes van de gebruiker zelf — niet naar wat de server zet. */
export function subscribePreferenceChoice(fn: (next: ThemePreference) => void): () => void {
  choiceListeners.add(fn);
  return () => {
    choiceListeners.delete(fn);
  };
}

/** Het thema dat nu geldt. */
export function getTheme(): LincinTheme {
  return theme;
}

/**
 * Wissel van thema, omdat de gebruiker het vroeg. Lokaal bewaard;
 * `components/lincin/ThemeProvider.tsx` schrijft hem daarnaast naar het
 * profiel, zodat een tweede toestel hem ook kent. Geen herlaad: de schermen
 * hertekenen zich (zie `app/_layout.tsx`).
 *
 * Vanaf nu wint deze keuze van wat er in het profiel staat — ook als het
 * antwoord van de database later binnenkomt dan de tik.
 */
export function setTheme(next: LincinTheme) {
  themeChosen = true;
  writeLocal(THEME_KEY, next);
  if (next === theme) return;
  theme = next;
  applyWeb();
  emit();
}

/**
 * Het thema zoals het profiel het kent. Alleen van toepassing zolang de
 * gebruiker op dit toestel níets koos: een eigen keuze wint altijd (2.2 §6).
 * Geeft terug of hij is toegepast.
 */
/** Het thema dat op dit toestel zelf gekozen is, of `null`. */
export function localThemeChoice(): LincinTheme | null {
  return themeChosen ? theme : null;
}

export function setThemeFromProfile(next: LincinTheme): boolean {
  if (themeChosen) return false;
  if (next === theme) return true;
  theme = next;
  applyWeb();
  emit();
  return true;
}

/** De maten en stijlen van het thema dat nu geldt. */
export function themeSpec(t: LincinTheme = theme): ThemeSpec {
  const s = SPEC[t];
  return { ...s, dark: scheme === "dark" };
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Meeluisteren op de wissel van stand óf thema, buiten React om. */
export const subscribeScheme = subscribe;
export const subscribeTheme = subscribe;

/** De stand zoals hij nu is — `light` of `dark`. */
export function useScheme(): Scheme {
  return useSyncExternalStore(subscribe, getScheme, getScheme);
}

/** Wat de gebruiker koos — `system`, `light` of `dark`. */
export function usePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getPreference, getPreference);
}

/** Het thema — `magazine`, `modern` of `catalogus`. */
export function useTheme(): LincinTheme {
  return useSyncExternalStore(subscribe, getTheme, getTheme);
}

/** De maten en stijlen van het thema, meebewegend. */
export function useThemeSpec(): ThemeSpec {
  const t = useTheme();
  const s = useScheme();
  return { ...SPEC[t], dark: s === "dark" };
}

/**
 * Native heeft geen localStorage, dus daar komen de bewaarde voorkeuren
 * één tel later binnen. Roep dit één keer aan bij het opstarten.
 */
export function loadStoredPreference() {
  if (isWeb) {
    applyWeb();
    return;
  }
  AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      // De lokale kopie is geen keuze van deze sessie: de server mag hem nog
      // overschrijven, dus niet via `setPreference()`.
      if ((raw === "light" || raw === "dark" || raw === "system") && !preferenceChosen && !preferenceFromServer) applyPreference(raw);
    })
    .catch(() => {});
  // Native heeft geen localStorage, dus de eigen keuze komt hier pas binnen.
  // Hij wint alsnog van het profiel, ook als dat al geantwoord had.
  AsyncStorage.getItem(THEME_KEY)
    .then((raw) => {
      if (isLincinTheme(raw)) setTheme(raw);
    })
    .catch(() => {});
  AsyncStorage.getItem(HUE_KEY)
    .then((raw) => {
      // Wat intussen al uit een profiel binnenkwam wint van de kopie.
      const stored = parseChoices(raw);
      if (Object.keys(stored).length === 0) return;
      ownHues = { ...stored, ...ownHues };
      emitHues();
    })
    .catch(() => {});
}

// ===============================================================
// JOUW KLEUR PER PERSOON
// ===============================================================

/**
 * De eigen kleur van iedereen die je app al zag: id → kleur (0082,
 * `profiles.hue`, gekozen bij het aanmaken van een account).
 *
 * Elk profiel dat geladen wordt geeft zijn kleur hier af
 * (`rememberHues`, lib/api/profiles.ts en friends.ts). Wie er geen koos,
 * staat hier niet en krijgt de kleur uit zijn id — dezelfde als altijd. Een
 * lokale kopie zorgt dat het eerste beeld al klopt.
 *
 * Tot okt 2026 hield deze plek de kleuren die je zelf aan anderen gaf
 * (`friend_colors`, 0062). Dat kon alleen in het thema kleur, en dat is
 * vervallen; de tabel blijft staan maar wordt niet meer gelezen.
 */
const HUE_KEY = "lincin-eigen-kleuren";

function parseChoices(raw: string | null): Record<string, Hue> {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, Hue> = {};
    for (const [id, h] of Object.entries(o)) if (HUES.includes(h as Hue)) out[id] = h as Hue;
    return out;
  } catch {
    return {};
  }
}

let ownHues: Record<string, Hue> = parseChoices(readLocal(HUE_KEY));
const hueListeners = new Set<() => void>();

function emitHues() {
  for (const fn of hueListeners) fn();
}

function subscribeHues(fn: () => void) {
  hueListeners.add(fn);
  return () => {
    hueListeners.delete(fn);
  };
}

const getOwnHues = () => ownHues;

/**
 * Kleuren uit geladen profielen. Alleen bij een echte verandering wordt er
 * bewaard en hertekend — dit loopt bij elke profielquery.
 */
export function rememberHues(list: ReadonlyArray<{ id: string; hue?: string | null }>) {
  let next: Record<string, Hue> | null = null;
  for (const p of list) {
    const h = p.hue && HUES.includes(p.hue as Hue) ? (p.hue as Hue) : null;
    if ((ownHues[p.id] ?? null) === h) continue;
    next ??= { ...ownHues };
    if (h) next[p.id] = h;
    else delete next[p.id];
  }
  if (!next) return;
  ownHues = next;
  writeLocal(HUE_KEY, JSON.stringify(next));
  emitHues();
}

/** Bij afmelden: de kleuren van wie je zag horen bij jouw sessie. */
export function clearHues() {
  ownHues = {};
  writeLocal(HUE_KEY, "{}");
  emitHues();
}

/**
 * De eigen kleuren, meebewegend. Een scherm dat met `hueFor` tekent roept
 * dit aan, zodat het hertekent zodra er een kleur binnenkomt.
 */
export function useHueChoices(): Record<string, Hue> {
  return useSyncExternalStore(subscribeHues, getOwnHues, getOwnHues);
}

// ===============================================================
// KLEUR ALS PROP
// ===============================================================

/**
 * Eén kleur, klaar om in een style-object te zetten.
 *
 * Web krijgt de variabele zelf, zodat een prop meewisselt met de klasse en
 * het thema op `<html>` zónder dat React iets hertekent. Native kent geen
 * variabelen en krijgt de waarde van de stand en het thema die nú gelden —
 * daar is de wissel een hertekening (zie `app/_layout.tsx`).
 */
export function color(token: Token, alpha?: AlphaToken): string {
  if (isWeb) return `var(${propVarName(token, alpha)})`;
  const [r, g, b] = paletteFor(scheme, theme)[token].split(" ");
  const a = alpha === undefined ? 1 : alphaFor(scheme, theme)[alpha];
  return a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * De kaderlijn: inkt. Voor élk `borderColor` in de v2-onderdelen.
 */
export function line(): string {
  return color("line");
}

/**
 * De `--p-*`-definities als één stuk CSS; `app/+html.tsx` zet dit in de
 * <head>. Ze verwijzen naar `--c-*`, en díe wisselen — één lijst dus.
 */
export function propVarCss(): string {
  const lines: string[] = [];
  for (const token of TOKENS) {
    lines.push(`  ${propVarName(token)}: rgb(var(${varName(token)}) / 1);`);
    for (const a of ALPHA_TOKENS) {
      lines.push(
        `  ${propVarName(token, a)}: rgb(var(${varName(token)}) / var(${alphaVarName(a)}));`,
      );
    }
  }
  return `:root {\n${lines.join("\n")}\n}`;
}

// ===============================================================
// DE VORM ALS KANT-EN-KLARE STIJL
// ===============================================================

/**
 * Een kaart, in de vorm van het thema dat nu geldt (2.2 §9).
 *
 *   kleur     papier met een kader van 1.5 inkt, geen ronding
 *   magazine  papier met een haarlijn van 1 inkt, geen ronding
 *   modern    het halfdoorzichtige tegelvlak, ronding 14, géén rand
 *
 * Eén plek, zodat geen enkel scherm zelf een randdikte of een radius
 * hoeft te kiezen — dat was precies de fout die 2.2 eruit haalt.
 */
export function cardStyle(t: LincinTheme = theme): {
  backgroundColor: string;
  borderWidth: number;
  borderColor: string;
  borderRadius: number;
} {
  const s = SPEC[t];
  return {
    backgroundColor: s.cardFill === "tile" ? color("tile", "tileFill") : color("paper"),
    borderWidth: s.cardBorder,
    borderColor: s.borderTone === "rule" ? color("ink", "postRule") : color("line"),
    borderRadius: s.cardRadius,
  };
}

/**
 * Wat er tussen twee lijstrijen staat: in kleur en magazine een haarlijn,
 * in modern een naad van 6 zonder lijn. Geef `last` mee voor de onderste
 * rij, die geen scheiding onder zich hoort te hebben.
 */
export function listSeam(last = false, t: LincinTheme = theme): {
  marginBottom: number;
  borderBottomWidth: number;
  borderBottomColor: string;
} {
  const s = SPEC[t];
  const naad = s.listGap > 1;
  return {
    marginBottom: naad && !last ? s.listGap : 0,
    borderBottomWidth: naad || last ? 0 : s.listGap,
    borderBottomColor: color("ink", "postRule"),
  };
}

// ===============================================================
// TWEE VASTE KLEUREN — voor wat níet meekleurt
// ===============================================================

/**
 * Tekst op een vlak dat zijn eigen kleur heeft en dus niet meebeweegt met
 * het thema: een foto, de zure oproepkaart, een rode teller.
 *
 * Dit zijn met opzet géén tokens. Een token verandert mee met papier en
 * inkt; deze twee mógen dat niet, want de ondergrond verandert niet mee.
 * Ze staan hier zodat er één waarde is in plaats van vijf losse hexen door
 * de code — die liepen na elke paletwijziging uit de pas met het palet
 * waar ze ooit uit gekopieerd waren (2.2 §7).
 *
 *   ON_DARK   papierkleur, voor tekst op een foto of op inkt
 *   ON_LIGHT  inktkleur, voor tekst op zuur of op een licht vlak
 */
export const ON_DARK = "#F6F3ED";
export const ON_LIGHT = "#231F1A";
