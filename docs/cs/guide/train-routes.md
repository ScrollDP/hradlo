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

Návěstidlo na začátku cesty samo ukáže správnou návěst české návěstní soustavy:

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
