import { useEffect, useRef, useState, type ReactNode } from "react";

import { replaceEmoticons } from "@/lib/emoji";
import { DRAWER_EMOJI, LIKE } from "@/lib/lincin/likes";

import { Ballon, Hart, Spec, Sq, TekstMetNamen, klikbaar } from "./Delen";
import type { PaneelInhoud, PaneelNav, PaneelReactie } from "./typen";

/**
 * Het paneel van een geopend stuk (briefing §4), in alle vier de weergaven
 * hetzelfde. Van boven naar beneden: het kaartje (plaat, wie, soort) met
 * sluiten en ← →, de titel met datum en aantal reacties, hartje en reacties
 * met "Bericht aan …", de draad, het invoerveld. Het beeld staat er niet in:
 * dat ligt groot links.
 *
 * De inhoud komt van de bijdragepagina (`useBijdrage`); `nav` is van de feed.
 * Het paneel beweegt als één vlak (`.drawer` in FeedDesktop): de blokken
 * hierin hebben geen eigen overgang.
 *
 * Een klik op een reactie maakt er een antwoord van; dan staat boven het
 * invoerveld "Antwoord aan …" met een kruisje.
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

  return (
    <div className="panel" data-meet="paneel">
      <div className="strip" style={{ background: "var(--card)", padding: "0 6px 0 20px", position: "relative" }} data-meet="paneel-kop">
        <Spec
          rijen={
            nav.kop ?? [
              ["Plaat", nav.plaat],
              ["Wie", p.wie],
              ["Soort", p.soort],
            ]
          }
        />
        <span style={{ display: "flex" }}>
          {p.eigen ? <EigenMenu eigen={p.eigen} /> : null}
          {nav.sluit ? (
            <button className="ib" aria-label="Sluit" onClick={nav.sluit}>
              ✕
            </button>
          ) : null}
        </span>
      </div>
      <div style={{ flex: "none", padding: "18px 20px 8px", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }} data-meet="paneel-titel">
        {p.link ? (
          <a className="T naarpagina" style={{ fontSize: 46, minWidth: 0, overflowWrap: "anywhere" }} href={p.link.url} target="_blank" rel="noopener noreferrer" aria-label={`${p.titel}: open ${p.link.site}`} data-meet="paneel-titellink">
            {p.titel}
            <span aria-hidden="true" style={{ fontSize: ".6em", marginLeft: ".2em" }}>
              ↗
            </span>
          </a>
        ) : nav.pagina ? (
          <a className="T naarpagina" style={{ fontSize: 46, minWidth: 0, overflowWrap: "anywhere" }} href="#" {...klikbaar(nav.pagina)} role="link" aria-label={`${p.titel}: open de bijdrage`} data-meet="naarpagina">
            {p.titel}
          </a>
        ) : (
          <span className="T" style={{ fontSize: 46, minWidth: 0, overflowWrap: "anywhere" }}>
            {p.titel}
          </span>
        )}
        <span style={{ width: 150, flex: "none" }}>
          <Spec
            rijen={[
              ["Datum", p.datum],
              ["Reacties", p.aantalReacties],
            ]}
          />
        </span>
      </div>
      <div style={{ minHeight: 48, flex: "none", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, padding: "4px 12px", borderBottom: "2px solid var(--g)", position: "relative" }} data-meet="paneel-acties">
        <Interacties p={p} reageer={() => veld.current?.focus()} />
        <span style={{ flex: 1 }} />
        {p.link ? (
          <a className="S link" style={{ padding: "0 8px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} href={p.link.url} target="_blank" rel="noopener noreferrer" data-meet="paneel-link">
            {p.link.site} ↗
          </a>
        ) : null}
        {p.berichtAan ? (
          <a className="S link" style={{ padding: "0 8px" }} role="button" tabIndex={0} onClick={p.doe.bericht} onKeyDown={(e) => e.key === "Enter" && p.doe.bericht()}>
            Bericht aan {p.berichtAan}
          </a>
        ) : null}
      </div>
      <div className="scroll" style={{ flex: 1 }} data-meet="paneel-draad">
        {bewerken ? (
          <div className="bewerk" data-meet="bewerk">
            <div className="S dim" style={{ marginBottom: 14 }}>
              Bewerk deze bijdrage
            </div>
            {bewerken}
          </div>
        ) : p.reacties.length ? (
          p.reacties.map((c) => <ReactieRij key={c.id} c={c} p={p} naarProfiel={naarProfiel} />)
        ) : (
          <div className="S dim" style={{ padding: "18px 20px" }}>
            Nog geen reacties
          </div>
        )}
        {p.meer}
      </div>
      {p.antwoordAan && !bewerken ? (
        <div className="S" style={{ height: 36, flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 8px 0 20px", borderTop: "2px solid var(--g)" }}>
          <span>
            <span className="dim">Antwoord aan </span>
            {p.antwoordAan}
          </span>
          <button className="ib" style={{ width: 36, height: 36, fontSize: 14 }} aria-label="Geen antwoord" onClick={p.doe.stopAntwoord}>
            ✕
          </button>
        </div>
      ) : null}
      <form
        style={{ height: 64, flex: "none", display: bewerken ? "none" : "flex", alignItems: "center", gap: 8, padding: "0 20px", borderTop: "2px solid var(--g)" }}
        onSubmit={(e) => {
          e.preventDefault();
          p.doe.stuur();
        }}
        data-meet="paneel-invoer"
      >
        <input
          ref={veld}
          className="field"
          aria-label="Schrijf een reactie"
          placeholder={p.antwoordAan ? `Antwoord aan ${p.antwoordAan}` : "Schrijf een reactie"}
          autoComplete="off"
          value={p.invoer}
          onChange={(e) => p.doe.tekst(replaceEmoticons(e.target.value))}
        />
        <button className="btn S" type="submit">
          Stuur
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

/**
 * Wat je met een bijdrage doet: het hartje, de andere emoji uit de lade,
 * en de reacties. Elke emoji die iemand gaf staat als blokje met zijn
 * aantal; een klik zet de jouwe aan of uit, hoveren zegt wie. Een klik op
 * het aantal naast het hartje toont iedereen die reageerde, met wat.
 */
function Interacties({ p, reageer }: { p: PaneelInhoud; reageer: () => void }) {
  const [kies, setKies] = useState(false);
  const [lijst, setLijst] = useState(false);
  const kiesRef = useSluit(kies, () => setKies(false));
  const lijstRef = useSluit(lijst, () => setLijst(false));
  const emoji = p.emoji ?? [];
  const geef = p.doe.emoji;
  return (
    <>
      <button className="act" aria-pressed={p.vindIkLeuk} aria-label="Vind ik leuk" title={namen(p.hartjeVan)} onClick={p.doe.leuk} style={{ paddingRight: 2 }}>
        <Hart aan={p.vindIkLeuk} maat={24} />
      </button>
      <span ref={lijstRef} style={{ display: "flex" }}>
        <button className="act" style={{ paddingLeft: 2, minWidth: 0 }} aria-label={`${p.hartjes} reageerden: toon wie`} aria-expanded={lijst} disabled={!p.reageerders?.length} onClick={() => setLijst((o) => !o)}>
          {p.hartjes}
        </button>
        {lijst && p.reageerders?.length ? (
          <span className="wielijst" role="dialog" aria-label="Wie reageerde">
            <span className="S dim" style={{ padding: "10px 16px 4px" }}>
              Wie reageerde
            </span>
            {p.reageerders.map((r, i) => (
              <a
                key={i}
                className="wie"
                {...(r.gebruiker && p.doe.profiel ? klikbaar(() => p.doe.profiel!(r.gebruiker!)) : {})}
              >
                <Sq kleur={r.linc.kleur} initiaal={r.linc.initiaal} beeld={r.linc.beeld} maat={28} />
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600, fontSize: 14 }}>{r.naam}</span>
                <span style={{ fontSize: 18, letterSpacing: 2 }}>{r.emoji.join("")}</span>
              </a>
            ))}
          </span>
        ) : null}
      </span>
      <button className="act" aria-label="Reacties" onClick={reageer}>
        <Ballon maat={24} />
        {p.aantalReacties}
      </button>
      {emoji.map((e) => (
        <button key={e.emoji} className="emo" aria-pressed={e.mijn} title={namen(e.wie)} aria-label={`${e.emoji} ${e.aantal}: ${namen(e.wie)}`} onClick={() => geef?.(e.emoji)} disabled={!geef}>
          <span style={{ fontSize: 16 }}>{e.emoji}</span>
          {e.aantal}
        </button>
      ))}
      {geef ? (
        <span ref={kiesRef} style={{ display: "flex" }}>
          <button className="emo" aria-label="Reageer met een emoji" aria-expanded={kies} title="Reageer met een emoji" onClick={() => setKies((o) => !o)}>
            <span style={{ fontSize: 16 }}>☺</span>+
          </button>
          {kies ? (
            <span className="kiezer" role="menu" aria-label="Kies een emoji">
              {DRAWER_EMOJI.filter((e) => e !== LIKE).map((e) => {
                const aan = emoji.some((x) => x.emoji === e && x.mijn);
                return (
                  <button
                    key={e}
                    role="menuitemcheckbox"
                    aria-checked={aan}
                    aria-label={e}
                    onClick={() => {
                      setKies(false);
                      geef(e);
                    }}
                  >
                    {e}
                  </button>
                );
              })}
            </span>
          ) : null}
        </span>
      ) : null}
    </>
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
}: {
  c: PaneelReactie;
  p: PaneelInhoud;
  naarProfiel: (c: PaneelReactie, inhoud: ReactNode, beeld?: boolean) => ReactNode;
}) {
  const [bewerk, setBewerk] = useState(false);
  const [tekst, setTekst] = useState(c.tekst);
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
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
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
                if (e.key !== "Escape") return;
                e.stopPropagation();
                setTekst(c.tekst);
                setBewerk(false);
              }}
            />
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
              {c.hartjes ? <span>{c.hartjes === 1 ? "1 hartje" : `${c.hartjes} hartjes`}</span> : null}
              <button onClick={() => p.doe.antwoord(c.id)}>Antwoord</button>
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
        <button className="cm-hart" aria-pressed={!!c.vindIkLeuk} aria-label="Vind deze reactie leuk" onClick={() => p.doe.leukReactie!(c.id)}>
          <Hart aan={!!c.vindIkLeuk} maat={14} />
        </button>
      ) : null}
    </div>
  );
}
