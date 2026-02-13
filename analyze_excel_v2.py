
import pandas as pd
import json

try:
    # Read all sheets
    xls = pd.ExcelFile('Planilha de Container Mixer.xlsx')
    
    output = {}
    
    for sheet_name in xls.sheet_names:
        df = pd.read_excel(xls, sheet_name=sheet_name)
        
        # Get columns
        columns = df.columns.tolist()
        
        # Get first 5 rows as list of dicts/records to solve json serialization
        # Handle NaN and datetime objects
        data = df.head().to_dict(orient='records')
        
        # Clean data for JSON serialization
        clean_data = []
        for row in data:
            clean_row = {}
            for k, v in row.items():
                if pd.isna(v):
                    clean_row[k] = None
                elif hasattr(v, 'isoformat'):
                    clean_row[k] = v.isoformat()
                else:
                    clean_row[k] = v
            clean_data.append(clean_row)
            
        output[sheet_name] = {
            "columns": columns,
            "sample_data": clean_data
        }
    
    with open('excel_analysis.json', 'w', encoding='utf-8') as f:
        json.dump(output, f, indent=2, ensure_ascii=False)
        
    print("Analysis saved to excel_analysis.json")
except Exception as e:
    print(f"Error: {e}")
