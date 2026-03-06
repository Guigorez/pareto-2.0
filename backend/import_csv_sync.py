import csv
import sqlite3
from datetime import datetime

CSV_PATH = "../Controle de pagamento.csv"
DB_PATH = "pareto_app.db"

def parse_date(date_str):
    if not date_str or not date_str.strip():
        return None
    try:
        dt = datetime.strptime(date_str.strip(), "%m/%d/%Y")
        return dt.strftime("%Y-%m-%d")
    except ValueError:
        return None

def parse_amount(amount_str):
    if not amount_str or not amount_str.strip():
        return 0.0
    clean_str = amount_str.replace("\"", "").replace(",", "").strip()
    try:
        return float(clean_str)
    except ValueError:
        return 0.0

def main():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("SELECT id, name FROM companies LIMIT 1")
    company = cursor.fetchone()
    if not company:
        print("Erro: Nenhuma empresa.")
        return
        
    company_id = company[0]
    now_str = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")
    
    categories_cache = {}
    created_count = 0
    
    with open(CSV_PATH, "r", encoding="utf-8-sig") as f:
        # Strip quotes from headers if they exist
        raw_reader = csv.reader(f)
        headers = [h.strip('"\'') for h in next(raw_reader)]
        reader = csv.DictReader(f, fieldnames=headers)
        
        for row in reader:
            item = row.get("Item", "").strip()
            if not item:
                continue
                
            date_str = row.get("Date", "")
            due_date = parse_date(date_str)
            if not due_date:
                continue
                
            amount = parse_amount(row.get("Amount", ""))
            category_name = row.get("Category", "").strip()
            modelo = row.get("Modelo de Pagamento", "").strip()
            pago_str = row.get("Pago", "").strip()
            data_pgto_str = row.get("Data do Pagamento", "")
            
            is_paid = pago_str.lower() == "true"
            payment_date = parse_date(data_pgto_str) if is_paid else None
            
            # Category
            category_id = None
            if category_name:
                if category_name not in categories_cache:
                    cursor.execute("SELECT id FROM financial_categories WHERE company_id = ? AND name = ?", (company_id, category_name))
                    cat = cursor.fetchone()
                    if not cat:
                        cursor.execute(
                            "INSERT INTO financial_categories (company_id, name, color, created_at, updated_at) VALUES (?, ?, '#64748b', ?, ?)",
                            (company_id, category_name, now_str, now_str)
                        )
                        cat_id = cursor.lastrowid
                        print(f"Nova categoria: {category_name}")
                    else:
                        cat_id = cat[0]
                    categories_cache[category_name] = cat_id
                category_id = categories_cache[category_name]
            
            # Barcode / Observacao
            barcode = None
            observation = ""
            digits_only = "".join(c for c in modelo if c.isdigit())
            if len(digits_only) > 30:
                barcode = digits_only
            else:
                observation += f"Modelo de Pagamento: {modelo}. "
                
            solicitado = row.get("Solicitado?", "").strip()
            if solicitado:
                observation += f"Solicitado: {solicitado}."
                
            status = "paid" if is_paid else "pending"
            
            cursor.execute("""
                INSERT INTO financial_postings 
                (company_id, type, title, category, category_id, due_date, amount, beneficiary, barcode, observation, status, payment_date, attachments, created_at, updated_at)
                VALUES (?, 'payable', ?, '', ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)
            """, (company_id, item[:255], category_id, due_date, amount, item[:255], barcode, observation.strip(), status, payment_date, now_str, now_str))
            
            created_count += 1
            
    conn.commit()
    conn.close()
    print(f"Finalizado! {created_count} lançamentos inseridos.")

if __name__ == '__main__':
    main()
