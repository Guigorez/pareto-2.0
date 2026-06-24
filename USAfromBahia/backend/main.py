from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pypdf import PdfReader
import re
from decimal import Decimal
import io

app = FastAPI()

# Permite acesso do frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Ajuste para ["http://localhost:3000"] em prod
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Regex patterns
LINE_REGEX = re.compile(r"(\d{2}/\d{2}/\d{2})((?:(?!\d{2}/\d{2}/\d{2}).)*?)(-?[\d,]+\.\d{2})(?=\d{2}/\d{2}/\d{2}|Total|Subtotal|Card account|$)")
ACCOUNT_REGEX = re.compile(r"Account number:\s*([\d\s]+)")

# Categorias Base
CATEGORY_MAPPING = {
    "ZELLE PAYMENT FROM": "Services Income",
    "ZELLE PAYMENT TO LMPC": "Rent Expense",
    "CHICK-FIL-A": "Meals and Entertainment",
    "COSTCO": "Supplies",
    "WAL-MART": "Supplies",
    "BURLINGTON": "Supplies",
}

def suggest_category(description):
    desc_upper = description.upper()
    for keyword, category in CATEGORY_MAPPING.items():
        if keyword in desc_upper:
            return category
    return "Uncategorized"

def extract_name(description):
    zelle_match = re.search(r"Zelle payment (?:from|to)\s+(.*?)(?:\s+for\s+|\s+Conf#)", description, re.IGNORECASE)
    if zelle_match:
        return zelle_match.group(1).strip()
    return ""

def parse_decimal(value_str):
    clean = value_str.replace(",", "")
    return float(Decimal(clean))

@app.post("/api/upload")
async def upload_pdf(file: UploadFile = File(...)):
    contents = await file.read()
    reader = PdfReader(io.BytesIO(contents))
    
    transactions = []
    detected_account = "4425"
    
    for page in reader.pages:
        text = page.extract_text()
        if not text:
            continue
            
        text = " ".join(text.split())
        
        acc_match = ACCOUNT_REGEX.search(text)
        if acc_match:
            digits_only = acc_match.group(1).replace(" ", "")
            if len(digits_only) >= 4:
                detected_account = digits_only[-4:]
                
        for match in LINE_REGEX.finditer(text):
            date_str = match.group(1).strip()
            desc_str = match.group(2).strip()
            amount_str = match.group(3).strip()
            
            desc_str = re.sub(r"^(DateDescription Amount|Deposits and other credits|Withdrawals and other debits|- continued|Card account # [\dX ]+)", "", desc_str).strip()
            
            if len(desc_str) > 200 or "Daily ledger balances" in desc_str or "Monthly Fee waiver" in desc_str:
                continue
                
            amount = parse_decimal(amount_str)
            
            parts = date_str.split("/")
            if len(parts) == 3:
                date_formatted = f"{parts[0]}/{parts[1]}/20{parts[2]}"
            else:
                date_formatted = date_str
                
            category = suggest_category(desc_str)
            name = extract_name(desc_str)
            
            # Geramos um ID único temporário
            txn_id = f"{date_formatted}-{amount}-{len(transactions)}"
            
            transactions.append({
                "id": txn_id,
                "date": date_formatted,
                "description": desc_str,
                "amount": amount,
                "category": category,
                "name": name
            })
            
    return {
        "account_number": f"BOFA - {detected_account}",
        "transactions": transactions
    }
