/**
 * Tekstene i omvisningen. Hvert steg peker på et element merket med data-omvisning="target".
 * Steg uten target vises midt på skjermen. Steg der elementet ikke finnes for brukeren, hoppes over.
 */
export type GuideStep = { target?: string; title: string; body: string };
export type GuideDef = { id: string; steps: GuideStep[] };

const help: GuideStep = {
  target: "hjelp",
  title: "Trenger du hjelp igjen?",
  body: "Trykk på spørsmålstegnet når som helst for å se omvisningen for siden du er på.",
};

/** Forsiden. */
export function homeGuide({ canCreate }: { canCreate: boolean }): GuideDef {
  if (!canCreate) {
    return {
      id: "hjem-invitert",
      steps: [
        {
          title: "Velkommen til Varselvakt",
          body: "Du er invitert til ett eller flere byggeprosjekter. Her ser du endringsmeldingene du har fått, og hva som er godkjent. Denne korte omvisningen viser deg hvordan.",
        },
        {
          target: "prosjektkort",
          title: "Prosjektene dine",
          body: "Trykk på et prosjekt for å se alle endringene, bildene og PDF-ene. Er du godkjenner, kan du svare der.",
        },
        {
          target: "kom-i-gang",
          title: "Vil dere sende egne endringer?",
          body: "Det er gratis å motta og godkjenne. Vil firmaet ditt sende egne endringsmeldinger, trykker du «Kom i gang».",
        },
        help,
      ],
    };
  }
  return {
    id: "hjem",
    steps: [
      {
        title: "Velkommen til Varselvakt",
        body: "Her melder du endringer fra byggeplassen og får dem godkjent skriftlig, så tilleggsarbeidet blir betalt. Denne omvisningen viser de viktigste knappene. Den tar under ett minutt.",
      },
      {
        target: "verdi",
        title: "Oversikten din",
        body: "Her ser du hvor mye som er godkjent i år, hva som venter på svar fra byggherren, og utkast du ikke har sendt ennå.",
      },
      {
        target: "nytt-prosjekt",
        title: "Start med et prosjekt",
        body: "Trykk her for å lage et prosjekt. Fyll inn navn, byggherre og kontraktssummen før endringer. Summen brukes til å regne ut hva kontrakten er verdt etter hver endring.",
      },
      {
        target: "prosjektkort",
        title: "Prosjektene dine",
        body: "Hvert kort viser hva kontrakten er verdt nå, og hvor mange endringer som venter på svar. Trykk på kortet for å åpne prosjektet.",
      },
      help,
    ],
  };
}

/** Prosjektsiden. */
export function projectGuide({ canEdit, ai = false }: { canEdit: boolean; ai?: boolean }): GuideDef {
  const sums: GuideStep = {
    target: "summer",
    title: "Hva kontrakten er verdt",
    body: "Kontraktssummen før endringer, pluss de godkjente endringene, er det kontrakten er verdt nå. Under ser du hva som venter på svar.",
  };
  const log: GuideStep = {
    target: "logg",
    title: "Logg",
    body: "Alt som skjer i prosjektet lagres her med tidspunkt, og kan ikke endres i ettertid. Nyttig hvis det blir uenighet senere.",
  };
  if (!canEdit) {
    return {
      id: "prosjekt-ekstern",
      steps: [
        sums,
        {
          target: "endringer",
          title: "Endringsmeldingene",
          body: "Alle endringer i prosjektet, med status: Til behandling, Godkjent eller Avvist. Trykk på en for å se detaljer, bilder og PDF. Er du godkjenner, kan du svare der.",
        },
        {
          target: "deltakere",
          title: "Hvem som er med",
          body: "Disse får endringsmeldingene på e-post. Merket «Godkjenner» viser hvem som har fullmakt til å godkjenne.",
        },
        log,
      ],
    };
  }
  return {
    id: "prosjekt",
    steps: [
      sums,
      ...(ai
        ? [{
            target: "knips",
            title: "Knips og snakk",
            body: "Ta et bilde og si hva som skjedde, med dine egne ord. Varselvakt skriver forslaget til endringsmelding for deg. Du sjekker og sender.",
          }]
        : []),
      {
        target: "ny-endring",
        title: "Meld en endring",
        body: "Trykk her når noe på byggeplassen avviker fra kontrakten. Du skriver hva som skjedde, setter beløpet og legger ved bilder. Det tar et par minutter.",
      },
      {
        target: "endringer",
        title: "Endringsmeldingene",
        body: "Alle endringer i prosjektet, med status: Utkast, Til behandling, Godkjent eller Avvist. Trykk på en for å åpne den.",
      },
      {
        target: "deltakere",
        title: "Legg til byggherren",
        body: "Alle her får endringsmeldingene på e-post med PDF. Legg til byggherrens kontaktperson med e-postadressen, og kryss av for «Kan godkjenne».",
      },
      {
        target: "rolle",
        title: "Godkjenner eller kopi",
        body: "Trykk på merket for å bytte. Bare godkjennere får en knapp for å godkjenne eller avvise. De andre får kopi til orientering.",
      },
      {
        target: "rediger",
        title: "Rett opp prosjektet",
        body: "Her endrer du prosjektnavn, byggherre, kontrakttype og kontraktssum.",
      },
      log,
    ],
  };
}

/** Skjemaet for ny endringsmelding (og utkast). */
export function editorGuide(): GuideDef {
  return {
    id: "endring-ny",
    steps: [
      {
        target: "tittel",
        title: "Hva gjelder endringen?",
        body: "Skriv en kort overskrift, for eksempel «Fjell i stedet for løsmasser, akse C4». Den blir emnet i e-posten.",
      },
      {
        target: "beskrivelse",
        title: "Beskriv hva som skjedde",
        body: "Hva skjedde, hvor, og hva betyr det for arbeidet? Jo mer konkret, jo lettere er det å få endringen godkjent.",
      },
      {
        target: "belop",
        title: "Beløp og tid",
        body: "Velg Tillegg eller Fradrag, og skriv beløpet uten mva. Gjelder det bare tid, skriver du 0 og fyller inn ekstra arbeidsdager.",
      },
      {
        target: "bilder",
        title: "Bilder",
        body: "Ta bilder rett fra mobilen, eller velg fra galleriet. De følger med i e-posten og i PDF-en.",
      },
      {
        target: "kalkyle",
        title: "Ny kontraktssum",
        body: "Her ser du hva kontraktssummen blir hvis endringen godkjennes.",
      },
      {
        target: "mottakere",
        title: "Hvem som får den",
        body: "Alle deltakerne i prosjektet får endringsmeldingen på e-post. Godkjennere får en knapp for å svare. Mangler noen, legger du dem til på prosjektsiden.",
      },
      {
        target: "send",
        title: "Forhåndsvis og send",
        body: "Du ser e-posten før den går. Når du trykker «Send nå», låses endringen, og alle får den på e-post med PDF.",
      },
      {
        target: "lagre",
        title: "Ikke ferdig?",
        body: "Lagre som utkast og fortsett senere. Utkast sendes ikke til noen.",
      },
    ],
  };
}

/** En sendt endring. */
export function changeGuide({ canEdit, isApprover, pending }: { canEdit: boolean; isApprover: boolean; pending: boolean }): GuideDef {
  const steps: GuideStep[] = [
    {
      target: "dokument",
      title: "Endringsmeldingen",
      body: "Slik ser endringsmeldingen ut. Den er låst etter at den ble sendt, så ingen kan endre den i ettertid.",
    },
  ];
  if (isApprover && pending) {
    steps.push({
      target: "svar",
      title: "Ditt svar",
      body: "Du har fullmakt til å godkjenne. Trykk Godkjenn eller Avvis. Avviser du, må du skrive kort hvorfor. Alle i prosjektet får beskjed.",
    });
  } else {
    steps.push({
      target: "status",
      title: "Status",
      body: "Her ser du om endringen venter på svar, er godkjent eller er avvist, og hvem som svarte.",
    });
  }
  if (canEdit) {
    steps.push(
      {
        target: "registrer-svar",
        title: "Svar på telefon eller i møte",
        body: "Svarte byggherren muntlig? Registrer svaret her, så blir det lagret med hvem som svarte og når.",
      },
      {
        target: "mottakere",
        title: "Kom e-posten frem?",
        body: "Her ser du hvem som fikk e-posten, og om den er levert og åpnet. «Kom ikke frem» betyr som regel feil adresse.",
      },
      {
        target: "send-paa-nytt",
        title: "Send på nytt",
        body: "Har noen ikke fått den, eller er lenken utløpt? Send på nytt, så får godkjennerne en ny lenke.",
      },
    );
  }
  steps.push(
    {
      target: "pdf",
      title: "PDF",
      body: "PDF-en som ble sendt med e-posten. Kontrollsummen viser at filen ikke er endret etterpå.",
    },
    {
      target: "historikk",
      title: "Historikk",
      body: "Alt som har skjedd med endringen, med tidspunkt: sendt, levert, åpnet og besvart.",
    },
  );
  return { id: canEdit ? "endring-sendt" : "endring-sendt-ekstern", steps };
}
