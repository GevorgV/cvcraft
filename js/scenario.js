/* ============================================================
   Infrastructure: Zero Day — procedural scenario generator
   Builds a unique world from a seed and spawns varied incidents
   so the same problem never repeats identically.
   Exposed as window.SCENARIO
   ============================================================ */
(function () {
  "use strict";
  const C = window.CONTENT;

  // City name flavour so each seed feels like a different place.
  const CITY_PREFIX = ["Նեո", "Կիբեր", "Մետրո", "Տեխնո", "Աուրա", "Հելիոս", "Վերտեքս", "Արկ"];
  const CITY_SUFFIX = ["պոլիս", "սիթի", "գրադ", "հեյվեն", "տաուն", "վիլ", "դոմ"];

  // Alternate symptom phrasings — picked randomly per incident so the
  // "same" incident type reads differently each time.
  const SYMPTOM_VARIANTS = {
    ransomware: [
      "Աշխատակիցները չեն կարողանում բացել ֆայլերը, էկրանին փրկագնի հաղորդագրություն է։",
      "Համօգտագործվող սկավառակների ֆայլերը հանկարծ դարձել են անընթեռնելի։",
    ],
    ddos: [
      "Պորտալը չի բացվում, արձագանքի ժամանակը հասել է վայրկյանների։",
      "Հազարավոր քաղաքացիներ բողոքում են, որ ծառայությունը «կախված» է։",
    ],
    switch: [
      "Մի ամբողջ թաղամասի սարքերը անհասանելի դարձան միաժամանակ։",
      "Ցանցի մի հատված ամբողջությամբ լռեց՝ առանց նախազգուշացման։",
    ],
    firewall: [
      "Ներքին ծառայությունները հանկարծ սկսեցին «connection refused» տալ։",
      "Ապլիկացիաները չեն կարողանում խոսել միմյանց հետ վերջին deploy-ից հետո։",
    ],
    dns: [
      "Բրաուզերները ցույց են տալիս «server not found» բոլոր ներքին հասցեների համար։",
      "Ծառայությունների միջև կապը կտրվեց՝ անունները չեն լուծվում։",
    ],
    human_error: [
      "Համակարգը խափանվեց պլանային սպասարկման աշխատանքից անմիջապես հետո։",
      "Ինչ-որ բան փչացավ թարմացումից րոպեներ անց՝ թիմը շփոթված է։",
    ],
    power: [
      "Սարքավորումը անջատվեց, սերվերային սենյակում ազդանշանները վառվում են։",
      "UPS-ը անցավ մարտկոցի ռեժիմ, ժամանակը սահմանափակ է։",
    ],
    phishing: [
      "Անվտանգության թիմը նկատեց մուտքեր արտասովոր ժամերին և վայրերից։",
      "Մի քանի հաշիվ վարվում է կասկածելի՝ կարծես գողացված են։",
    ],
  };

  // Generate a fresh world definition from a seed.
  function generateWorld(rng, difficulty) {
    const diff = C.DIFFICULTY[difficulty] || C.DIFFICULTY.normal;
    const cityName =
      rng.pick(CITY_PREFIX) + rng.pick(CITY_SUFFIX);

    // Each world weights certain incident types differently (its "threat
    // profile"), so some worlds are ransomware-heavy, others power-fragile.
    const threatProfile = {};
    C.INCIDENT_TYPES.forEach((t) => {
      threatProfile[t.id] = rng.float(0.6, 1.6);
    });

    return {
      seed: rng.seedString,
      cityName,
      difficulty,
      diff,
      threatProfile,
    };
  }

  // Build the weighted list used when choosing the next incident type.
  function incidentWeights(world) {
    return C.INCIDENT_TYPES.map((t) => ({
      item: t.id,
      weight: world.threatProfile[t.id],
    }));
  }

  // Spawn one incident object. `day` scales severity over time.
  function spawnIncident(rng, world, day, onlineServiceIds, idCounter) {
    const typeId = rng.weighted(incidentWeights(world));
    const type = C.typeById(typeId);

    // Affect a service that is currently online (prefer those still up).
    const pool = onlineServiceIds.length ? onlineServiceIds : C.SERVICES.map(s => s.id);
    const serviceId = rng.pick(pool);

    // Severity drifts up on later days + a little randomness.
    let severity = 1;
    const roll = rng.next() + day * 0.04;
    if (roll > 1.05) severity = 3;
    else if (roll > 0.65) severity = 2;
    severity = Math.max(1, Math.min(3, severity));

    const variants = SYMPTOM_VARIANTS[typeId] || [type.symptom];
    const symptom = rng.pick(variants);

    return {
      id: "INC-" + String(idCounter).padStart(3, "0"),
      typeId,                 // hidden true cause
      icon: type.icon,
      serviceId,
      severity,
      symptom,
      ageHours: 0,            // how long it has been active (damage accrues)
      assignedSlot: null,     // engineer working it (busy until resolved)
      evidence: {},           // typeId -> accumulated confidence
      clues: [],              // revealed clue strings
      diagnosticsRun: [],     // diagnostic ids already used
      resolved: false,
    };
  }

  window.SCENARIO = { generateWorld, spawnIncident };
})();
