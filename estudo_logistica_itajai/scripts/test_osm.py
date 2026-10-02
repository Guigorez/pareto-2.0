import requests

url = 'https://overpass-api.de/api/interpreter'
q = """[out:json][timeout:25];
(
  nwr["building"="warehouse"](-26.96,-48.74,-26.86,-48.64);
  nwr["industrial"="logistics"](-26.96,-48.74,-26.86,-48.64);
  nwr["name"~"Logística|Armazém|Transportes|Terminal", i](-26.96,-48.74,-26.86,-48.64);
);
out center tags 100;
"""
try:
    r = requests.post(url, data={'data': q}, headers={'User-Agent': 'Mozilla/5.0'}, timeout=30)
    print("Status:", r.status_code)
    data = r.json()
    elements = data.get('elements', [])
    print("Total elements:", len(elements))
    for el in elements[:10]:
        t = el.get('tags', {})
        print("-", t.get('name'), "|", t.get('building'), "|", t.get('addr:street'))
except Exception as e:
    print("Error:", e)
