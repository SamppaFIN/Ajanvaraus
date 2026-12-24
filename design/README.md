# Design

- `system/project/`: design-systeemi. Brändiohje on tiedostossa `README.md`, arvot tiedostossa `tokens.json` ja komponentit tiedostossa `components/bundle.css`.
- `system/previews.py`: kirjoittaa komponenttien esikatselut ja ohjeet uudelleen.
- `pages/src/`: ensimmäiset mallisivut (proof of concept). `pages/build.py` kokoaa niistä jokaisen teeman sivut kansioon `pages/project/`, joka ei ole versionhallinnassa.
- `build.mjs`: vie tyylit sovellukseen (`web/tokens.css` ja `web/components.css`) ja tarkistaa tekstien kontrastin kaikissa teemoissa.

Muuta tyylejä aina täällä ja aja sitten `npm run design`. Testit huomaavat, jos se unohtuu.
