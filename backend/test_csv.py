def clean_line(line):
    line = line.strip()
    if line.startswith('"') and line.endswith('"'):
        # Shopee sometimes wraps the whole row in quotes and doubles inner quotes
        inner = line[1:-1]
        inner = inner.replace('""', '"')
        return inner
    return line

import csv, io
text = '"2,""Air Fryer 4,5L Digital 1400W com Visor | Sem Óleo | Assa, Frita e Reaquece | Fácil de Limpar | 127/220V [5]"",Em Andamento,Anúncio de Produto Automático,22598098387,-,GMV Max - Meta de ROAS,Todos,25/07/2025 00:00:00,Ilimitado,5489,170,3.10%,14,8.24%,8,4,4.71%,2.35%,6.25,12.50,8,4,2013.20,1037.60,50.00,40.26,20.75,2.48%,4.82%,-,-,-,0.00,0.00"'
cleaned_text = clean_line(text)
reader = csv.reader(io.StringIO(cleaned_text))
for row in reader:
    print('Columns:', len(row))
    print(row)
