import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { emojiSuggestionsFor, replaceEmoticons } from "@/lib/emoji";
import { DRAWER_EMOJI, LIKE } from "@/lib/lincin/likes";

import { Hart, NaarProfiel, Spec, Sq, TekstMetNamen, klikbaar } from "./Delen";
import { EmojiLijst, useEmojiVoorstel } from "./EmojiVoorstel";
import { Icoon } from "./Iconen";
import type { PaneelInhoud, PaneelNav, PaneelReactie } from "./typen";

/**
 * Het paneel van een geopend stuk (briefing §4), in alle vier de weergaven
 * hetzelfde, in de lade van de feed en op de bijdragepagina. Zoals het
 * ontwerp "Bijdrage open" (dec 2026; Instagram als voorbeeld): bovenaan de
 * kop (in de lade: het vierkant van wie, Wie · Soort · Datum, "01 van 08" en
 * sluiten; op de bijdragepagina het kaartje met de titel eronder); meteen
 * daaronder wat je kunt doen (Leuk, reacties, Stuur door, "Geliked door …"
 * en in de lade het bijschrift); in het midden de reacties, met antwoorden
 * ingeklapt per draad; onderaan het invoerveld met "Plaats". Het beeld staat
 * er niet in: dat ligt groot links.
 *
 * De inhoud komt van de bijdragepagina (`useBijdrage`); `nav` is van de feed.
 * Het paneel beweegt als één vlak (`.drawer` in FeedDesktop): de blokken
 * hierin hebben geen eigen overgang.
 *
 * "Antwoord" onder een reactie opent haar draad en maakt van je tekst een
 * antwoord; dan staat boven het invoerveld "Antwoord aan …" met een kruisje.
 */
/**
 * ⋯ bij je eigen bijdrage: bewerken en verwijderen. Esc en een klik buiten
 * het menu sluiten het menu, niet het paneel.
 */
function EigenMenu({ eigen }: { eigen: NonNullable<PaneelInhoud["eigen"]> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const toets = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    const klik = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", toets, true);
    document.addEventListener("mousedown", klik, true);
    return () => {
      window.removeEventListener("keydown", toets, true);
      document.removeEventListener("mousedown", klik, true);
    };
  }, [open]);
  return (
    <span ref={ref} style={{ display: "flex" }}>
      <button className="ib" aria-label="Meer: bewerken of verwijderen" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-meet="eigenknop">
        ⋯
      </button>
      {open ? (
        <span className="eigenmenu" role="menu" aria-label="Je bijdrage" data-meet="eigenmenu">
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              eigen.bewerk();
            }}
          >
            Bewerk deze bijdrage
          </button>
          <button
            role="menuitem"
            style={{ color: "var(--gevaar)" }}
            onClick={() => {
              setOpen(false);
              eigen.verwijder();
            }}
          >
            Verwijder deze bijdrage
          </button>
        </span>
      ) : null}
    </span>
  );
}

export function Paneel({ inhoud: p, nav }: { inhoud: PaneelInhoud; nav: PaneelNav }) {
  const veld = useRef<HTMLInputElement>(null);
  const emoji = useEmojiVoorstel(p.invoer, p.doe.tekst);
  const bewerken = p.eigen?.bewerken ?? null;
  /** Beeld en naam van wie reageerde: naar zijn profiel, zonder een antwoord te beginnen. */
  const naarProfiel = (c: PaneelInhoud["reacties"][number], inhoud: ReactNode, beeld = false) => {
    const g = c.gebruiker;
    if (!g || !p.doe.profiel) return inhoud;
    return (
      <a
        className={beeld ? "naarprofiel beeld" : "naarprofiel"}
        href={`/user/${g}`}
        aria-label={`Profiel van ${c.naam}`}
        data-gebruiker={g}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          p.doe.profiel!(g);
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {inhoud}
      </a>
    );
  };
  useEffect(() => {
    if (p.antwoordAan) veld.current?.focus();
  }, [p.antwoordAan]);
  // Een reactie met de antwoorden die erop volgen is één draad; de antwoorden
  // staan dicht tot je ze opent of zelf antwoordt.
  const draden = useMemo(() => {
    const uit: { hoofd: PaneelReactie; antwoorden: PaneelReactie[] }[] = [];
    for (const c of p.reacties) {
      if (c.antwoord && uit.length) uit[uit.length - 1].antwoorden.push(c);
      else uit.push({ hoofd: c, antwoorden: [] });
    }
    return uit;
  }, [p.reacties]);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const zet = (id: string, aan: boolean) =>
    setOpen((o) => {
      const n = new Set(o);
      if (aan) n.add(id);
      else n.delete(id);
      return n;
    });

  // De lade van de feed (geen eigen kaartje) volgt het ontwerp "Bijdrage open": een kop met het
  // vierkant van wie, meteen daaronder de knoppen, geen titel. De bijdragepagina houdt haar kaartje en titel.
  const lade = !nav.kop;
  const wieLinc = p.wieLinc ?? { kleur: null, initiaal: p.wie.slice(0, 1).toUpperCase() };

  return (
    <div className="panel" data-meet="paneel">
      {lade ? (
        <div className="ladekop" data-meet="paneel-kop">
          <NaarProfiel naam={p.wie} gebruiker={p.wieGebruiker}>
            <Sq kleur={wieLinc.kleur} initiaal={wieLinc.initiaal} beeld={wieLinc.beeld} maat={46} letter={17} />
          </NaarProfiel>
          <Spec
            style={{ flex: 1, minWidth: 0 }}
            rijen={[
              ["Wie", <NaarProfiel key="wie" naam={p.wie} gebruiker={p.wieGebruiker} />],
              ["Soort", p.soort],
              ["Datum", p.datum],
            ]}
          />
          <span className="S dim">{nav.plaat}</span>
          <span style={{ display: "flex" }}>
            {p.eigen ? <EigenMenu eigen={p.eigen} /> : null}
            {nav.sluit ? (
              <button className="ib" aria-label="Sluit" onClick={nav.sluit}>
                ✕
              </button>
            ) : null}
          </span>
        </div>
      ) : (
        <>
          <div className="strip" style={{ background: "var(--card)", padding: "0 6px 0 20px", position: "relative" }} data-meet="paneel-kop">
            <Spec rijen={nav.kop!} />
            <span style={{ display: "flex" }}>
              {p.eigen ? <EigenMenu eigen={p.eigen} /> : null}
              {nav.sluit ? (
                <button className="ib" aria-label="Sluit" onClick={nav.sluit}>
                  ✕
                </button>
              ) : null}
            </span>
          </div>
          <div style={{ flex: "none", padding: "22px 20px 18px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 14 }} data-meet="paneel-titel">
            {p.link ? (
              <a className="T naarpagina" style={{ fontSize: 40, maxWidth: "100%", overflowWrap: "anywhere", textWrap: "balance" }} href={p.link.url} target="_blank" rel="noopener noreferrer" aria-label={`${p.titel}: open ${p.link.site}`} data-meet="paneel-titellink">
                {p.titel}
                <span aria-hidden="true" style={{ fontSize: ".6em", marginLeft: ".2em" }}>
                  ↗
                </span>
              </a>
            ) : nav.pagina ? (
              <a className="T naarpagina" style={{ fontSize: 40, maxWidth: "100%", overflowWrap: "anywhere", textWrap: "balance" }} href="#" {...klikbaar(nav.pagina)} role="link" aria-label={`${p.titel}: open de bijdrage`} data-meet="naarpagina">
                {p.titel}
              </a>
            ) : (
              <span className="T" style={{ fontSize: 40, maxWidth: "100%", overflowWrap: "anywhere", textWrap: "balance" }}>
                {p.titel}
              </span>
            )}
            {/* Eén rustige regel onder de titel; de datum staat al in het kaartje. */}
            <span className="S dim" data-meet="paneel-regel">
              {p.aantalReacties === 1 ? "1 reactie" : `${p.aantalReacties} reacties`}
            </span>
          </div>
        </>
      )}
      {bewerken ? null : <Interacties p={p} lade={lade} reageer={() => veld.current?.focus()} />}
      <div className="scroll" style={{ flex: 1 }} data-meet="paneel-draad">
        {bewerken ? (
          <div className="bewerk" data-meet="bewerk">
            <div className="S dim" style={{ marginBottom: 14 }}>
              Bewerk deze bijdrage
            </div>
            {bewerken}
          </div>
        ) : p.reacties.length ? (
          draden.map(({ hoofd, antwoorden }) => {
            const n = antwoorden.length;
            const aan = open.has(hoofd.id);
            const antwoord = (id: string) => {
              zet(hoofd.id, true);
              p.doe.antwoord(id);
            };
            return (
              <Fragment key={hoofd.id}>
                <ReactieRij c={hoofd} p={p} naarProfiel={naarProfiel} antwoord={antwoord} />
                {n ? (
                  <button className="cm-draad" aria-expanded={aan} onClick={() => zet(hoofd.id, !aan)} data-meet="draad-knop">
                    {aan ? "Antwoorden verbergen" : n === 1 ? "1 antwoord bekijken" : `${n} antwoorden bekijken`}
                  </button>
                ) : null}
                {aan ? antwoorden.map((a) => <ReactieRij key={a.id} c={a} p={p} naarProfiel={naarProfiel} antwoord={antwoord} />) : null}
              </Fragment>
            );
          })
        ) : (
          <div className="S dim" style={{ padding: "18px 20px" }}>
            Nog geen reacties
          </div>
        )}
        {p.meer}
      </div>
      {p.antwoordAan && !bewerken ? (
        <div className="S" style={{ height: 36, flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 8px 0 20px", borderTop: "1px solid var(--lijn)" }}>
          <span>
            <span className="dim">Antwoord aan </span>
            {p.antwoordAan}
          </span>
          <button className="ib" style={{ width: 36, height: 36, fontSize: 14 }} aria-label="Geen antwoord" onClick={p.doe.stopAntwoord}>
            ✕
          </button>
        </div>
      ) : null}
      {/* Onderaan het invoerveld zonder rand over de volle hoogte, rechts "Plaats" in de accentkleur (ontwerp). */}
      <form
        className="invoerbalk"
        style={{ display: bewerken ? "none" : "flex" }}
        onSubmit={(e) => {
          e.preventDefault();
          p.doe.stuur();
        }}
        data-meet="paneel-invoer"
      >
        <input
          ref={veld}
          aria-label="Schrijf een reactie"
          placeholder={p.antwoordAan ? `Antwoord aan ${p.antwoordAan}` : "Schrijf een reactie"}
          autoComplete="off"
          value={p.invoer}
          onChange={(e) => p.doe.tekst(replaceEmoticons(e.target.value))}
          onKeyDown={(e) => void emoji.onKeyDown(e)}
        />
        <EmojiLijst v={emoji} />
        <button className="verstuur" type="submit">
          Plaats
        </button>
      </form>
    </div>
  );
}

/** Sluit een uitklapper bij Escape of een klik ernaast. */
function useSluit(open: boolean, sluit: () => void) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const toets = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      sluit();
    };
    const klik = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) sluit();
    };
    window.addEventListener("keydown", toets, true);
    document.addEventListener("mousedown", klik, true);
    return () => {
      window.removeEventListener("keydown", toets, true);
      document.removeEventListener("mousedown", klik, true);
    };
  }, [open, sluit]);
  return ref;
}

/** "Anna, Ben en 2 anderen", voor bij het hoveren. */
function namen(wie: string[] | undefined): string | undefined {
  if (!wie?.length) return undefined;
  if (wie.length <= 3) return wie.length === 1 ? wie[0] : `${wie.slice(0, -1).join(", ")} en ${wie[wie.length - 1]}`;
  return `${wie.slice(0, 2).join(", ")} en ${wie.length - 2} anderen`;
}

/** Na "+" in de kiezer, zolang je nog niets typte. */
const MEER_EMOJI = ["😍", "🥰", "😮", "😢", "😭", "😡", "🙏", "💯", "👍", "👎", "🤔", "😅", "🤣", "😎", "🙌", "💪", "✨", "👀", "🤯", "😬", "🫶"];

/**
 * Het hartje met zijn emoji-kiezer, voor een bijdrage en voor een reactie.
 * Een klik geeft een hartje. Blijf je erop hangen (of houd je het vast, of
 * pijl omhoog/omlaag), dan komt de rij van zes; "+" daarachter zoekt in
 * alle emoji (Tom, 5 dec 2026: "met andere emoticons kunnen reageren").
 * Je geeft er één: een andere vervangt de vorige, dezelfde nog eens neemt
 * hem terug; het hartje toont dan jouw emoji.
 */
function EmojiKiezer({
  mijn,
  klik,
  kies,
  maat,
  className,
  titel,
  label,
  plek,
  inhoud,
  meet,
}: {
  mijn: string | null;
  klik: () => void;
  kies?: (emoji: string) => void;
  maat: number;
  className: string;
  titel?: string;
  label: string;
  /** `onder`: naar onder, links uitgelijnd (de knoppen onder de kop); `op`: naar boven; anders naar onder, rechts uitgelijnd (bij een reactie). */
  plek?: "op" | "onder";
  /** Wat er in de knop staat, in plaats van het hartje of jouw emoji. */
  inhoud?: ReactNode;
  meet?: string;
}) {
  const [open, setOpen] = useState<null | "rij" | "zoek">(null);
  const [vraag, setVraag] = useState("");
  const ref = useSluit(!!open, () => setOpen(null));
  const wacht = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Vastgehouden op een aanraakscherm: de klik die volgt is geen hartje. */
  const lang = useRef(false);
  const straks = (doe: () => void, ms: number) => {
    if (wacht.current) clearTimeout(wacht.current);
    wacht.current = setTimeout(doe, ms);
  };
  const stop = () => {
    if (wacht.current) clearTimeout(wacht.current);
    wacht.current = null;
  };
  useEffect(() => stop, []);
  const geef = (e: string) => {
    stop();
    setOpen(null);
    setVraag("");
    kies!(e);
  };
  const treffers = vraag.trim() ? emojiSuggestionsFor(vraag.trim().replace(/^:/, ""), 21).map((x) => x.emoji) : MEER_EMOJI;
  return (
    <span
      ref={ref}
      style={{ display: "flex", position: "relative" }}
      onMouseEnter={kies ? () => open !== "zoek" && straks(() => setOpen((o) => o ?? "rij"), 350) : undefined}
      onMouseLeave={kies ? () => open !== "zoek" && straks(() => setOpen((o) => (o === "zoek" ? o : null)), 250) : undefined}
    >
      <button
        className={className}
        aria-pressed={!!mijn}
        aria-label={label}
        aria-haspopup={kies ? "menu" : undefined}
        aria-expanded={kies ? !!open : undefined}
        title={titel}
        onClick={() => {
          if (lang.current) return void (lang.current = false);
          stop();
          setOpen(null);
          klik();
        }}
        onPointerDown={(e) => {
          if (!kies || e.pointerType === "mouse") return;
          lang.current = false;
          straks(() => {
            lang.current = true;
            setOpen("rij");
          }, 450);
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== "mouse" && !lang.current) stop();
        }}
        onPointerCancel={stop}
        onContextMenu={(e) => {
          if (lang.current) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (!kies || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
          e.preventDefault();
          setOpen("rij");
        }}
        data-meet={meet}
      >
        {inhoud ??
          (mijn && mijn !== LIKE ? (
            <span aria-hidden="true" style={{ fontSize: maat - 2, lineHeight: 1 }}>
              {mijn}
            </span>
          ) : (
            <Hart aan={!!mijn} maat={maat} />
          ))}
      </button>
      {open && kies ? (
        <span className={`kiezer ${plek ?? "rechts"}${open === "zoek" ? " zoek" : ""}`} role="menu" aria-label="Kies een emoji" data-meet="emoji-rij">
          {open === "zoek" ? (
            <>
              <input
                className="field"
                autoFocus
                placeholder="Zoek een emoji"
                aria-label="Zoek een emoji"
                value={vraag}
                onChange={(e) => setVraag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && treffers[0]) {
                    e.preventDefault();
                    geef(treffers[0]);
                  }
                }}
              />
              <span className="raster">
                {treffers.map((e) => (
                  <button key={e} role="menuitemradio" aria-checked={mijn === e} aria-label={e} onClick={() => geef(e)}>
                    {e}
                  </button>
                ))}
                {!treffers.length ? <span className="S dim" style={{ padding: "12px 8px" }}>Geen emoji gevonden</span> : null}
              </span>
            </>
          ) : (
            <>
              {DRAWER_EMOJI.map((e) => (
                <button key={e} role="menuitemradio" aria-checked={mijn === e} aria-label={e} onClick={() => geef(e)}>
                  {e}
                </button>
              ))}
              {mijn && !(DRAWER_EMOJI as readonly string[]).includes(mijn) ? (
                <button role="menuitemradio" aria-checked aria-label={mijn} onClick={() => geef(mijn)}>
                  {mijn}
                </button>
              ) : null}
              <button
                className="plus"
                aria-label="Meer emoji"
                onClick={() => {
                  stop();
                  setOpen("zoek");
                }}
              >
                +
              </button>
            </>
          )}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Wat je met een bijdrage doet, meteen onder de kop (ontwerp "Bijdrage open"),
 * tussen twee dunne lijnen: drie knoppen in kleine kapitalen — Leuk, "N
 * reacties" en "Stuur door" (niet bij je eigen bijdrage) — met daaronder
 * "Geliked door … en N anderen" en, in de lade, het bijschrift.
 *
 * Een klik op Leuk geeft een hartje. Blijf je erop hangen (of houd je het
 * vast, of pijl omhoog), dan komt de rij van zes emoji. Je geeft er één: een
 * andere kiezen vervangt de vorige, dezelfde nog eens haalt hem weg; de knop
 * toont dan jouw emoji. "Geliked door …" opent de lijst van wie reageerde, met wat.
 */
function Interacties({ p, lade, reageer }: { p: PaneelInhoud; lade: boolean; reageer: () => void }) {
  const [lijst, setLijst] = useState(false);
  const lijstRef = useSluit(lijst, () => setLijst(false));
  const mijn = p.mijnEmoji ?? (p.vindIkLeuk ? LIKE : null);
  const wie = p.reageerders ?? [];
  const rest = wie.length - 1;
  const bijschrift = lade && p.bijschrift ? p.bijschrift : null;
  return (
    <div className="acties" data-meet="paneel-acties">
      <div className="actierij">
        <EmojiKiezer
          mijn={mijn}
          klik={p.doe.leuk}
          kies={p.doe.emoji}
          maat={18}
          className="pa"
          titel={namen(p.hartjeVan)}
          label={mijn && mijn !== LIKE ? `Jouw reactie: ${mijn}. Klik om terug te nemen` : "Vind ik leuk"}
          plek="onder"
          inhoud={
            <>
              {mijn && mijn !== LIKE ? (
                <span aria-hidden="true" style={{ fontSize: 16, lineHeight: 1, letterSpacing: 0 }}>
                  {mijn}
                </span>
              ) : (
                <Icoon naam="leuk" maat={18} lijn={1.4} vul={mijn ? "var(--acc)" : undefined} />
              )}
              Leuk
            </>
          }
          meet="hartje"
        />
        <button className="pa" aria-label={`Reacties, ${p.aantalReacties}`} onClick={reageer}>
          <Icoon naam="reacties" maat={18} lijn={1.4} />
          {p.aantalReacties === 1 ? "1 reactie" : `${p.aantalReacties} reacties`}
        </button>
        {p.berichtAan ? (
          <button className="pa" aria-label={`Stuur als bericht aan ${p.berichtAan}`} onClick={p.doe.bericht} data-meet="stuurdoor">
            <Icoon naam="doorsturen" maat={18} lijn={1.4} />
            Stuur door
          </button>
        ) : null}
        <span style={{ flex: 1 }} />
        {p.link ? (
          <a className="S link" style={{ padding: "0 10px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} href={p.link.url} target="_blank" rel="noopener noreferrer" data-meet="paneel-link">
            {p.link.site} ↗
          </a>
        ) : null}
      </div>
      {wie.length || p.hartjes || bijschrift ? (
        <div className="actietekst">
          {wie.length ? (
            <span ref={lijstRef} style={{ display: "flex", position: "relative" }}>
              <button className="gelikt" aria-expanded={lijst} aria-label={`${wie.length} reageerden: toon wie`} onClick={() => setLijst((o) => !o)} data-meet="gelikt">
                Geliked door <b>{wie[0].naam === "Jij" ? "jou" : wie[0].naam}</b>
                {rest > 0 ? (
                  <>
                    {" "}
                    en <b>{rest === 1 ? "1 ander" : `${rest} anderen`}</b>
                  </>
                ) : null}
              </button>
              {lijst ? (
                <span className="wielijst" role="dialog" aria-label="Wie reageerde">
                  <span className="S dim" style={{ padding: "10px 16px 4px" }}>
                    Wie reageerde
                  </span>
                  {wie.map((r, i) => (
                    <a key={i} className="wie" {...(r.gebruiker && p.doe.profiel ? klikbaar(() => p.doe.profiel!(r.gebruiker!)) : {})}>
                      <Sq kleur={r.linc.kleur} initiaal={r.linc.initiaal} beeld={r.linc.beeld} maat={28} />
                      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600, fontSize: 14 }}>{r.naam}</span>
                      <span style={{ fontSize: 18, letterSpacing: 2 }}>{r.emoji.join("")}</span>
                    </a>
                  ))}
                </span>
              ) : null}
            </span>
          ) : p.hartjes ? (
            <span>{p.hartjes === 1 ? "1 hartje" : `${p.hartjes} hartjes`}</span>
          ) : null}
          {bijschrift ? (
            <span style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }} data-meet="paneel-bijschrift">
              <b>
                <NaarProfiel naam={p.wie} gebruiker={p.wieGebruiker} />
              </b>{" "}
              <TekstMetNamen tekst={bijschrift} profiel={p.doe.profiel} />
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Eén reactie, zoals op Instagram: de naam vet vóór de tekst, daaronder
 * klein de tijd en wat je ermee kunt (Antwoord, Bewerk, Verwijder), rechts
 * een hartje. Een antwoord springt in onder de tekst van zijn reactie.
 */
function ReactieRij({
  c,
  p,
  naarProfiel,
  antwoord,
}: {
  c: PaneelReactie;
  p: PaneelInhoud;
  naarProfiel: (c: PaneelReactie, inhoud: ReactNode, beeld?: boolean) => ReactNode;
  /** Antwoorden opent ook de draad waar deze reactie in staat. */
  antwoord: (id: string) => void;
}) {
  const [bewerk, setBewerk] = useState(false);
  const [tekst, setTekst] = useState(c.tekst);
  const emoji = useEmojiVoorstel(tekst, setTekst);
  const [bezig, setBezig] = useState(false);
  const kanBewerken = !!c.eigen && !!p.doe.bewerkReactie;
  const kanWeg = !!c.magWeg && !!p.doe.verwijderReactie;

  async function bewaar() {
    const nieuw = tekst.trim();
    if (!nieuw || nieuw === c.tekst || bezig) return void (nieuw === c.tekst && setBewerk(false));
    setBezig(true);
    try {
      await p.doe.bewerkReactie!(c.id, nieuw);
      setBewerk(false);
    } catch {
      // Het veld blijft open met je tekst; opnieuw proberen kan.
    } finally {
      setBezig(false);
    }
  }

  return (
    <div className={c.antwoord ? "cm antwoord" : "cm"}>
      {naarProfiel(c, <Sq kleur={c.linc.kleur} initiaal={c.linc.initiaal} beeld={c.linc.beeld} maat={c.antwoord ? 24 : 32} />, true)}
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {bewerk ? (
          <form
            style={{ display: "flex", flexDirection: "column", gap: 6, position: "relative" }}
            onSubmit={(e) => {
              e.preventDefault();
              void bewaar();
            }}
          >
            <input
              className="field"
              autoFocus
              aria-label="Pas je reactie aan"
              value={tekst}
              onChange={(e) => setTekst(replaceEmoticons(e.target.value))}
              onKeyDown={(e) => {
                if (emoji.onKeyDown(e)) return;
                if (e.key !== "Escape") return;
                e.stopPropagation();
                setTekst(c.tekst);
                setBewerk(false);
              }}
            />
            <EmojiLijst v={emoji} />
            <span className="cm-meta">
              <button type="submit" disabled={bezig}>
                {bezig ? "Bewaren…" : "Bewaar"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTekst(c.tekst);
                  setBewerk(false);
                }}
              >
                Annuleer
              </button>
            </span>
          </form>
        ) : (
          <>
            <span className="cm-tekst">
              <span className="cm-naam">{naarProfiel(c, c.naam)}</span>
              <TekstMetNamen tekst={c.tekst} profiel={p.doe.profiel} />
            </span>
            <span className="cm-meta">
              {c.tijd ? <span>{c.tijd}</span> : null}
              {c.bewerkt ? <span>bewerkt</span> : null}
              {c.hartjes ? (
                <span>
                  {c.emoji?.some((e) => e !== LIKE) ? `${c.emoji.slice(0, 3).join("")} ${c.hartjes}` : c.hartjes === 1 ? "1 hartje" : `${c.hartjes} hartjes`}
                </span>
              ) : null}
              <button onClick={() => antwoord(c.id)}>Antwoord</button>
              {kanBewerken ? (
                <button
                  onClick={() => {
                    setTekst(c.tekst);
                    setBewerk(true);
                  }}
                >
                  Bewerk
                </button>
              ) : null}
              {kanWeg ? <button onClick={() => p.doe.verwijderReactie!(c.id)}>Verwijder</button> : null}
            </span>
          </>
        )}
      </span>
      {p.doe.leukReactie && !bewerk ? (
        <EmojiKiezer
          mijn={c.mijnEmoji ?? (c.vindIkLeuk ? LIKE : null)}
          klik={() => p.doe.leukReactie!(c.id)}
          kies={p.doe.emojiReactie ? (e) => p.doe.emojiReactie!(c.id, e) : undefined}
          maat={14}
          className="cm-hart"
          label={c.mijnEmoji && c.mijnEmoji !== LIKE ? `Jouw reactie: ${c.mijnEmoji}. Klik om terug te nemen` : "Vind deze reactie leuk"}
        />
      ) : null}
    </div>
  );
}
