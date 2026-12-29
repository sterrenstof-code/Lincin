import type { ReactNode } from "react";

/** De vier weergaven van de feed (briefing §2). `wand` is de standaard. */
export type Weergave = "wand" | "blad" | "lichtbak" | "gloedraster";
export const WEERGAVEN: Weergave[] = ["wand", "blad", "lichtbak", "gloedraster"];

export type Stand = "licht" | "donker";

export type Tab = "feed" | "chats" | "events" | "you";

/** Eén stuk van de editie, zoals de weergaven het tonen. */
export type DStuk = {
  id: string;
  /** "01" */
  nr: string;
  titel: string;
  wie: string;
  /** De gebruikersnaam van wie: de naam gaat naar het profiel. */
  wieGebruiker?: string | null;
  /** "foto", "tekst", … */
  soort: string;
  datum: string;
  /** De foto; zonder foto tekent `voorwerp` het stuk. */
  beeld: string | null;
  /** Het kleurveld: een verkleinde, vervaagde versie van de foto (briefing §6). */
  veld: string | null;
  /** Het eigen formaat op de wand; het raster neemt de helft. */
  b: number;
  h: number;
  /** Een album: hoeveel foto's (het label op de foto). */
  fotos?: number;
  /** De foto's van een album: open op de wand staan ze onder elkaar, zoals op de bijdragepagina. */
  beelden?: string[];
  /** Een stuk zonder foto: het voorwerp van mobiel, op zijn eigen maat. */
  voorwerp?: { node: ReactNode; b: number; h: number };
  hartjes: number;
  vindIkLeuk: boolean;
  reacties: number;
  /** Een stuk met een eigen pagina (een poll) opent die in plaats van het paneel. */
  eigenPagina?: () => void;
  /** Een link of een nummer: het adres. Een klik op het open stuk gaat erheen. */
  link?: string;
};

/** De kop van elke pagina: tabbladen, meldingen, nieuw, en de editie. */
export type KaderNav = {
  editie: string;
  datum: string;
  /** Aantal bijdragen, voor de kop van het blad. */
  inhoud: string;
  /** Wat er nieuw is per tabblad: bijdragen en reacties (Feed), ongelezen berichten (Gesprekken), linc-verzoeken (Jij). */
  tellers: Partial<Record<Tab, number>>;
  /** Het aantal nieuwe meldingen. */
  nieuweMeldingen: number;
  tab: (t: Tab) => void;
  meldingen: () => void;
  nieuw: () => void;
};

/** Een reactie in het paneel. */
export type PaneelReactie = {
  id: string;
  naam: string;
  tekst: string;
  linc: { beeld?: string | null; kleur: string | null; initiaal: string };
  antwoord: boolean;
  /** De gebruikersnaam: beeld en naam gaan naar het profiel. */
  gebruiker?: string | null;
  /** "2 u", onder de tekst. */
  tijd?: string;
  /** Hartjes op deze reactie, en of jij er een gaf. */
  hartjes?: number;
  vindIkLeuk?: boolean;
  /** Jouw emoji op deze reactie, en welke er onder staan (vaakst eerst). */
  mijnEmoji?: string | null;
  emoji?: string[];
  /** Je eigen reactie: aanpassen. */
  eigen?: boolean;
  /** Verwijderen: je eigen reactie, of elke reactie onder je eigen bijdrage. */
  magWeg?: boolean;
  /** Ooit aangepast. */
  bewerkt?: boolean;
};

/** Iemand die op de bijdrage reageerde, met al zijn emoji. */
export type PaneelReageerder = {
  naam: string;
  linc: { beeld?: string | null; kleur: string | null; initiaal: string };
  gebruiker?: string | null;
  emoji: string[];
};

/** Wat het paneel van een bijdrage toont (briefing §4, punt 4). */
export type PaneelInhoud = {
  wie: string;
  wieGebruiker?: string | null;
  /** Het vierkant van wie: zijn foto, of zijn kleur met zijn initiaal (de kop van de lade). */
  wieLinc?: { beeld?: string | null; kleur: string | null; initiaal: string };
  /** Het bijschrift, onder "Geliked door …" in de lade: "**Wie** bijschrift". */
  bijschrift?: string;
  soort: string;
  titel: string;
  datum: string;
  aantalReacties: number;
  hartjes: number;
  vindIkLeuk: boolean;
  /** De ene emoji die jij gaf (het hartje is ❤️); null als je niets gaf. */
  mijnEmoji?: string | null;
  /** "Bericht aan …"; leeg bij je eigen bijdrage. */
  berichtAan: string | null;
  reacties: PaneelReactie[];
  /** Wie het hartje gaf, voor bij het hoveren. */
  hartjeVan?: string[];
  /** Iedereen die reageerde, jij eerst: de lijst achter het aantal. */
  reageerders?: PaneelReageerder[];
  /** Een regel onder de reacties (meer laden, laden, mislukt). */
  meer?: ReactNode;
  invoer: string;
  antwoordAan: string | null;
  /** Een link of een nummer: het adres en de site, als regel onder de titel. */
  link?: { url: string; site: string };
  /** Je eigen bijdrage: bewerken en verwijderen (⋯ in de kop van het paneel). */
  eigen?: {
    bewerk: () => void;
    verwijder: () => void;
    /** Het formulier zolang je bewerkt; anders null. */
    bewerken: ReactNode | null;
  };
  doe: {
    leuk: () => void;
    bericht: () => void;
    tekst: (v: string) => void;
    stuur: () => void;
    antwoord: (id: string) => void;
    stopAntwoord: () => void;
    /** Een @naam in een reactie: naar dat profiel. */
    profiel?: (gebruiker: string) => void;
    /** Jouw emoji op de bijdrage kiezen: vervangt je vorige; dezelfde nog eens neemt hem terug. */
    emoji?: (emoji: string) => void;
    /** Een hartje op een reactie. */
    leukReactie?: (id: string) => void;
    /** Jouw emoji op een reactie: vervangt je vorige; dezelfde nog eens neemt hem terug. */
    emojiReactie?: (id: string, emoji: string) => void;
    /** Je eigen reactie aanpassen; gooit als het niet lukt. */
    bewerkReactie?: (id: string, tekst: string) => Promise<void>;
    /** Een reactie verwijderen, na bevestiging. */
    verwijderReactie?: (id: string) => void;
  };
};

/** Sluiten en bladeren in het paneel: van de feed, niet van de bijdrage. */
export type PaneelNav = {
  /** "02 van 08" */
  plaat: string;
  /** Sluiten (✕); zonder (de bijdragepagina, die heeft ← links) staat het kruisje er niet. */
  sluit?: () => void;
  /** Bladeren; zonder (de bijdragepagina) staan de pijlen er niet. */
  vorige?: () => void;
  volgende?: () => void;
  /** Het kaartje bovenaan, in plaats van Plaat · Wie · Soort. */
  kop?: [string, ReactNode][];
  /** Naar de pagina van de bijdrage (de titel). */
  pagina?: () => void;
};
