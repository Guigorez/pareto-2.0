#!/usr/bin/env python3
"""
Script de Setup e Conexão Automática do WhatsApp (Evolution API).
Sobe o Docker do WhatsApp, cria a instância 'guilhermina' e abre o QR Code no seu navegador!
"""
import os
import sys
import time
import json
import subprocess
import webbrowser
import httpx

# Tenta configurar o stdout para UTF-8 no Windows, se falhar, usa ASCII limpo nos prints
if sys.platform.startswith("win"):
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

API_URL = "http://localhost:8080"
API_KEY = "pareto_evolution_secret_key_2026"
INSTANCE_NAME = "guilhermina"

def print_banner():
    print("=" * 60)
    print(" [PARETO 2.0] SETUP DO WHATSAPP (GUILHERMINA MEGATRON) ")
    print("=" * 60)

def find_docker_cmd():
    # Adiciona caminhos comuns de instalação do Docker no Windows/Mac/Linux ao PATH
    common_paths = [
        os.path.expanduser("~\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin"),
        "C:\\Program Files\\Docker\\Docker\\resources\\bin",
        "C:\\Program Files\\Docker\\Docker",
        "/usr/local/bin",
        "/opt/homebrew/bin"
    ]
    for p in common_paths:
        if os.path.exists(p) and p not in os.environ.get("PATH", ""):
            os.environ["PATH"] = p + os.pathsep + os.environ.get("PATH", "")

    for p in common_paths:
        exe = os.path.join(p, "docker.exe" if sys.platform.startswith("win") else "docker")
        if os.path.exists(exe):
            return exe
    return "docker"

def is_api_running():
    try:
        r = httpx.get(f"{API_URL}/instance/fetchInstances", headers={"apikey": API_KEY}, timeout=3.0)
        return r.status_code < 500
    except Exception:
        return False

def start_docker():
    print("\n[1/4] Iniciando o servidor do WhatsApp (Evolution API) no Docker...")
    docker_bin = find_docker_cmd()
    try:
        # Tenta docker compose ou docker-compose
        cmd = [docker_bin, "compose", "up", "-d", "evolution-api"]
        res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if res.returncode != 0:
            cmd = [docker_bin, "-compose", "up", "-d", "evolution-api"] if not docker_bin.endswith("exe") else [docker_bin.replace("docker.exe", "docker-compose.exe"), "up", "-d", "evolution-api"]
            res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        
        if res.returncode == 0:
            print("[SUCCESS] Docker iniciado com sucesso! Aguardando o servidor carregar (15 segundos)...")
            for i in range(15, 0, -1):
                sys.stdout.write(f"\r[WAIT] Aguardando... {i}s ")
                sys.stdout.flush()
                time.sleep(1)
            print("\n")
            return True
        else:
            print(f"[ERROR] Erro ao iniciar Docker: {res.stderr or res.stdout}")
            return False
    except Exception as e:
        print(f"[ERROR] Falha ao executar comando docker ({docker_bin}): {e}")
        return False

def get_or_create_instance():
    print(f"[2/4] Conectando com a instancia '{INSTANCE_NAME}'...")
    headers = {"apikey": API_KEY, "Content-Type": "application/json"}
    
    # 1. Verifica se a instância já existe
    try:
        r = httpx.get(f"{API_URL}/instance/fetchInstances", headers=headers, timeout=5.0)
        instances = r.json()
        exists = any(inst.get("instance", {}).get("instanceName") == INSTANCE_NAME or inst.get("name") == INSTANCE_NAME for inst in instances) if isinstance(instances, list) else False
    except Exception:
        exists = False

    if not exists:
        print(f"[INFO] Criando nova instancia '{INSTANCE_NAME}' no servidor...")
        payload = {
            "instanceName": INSTANCE_NAME,
            "qrcode": True,
            "integration": "WHATSAPP-BAILEYS"
        }
        try:
            r = httpx.post(f"{API_URL}/instance/create", headers=headers, json=payload, timeout=10.0)
            data = r.json()
            return extract_qrcode(data)
        except Exception as e:
            print(f"[ERROR] Erro ao criar instancia: {e}")
            return None
    else:
        print(f"[INFO] A instancia '{INSTANCE_NAME}' ja existe. Solicitando novo QR Code...")
        try:
            r = httpx.get(f"{API_URL}/instance/connect/{INSTANCE_NAME}", headers=headers, timeout=10.0)
            data = r.json()
            return extract_qrcode(data)
        except Exception as e:
            print(f"[ERROR] Erro ao solicitar conexao: {e}")
            return None

def extract_qrcode(data: dict):
    if not isinstance(data, dict):
        return None
    
    # Pode vir em data["qrcode"], data["hash"]["qrcode"], ou data["base64"]
    qr = data.get("qrcode") or data.get("base64")
    if isinstance(qr, dict):
        qr = qr.get("base64") or qr.get("qrcode")
    if not qr and isinstance(data.get("hash"), dict):
        qr = data["hash"].get("qrcode") or data["hash"].get("base64")
        
    return qr

def generate_and_open_html(qrcode_base64: str):
    print("[3/4] Gerando tela de conexao...")
    
    if not qrcode_base64.startswith("data:image"):
        qrcode_base64 = f"data:image/png;base64,{qrcode_base64}"
        
    html_content = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pareto 2.0 — Conectar WhatsApp</title>
    <style>
        body {{
            background: #0f172a;
            color: #f8fafc;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            margin: 0;
        }}
        .card {{
            background: #1e293b;
            border: 1px solid #334155;
            border-radius: 16px;
            padding: 32px;
            max-width: 440px;
            text-align: center;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
        }}
        .title {{
            font-size: 24px;
            font-weight: 700;
            color: #38bdf8;
            margin-bottom: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
        }}
        .subtitle {{
            color: #94a3b8;
            font-size: 14px;
            margin-bottom: 24px;
        }}
        .qr-box {{
            background: white;
            padding: 16px;
            border-radius: 12px;
            display: inline-block;
            margin-bottom: 24px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
        }}
        .qr-box img {{
            width: 260px;
            height: 260px;
            display: block;
        }}
        .steps {{
            text-align: left;
            background: #0f172a;
            padding: 16px 20px;
            border-radius: 8px;
            font-size: 13px;
            color: #cbd5e1;
            line-height: 1.6;
            margin-bottom: 20px;
        }}
        .steps b {{ color: #22c55e; }}
        .badge {{
            display: inline-block;
            background: rgba(34, 197, 94, 0.2);
            color: #4ade80;
            padding: 6px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
        }}
    </style>
</head>
<body>
    <div class="card">
        <div class="title">🤖 Guilhermina Megatron</div>
        <div class="subtitle">Conexão Automática do WhatsApp no Pareto ERP</div>
        
        <div class="qr-box">
            <img src="{qrcode_base64}" alt="QR Code WhatsApp" />
        </div>
        
        <div class="steps">
            1. Abra o <b>WhatsApp</b> no seu celular.<br>
            2. Toque em <b>Menu</b> ou <b>Configurações</b> e selecione <b>Aparelhos Conectados</b>.<br>
            3. Toque em <b>Conectar um aparelho</b>.<br>
            4. Aponte a câmera para este QR Code!
        </div>
        
        <div class="badge">🔒 Sessão salva 24/7 de forma permanente</div>
    </div>
</body>
</html>
"""
    html_path = os.path.abspath("whatsapp_qrcode.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html_content)
        
    print(f"[SUCCESS] [4/4] QR Code gerado! Abrindo automaticamente no seu navegador...")
    webbrowser.open(f"file:///{html_path}")
    print("\n" + "=" * 60)
    print("  Aponte o seu celular para a tela do navegador para logar! ")
    print("=" * 60 + "\n")

def main():
    print_banner()
    if not is_api_running():
        if not start_docker():
            print("\n[ERROR] Nao foi possivel ligar o servidor do WhatsApp. Verifique se o Docker Desktop esta aberto!")
            return
            
    qr = get_or_create_instance()
    if qr:
        generate_and_open_html(qr)
    else:
        print("\n[INFO] Nao foi possivel obter o QR Code. Pode ser que a instancia 'guilhermina' ja esteja logada e conectada ao WhatsApp!")
        print("Para verificar o status, acesse: http://localhost:8080 no navegador (API Key: pareto_evolution_secret_key_2026)")

if __name__ == "__main__":
    main()
