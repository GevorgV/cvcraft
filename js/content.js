/* ============================================================
   Infrastructure: Zero Day — content / data definitions
   All static game content lives here.  Exposed as window.CONTENT
   ============================================================ */
(function () {
  "use strict";

  /* ---------- CITY SERVICES ----------
     income   : $ earned per hour while fully online
     critical : weight applied to reputation loss while down            */
  const SERVICES = [
    { id: "power",    name: "Էլեկտրական ցանց",       icon: "⚡", income: 120, critical: 3 },
    { id: "hospital", name: "Հիվանդանոցներ",          icon: "🏥", income: 90,  critical: 4 },
    { id: "traffic",  name: "Երթևեկության լուսացույց", icon: "🚦", income: 50,  critical: 3 },
    { id: "datacenter", name: "Տվյալների կենտրոն",     icon: "🖥️", income: 140, critical: 2 },
    { id: "charging", name: "Լիցքավորման կայաններ",    icon: "🔌", income: 70,  critical: 1 },
    { id: "airport",  name: "Օդանավակայան",           icon: "✈️", income: 110, critical: 3 },
    { id: "banks",    name: "Բանկեր",                 icon: "🏦", income: 130, critical: 3 },
  ];

  /* ---------- DIAGNOSTIC TOOLS ----------
     Each tool "detects" a set of incident types.  Running a tool on an
     incident whose true cause is in `detects` yields a strong clue and
     boosts that cause's confidence; otherwise it rules those causes out. */
  const DIAGNOSTICS = [
    { id: "logs",    name: "Ստուգել լոգերը",        icon: "📜", cost: 30,  detects: ["human_error", "firewall", "ransomware"] },
    { id: "nettrace", name: "Ցանցի թրեյս",          icon: "🛰️", cost: 45,  detects: ["ddos", "dns", "switch"] },
    { id: "secscan", name: "Անվտանգության սկան",     icon: "🛡️", cost: 60,  detects: ["ransomware", "phishing", "firewall"] },
    { id: "sysmon",  name: "Համակարգի մոնիթորինգ",   icon: "📈", cost: 35,  detects: ["power", "switch", "ddos"] },
    { id: "interview", name: "Հարցազրույց թիմի հետ", icon: "🗣️", cost: 25,  detects: ["human_error", "phishing", "dns"] },
  ];

  /* ---------- INCIDENT TYPES ----------
     symptom  : vague public-facing alert text (shown before diagnosis)
     clues    : keyed by diagnostic id — the strong evidence revealed
     fix       : the correct remediation id
     baseSeverity : 1..3 typical                                         */
  const INCIDENT_TYPES = [
    {
      id: "ransomware", name: "Ransomware հարձակում", icon: "🔒",
      symptom: "Ֆայլերը կոդավորված են, էկրանին փրկագնի պահանջ է հայտնվել։",
      clues: {
        logs:    "Լոգերում զանգվածային ֆայլերի վերանվանում՝ .locked ընդլայնմամբ։",
        secscan: "Հայտնաբերվել է կոդավորող պրոցես և կասկածելի binary՝ ստորագրությունը անհայտ։",
      },
      fix: "restore_backup",
    },
    {
      id: "ddos", name: "DDoS հարձակում", icon: "🌊",
      symptom: "Ծառայությունը գերծանրաբեռնված է, արձագանքի ժամանակը կտրուկ աճել է։",
      clues: {
        nettrace: "Միլիոնավոր հարցումներ՝ հազարավոր IP-ներից, անոմալ ծավալ։",
        sysmon:   "CPU/ցանցի օգտագործումը 100%-ի վրա է առանց իրական օգտատերերի աճի։",
      },
      fix: "ddos_mitigation",
    },
    {
      id: "switch", name: "Switch-ի խափանում", icon: "🔀",
      symptom: "Մի ամբողջ հատվածի ցանցը ընկել է, սարքերը անհասանելի են։",
      clues: {
        nettrace: "Փաթեթները կորչում են որոշակի hop-ի վրա, MAC աղյուսակը դատարկ է։",
        sysmon:   "Կորիզային switch-ի port-երը down են, սարքի ջերմաստիճանը բարձր է։",
      },
      fix: "replace_switch",
    },
    {
      id: "firewall", name: "Firewall-ի սխալ կանոն", icon: "🧱",
      symptom: "Որոշ ծառայություններ հանկարծ անհասանելի դարձան ներքին ցանցից։",
      clues: {
        logs:    "Firewall-ը deny է անում լեգիտիմ տրաֆիկը՝ նոր կանոնից հետո։",
        secscan: "Վերջին deploy-ով ավելացվել է չափից խիստ blocking rule։",
      },
      fix: "fix_firewall",
    },
    {
      id: "dns", name: "DNS-ի խափանում", icon: "🌐",
      symptom: "Դոմեյն անունները չեն լուծվում, ծառայությունները «չգտնված» են։",
      clues: {
        nettrace: "DNS հարցումները timeout են ստանում, resolver-ը չի պատասխանում։",
        interview: "Թիմը նշում է, որ վերջերս փոխվել է DNS գրառումը՝ TTL-ի սխալով։",
      },
      fix: "fix_dns",
    },
    {
      id: "human_error", name: "Մարդկային սխալ", icon: "👤",
      symptom: "Ծառայությունը խափանվեց անմիջապես պլանային փոփոխությունից հետո։",
      clues: {
        logs:    "Deploy լոգում սխալ կոնֆիգուրացիա է push արվել ձեռքով։",
        interview: "Աշխատակիցը խոստովանում է, որ սխալ միջավայրում է գործարկել script-ը։",
      },
      fix: "rollback",
    },
    {
      id: "power", name: "Հոսանքի անջատում", icon: "🔋",
      symptom: "Սարքավորումը հանկարծ անջատվեց, UPS-ը ազդանշան է տալիս։",
      clues: {
        sysmon:  "Սնուցման մուտքը կորել է, UPS-ի մարտկոցը արագ սպառվում է։",
        interview: "Էներգետիկ ընկերությունը հաստատում է տարածաշրջանային խափանում։",
      },
      fix: "power_failover",
    },
    {
      id: "phishing", name: "AI-ով ստեղծված ֆիշինգ", icon: "🎣",
      symptom: "Աշխատակիցների հաշիվներից կասկածելի ակտիվություն է գրանցվում։",
      clues: {
        secscan: "Հայտնաբերվել է գողացված credential-ով մուտք՝ անծանոթ տեղակայությունից։",
        interview: "Մի քանի աշխատակից սեղմել է «ղեկավարից» եկած կեղծ նամակի հղումը։",
      },
      fix: "isolate_reset",
    },
  ];

  /* ---------- REMEDIATIONS ----------
     fixes  : the incident type id this resolves (the "correct" answer)
     cost   : $ to attempt
     hours  : in-game hours consumed (advances the clock for this team slot) */
  const REMEDIATIONS = [
    { id: "restore_backup",  name: "Վերականգնել կրկնօրինակից", icon: "💾", fixes: "ransomware",   cost: 220, hours: 2, desc: "Մաքրել և restore անել վերջին backup-ից։" },
    { id: "ddos_mitigation", name: "Միացնել DDoS պաշտպանություն", icon: "🌊", fixes: "ddos",        cost: 160, hours: 1, desc: "Rate-limit և scrubbing trafic-ի համար։" },
    { id: "replace_switch",  name: "Փոխարինել switch-ը",       icon: "🔀", fixes: "switch",       cost: 180, hours: 2, desc: "Տեղադրել պահեստային սարքավորում։" },
    { id: "fix_firewall",    name: "Ուղղել firewall կանոնը",    icon: "🧱", fixes: "firewall",     cost: 90,  hours: 1, desc: "Հեռացնել սխալ blocking rule-ը։" },
    { id: "fix_dns",         name: "Ուղղել DNS գրառումը",       icon: "🌐", fixes: "dns",          cost: 110, hours: 1, desc: "Շտկել record-ը և flush անել cache-ը։" },
    { id: "rollback",        name: "Հետ շրջել փոփոխությունը",   icon: "↩️", fixes: "human_error",  cost: 70,  hours: 1, desc: "Rollback դեպի վերջին կայուն վիճակ։" },
    { id: "power_failover",  name: "Միացնել գեներատորը",        icon: "🔋", fixes: "power",        cost: 130, hours: 1, desc: "Անցնել պահեստային սնուցման։" },
    { id: "isolate_reset",   name: "Մեկուսացնել և reset անել",  icon: "🎣", fixes: "phishing",     cost: 120, hours: 2, desc: "Արգելափակել հաշիվները, reset passwords։" },
  ];

  /* ---------- UPGRADES (invest) ----------
     effect: { prevent: typeId, prob: 0..1 }  => chance to auto-block / soften
     or     { clueBoost: true } / { capacity: n } handled in engine          */
  const UPGRADES = [
    { id: "backup_sys",  name: "Ավտոմատ Backup համակարգ", icon: "💾", cost: 600, desc: "30% հավանականությամբ ransomware-ն ինքնավերականգնվում է։", effect: { prevent: "ransomware", prob: 0.3 } },
    { id: "ddos_shield", name: "DDoS վահան (CDN/WAF)",     icon: "🛡️", cost: 550, desc: "40% հավանականությամբ DDoS-ը արգելափակվում է ինքնաշխատ։", effect: { prevent: "ddos", prob: 0.4 } },
    { id: "redundant_power", name: "Կրկնակի սնուցում (N+1)", icon: "🔋", cost: 700, desc: "50% հավանականությամբ հոսանքի անջատումը չի ազդում։", effect: { prevent: "power", prob: 0.5 } },
    { id: "sec_training", name: "Անվտանգության դասընթացներ", icon: "🎓", cost: 400, desc: "35% պակաս ֆիշինգ և մարդկային սխալ։", effect: { prevent: "phishing", prob: 0.35, also: "human_error" } },
    { id: "monitoring",  name: "Advanced SIEM մոնիթորինգ",  icon: "📡", cost: 500, desc: "Դիագնոստիկան ավելի ճշգրիտ ապացույց է տալիս (+confidence)։", effect: { clueBoost: true } },
    { id: "redundant_net", name: "Ցանցի ռեզերվացում",       icon: "🔀", cost: 480, desc: "40% պակաս switch և firewall ինցիդենտ։", effect: { prevent: "switch", prob: 0.4, also: "firewall" } },
  ];

  /* ---------- STAFF ----------
     Each engineer = +1 parallel remediation/diagnostic capacity per hour.  */
  const STAFF = {
    hireCost: 250,         // one-time
    salaryPerDay: 60,      // recurring at day end
    maxTeam: 6,
  };

  /* ---------- DIFFICULTY PRESETS ---------- */
  const DIFFICULTY = {
    easy:   { label: "Հանգիստ",  startMoney: 2400, startRep: 100, days: 7,  hoursPerDay: 10, incidentRate: 0.18, wrongPenalty: 0.7 },
    normal: { label: "Նորմալ",   startMoney: 1800, startRep: 100, days: 9,  hoursPerDay: 10, incidentRate: 0.28, wrongPenalty: 1.0 },
    hard:   { label: "Դժվար",    startMoney: 1300, startRep: 100, days: 12, hoursPerDay: 12, incidentRate: 0.40, wrongPenalty: 1.4 },
  };

  window.CONTENT = {
    SERVICES, DIAGNOSTICS, INCIDENT_TYPES, REMEDIATIONS, UPGRADES, STAFF, DIFFICULTY,
    typeById(id)   { return INCIDENT_TYPES.find(t => t.id === id); },
    serviceById(id){ return SERVICES.find(s => s.id === id); },
    remById(id)    { return REMEDIATIONS.find(r => r.id === id); },
    diagById(id)   { return DIAGNOSTICS.find(d => d.id === id); },
  };
})();
