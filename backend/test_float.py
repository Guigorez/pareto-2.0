from pydantic import BaseModel

class Item(BaseModel):
    unit_fob: float

try:
    Item(unit_fob="")
    print("Success")
except Exception as e:
    print(e)
