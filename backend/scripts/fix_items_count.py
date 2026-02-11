"""
Script para corrigir items_count em vendas existentes.
Lê o campo JSON 'items' e calcula a soma das quantidades.
"""
import json
import sqlite3
from pathlib import Path

def fix_items_count():
    db_path = Path(__file__).parent.parent / "pareto_app.db"
    
    if not db_path.exists():
        print(f"Banco não encontrado: {db_path}")
        return
    
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    
    # Buscar todos os registros com items_count = 0 mas com items preenchido
    cursor.execute("""
        SELECT id, items 
        FROM sales 
        WHERE items_count = 0 
          AND items IS NOT NULL 
          AND items != '[]'
          AND items != ''
    """)
    
    records = cursor.fetchall()
    print(f"Encontrados {len(records)} registros para corrigir")
    
    if not records:
        print("Nada para corrigir.")
        conn.close()
        return
    
    updated = 0
    errors = 0
    
    for record_id, items_json in records:
        try:
            if not items_json:
                continue
                
            items = json.loads(items_json)
            if not isinstance(items, list):
                continue
            
            # Somar todas as quantidades
            total_quantity = sum(
                float(item.get("quantity", 0) or 0) 
                for item in items
            )
            
            if total_quantity > 0:
                cursor.execute(
                    "UPDATE sales SET items_count = ? WHERE id = ?",
                    (int(total_quantity), record_id)
                )
                updated += 1
                
                if updated % 1000 == 0:
                    print(f"Atualizados {updated} registros...")
                    conn.commit()
                    
        except (json.JSONDecodeError, Exception) as e:
            errors += 1
            if errors <= 5:  # Mostrar só os primeiros erros
                print(f"Erro no registro {record_id}: {e}")
    
    conn.commit()
    conn.close()
    
    print(f"\n✅ Concluído!")
    print(f"   - Registros atualizados: {updated}")
    print(f"   - Erros: {errors}")
    
    # Verificar resultado
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    cursor.execute("""
        SELECT issue_date, SUM(items_count), COUNT(*) 
        FROM sales 
        WHERE issue_date >= '2026-01-01' 
        GROUP BY issue_date 
        ORDER BY issue_date DESC 
        LIMIT 10
    """)
    print("\nÚltimos 10 dias (após correção):")
    for row in cursor.fetchall():
        print(f"  {row[0]}: items_sum={row[1]:>6}, records={row[2]}")
    conn.close()

if __name__ == "__main__":
    fix_items_count()
