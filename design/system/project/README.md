# Ajanvarausbotti

Botti, jolta varataan resursseja ja joka hoitaa asioita käyttäjän puolesta. Ilme on moderni ja nuorekas: pyöreitä muotoja, isoja otsikoita ja kolme teemaa, joiden pinta on timanttia, titaania tai kultaa.

## Kolme periaatetta

1. **Aika on palikka.** Varaus näkyy palikkana, jonka pituus kertoo keston. Sama muoto toistuu viikkonauhassa, aikojen valinnassa ja kannessa.
2. **Jokaisella värillä on yksi tehtävä.** Kirkasta väriä ei käytetä koristeena paikassa, jossa sen voi lukea tilaksi.
3. **Aina näkyy, kenen vuoro on.** Botti kertoo, mitä se teki, ja pyytää luvan ennen kuin se lähettää mitään sitovaa.

## Teemat

Teemoja on kolme, ja käyttäjä valitsee niistä omansa. Asettelu, muodot ja tekstit ovat kaikissa samat. Vain materiaali vaihtuu.

| Teema | Tausta | Materiaali (`brand`) | Sinun vuorosi (`your-turn`) |
|---|---|---|---|
| Timantti | Kirkas valkoinen | Jäänsininen, hiotut särmät | Safiiri |
| Titaani | Grafiitti | Harjattu metalli | Kupari |
| Kulta | Lämmin musta | Kiiltävä kulta | Rubiini |

Teema valitaan attribuutilla `data-theme="timantti"`, `"titaani"` tai `"kulta"`. Ilman attribuuttia käytössä on Timantti.

## Värit

| Token | Merkitys kaikissa teemoissa |
|---|---|
| `brand` | Teeman materiaali. Sivun yksi iso pinta ja käyttäjän omat viestit. |
| `your-turn` | Botti odottaa päätöstäsi. Teeman voimakkain väri, ei missään muussa käytössä. |
| `confirmed` | Vahvistettu varaus tai valmis tehtävä. Jäänsininen joka teemassa. |
| `working` | Botti tekee työtä juuri nyt. Vaalea metalli. |

- Isolla materiaalipinnalla on luokka `av-brand`, joka piirtää särmät tai kiillon. Pienissä osissa `brand` on tasainen väri.
- Väreillä `brand`, `confirmed` ja `working` teksti on `on-color`. Värillä `your-turn` se on `on-turn`.
- Päätoiminto on `action`. Väripinnan sisällä painike ottaa värinsä pinnasta (`av-btn--dark`).
- Väri ei ole koskaan ainoa viesti: tila lukee aina myös tekstinä.
- Yhdellä sivulla on yksi iso materiaalipinta. Muu tausta on `ground`.
- Ainoa poikkeus on systeemin kansi, joka esittelee koko paletin.

## Typografia

Otsikot ovat Gabaritoa ja teksti Figtreetä. Molemmat ladataan Google Fontsista. Kellonajoissa on aina tasalevyiset numerot (`t-time`), jotta ajat asettuvat allekkain. Pienin koko on 14 px.

## Muoto

- Painikkeet ja tilamerkit ovat pillereitä (`radius-pill`).
- Kortit ovat `radius-l`, viestit `radius-m`, aikapalikat ja kentät `radius-s`.
- Varjoja ja kortin värillistä reunaviivaa ei käytetä. Liukuväri kuuluu vain materiaalipintaan `av-brand`.
- Kosketusalue on vähintään 44 px.

## Kieli

Botti puhuu minä-muodossa ja sinuttelee. Lauseet ovat lyhyitä.

- Painike kertoo, mitä tapahtuu: "Varaa pöytä kahdelle", ei "OK".
- Vastuu sanotaan ääneen: "Minä täytin lomakkeen. Sinä lähetät."
- Virhe kertoo, mitä tehdä seuraavaksi: "Aika meni juuri toiselle. Klo 19 on vapaa."
- Päivä ja aika kirjoitetaan "pe 8.1. klo 18–20", tarkat ajat "18.30".
- Ei emojeja eikä huutomerkkejä.

## Ikonit

Ikonit ovat viivaikoneita: 24 px ruudukko, 2 px viiva, pyöreät päät, väri `currentColor`. Ikoni tukee tekstiä eikä korvaa sitä. Vain lähetyspainike on pelkkä ikoni, ja sillä on nimi ruudunlukijalle.

## Tunnus

Logoa ei ole vielä suunniteltu. Nimi ladotaan Gabaritolla, ja sen vieressä on luonnos merkistä: kolme eripituista aikapalikkaa.

## Käyttö

Komponentit ovat CSS-luokkia tiedostossa `components/bundle.css`. Lataa ensin `tokens.css`, sitten `bundle.css`, ja anna sivun juurielementille luokka `av`. Teema tulee attribuutista `data-theme`. JavaScript-kirjastoa ei tarvita.
