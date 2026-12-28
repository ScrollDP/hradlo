# Jízdní cesty

Takhle postavíte jízdní cestu:

1. Klikněte na kolej, na které vlak stojí, nebo na návěstidlo před vlakem.
2. Klikněte na jednu ze zvýrazněných kolejí.
3. Když se Hradlo zeptá na směr, vyberte ho.

Hradlo přestaví výhybky, zamkne cestu a povolí jízdu na návěstidle. Za vlakem uvolňuje cestu úsek po
úseku. Úsek je volný až po 4 s bez vlaku, protože vlaky na krátké chvíle ztrácejí kontakt.

![Vybraná kolej, na které stojí vlak, a zvýrazněné koleje, na které jde postavit cestu](../../images/cs/route.webp)

## Posun

Posunem se vlak dostane na jinou kolej stejné stanice. Kolejiště přitom neobjíždí.

1. Klikněte na kolej, na které vlak stojí, nebo na návěstidlo před vlakem.
2. Klikněte na „Posun“.
3. Klikněte na zvýrazněný úsek za výhybkami.
4. Dojeďte vlakem do tohoto úseku, až bude celý za výhybkami.
5. Změňte směr vlaku.
6. Postavte jízdní cestu na novou kolej.

Návěstidlo ukáže „posun dovolen“. Volný musí být i úsek za zvýrazněným úsekem, protože vlak může
zastavit pozdě. Tlačítko „Posun“ se ukáže jen tam, odkud je posun možný.

„Poslat…“ udělá všechny tyto kroky samo. Popisuje to
[Automatický provoz](automatic-operation.md#poslání-vlaku-na-kolej).

## Vlaky bez návěstidel

Návěstidla jsou jen doplněk. Když v plánu žádná nejsou, vlaky jezdí od úseku k úseku. Hradlo pak
používá jen snímače. Vlak může zastavit na každé koleji, která má snímač. V krátkém úseku s výhybkami
nezastaví.

„Poslat…“, jízdní řády i ručně stavěné cesty fungují bez návěstidel.

Když do takového plánu přidáte první návěstidlo, Hradlo se zeptá, jak mají vlaky jezdit. „Od
návěstidla k návěstidlu“ znamená, že cesty začínají a končí jen u návěstidel. V ukázce a v plánech s
návěstidly z verze 0.2.24 a starších jezdí vlaky od návěstidla k návěstidlu. Takhle to později změníte:

1. Otevřete úpravu plánu.
2. Nic nevybírejte.
3. Zaškrtněte nebo odškrtněte „Vlaky jezdí od úseku k úseku, návěstidla jsou jen doplněk“.

## Návěsti

Návěstidlo na začátku cesty samo ukáže správnou návěst. V soustavě ČSD a SŽ je to:

| Následující návěstidlo | Přímo | Přes výhybku odbočkou |
|---|---|---|
| povoluje jízdu | volno | rychlost 40 a volno |
| povoluje 40 km/h | očekávej 40 | rychlost 40 a očekávej 40 |
| ukazuje stůj nebo kolej končí | výstraha | rychlost 40 a výstraha |

V úpravě plánu má každá výhybka volbu „Rychlost odbočkou, pro návěstidla“. Můžete nastavit 30 až 160 km/h.
Návěstidlo ukáže nejnižší rychlost z výhybek, které cesta projíždí odbočkou. Návěstidlo před ním pak
tuto rychlost předvěstí, například očekávej 80. Tato volba mění jen návěsti. Rychlost vlaků nemění.

Návěst závisí na dalším návěstidle. Změní se, když za ním postavíte cestu nebo když ho mine vlak.
Cesty od posunových návěstidel a cesty na manipulační koleje (čárkované) ukazují „posun dovolen“.
Když vlak vjede do cesty, návěstidlo se vrátí na stůj.

Návěst a žárovky návěstidla uvidíte po kliknutí na návěstidlo. Bez postavené cesty můžete návěst
nastavit i ručně, například na zkoušku skutečného návěstidla. Seznam ukazuje všechny návěsti. Návěst
bez povelu nemůžete vybrat. Tyto návěsti nastavíte jen ručně, žádná cesta je nepoužívá:

- přivolávací návěst
- jízda podle rozhledových poměrů
- jízda vlaku dovolena

V úpravě plánu má každé návěstidlo tabulku s povelem pro každou návěst. Povel je adresa a poloha.
Tabulka obsahuje jen rychlosti,
které mají výhybky v plánu. Vyplňte jen návěsti, které návěstidlo umí. Když návěst nemá povel, návěstidlo ukáže nejbližší
přísnější návěst. Jednoduché návěstidlo s červenou a zelenou ukáže zelenou. Návěstidlo bez adres se
mění jen v plánku a umí všechny návěsti.

Když je další návěstidlo blíž než na zábrzdnou vzdálenost, zaškrtněte „Další návěstidlo je blíž než na
zábrzdnou vzdálenost“. Návěstidlo pak předvěstění opakuje, například návěstí opakovaná výstraha.
Návěstidlo před ním ukazuje výstrahu už předem.

### Dekodéry s více adresami

Některé dekodéry skládají návěst z poloh 2 až 5 adres, například ARD-SCOM-MX. Takové návěstidlo nastavte
takhle:

1. V úpravě plánu vyberte návěstidlo.
2. Zaškrtněte „Dekodér skládá návěst z několika adres“.
3. Vyplňte adresy, například `200-202` nebo `200, 202, 204`. První je nejnižší adresa.
4. U každé návěsti vyberte kombinaci podle tabulky dekodéru.

Každá kombinace má číslo a polohy svých adres. Znak + je přímo, − je odbočkou. První adresa má v čísle
hodnotu 1, další 2, 4, 8 a 16.

Když návěstidlo ukazuje špatné návěsti, dekodér může mít polohy obráceně. Pak klikněte na „Prohodit + a −“.

Hradlo pošle povely pro všechny adresy hned po sobě. Dekodér nastavte tak, aby na všechny počkal a teprve
potom návěst změnil. Předvěst má stejné nastavení.

## Předvěsti

Předvěst ukazuje předem návěst dalšího hlavního návěstidla na koleji. Vlaky u ní nezastavují. Takhle ji
přidáte:

1. V úpravě plánu klikněte na „+ Předvěst“. Potom klikněte na kolej před hlavním návěstidlem.
2. Když předvěst platí pro jízdu doleva, stiskněte klávesu `R`.
3. Když je to druhá předvěst blízko hlavního návěstidla, zaškrtněte „Opakovací“.
4. Když má předvěst dekodér, vyplňte povely pro její návěsti.

Když tabulku necháte prázdnou, předvěst se mění jen v plánku. Mezi předvěstí a jejím hlavním návěstidlem
nesmí být výhybka, na které se kolej větví. Předvěst bez hlavního návěstidla ukáže kontrola plánu.

Odjezdové návěstidlo předchozí stanice nevaruje před hlavním návěstidlem, které má předvěst. Když
předvěst nechcete kreslit, zaškrtněte u hlavního návěstidla „Má předvěst“.

Když má návěstidlo povel pro rychlost 60, očekávej 60 nebo přivolávací návěst, verze 0.2.11 a starší
plán neotevřou.

Verze 0.2.30 a starší plán neotevřou, když má návěstidlo povel pro některou z těchto návěstí:

- jiná rychlost než 40 a 60
- opakovaná návěst
- jízda podle rozhledových poměrů nebo jízda vlaku dovolena

Tyto verze neotevřou ani plán, ve kterém má návěst více adres.

## Návěstní soustavy

Nový plán má návěstní soustavu „ČSD a SŽ, od roku 1962“. Takhle ji změníte:

1. Otevřete úpravu plánu.
2. Nic nevybírejte.
3. V seznamu „Návěstní soustava“ vyberte soustavu.
4. Vyberte postupně každé návěstidlo a vyplňte povely pro jeho návěsti.

Seznam obsahuje tyto soustavy:

- „ČSD a SŽ, od roku 1962“: světelná návěstidla železnic v Československu a v České republice
- „DR, návěstidla Hl“: světelná návěstidla Deutsche Reichsbahn

Změna na plánu nic neposune. Koleje, cesty a jízdní řády zůstanou stejné. Povely pro návěsti, které mají obě
soustavy, Hradlo zachová. Zachová i ostatní povely, ale nepoužívá je. Když se vrátíte k první soustavě,
najdete je tam znovu.

Tabulka návěstidla obsahuje vždy návěsti zvolené soustavy. Dekodér nastavte na stejnou soustavu. Potom
vyplňte adresu a polohu, kterou má dekodér pro každou návěst.

Toto jsou hlavní návěsti soustavy Hl. Řádek je rychlost u návěstidla, sloupec je rychlost u dalšího
návěstidla:

| Rychlost | Plná rychlost | 100 km/h | 40 nebo 60 km/h | Stůj |
|---|---|---|---|---|
| Plná rychlost | Hl 1 | Hl 4 | Hl 7 | Hl 10 |
| 100 km/h | Hl 2 | Hl 5 | Hl 8 | Hl 11 |
| 60 km/h | Hl 3b | Hl 6b | Hl 9b | Hl 12b |
| 40 km/h | Hl 3a | Hl 6a | Hl 9a | Hl 12a |

Každé výhybce nastavte rychlost 40, 60 nebo 100 km/h. Nižší rychlost než 40 se ukáže jako 40. Místo jiné
rychlosti Hradlo použije nejbližší nižší rychlost soustavy. Tyto návěsti nastavíte jen ručně: Zs 1
(přivolávací návěst) a Zs 7 (jízda podle rozhledových poměrů).

Hlavní návěstidla Hl nemají opakované návěsti. Když je další návěstidlo blíž než na zábrzdnou vzdálenost,
zaškrtněte to stejně jako v soustavě ČSD a SŽ. Návěstidlo před ním pak předvěstí také.

## Předpisy

Návěsti a jejich světla vycházejí z těchto předpisů:

- soustava ČSD a SŽ: [SŽDC D1](https://profesis.ckait.cz/wp-content/uploads/2020/07/szdc-d1.pdf), Dopravní a návěstní předpis ve znění změn č. 1 až 4 (2018)
- soustava Hl: [Richtlinie 301](https://www.dbinfrago.com/resource/blob/13699534/f8aa2f00d7c281a066d7846bbeb1e41a/Ril-301-INB-2027-data.pdf) společnosti DB InfraGO, návěstní předpis, modul 301.0103 (převzatý z DV 301 Deutsche Reichsbahn)

Obrázky návěstidel vycházejí z vyobrazení v těchto předpisech. Ukazují pořadí světel, značení stožáru a rychlost
přerušování.

Hradlo je pro modelovou železnici. Tyto předpisy nenahrazuje.
