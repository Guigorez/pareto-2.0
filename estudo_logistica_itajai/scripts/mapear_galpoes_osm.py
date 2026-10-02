import requests
import json
import os
import pandas as pd

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
os.makedirs(OUTPUT_DIR, exist_ok=True)

OVERPASS_SERVERS = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

# Bounding box de Itajaí e entorno logístico (BR-101 / Antônio Heil / Jorge Lacerda / Navegantes fronteira)
# [south, west, north, east]
BBOX = "-27.05,-48.80,-26.83,-48.60"

OVERPASS_QUERY = f"""
[out:json][timeout:35];
(
  nwr["building"="warehouse"]({BBOX});
  nwr["building"="industrial"]({BBOX});
  nwr["industrial"="logistics"]({BBOX});
  nwr["amenity"="storage_rental"]({BBOX});
  nwr["landuse"="industrial"]({BBOX});
);
out center tags;
"""

def fetch_osm_warehouses():
    print("Consultando Overpass API do OpenStreetMap para BBox de Itajaí...")
    data = None
    for server in OVERPASS_SERVERS:
        try:
            print(f"Tentando servidor: {server}...")
            resp = requests.post(server, data={"data": OVERPASS_QUERY}, headers={"User-Agent": "ParetoLogistica/1.0"}, timeout=40)
            if resp.status_code == 200:
                data = resp.json()
                print("Sucesso!")
                break
        except Exception as e:
            print(f"Falha com {server}: {e}")
            
    if not data:
        raise RuntimeError("Nenhum servidor Overpass respondeu com sucesso.")

    elements = data.get("elements", [])
    print(f"Total de registros brutos retornados: {len(elements)}")
    
    records = []
    for el in elements:
        tags = el.get("tags", {})
        # Coordenadas
        lat = el.get("lat") or el.get("center", {}).get("lat")
        lon = el.get("lon") or el.get("center", {}).get("lon")
        
        name = tags.get("name") or tags.get("operator") or tags.get("description") or "Galpão / Estrutura Sem Nome"
        building = tags.get("building", "")
        industrial = tags.get("industrial", "")
        street = tags.get("addr:street", "")
        housenumber = tags.get("addr:housenumber", "")
        suburb = tags.get("addr:suburb", "")
        city = tags.get("addr:city", "Itajaí")
        
        full_address = f"{street}, {housenumber}".strip(", ")
        if suburb:
            full_address += f" - {suburb}"
            
        records.append({
            "osm_id": el.get("id"),
            "osm_type": el.get("type"),
            "nome": name,
            "tipo_construcao": building,
            "tipo_industrial": industrial,
            "categoria": tags.get("landuse") or tags.get("amenity") or building or "logistica/galpao",
            "endereco": full_address,
            "bairro": suburb,
            "cidade": city,
            "latitude": lat,
            "longitude": lon,
            "tags_json": json.dumps(tags, ensure_ascii=False)
        })
        
    df = pd.DataFrame(records)
    # Deduplicate by coordinates if very close or same id
    df = df.drop_duplicates(subset=["osm_id"])
    
    csv_path = os.path.join(OUTPUT_DIR, "galpoes_itajai_osm.csv")
    json_path = os.path.join(OUTPUT_DIR, "galpoes_itajai_osm.json")
    
    df.to_csv(csv_path, index=False, encoding="utf-8-sig")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
        
    print(f"Salvo com sucesso: {csv_path} ({len(df)} registros)")
    return df

if __name__ == "__main__":
    df = fetch_osm_warehouses()
    print("Amostra dos primeiros 10 registros:")
    print(df[["nome", "tipo_construcao", "bairro", "latitude", "longitude"]].head(10))
