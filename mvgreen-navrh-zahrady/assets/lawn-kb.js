/*
 * MVGreen – znalosti pro celoroční péči o trávník (v0.1, 2026-11-16).
 *
 * Martin (2026-11-16): „všechny znalosti co máš nebo najdeš pro starost a péči o trávník po celý rok do toho přidej –
 * to je to gro“; „musíme mít řešení na všechny choroby (lipnice, plíseň sněžná, ježatka…), když je rosa, ráno stahovat“.
 * Obsah = vlastními slovy z interní znalostní báze (Martinova praxe, univerzitní doporučení, odborná videa a přednášky)
 * Žádné značky přípravků: chemii jen „registrovanou v ČR pro trávník, podle etikety“ (Martin: bez značek;
 * přípravky z videí nejsou vždy v ČR pro trávník registrované).
 * Používá brain.js (decide → res.knowledge). Export: window.MVGreenLawnKB = { MOW, WATER, PROBLEMS, SEASON_TIPS }
 */
(function () {
  'use strict';

  /** Sečení. Martin: výšku volí zákazník; ve vedru nesekat nakrátko; nový trávník do ~10 cm, pak po ⅓. */
  var MOW = {
    rules: [
      'Sekejte na výšku, kterou chcete mít, ale nikdy neuberte víc než třetinu stébla najednou. Sekejte tedy ve chvíli, kdy tráva naroste zhruba o polovinu nad cílovou výšku.',
      'V horku a suchu nesekejte nakrátko: nechte stéblo delší, o 1–2 cm podle druhu trávy.',
      'Nůž udržujte ostrý (naostřit před sezónou a v jejím průběhu znovu) – tupý nůž stébla trhá a natržené konce snáz chytají choroby. Poznáte to tak, že se tráva začne třepit a konce stébel zežloutnou: nůž je tupý, ostřete ho hned, nečekejte na termín.',
      'Nesekejte mokrou trávu.',
      'Posečenou hmotu v době, kdy kvete lipnice roční (květen–červen, září), sbírejte do koše – omezíte její semena.',
      'Poslední seč na podzim na běžnou výšku, nenechávejte do zimy dlouhou trávu (plíseň sněžná).',
    ],
    // 2026-12-01 (Martin: „kombinace všeho“ – karty s ikonou, klíčová čísla a rozbalení): titulek, ikona a číslo ke každému pravidlu výše, ve stejném pořadí
    meta: [
      { i: 'third', t: 'Nejvýš třetinu stébla', k: '⅓' , s: 'Sekejte, když tráva naroste zhruba o polovinu nad cílovou výšku.' },
      { i: 'heat', t: 'V horku o 1–2 cm výš', k: '+1–2 cm' , s: 'V suchu nesekejte nakrátko, nechte stéblo delší podle druhu trávy.' },
      { i: 'blade', t: 'Ostrý nůž', k: 'ostrý' , s: 'Třepí se tráva a žloutnou konce? Nůž je tupý.' },
      { i: 'nowet', t: 'Ne na mokrou trávu', k: 'suchá' , s: 'Seč počká, až tráva oschne.' },
      { i: 'basket', t: 'Lipnice: do koše', k: 'květ–čvn, zář' , s: 'V květnu, červnu a září sbírejte posečenou hmotu a omezíte semena lipnice.' },
      { i: 'last', t: 'Poslední seč na podzim', k: 'běžná výška' , s: 'Do zimy nenechávejte dlouhou trávu, hrozí plíseň sněžná.' },
    ],
    newLawn: [
      'Výsev: od 15. dubna do 15. května nebo od 15. srpna do 15. září, když má půda aspoň 8 °C a je dost vláhy. Přesný termín závisí na poloze a počasí.',
      'Osivo: asi 25 g na m² (čerstvé nejméně 20, nejvíc 30). Víc neznamená líp: rychle klíčící druhy by udusily pomalé a nedostanete požadovanou směs.',
      'Rozsévejte za bezvětří, polovinu osiva jedním směrem a druhou kolmo na něj. Zapravte hráběmi jen asi 0,5 cm hluboko a povrch uválcujte.',
      'Vzcházení: jílek za 5–8 dní, kostřava červená za 15–20, psineček za 18–21, lipnice luční za 21–28 dní (až měsíc). Do té doby povrch nenechte oschnout.',
      'Nový trávník nechte dorůst zhruba do 10 cm, teprve pak poprvé sekejte.',
      'Pak výšku postupně snižujte vždy o třetinu, až se dostanete na požadovanou výšku.',
      'Pozor: brzké sečení rotační sekačkou vysaje semena, která se ještě neuchytila.',
      'První rok žádnou vertikutaci ani aerifikaci, jen sečení a dosev holých míst.',
    ],
    mowerNote: {
      reel: 'Vřetenová sekačka stříhá jako nůžky a jde nízko – nejlepší pro jemné kostřavy a anglický trávník. Zkouška ostrosti vřetene: vložte proužek papíru mezi vřeteno a spodní nůž a otočte vřetenem. Papír se musí čistě přeříznout. Špatně je, když se nepřereže celý, je otrhaný, nebo se vřeteno do něj jen zakousne.',
      rotary: 'Rotační sekačka: jemné kostřavy nesnesou nízký střih, držte vyšší výšku.',
      robot: 'Robotická sekačka seče často a málo a posečenou trávu nesbírá, jen ji mulčuje – vhodné pomalu rostoucí druhy; trávník vyčesávejte každý měsíc, jinak se tvoří plsť. Pomůže i přípravek na rozklad plsti (enzymy).',
    },
  };

  /** Zálivka – ověřeno (Iowa State, Idaho, MSU, UC IPM, Cornell, Purdue). */
  var WATER = {
    rules: [
      // Martin 2026-11-16 (vlastní praxe): běžné počasí 10 l/m² týdně, v tropech 15 l/m² týdně, když trávník pořád strádá, přidat; brzy ráno 5–7 h, 2× týdně, v extrémním počasí obden, při žloutnutí přidat.
      // 2026-11-19/20 Martin: „zálivku zvyš“ (průzkum zdrojů: CZ 20–40 l/m² týdně, medián ≈ 27; na jednu zálivku medián 12,5 l) -> 20 / 30 l, ve 2 zálivkách po ~10 l.
      // Martin 2026-12-01 (vlastní praxe, tabulka podle období): jaro a podzim 10–15 l/m² týdně v 1–2 zálivkách, léto 20–25 l a víc ve 2–3 zálivkách; vždy sledovat trávník (sytě zelený / žloutne / plísně), vše jsou jen doporučení.
      'Orientační množství na m² za týden (včetně deště): na jaře a na podzim 10–15 litrů ve 1–2 zálivkách, v létě 20–25 litrů ve 2–3 zálivkách, v tropických dnech i víc (kolem 30 litrů).',
      'Hlavní je trávník pozorovat. Má být sytě zelený: když žloutne nebo vadne, přidejte vodu, když se objevují plísně nebo je pořád mokro, ubírejte. Každý trávník a každá půda jsou jiné, všechna čísla jsou jen doporučení a majitel si je musí ověřit na svém trávníku.',
      'Zalévejte brzy ráno, nejlépe mezi 5. a 7. hodinou. Večerní a odpolední zálivka podporuje plísně.',
      'V extrémním horku a suchu klidně obden (menší dávky po 10–15 litrech). Déšť se počítá – po vydatném dešti zálivku vynechte.',
      'Chcete-li vědět, jestli je zálivka dost: po zálivce vykopněte kousek trávníku – půda má být vlhká do 10–15 cm. Nebo šlápněte na trávník: když se stébla nevzpřímí, chce vodu.',
      'Vydatně a méně často je lepší než každý den trochu: kořeny jdou hlouběji a méně se daří lipnici roční.',
      'Zavedený trávník zalévejte vydatně a méně často: raději jednou nebo dvakrát týdně déle než každý den krátce. Krátká zálivka (několik minut ráno a večer) smočí jen povrch, ke kořenům se voda nedostane a stálá vlhkost povrchu podporuje plísně. Automatickou závlahu nastavte na delší zálivky s většími odstupy. U právě zasetého trávníku je to naopak: tam musí být povrch pořád vlhký, viz zálivka po výsevu.',
      'Kolik vody zálivka dává, změříte takto: postavte na různá místa trávníku (blízko postřikovače, dál od něj i u okraje) několik stejných kelímků nebo plechovek, zalévejte jako obvykle a potom změřte, kolik vody je v každém. Z toho poznáte i to, jestli zalévá rovnoměrně. 1 mm vody v kelímku odpovídá 1 litru na m².',
      'Na svahu a utužených místech nezalévejte míň. Půdu předem propíchejte ostrým předmětem (vidle, aerifikační vidle, dlouhý hřeb), aby se voda i živiny dostaly do půdního profilu, a potom zalévejte stejně jako jinde.',
    ],
    meta: [
      { i: 'drop', t: 'Kolik vody', k: '10–25 l/m²' , s: 'Týdně včetně deště: jaro a podzim 10–15 l, léto 20–25 l, v tropech až 30 l.' },
      { i: 'eye', t: 'Pozorujte trávník', k: 'sytě zelený' , s: 'Sytě zelený je v pořádku. Žloutne? Přidejte. Plísně nebo pořád mokro? Ubírejte.' },
      { i: 'sun', t: 'Brzy ráno', k: '5–7 h' , s: 'Nejlépe mezi 5. a 7. hodinou. Večerní a odpolední zálivka podporuje plísně.' },
      { i: 'heat', t: 'V extrémním horku', k: 'obden' , s: 'V extrémním horku obden po 10–15 l, déšť se počítá.' },
      { i: 'spade', t: 'Je vody dost?', k: '10–15 cm' , s: 'Po zálivce vykopněte kousek trávníku: půda má být vlhká do 10–15 cm.' },
      { i: 'waves', t: 'Vydatně a méně často', k: 'hluboko' , s: 'Kořeny jdou hlouběji a méně se daří lipnici roční.' },
      { i: 'roots', t: 'Zavedený trávník', k: 'delší, řidší' , s: 'Krátké časté zálivky smočí jen povrch. Nastavte delší zálivky s většími odstupy.' },
      { i: 'cups', t: 'Změřte kelímky', k: '1 mm = 1 l/m²' , s: 'Postavte více kelímků na různá místa, zalévejte a změřte vodu v každém.' },
      { i: 'prick', t: 'Utužená místa a svah', k: 'propíchnout' , s: 'Nezalévejte míň: půdu předem propíchejte ostrým předmětem.' },
    ],
    none: 'Bez zálivky trávník v létě zežloutne a zastaví růst. Je to obranná reakce, po dešti se zazelená. V té době nehnojte a nesekejte nakrátko.',
    // Martin 2026-12-01: po výsevu nejde o množství vody, ale o stále vlhký povrch; zalévat do hloubky není třeba, aspoň 5× denně 5–8 minut.
    newSeed: 'Právě zasetý trávník: aby semena začala klíčit, nejde o množství vody, ale o to, aby povrch zůstal pořád vlhký a semena nevyschla. Do hloubky zalévat nemusíte. Zalévejte krátce a často: aspoň 5× denně zhruba 5–8 minut, rovnoměrně přes den. Dlouhé a řidší zálivky z pravidel výše platí až pro vzešlý a zapojený trávník.',
  };

  /**
   * Choroby, plevele, škůdci a problémy. sign = jak poznat, when = kdy, prevent = prevence, fix = co dělat.
   * key = vazba na dotazník (problems) – to, co zákazník zaškrtne, se mu ukáže nahoře.
   */
  var PROBLEMS = [
    { key: 'dollarspot', name: 'Dolarová skvrnitost', when: 'druhá polovina léta, horké dny i noci, často po bouřce',
      sign: 'malá suchá kolečka velikosti mince, později splývají; ráno na nich bývá pavučinka',
      prevent: 'Ráno stáhněte rosu (hadicí, lanem, koštětem) – prokazatelně snižuje počet ohnisek. Hnojte pravidelně, hladový trávník je náchylnější. Zalévejte jen ráno.',
      fix: 'Vertikutace a vyhrabání postižených míst, přihnojit dusíkem. Chemické ošetření jen přípravkem registrovaným v ČR pro trávník, podle etikety.' },
    { key: 'redthread', name: 'Červená nitkovitost', when: 'celá sezóna, vlhké počasí',
      sign: 'suché flíčky, růžové „vatové“ vlákno a červené konce stébel',
      prevent: 'Pravidelné hnojení dusíkem – objevuje se hlavně u hladovějícího trávníku. Méně plsti, ranní zálivka.',
      fix: 'Pohnojit dusíkem; trávník obvykle doroste.' },
    { key: 'snowmold', name: 'Plíseň sněžná (fusárium)', when: 'podzim a zima, i bez sněhu (při chladu do ~15 °C a vlhku)',
      sign: 'hnědé až rezavé fleky, za vlhka bílé nebo růžové vlákno, stébla slepená, voní houbami; často pod listím a ve stínu',
      prevent: 'Hrabejte nebo vyfoukejte listí, nenechávejte na trávníku nic ležet. Ráno stahujte rosu. Poslední seč na běžnou výšku, ne dlouhou. Na podzim ne rychlý dusík na poslední chvíli. Do zimy hustý, vyživený trávník.',
      fix: 'Postižená místa vyhrabat; doroste až na jaře, pak případně dosít. Chemii univerzity pro domácí trávník nedoporučují (většina případů odroste); přípravek proti chorobám trávníku pro domácnosti jsme v ČR nenašli.' },
    { key: 'drypatch', name: 'Suchá skvrnitost', when: 'léto, vedro a sucho',
      sign: 'suchý flek, půda je tak tvrdá, že ji nepropíchnete; u obrubníků, fasád, na kopečcích',
      prevent: 'Pravidelné propichování, zálivka ráno, nesekat nakrátko v horku.',
      fix: 'Opakovaně propíchnout a zalévat menšími dávkami, klidně týden; pomůže smáčedlo.' },
    { key: 'fairyring', name: 'Čarodějné kruhy', when: 'léto',
      sign: 'kruh tmavě zelené nebo naopak suché trávy, někdy houby',
      prevent: 'Propichování, rovnoměrná zálivka a výživa.',
      fix: 'Malé kruhy propíchat, důkladně zavodnit, smáčedlo. Úplně se jich zbavit nejde (univerzity: spolehlivá kontrola neexistuje), držte je zavlažováním, propichováním a výživou.' },
    { key: 'rust', name: 'Rez a listové skvrnitosti', when: 'sezóna, hlavně u jílků a lipnic',
      sign: 'žluté až oranžové skvrny na listech, oranžový prášek na botách a rukou',
      prevent: 'Vyvážená výživa, nenechat trávník hladovět, ranní zálivka.',
      fix: 'Přihnojit, pravidelně sekat a sbírat hmotu; obvykle odroste.' },
    { key: 'poa', name: 'Lipnice roční', when: 'nejvíc vidět koncem května až v červnu a v září, kvete skoro celý rok',
      sign: 'světlejší zelené trsy s bělavými klásky, i při nízké seči',
      prevent: 'Hustý trávník, který ji vytlačí. Vydatná a řidší zálivka místo denního kropení. Odstraňovat utužení (propichování). Brzy na jaře nehnat trávník dusíkem. Dosévat holá místa.',
      fix: 'Zcela se jí zbavit nejde, jen ji držet na uzdě. Malé trsy vytrhat. V době květu sbírat posečenou hmotu. Chemie na lipnici je jen pro profesionály, plán ji nedoporučuje.' },
    { key: 'crabgrass', name: 'Ježatka kuří noha', when: 'klíčí od května, když půda drží kolem 13–15 °C; roste v létě',
      sign: 'široké světlé trsy plazivé trávy, v létě rychle rostou, na podzim hynou a zbudou holá místa',
      prevent: 'Hustý trávník bez holých míst na jaře, holá místa dosít na podzim, nesekat nakrátko.',
      fix: 'Mladé rostliny vytrhat i s kořenem, dřív než vykvetou. Chemii jen registrovanou v ČR pro trávník a domácí použití, podle etikety (některé přípravky z internetu u nás pro trávník registrované nejsou).' },
    { key: 'weeds', name: 'Dvouděložné plevele (pampeliška, jetel, sedmikráska…)', when: 'jaro a začátek léta',
      sign: 'listy, které nejsou tráva',
      prevent: 'Hustý trávník a správná výška seče.',
      fix: 'Vytrhávat, nebo lokálně selektivním herbicidem pro trávník (registrovaným v ČR), ideálně v květnu–červnu. Nechte trávník předtím trochu odrůst; odstup od hnojení a sečení řiďte etiketou přípravku.' },
    { key: 'moss', name: 'Mech', when: 'hlavně jaro a podzim',
      sign: 'zelený nebo hnědý měkký koberec mezi travou',
      prevent: 'Mech je příznak: stín, utužená nebo podmáčená půda, slabá výživa, kyselá půda. Řešte příčinu.',
      fix: 'Vyhrabat nebo vertikutovat (až při 10 °C v půdě), hnojivo se železem, propichování, dosev. Vápnit jen podle rozboru půdy.' },
    { key: 'grubs', name: 'Ponravy (larvy chroustů)', when: 'konec léta a podzim',
      sign: 'trávník se dá zvednout jako koberec, pod ním bílé larvy; ptáci a divočáci trávník rozhrabávají',
      prevent: 'Koncem léta zkusit na podezřelých místech nadzvednout trávník.',
      fix: 'Biologicky hlísticemi do vlhké a teplé půdy, nebo přípravkem registrovaným v ČR proti ponravám podle etikety; poškozená místa dosít.' },
    { key: 'dog', name: 'Fleky od psa', when: 'kdykoliv',
      sign: 'suchý střed se sytě zeleným okrajem',
      prevent: 'Místo zalít do pár hodin (nejpozději do ~8 hodin). Tam, kam pes chodí, hnojit méně. Naučit psa (hlavně fenu) chodit na štěrk nebo kůru.',
      fix: 'Vyhrabat, dosít, udržovat vlhko.' },
    { key: 'thatch', name: 'Plsť', when: 'postupně, hlavně u kostřav a při vysoké seči',
      sign: 'houbovitá hnědá vrstva mezi zemí a zelenými stébly, víc než ~1,3 cm',
      prevent: 'Pravidelné vyčesávání, propichování, nepřehnojovat.',
      fix: 'Vertikutace (hlavně konec srpna–září), aerifikace, pískování.' },
    // Martin 2026-12-02: „jak se začne tráva třepit a začne mít zažloutlé konce, je tvůj nůž“ – není choroba, ale často se za ni považuje
    { key: 'dullblade', name: 'Tupý nůž sekačky (není choroba)', when: 'kdykoli v sezóně, hlavně když se dlouho neostřilo',
      sign: 'tráva se začne třepit a konce stébel zežloutnou; špičky jsou roztřepené, ne rovně seříznuté',
      prevent: 'Nůž ostřete před sezónou a pak průběžně: u anglického trávníku každé 4 týdny, u vřetenové sekačky lapujte vřeteno a seřiďte spodní nůž. Zkouška: proužek papíru se musí čistě přeříznout.',
      fix: 'Ostřete hned, nečekejte na termín. Trávník doroste a stačí ho dál sekat ostrým nožem; nic dalšího kupovat ani stříkat nemusíte.' },
  ];

  /** Celoroční návyky – co dělat pravidelně (Martin: ráno stahovat rosu). */
  var SEASON_TIPS = [
    { when: 'Celá sezóna', text: 'Když je ráno rosa, stáhněte ji (hadicí taženou přes trávník, lanem nebo koštětem). Tráva rychleji oschne a méně ji napadají plísně.' },
    { when: 'Červenec–srpen', text: 'Ráno za rosy projděte trávník a hledejte pavučinky – mycelium plísní je vidět jen ráno.' },
    { when: 'Podzim', text: 'Listí hrabejte nebo foukejte průběžně, ne až na konci podzimu.' },
    // 2026-11-25 (Martin: „tohle ano“): řídit se teploměrem, ne kalendářem; v klidu nic nedělat; podzimní sečení a listí; rovnání trávníku.
    { when: 'Zima', text: 'Na trávník vstupujte jen při teplotě nad nulou a oschlém povrchu. Po zmrzlém, podmáčeném nebo ledovém podloží nechoďte a nedávejte na něj hromady sněhu ani listí: časté stopy v zimě se na jaře změní v ložiska plísně sněžné.' },
    { when: 'Únor–březen', text: 'Naostřete nůž sekačky, zkontrolujte rozmetadlo a vertikutátor. Trávník je ještě v klidu: dokud nevidíte čerstvé zelené přírůstky, nevertikutujte, nedosévejte a nehnojte dusíkem. Zásah v klidu se hojí dlouho a podpoří lipnici roční. Řiďte se teploměrem, ne kalendářem: až půda drží 10 °C a tráva roste, začíná se.' },
    { when: 'Říjen–listopad', text: 'Od poloviny října sečte jen 1× týdně a sekejte, dokud tráva roste (půda kolem 10 °C ještě nespí). Listí odklízejte do tří dnů, protože pod souvislou vrstvou začne trávník žloutnout.' },
    { when: 'Duben–říjen', text: 'Drobné nerovnosti do asi 3 cm srovnávejte lehkým pískováním v sezóně, raději častěji a málo než jednou silnou vrstvou (stébla musí zůstat vidět). Těžký válec půdu utuží, použít lze jen lehký a na vlahé půdě. Větší propady kolem 10 cm řešte v dubnu až květnu: trávník sloupněte, doplňte zeminu a trávník položte zpět.' },
    { when: 'Září', text: 'Při podzimní regeneraci zvažte půdní vylepšovač (mikroorganismy, kompost, zeolit), který zlepší kořenovou vrstvu a půdní život. Kdo málo vertikutuje nebo má robotickou sekačku, která trávu nesbírá, může zkusit i přípravek na rozklad plsti (enzymy).' },
  ];

  var api = { MOW: MOW, WATER: WATER, PROBLEMS: PROBLEMS, SEASON_TIPS: SEASON_TIPS };
  if (typeof window !== 'undefined') window.MVGreenLawnKB = api;
})();
