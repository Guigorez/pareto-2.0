import os
import httpx
from dotenv import load_dotenv

class WhatsAppService:
    def __init__(self, api_url: str = None, api_key: str = None, instance: str = None, to_number: str = None):
        # Carrega o .env dinamicamente com override=True para obter variáveis sem precisar reiniciar o backend
        _env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), ".env")
        if os.path.exists(_env_path):
            load_dotenv(_env_path, override=True)
            
        # Suporta Evolution API, WPPConnect, Z-API, Baileys, etc.
        self.api_url = (api_url or os.getenv("WHATSAPP_API_URL", "http://localhost:8080")).rstrip("/")
        self.api_key = api_key or os.getenv("WHATSAPP_API_KEY") or os.getenv("WHATSAPP_TOKEN", "")
        self.instance = instance or os.getenv("WHATSAPP_INSTANCE", "guilhermina")
        self.to_number = to_number or os.getenv("WHATSAPP_TO") or os.getenv("WHATSAPP_NUMBER") or os.getenv("WHATSAPP_CHAT_ID")
        
    async def send_message(self, text: str) -> bool:
        success, _ = await self.send_message_detailed(text)
        return success

    async def send_message_detailed(self, text: str) -> tuple[bool, str]:
        if not self.to_number:
            msg = "Número/Grupo de destino (WHATSAPP_TO ou WHATSAPP_NUMBER) não configurado no ambiente (.env)."
            print(f"[WhatsAppService] {msg}")
            return False, msg
            
        # Constrói a URL dependendo do provedor (padrão Evolution API / WPPConnect)
        if "send-text" in self.api_url or "z-api" in self.api_url:
            url = self.api_url
        else:
            # Padrão Evolution API v1/v2: /message/sendText/{instance}
            url = f"{self.api_url}/message/sendText/{self.instance}"
            
        headers = {
            "Content-Type": "application/json"
        }
        if self.api_key:
            headers["apikey"] = self.api_key
            headers["Authorization"] = f"Bearer {self.api_key}"
            headers["Client-Token"] = self.api_key
            
        success_all = True
        msgs = []
        
        target_numbers = [n.strip() for n in self.to_number.split(",")]
        
        for number in target_numbers:
            if not number:
                continue
                
            payload = {
                "number": number,
                "phone": number,
                "chatId": number,
                "textMessage": {"text": text},
                "text": text,
                "message": text
            }
            
            try:
                async with httpx.AsyncClient() as client:
                    response = await client.post(url, json=payload, headers=headers, timeout=35.0)
                    if response.status_code >= 400:
                        msg = f"Erro da API WhatsApp ({response.status_code}) para {number}: {response.text[:200]}"
                        print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                        success_all = False
                        msgs.append(msg)
                    else:
                        msg = f"Mensagem enviada com sucesso para {number}!"
                        print(f"[WhatsAppService] {msg}")
                        msgs.append(msg)
            except httpx.ConnectError:
                msg = f"Servidor do WhatsApp indisponível em '{self.api_url}'. A Evolution API / Z-API está ligada e rodando nesse endereço?"
                print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                return False, msg
            except Exception as e:
                err_str = str(e) if str(e) else repr(e)
                msg = f"Erro de conexão com o WhatsApp para {number}: {err_str}"
                print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                success_all = False
                msgs.append(msg)
        return success_all, "\n".join(msgs)

    async def send_document(self, base64_data: str, caption: str = "", filename: str = "documento.xlsx") -> tuple[bool, str]:
        import httpx
        from dotenv import load_dotenv
        import os
        load_dotenv(override=True)
        
        target_number = self.to_number or os.getenv("WHATSAPP_TO") or os.getenv("WHATSAPP_NUMBER")
        if not target_number:
            msg = "Número/Grupo de destino (WHATSAPP_TO ou WHATSAPP_NUMBER) não configurado no ambiente (.env)."
            print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
            return False, msg

        url = f"{self.api_url}/message/sendMedia/{self.instance}"
        headers = {
            "Content-Type": "application/json"
        }
        if self.api_key:
            headers["apikey"] = self.api_key
            headers["Authorization"] = f"Bearer {self.api_key}"
            headers["Client-Token"] = self.api_key

        success_all = True
        msgs = []
        
        target_numbers = [n.strip() for n in target_number.split(",")]
        
        for number in target_numbers:
            if not number:
                continue
                
            payload = {
                "number": number,
                "phone": number,
                "chatId": number,
                "mediatype": "document",
                "mimetype": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "caption": caption,
                "media": base64_data,
                "fileName": filename
            }

            try:
                async with httpx.AsyncClient() as client:
                    response = await client.post(url, json=payload, headers=headers, timeout=35.0)
                    if response.status_code >= 400:
                        msg = f"Erro da API WhatsApp ({response.status_code}) ao enviar documento para {number}: {response.text[:200]}"
                        print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                        success_all = False
                        msgs.append(msg)
                    else:
                        msg = f"Documento enviado com sucesso para {number}!"
                        print(f"[WhatsAppService] {msg}")
                        msgs.append(msg)
            except httpx.ConnectError:
                msg = f"Servidor do WhatsApp indisponível em '{self.api_url}'. A Evolution API / Z-API está ligada e rodando nesse endereço?"
                print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                return False, msg
            except Exception as e:
                err_str = str(e) if str(e) else repr(e)
                msg = f"Erro de conexão com o WhatsApp ao enviar documento para {number}: {err_str}"
                print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                success_all = False
                msgs.append(msg)
                
        return success_all, "\n".join(msgs)

    async def send_image(self, image_data: bytes, caption: str = "", filename: str = "dashboard.png") -> tuple[bool, str]:
        import base64
        import httpx
        from dotenv import load_dotenv
        import os
        load_dotenv(override=True)
        
        target_number = self.to_number or os.getenv("WHATSAPP_TO") or os.getenv("WHATSAPP_NUMBER")
        if not target_number:
            msg = "Número/Grupo de destino (WHATSAPP_TO ou WHATSAPP_NUMBER) não configurado no ambiente (.env)."
            print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
            return False, msg

        b64_data = base64.b64encode(image_data).decode("utf-8")
        url = f"{self.api_url}/message/sendMedia/{self.instance}"
        headers = {
            "Content-Type": "application/json"
        }
        if self.api_key:
            headers["apikey"] = self.api_key
            headers["Authorization"] = f"Bearer {self.api_key}"
            headers["Client-Token"] = self.api_key

        success_all = True
        msgs = []
        
        target_numbers = [n.strip() for n in target_number.split(",")]
        
        for number in target_numbers:
            if not number:
                continue
                
            payload = {
                "number": number,
                "phone": number,
                "chatId": number,
                "mediatype": "image",
                "mimetype": "image/png",
                "caption": caption,
                "media": b64_data,
                "fileName": filename
            }

            try:
                async with httpx.AsyncClient() as client:
                    response = await client.post(url, json=payload, headers=headers, timeout=35.0)
                    if response.status_code >= 400:
                        msg = f"Erro da API WhatsApp ({response.status_code}) ao enviar imagem para {number}: {response.text[:200]}"
                        print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                        success_all = False
                        msgs.append(msg)
                    else:
                        msg = f"Imagem enviada com sucesso para {number}!"
                        print(f"[WhatsAppService] {msg}")
                        msgs.append(msg)
            except httpx.ConnectError:
                msg = f"Servidor do WhatsApp indisponível em '{self.api_url}'. A Evolution API / Z-API está ligada e rodando nesse endereço?"
                print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                return False, msg
            except Exception as e:
                err_str = str(e) if str(e) else repr(e)
                msg = f"Erro de conexão com o WhatsApp ao enviar imagem para {number}: {err_str}"
                print(f"[WhatsAppService] {msg}".encode("ascii", "ignore").decode())
                success_all = False
                msgs.append(msg)

        return success_all, "\n".join(msgs)
