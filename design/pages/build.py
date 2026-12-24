#!/usr/bin/env python3
"""Kokoaa sivut: src/*.html + yhteinen navigaatio ja alaosa -> project/*.dc.html"""
import re,os,json
here=os.path.dirname(os.path.abspath(__file__))
PAGES=[('Etusivu','Main'),('Keskustelu','Keskustelu'),('Varaa','Varaa'),('Asioinnit','Asioinnit'),('Hallinta','Hallinta')]
GROUND={i:next(c for c in json.load(open(here+'/../system/project/tokens.json'))['color']['tokens'] if c['name']=='ground')['value'][i] for i in ('timantti','titaani','kulta')}
THEMES=[('timantti','Timantti','linear-gradient(135deg,#fff,#aed7ef)'),('titaani','Titaani','linear-gradient(135deg,#d3d6d9,#7d848b)'),('kulta','Kulta','linear-gradient(135deg,#f8e6ab,#c2943a)')]
def fn(f,th): return f+('' if th=='timantti' else '-'+th)+'.dc.html'
def nav(cur,color,th):
    file=dict(PAGES)[cur]
    themes=''.join(f'<a href="{fn(file,i)}" aria-label="Teema: {n}"{" aria-current=%strue%s"%(chr(34),chr(34)) if i==th else ""} style="--sw: {g}">{n}</a>' for i,n,g in THEMES)
    items=''.join(f'<li><a href="{fn(f,th)}"{" aria-current=%spage%s"%(chr(34),chr(34)) if n==cur else ""}>{n}</a></li>' for n,f in PAGES)
    return f'''<nav class="av-nav{" av-nav--color" if color else ""}" aria-label="Päävalikko" style="max-width: 1240px; margin: 0 auto">
<a class="av-logo" href="{fn("Main",th)}"><svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true"><rect width="20" height="8" rx="4" fill="{"var(--sheet)" if color else "var(--control-line)"}"></rect><rect x="8" y="11" width="26" height="8" rx="4" fill="currentColor"></rect><rect x="3" y="22" width="14" height="8" rx="4" fill="var(--confirmed)"></rect></svg>Ajanvarausbotti</a>
<ul>{items}</ul>
<div class="av-themes" role="group" aria-label="Teema">{themes}</div>
</nav>'''
FOOT='''<footer style="max-width: 1240px; margin: 0 auto; padding: 24px max(4vw, 16px) 40px; color: var(--muted)" class="t-small">Proof of concept. Tiedot ovat esimerkkejä, eikä mitään varata tai lähetetä oikeasti.</footer>'''
os.makedirs(here+'/project',exist_ok=True)
for name,f in PAGES:
    p=f'{here}/src/{f}.html'
    if not os.path.exists(p): continue
    s=open(p).read()
    title,w,h=[x.strip() for x in re.match(r'<!--@ (.*?) -->',s).group(1).split('|')]
    s=s.split('-->\n',1)[1]
    body,script=s.split('<script>\n',1); script=script.rsplit('</script>',1)[0]
    src,src_js=body,script
    for th,thn,_ in THEMES:
        # sivun omat linkit pysyvät samassa teemassa
        link=lambda x: re.sub(r'\b('+'|'.join(q for _,q in PAGES)+r')\.dc\.html',lambda m:fn(m.group(1),th),x)
        body=link(src).replace('<div class="av"',f'<div class="av" data-theme="{th}"',1)
        body=body.replace('<!--NAV color-->',nav(name,True,th)).replace('<!--NAV-->',nav(name,False,th)).replace('<!--FOOT-->',FOOT)
        script=link(src_js)
        props=json.dumps({"$preview":{"width":int(w),"height":int(h)}})
        open(f'{here}/project/{fn(f,th)}','w').write(f'''<!doctype html>
<html lang="fi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}, {thn}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/ajanvarausbotti/tokens.css">
<link rel="stylesheet" href="ds/ajanvarausbotti/components/bundle.css">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&amp;family=Gabarito:wght@700;800&amp;display=swap">
<style>
body{{margin:0;background:{GROUND[th]}}}
</style>
</helmet>
{body.strip()}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
{script.rstrip()}
</script>
</body>
</html>
''')
    print(f,len(body))


# Kangas: yksi rivi teemaa kohti
p=f'{here}/project/canvas.json'
c=json.load(open(p)) if os.path.exists(p) else {'v':3,'title':'Ajanvarausbotti PoC-sivut','launch':{'view':'canvas'},'pages':[]}
size={f:[int(x) for x in re.match(r'<!--@ .*?\| (\d+) \| (\d+) -->',open(f'{here}/src/{f}.html').read()).groups()] for _,f in PAGES}
c['boards']={}; c['order']=[]; c['notes']={}; y=0
for th,thn,_ in THEMES:
    x=0
    for n,f in PAGES:
        w,h=size[f]; k=fn(f,th)
        c['boards'][k]={"x":x,"y":y,"w":w,"h":h,"title":n+', '+thn,"expand":"fill","is_interactive":True}; c['order'].append(k); x+=w+80
    c['notes']['teema-'+th]={"x":0,"y":y-300,"text":thn,"kind":"title1","maxW":1280}
    y+=max(h for _,h in size.values())+480
json.dump(c,open(p,'w'),ensure_ascii=False,indent=1)
