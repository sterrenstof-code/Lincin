/**
 * De grenzen van Nieuwe bijdrage (HANDOFF 2.1): hoeveel foto's één
 * bijdrage mag dragen, en hoeveel keuzes een poll.
 */
export const MAX_PHOTOS = 6;
export const POLL_MIN = 2;
export const POLL_MAX = 4;

/**
 * Hoeveel foto's en video's je in één keer naar een gesprek of een event
 * stuurt. Ze gaan één voor één omhoog (met een teller), dus vijftig is een
 * kwestie van wachten, niet van geheugen. Op web geldt `selectionLimit` van
 * de kiezer niet; daar knippen we zelf af.
 */
export const MAX_UPLOAD_BATCH = 50;
