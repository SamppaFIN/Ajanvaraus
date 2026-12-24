import os,json,datetime
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'project/components/')
FONT='<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&amp;family=Gabarito:wght@700;800&amp;display=swap">'
ic=lambda d:f'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>'
CHECK=ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'); LOCK=ic('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>'); SEND=ic('<path d="M12 19V5M6 11l6-6 6 6"/>')
def comp(name,group,h,body,readme):
    d=root+name; os.makedirs(d,exist_ok=True)
    open(d+'/preview.html','w').write(f'<!-- @dsCard group="{group}" height={h} -->\n<!doctype html>\n<html lang="fi">\n<head>\n<meta charset="utf-8">\n<title>{name}</title>\n{FONT}\n<style>body{{margin:0;padding:20px}}.row{{display:flex;flex-wrap:wrap;gap:12px;align-items:center}}</style>\n</head>\n<body class="av">\n{body}\n</body>\n</html>\n')
    open(d+'/README.md','w').write(readme.strip()+'\n')
comp('Painike','Toiminnot',90,'<div class="row"><button class="av-btn">Varaa sauna</button><button class="av-btn av-btn--quiet">Muuta aikaa</button><button class="av-btn" disabled>Valitse ensin aika</button></div>','''
Painike käynnistää yhden toiminnon ja kertoo sen nimessään.

- `av-btn`: päätoiminto, enintään yksi näkymää kohti.
- `av-btn av-btn--quiet`: vaihtoehtoinen toiminto.
- `av-btn av-btn--dark` ja `av-btn av-btn--on-color`: samat kaksi roolia väripinnalla. Värit tulevat pinnasta.
- Estetty painike kertoo, mitä puuttuu: "Valitse ensin aika".''')
comp('Tilamerkki','Tila',76,'<div class="row"><span class="av-tag av-tag--turn">Sinun vuorosi</span><span class="av-tag av-tag--working">Botti työskentelee</span><span class="av-tag av-tag--confirmed">Vahvistettu</span><span class="av-tag">Peruttu</span></div>','''
Tilamerkki kertoo, missä vaiheessa varaus tai tehtävä on.

- Tiloja on neljä: `av-tag--turn`, `av-tag--working`, `av-tag--confirmed` ja neutraali `av-tag`.
- Teksti sanoo tilan aina suoraan. Pelkkää väripistettä ei käytetä.''')
slots=[('16.00','disabled'),('17.00',''),('18.00','on'),('19.00','on'),('20.00',''),('21.00','mine')]
comp('Aikapalikka','Aika',100,'<div class="av-slots">'+''.join(f'<button class="av-slot{" av-slot--"+s if s in("on","mine") else ""}"{" disabled" if s in("disabled","mine") else ""}{" aria-pressed=true" if s=="on" else ""}>{t}</button>' for t,s in slots)+'</div>','''
Aikapalikka on yksi varattava aika.

- Vapaa: `av-slot`. Valittu: `av-slot--on` ja `aria-pressed="true"`. Oma varaus: `av-slot--mine`. Varattu: `disabled`.
- Ensimmäinen napautus valitsee alun ja toinen lopun. Vierekkäiset palikat muodostavat varauksen.
- Varattu aika jää näkyviin yliviivattuna, jotta päivän rytmi säilyy. Varaajan nimeä ei näytetä.''')
comp('Paivavalitsin','Aika',110,'<div class="av-days" style="max-width:560px">'+''.join(f'<button class="av-day{" av-day--on" if i==4 else ""}"{" aria-pressed=true" if i==4 else ""}><span>{d}</span><b>{4+i}</b></button>' for i,d in enumerate(['ma','ti','ke','to','pe','la','su']))+'</div>','''
Päivävalitsin näyttää yhden viikon maanantaista sunnuntaihin.

- Seitsemän päivää mahtuu aina yhdelle riville, myös puhelimessa.
- Valittu päivä: `av-day--on` ja `aria-pressed="true"`.''')
def wk(rows): return '<div class="av-week">'+''.join(f'<div class="av-week__row"><span>{d}</span><div class="av-week__track">'+''.join(f'<div class="av-week__block{c}" style="left:{(a-10)/12*100:.2f}%;width:{(b-a)/12*100:.2f}%">{n}</div>' for a,b,n,c in bl)+'</div></div>' for d,bl in rows)+'</div>'
comp('Viikkonauha','Aika',406,'<div class="av-brand" style="padding:24px;border-radius:32px"><div>'+wk([('ma 4.1.',[]),('ti 5.1.',[(17,20,'Pesutupa','')]),('ke 6.1.',[]),('to 7.1.',[(10,14,'Peräkärry','')]),('pe 8.1.',[]),('la 9.1.',[(19,21,'Pöytä',' av-week__block--turn')]),('su 10.1.',[])])+'</div></div>','''
Viikkonauha näyttää käyttäjän viikon klo 10–22 palikoina, joiden pituus on varauksen kesto.

- Paikka ja leveys lasketaan prosentteina: `left = (alku − 10) / 12`, `width = kesto / 12`.
- Väri tulee tilasta: vahvistettu on oletus, `av-week__block--turn` odottaa käyttäjää ja `av-week__block--working` on botilla työn alla.
- Nauha on materiaalipinnan (`av-brand`) päällä. Lyhin palikka on kaksi tuntia, ja sen nimi on enintään kuusi merkkiä.''')
comp('Resurssikortti','Kortit',150,'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px"><button class="av-resource av-resource--on" aria-pressed="true"><b>Sauna</b><span>Joka päivä 16–22, enintään 3 tuntia</span></button><button class="av-resource" aria-pressed="false"><b>Peräkärry</b><span>Joka päivä 8–20, enintään 8 tuntia</span></button></div>','''
Resurssikortti on valinta: siitä valitaan, mitä varataan.

- Koko kortti on painike. Valittu saa luokan `av-resource--on` ja `aria-pressed="true"`.
- Nimi on ylläpitäjän antama. Toinen rivi kertoo aukiolon ja enimmäiskeston.''')
comp('Viesti','Keskustelu',250,'<div class="av-chat" style="max-width:560px"><p class="av-msg av-msg--me">Sauna perjantaina kuudelta</p><p class="av-msg">Sauna on vapaa pe 8.1. klo 18–20. Varaanko sen?</p><div class="av-replies"><button class="av-btn">Varaa sauna</button><button class="av-btn av-btn--quiet">Toinen aika</button></div></div>','''
Viesti on keskustelun yksi puheenvuoro.

- Käyttäjän viesti on teeman `brand`-värillä ja oikealla (`av-msg--me`). Botin viesti on vaalealla pinnalla vasemmalla.
- Valmiit vastaukset ovat painikkeita viimeisen viestin alla (`av-replies`), enintään neljä.
- Sama rakenne toimii Telegramissa, Discordissa ja Slackissa: teksti ja sen alla painikkeet.''')
comp('Hyvaksynta','Asiointi',370,f'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px;align-items:start"><section class="av-approve"><h3 class="t-title">Varaanko pöydän?</h3><div class="av-sheet"><dl class="av-facts"><dt>Paikka</dt><dd>Ravintola Kaisla</dd><dt>Aika</dt><dd>la 9.1. klo 19.00</dd><dt>Seurue</dt><dd>2 henkilöä</dd></dl></div><p>Ravintola saa nimesi ja puhelinnumerosi.</p><div class="av-actions"><button class="av-btn av-btn--dark">Varaa pöytä kahdelle</button><button class="av-btn av-btn--on-color">Muuta tietoja</button></div></section><section class="av-approve av-approve--lock av-brand"><h3 class="t-title">Sinä tunnistaudut</h3><p>Minä valmistelin tekstit. Kirjaudu palveluun itse ja lähetä hakemus. En käsittele pankkitunnuksiasi.</p><div class="av-actions"><button class="av-btn av-btn--dark">{LOCK}Avaa palvelu</button></div></section></div>','''
Hyväksyntäkortti pysäyttää botin, kunnes käyttäjä päättää.

- Kortti näytetään aina ennen sitovaa lähetystä: varaus, tilaus, viesti tai lomake.
- Valkoisella lapulla ovat kaikki lähtevät tiedot. Sen alla lukee, kuka ne saa.
- Painike toistaa teon: "Varaa pöytä kahdelle". Vieressä on aina keino muuttaa tietoja.
- `av-approve--lock` on luovutus: palvelu vaatii vahvan tunnistautumisen, joten käyttäjä kirjautuu ja lähettää itse. Botti ei kysy eikä säilytä tunnuksia.''')
comp('Kentta','Lomakkeet',220,'<div style="display:grid;gap:20px;max-width:420px"><div class="av-field"><label for="n">Resurssin nimi</label><input class="av-input" id="n" value="Sauna"></div><div class="av-field"><label id="k">Yhden ajan pituus</label><div class="av-seg" role="group" aria-labelledby="k"><button aria-pressed="false">30 min</button><button aria-pressed="true">1 tunti</button><button aria-pressed="false">2 tuntia</button></div></div></div>'.replace('<label id="k">Yhden ajan pituus</label>','<span id="k" class="t-label">Yhden ajan pituus</span>'),'''
Kenttä kerää yhden tiedon. Nimi on aina näkyvissä kentän yläpuolella.

- `av-input` on tekstikenttä ja valikko.
- `av-seg` on 2–4 vaihtoehdon valinta. Valittu saa `aria-pressed="true"`.
- Ohje on `small`-elementtinä kentän alla.''')
comp('Kysymyskentta','Keskustelu',150,f'<div class="av-brand" style="padding:20px;border-radius:32px"><form class="av-ask" style="max-width:560px"><input aria-label="Kirjoita botille" placeholder="Sauna perjantaina kuudelta"><button type="button" aria-label="Lähetä">{SEND}</button></form></div>','''
Kysymyskenttä on etusivun tärkein säädin: siihen kirjoitetaan asia omin sanoin.

- Kenttä on materiaalipinnan (`av-brand`) päällä ja aina vaalea (`sheet`).
- Paikkateksti on oikea esimerkki, ei "Kirjoita tähän".''')
comp('Navigaatio','Rakenne',116,'<nav class="av-nav" aria-label="Päävalikko"><a class="av-logo" href="#"><svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true"><rect width="20" height="8" rx="4" fill="var(--control-line)"/><rect x="8" y="11" width="26" height="8" rx="4" fill="currentColor"/><rect x="3" y="22" width="14" height="8" rx="4" fill="var(--confirmed)"/></svg>Ajanvarausbotti</a><ul><li><a href="#" aria-current="page">Etusivu</a></li><li><a href="#">Varaa</a></li><li><a href="#">Asioinnit</a></li></ul></nav>','''
Navigaatio on yksi rivi, joka rivittyy puhelimessa kahdelle riville. Valikkoa ei piiloteta.

- Nykyinen sivu saa `aria-current="page"`.
- Väripinnan päällä käytetään lisäluokkaa `av-nav--color`.
- Teeman valinta on rivin lopussa (`av-themes`). Jokaisella teemalla on nimi ja väripala, puhelimessa näkyy vain väripala.
- Merkki on luonnos, kunnes tunnus on suunniteltu.''')
# Kansi
rows=[(0,[(0,230,'brand'),(238,150,'ink'),(396,300,'your-turn'),(704,256,'brand')]),(40,[(0,110,'confirmed'),(118,330,'brand'),(456,120,'working'),(584,376,'confirmed')]),(80,[(0,300,'your-turn'),(308,190,'confirmed'),(506,254,'brand'),(768,192,'ink')])]
rects=''.join(f'<rect class="{c}" x="{x}" y="{y}" width="{w}" height="32" rx="12"/>' for y,r in rows for x,w,c in r)
os.makedirs(root+'Cover',exist_ok=True)
open(root+'Cover/preview.html','w').write(f'''<!-- @dsCard height=288 -->
<!doctype html>
<html lang="fi">
<head>
<meta charset="utf-8">
<title>Ajanvarausbotti</title>
{FONT}
<style>
body{{margin:0;background:var(--ground);color:var(--ink)}}
.cover{{position:relative;width:960px;height:288px;overflow:hidden}}
svg{{position:absolute;left:0;top:0}}
.brand{{fill:var(--brand)}}.your-turn{{fill:var(--your-turn)}}.confirmed{{fill:var(--confirmed)}}.working{{fill:var(--working)}}.ink{{fill:var(--action)}}
h1{{position:absolute;left:32px;top:150px;margin:0;font:800 64px/64px var(--font-display);letter-spacing:-.02em}}
p{{position:absolute;left:34px;top:226px;margin:0;font:500 14px/20px var(--font-text);color:var(--muted)}}
</style>
</head>
<body>
<div class="cover">
<!--
Palikat: brand 230/330/254/256, your-turn 300/300, confirmed 110/190/376, working 120, action 150/192, korkeus 32
Sommittelu: kolme kerrosta ylhäällä reunasta reunaan, eripituiset palikat, rako 8 (space-2)
Kuvio: "Aika on palikka": varaus näkyy palikkana, jonka pituus kertoo keston
Mitat: space-2, space-6, radius-s
-->
<svg width="960" height="112" viewBox="0 0 960 112" aria-hidden="true">{rects}</svg>
<h1>Ajanvarausbotti</h1>
<p>Kerro asia. Botti varaa ajan ja kysyy luvan ennen kuin lähettää.</p>
</div>
</body>
</html>
''')
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
old=json.load(open(root+"../design-system.json"))["createdOnFiles"]["at"]
json.dump({"v":3,"layout":"files","createdOnFiles":{"v":1,"at":old},"title":"Ajanvarausbotti design-systeemi","namespace":"Ajanvarausbotti","libraries":[],"sections":{},"groups":[],"assetGroups":{},"blobs":{},"docs":{"readme":"project/README.md","sections":[]},"lastChange":{"by":"Claude","at":now,"via":"Claude Code","note":"Uudet teemat: Timantti, Titaani ja Kulta"}},open(root+'../design-system.json','w'),ensure_ascii=False,indent=1)
