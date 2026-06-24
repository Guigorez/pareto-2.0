import os
import re
import csv
import argparse
from pypdf import PdfReader
from decimal import Decimal

# Expressão regular para encontrar transações (Data, Descrição, Valor)
# Evitamos que a descrição contenha outra data usando `(?:(?!\d{2}/\d{2}/\d{2}).)*?`
# E garantimos que o valor é seguido por uma data, Total, Subtotal, ou fim de string.
LINE_REGEX = re.compile(r"(\d{2}/\d{2}/\d{2})((?:(?!\d{2}/\d{2}/\d{2}).)*?)(-?[\d,]+\.\d{2})(?=\d{2}/\d{2}/\d{2}|Total|Subtotal|Card account|$)")

# Mapeamento configurável de palavras-chave na descrição para as categorias (Contrapartida)
CATEGORY_MAPPING = {
    "ZELLE PAYMENT FROM": "Services Income",
    "ZELLE PAYMENT TO LMPC": "Rent Expense",
    "CHICK-FIL-A": "Meals and Entertainment",
    "COSTCO": "Supplies",
    "WAL-MART": "Supplies",
    "BURLINGTON": "Supplies",
    # Você pode adicionar mais palavras-chave e categorias aqui
}

def normalize_text(text):
    return " ".join(text.split())

def suggest_category(description):
    desc_upper = description.upper()
    for keyword, category in CATEGORY_MAPPING.items():
        if keyword in desc_upper:
            return category
    return "Uncategorized"  # Categoria padrão se não encontrar palavra-chave

def extract_name(description):
    """Tenta extrair o nome da pessoa/empresa da descrição (ex: Zelle)."""
    # Ex: Zelle payment from HORTENCIA TORRES Conf#...
    # Ex: Zelle payment to LMPC INVESTMENT LLC Conf#...
    # Ex: Zelle payment from WOLVES PRO LLC for "algo"...
    zelle_match = re.search(r"Zelle payment (?:from|to)\s+(.*?)(?:\s+for\s+|\s+Conf#)", description, re.IGNORECASE)
    if zelle_match:
        return zelle_match.group(1).strip()
        
    return ""

def parse_decimal(value_str):
    clean = value_str.replace(",", "")
    return Decimal(clean)

def extract_transactions(pdf_path):
    reader = PdfReader(pdf_path)
    transactions = []
    detected_account = "4425" # fallback padrão
    
    # Regex para pegar a sequência de dígitos do Account Number
    account_regex = re.compile(r"Account number:\s*([\d\s]+)")
    
    for page in reader.pages:
        text = page.extract_text()
        if not text:
            continue
            
        text = " ".join(text.split())  # comprime os espacos
        
        # Tenta detectar a conta na página (geralmente está na página 1)
        acc_match = account_regex.search(text)
        if acc_match:
            digits_only = acc_match.group(1).replace(" ", "")
            if len(digits_only) >= 4:
                detected_account = digits_only[-4:]
        
        for match in LINE_REGEX.finditer(text):
            date_str = match.group(1).strip()
            desc_str = match.group(2).strip()
            amount_str = match.group(3).strip()
            
            # Algumas limpezas na descrição que pode conter lixo no início
            desc_str = re.sub(r"^(DateDescription Amount|Deposits and other credits|Withdrawals and other debits|- continued|Card account # [\dX ]+)", "", desc_str).strip()
            
            # Evita capturar lixo do rodapé do extrato (ex: Daily ledger balances)
            if len(desc_str) > 200 or "Daily ledger balances" in desc_str or "Monthly Fee waiver" in desc_str:
                continue
            
            amount = parse_decimal(amount_str)
            # Formatar a data de MM/DD/YY para M/D/YYYY ou MM/DD/YYYY
            parts = date_str.split("/")
            if len(parts) == 3:
                date_formatted = f"{parts[0]}/{parts[1]}/20{parts[2]}"
            else:
                date_formatted = date_str
                
            transactions.append({
                "date": date_formatted,
                "description": desc_str,
                "amount": amount
            })
                
    return transactions, detected_account

def generate_journal_entries(transactions, bank_account, start_journal_no, output_csv):
    # Colunas exigidas pelo Quickbooks
    fieldnames = [
        "*JournalNo", "*JournalDate", "*AccountName", "*Debits", "*Credits",
        "Description", "Name", "Currency", "Location", "Class"
    ]
    
    with open(output_csv, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        
        journal_no = start_journal_no
        
        for txn in transactions:
            amount = txn["amount"]
            abs_amount = abs(amount)
            category = suggest_category(txn["description"])
            extracted_name = extract_name(txn["description"])
            
            # Linha 1: Conta Bancária (Bank Account)
            bank_row = {
                "*JournalNo": journal_no,
                "*JournalDate": txn["date"],
                "*AccountName": bank_account,
                "Description": txn["description"],
                "Name": extracted_name,
                "Currency": "", "Location": "", "Class": ""
            }
            
            # Linha 2: Contrapartida (Offset Category)
            category_row = {
                "*JournalNo": journal_no,
                "*JournalDate": txn["date"],
                "*AccountName": category,
                "Description": txn["description"],
                "Name": extracted_name,
                "Currency": "", "Location": "", "Class": ""
            }
            
            # Aplicando a lógica de Débito/Crédito:
            if amount >= 0:
                # Depósito (Income): Débito no Banco, Crédito na Receita
                bank_row["*Debits"] = abs_amount
                bank_row["*Credits"] = ""
                category_row["*Debits"] = ""
                category_row["*Credits"] = abs_amount
            else:
                # Retirada (Expense): Crédito no Banco, Débito na Despesa
                bank_row["*Debits"] = ""
                bank_row["*Credits"] = abs_amount
                category_row["*Debits"] = abs_amount
                category_row["*Credits"] = ""
                
            writer.writerow(bank_row)
            writer.writerow(category_row)
            
            journal_no += 1

def main():
    parser = argparse.ArgumentParser(description="Extrai transacoes do PDF do Bank of America para CSV de Journal Entries.")
    parser.add_argument("pdf_file", help="Caminho para o arquivo PDF do extrato.")
    parser.add_argument("--start-no", type=int, default=1, help="Numero inicial do JournalNo (padrao: 1).")
    parser.add_argument("--bank-account", type=str, default=None, help="Nome da conta bancaria no CSV. Se nao informado, ele auto-detecta pelo PDF (ex: BOFA - 4425).")
    parser.add_argument("--output", type=str, help="Caminho do arquivo CSV de saida (padrao: gera um com o mesmo nome do PDF).")
    
    args = parser.parse_args()
    
    if not os.path.exists(args.pdf_file):
        print(f"Erro: Arquivo '{args.pdf_file}' nao encontrado.")
        return
        
    output_csv = args.output
    if not output_csv:
        base, _ = os.path.splitext(args.pdf_file)
        output_csv = f"{base}_journal_entries.csv"
        
    print(f"Lendo extrato: {args.pdf_file}")
    transactions, auto_account = extract_transactions(args.pdf_file)
    
    if not transactions:
        print("Nenhuma transacao encontrada no arquivo. Verifique o formato do PDF.")
        return
        
    final_bank_account = args.bank_account if args.bank_account else f"BOFA - {auto_account}"
        
    print(f"{len(transactions)} transacoes encontradas.")
    print(f"Conta Bancária Detectada: {final_bank_account}")
    print(f"Gerando arquivo CSV: {output_csv} (JournalNo iniciando em {args.start_no})")
    
    generate_journal_entries(transactions, final_bank_account, args.start_no, output_csv)
    
    print("Processamento concluido com sucesso!")

if __name__ == "__main__":
    main()
