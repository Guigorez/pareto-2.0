"""
SQL Safety Validator
====================
Ensures that only READ operations are passed to the database.
Blocks any mutation attempts (INSERT, UPDATE, DELETE, DROP, etc.)
"""

import re

# Forbidden SQL keywords that could mutate data
_FORBIDDEN_PATTERNS = [
    r"\bINSERT\b",
    r"\bUPDATE\b",
    r"\bDELETE\b",
    r"\bDROP\b",
    r"\bCREATE\b",
    r"\bALTER\b",
    r"\bTRUNCATE\b",
    r"\bREPLACE\b",
    r"\bMERGE\b",
    r"\bGRANT\b",
    r"\bREVOKE\b",
    r"\bATTACH\b",
    r"\bDETACH\b",
    r"--",          # SQL comment injection
    r"/\*",         # Block comment injection
]

_COMPILED_PATTERNS = [re.compile(p, re.IGNORECASE) for p in _FORBIDDEN_PATTERNS]


def is_safe_sql(sql: str) -> bool:
    """Return True if the SQL string contains no dangerous operations."""
    stripped = sql.strip()
    
    # Must start with SELECT
    if not stripped.upper().startswith("SELECT"):
        return False
    
    # Must not contain any forbidden keywords
    for pattern in _COMPILED_PATTERNS:
        if pattern.search(stripped):
            return False
    
    return True


def sanitize_sql(sql: str) -> str:
    """
    Extract a clean SQL statement from a Gemini response.
    Gemini sometimes wraps SQL in markdown code blocks.
    """
    # Remove markdown code block wrappers
    sql = re.sub(r"```sql\s*", "", sql, flags=re.IGNORECASE)
    sql = re.sub(r"```\s*", "", sql)
    
    # Take only the first statement (stop at semicolon)
    if ";" in sql:
        sql = sql.split(";")[0] + ";"
    
    return sql.strip()
