import sys
import re
from pypdf import PdfReader

# Regex to find Date, Description, Amount
PATTERN = re.compile(r"(\d{2}/\d{2}/\d{2})(.*?)(-?[\d,]+\.\d{2})(?=\d{2}/\d{2}/\d{2}|$)")

def dump_pdf(file_path):
    reader = PdfReader(file_path)
    for i, page in enumerate(reader.pages):
        text = page.extract_text()
        text = " ".join(text.split()) # compress all whitespace
        for match in PATTERN.finditer(text):
            print("MATCH:", match.groups())

if __name__ == "__main__":
    dump_pdf(sys.argv[1])
