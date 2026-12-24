# Ajanvarausbotti

Botti, jolta varataan yhteisiä resursseja: sauna, pesutupa, peräkärry tai mitä ylläpitäjä luo. Ajan voi valita kalenterista tai kertoa omin sanoin, esimerkiksi "sauna perjantaina kuudelta".

**Kokeile:** https://samppafin.github.io/Ajanvaraus/

Kokeiluversio toimii kokonaan selaimessa. Varaukset tallentuvat vain omaan selaimeesi, eikä kukaan muu näe niitä. Yhteiset varaukset tarvitsevat palvelimen.

## Käynnistä palvelin

Tarvitset Node.js:n version 22.13 tai uudemman. Muuta ei asenneta.

```sh
cp .env.example .env      # aseta ADMIN_CODE
npm run esimerkit         # valinnainen: neljä esimerkkiresurssia
npm start                 # http://127.0.0.1:3000
```

Kirjaudu Hallinta-sivulla koodilla `ADMIN_CODE` ja luo resurssit. Varaukset ovat tiedostossa `data/ajanvaraus.db`.

## Mitä toimii

- **Varaaminen** kalenterista tai keskustelemalla. Teksti ei koskaan varaa yksin, vaan botti pyytää aina vahvistuksen painikkeella.
- **Päällekkäisyyksien esto.** Tarkistus ja tallennus ovat yksi jakamaton toimenpide, ja tietokanta torjuu päällekkäisen varauksen myös itse.
- **Resurssien hallinta:** aukiolo, ajan pituus, enimmäiskesto, varausten määrä henkilöä kohti ja se, kuinka kauas voi varata.
- **Peruminen.** Kun ylläpitäjä peruu varauksen, varaaja näkee sen etusivullaan.
- **Kolme teemaa:** Timantti, Titaani ja Kulta.

## Mitä puuttuu

- Telegram, Discord ja Slack. Keskustelun logiikka (`core/dialog.js`) on jo kanavista riippumaton.
- Asiointi muissa palveluissa. Asioinnit-sivu on esimerkki, joka ei ota yhteyttä mihinkään.
- Tekoälyn tulkinta vapaalle tekstille. Nyt tekstin tulkitsevat säännöt tiedostossa `core/parse.js`.

## Ennen kuin avaat palvelimen verkkoon

Palvelin vastaa oletuksena vain omalta koneelta. Jos avaat sen muille, huomaa nämä:

- Laita eteen HTTPS (esimerkiksi Caddy) ja aseta `PUBLIC_URL`.
- Kuka tahansa osoitteen tietävä voi varata. Varaaja tunnistetaan vain selaimen evästeestä, joten henkilökohtaisen rajan voi kiertää toisella selaimella. Rajaa pääsy esimerkiksi taloyhtiön verkkoon tai kirjautumiseen.
- Ota tietokannasta varmuuskopiot.

## Rakenne

| Kansio | Sisältö |
|---|---|
| `core/` | Varausydin: aika, säännöt, tekstin tulkinta ja keskustelu. Sama koodi toimii palvelimella ja selaimessa. |
| `server/` | HTTP-palvelin ja SQLite-tallennus |
| `web/` | Käyttöliittymä |
| `design/` | Design-systeemi ja ensimmäiset mallisivut |
| `test/` | Testit: `npm test` |

Kaikki ajat ovat Suomen aikaa, ja kellojen siirto on otettu huomioon.

Fontit Gabarito ja Figtree on lisensoitu SIL Open Font License 1.1 -ehdoilla (`web/fonts/OFL.txt`).
