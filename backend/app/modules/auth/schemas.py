from typing import List, Optional

from pydantic import BaseModel, EmailStr


# --- Token Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    email: Optional[str] = None


# --- User Schemas ---
class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    is_active: Optional[bool] = True
    is_superuser: bool = False


class UserCreate(UserBase):
    password: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    avatar_base64: Optional[str] = None


class UserRoleAssign(BaseModel):
    role_id: Optional[int] = None


class PasswordChange(BaseModel):
    old_password: str
    new_password: str


class UserResponse(UserBase):
    id: int
    role_id: Optional[int] = None
    avatar_base64: Optional[str] = None

    class Config:
        from_attributes = True


# --- Role Schemas ---
class PermissionSchema(BaseModel):
    resource: str
    can_view: bool = False
    can_edit: bool = False
    can_delete: bool = False


class RoleCreate(BaseModel):
    name: str
    description: Optional[str] = None
    permissions: List[PermissionSchema] = []


class RoleUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class PermissionResponse(PermissionSchema):
    id: int
    role_id: int

    class Config:
        from_attributes = True


class RoleResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    permissions: List[PermissionResponse] = []

    class Config:
        from_attributes = True

