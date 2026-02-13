
import sys
import os
import sqlalchemy
import sqlalchemy.orm

print(f"Python executable: {sys.executable}")
print(f"SQLAlchemy version: {sqlalchemy.__version__}")
print(f"SQLAlchemy file: {sqlalchemy.__file__}")

try:
    from sqlalchemy.orm import DeclarativeBase
    print("Success: DeclarativeBase imported.")
except ImportError as e:
    print(f"Failure: {e}")
    print(f"sqlalchemy.orm dir: {dir(sqlalchemy.orm)}")
