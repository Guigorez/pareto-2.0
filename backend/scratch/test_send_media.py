import base64
import httpx

with open("scratch/test.png", "rb") as f:
    b64_data = base64.b64encode(f.read()).decode("utf-8")

url = "http://localhost:8080/message/sendMedia/guilhermina"
headers = {
    "apikey": "pareto_evolution_secret_key_2026",
    "Content-Type": "application/json"
}

# Evolution API v2 root media payload
payload = {
    "number": "557798126238",
    "mediatype": "image",
    "caption": "🖼️ *Teste de Envio de Print/Dashboard via WhatsApp!*",
    "media": b64_data,
    "fileName": "dashboard.png"
}

r = httpx.post(url, json=payload, headers=headers, timeout=30.0)
print("STATUS:", r.status_code)
print("RESP:", r.text[:500])
