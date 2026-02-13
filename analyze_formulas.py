
import pandas as pd
import json

try:
    # Read specific sheets
    xls = pd.ExcelFile('Planilha de Container Mixer.xlsx')
    
    output = {}
    
    # 1. Analyze 'Runchen HC' - Header (Row 3) and Data/Formulas (Row 4)
    # Pandas is 0-indexed, so Row 3 is index 2, Row 4 is index 3
    df_hc = pd.read_excel(xls, sheet_name='Runchen HC', header=None)
    
    # Extract relevant rows (A-CK is columns 0 to 88)
    header_row = df_hc.iloc[2, 0:89].tolist()
    data_row = df_hc.iloc[3, 0:89].tolist()
    
    output['Runchen HC'] = {
        'headers': header_row,
        'first_row_data': data_row
    }

    # 2. Analyze 'Premissas' - Specific Columns
    # D, E, F (Indices 3, 4, 5) - Container Cost
    # H-L (Indices 7-11) - NCMs
    # S, T (Indices 18, 19) - Tax Rates
    df_premissas = pd.read_excel(xls, sheet_name='Premissas', header=None)
    
    # Extract a few rows to see the structure (e.g., rows 0-10)
    # We need to identify where the data starts, usually row 2 or 3
    prem_data = df_premissas.iloc[0:15, [3,4,5, 7,8,9,10,11, 18,19]].values.tolist()
    
    output['Premissas'] = {
        'data_sample': prem_data
    }
    
    # Save to JSON
    with open('excel_formulas_analysis.json', 'w', encoding='utf-8') as f:
        json.dump(output, f, indent=2, ensure_ascii=False)
        
    print("Formula analysis saved to excel_formulas_analysis.json")

except Exception as e:
    print(f"Error: {e}")
