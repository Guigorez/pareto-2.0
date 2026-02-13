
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
        data = json.loads(df.head().to_json(orient='records', date_format='iso'))
        
        output[sheet_name] = {
            "columns": columns,
            "sample_data": data
        }
    
    print(json.dumps(output, indent=2))
except Exception as e:
    print(f"Error: {e}")
