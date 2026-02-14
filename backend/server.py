from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import httpx
import base64
import random
import json
from fastapi import WebSocket, WebSocketDisconnect

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'tontine_secret_key_2025_cameroon')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 168  # 7 days

# ============ TONTINE CONFIG ============
TONTINE_PLATFORM_FEE = 0.02  # 2% platform fee on premium tontines
TONTINE_SCORE_MAX = 1000
TONTINE_SCORE_INITIAL = 500
TONTINE_SCORE_ON_TIME = 15     # Points gained for on-time payment
TONTINE_SCORE_LATE = -25       # Points lost for late payment
TONTINE_SCORE_MISSED = -50     # Points lost for missed payment
TONTINE_SCORE_CONFIRM = 5      # Points gained when beneficiary confirms quickly
TONTINE_LATE_FEE_PERCENT = 0.05  # 5% late fee
TONTINE_MAX_MISSED_BEFORE_EXCLUSION = 3  # Auto-exclude after 3 missed payments
TONTINE_FREE_MEMBER_LIMIT = 10  # Free tier max members
PAYPAL_USD_XAF_RATE = 600  # 1 USD = 600 XAF (with platform margin)

app = FastAPI()
api_router = APIRouter(prefix="/api")

# ============ MODELS ============

class UserCreate(BaseModel):
    email: Optional[EmailStr] = None
    password: str
    name: str
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    role: Literal["client", "owner"] = "client"

class UserCreateWhatsApp(BaseModel):
    whatsapp: str
    password: str
    name: str
    role: Literal["client", "owner"] = "client"

class UserLogin(BaseModel):
    identifier: str
    password: str

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    email: Optional[str] = None
    whatsapp: Optional[str] = None
    name: str
    phone: Optional[str] = None
    picture: Optional[str] = None
    role: str
    kyc_status: str
    created_at: str

class KYCSubmit(BaseModel):
    id_card_front: str
    id_card_back: str
    selfie: str

# ============ AUTH HELPERS ============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("session_token")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ")[1]

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")

        session = await db.user_sessions.find_one({"user_id": user_id, "session_token": token}, {"_id": 0})
        if not session:
            raise HTTPException(status_code=401, detail="Session not found")

        expires_at = session.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="Session expired")

        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_admin_user(request: Request) -> dict:
    user = await get_current_user(request)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ============ AUTH ROUTES ============

def normalize_phone(phone: str) -> str:
    if not phone:
        return None
    cleaned = ''.join(c for c in phone if c.isdigit() or c == '+')
    if cleaned.startswith('237') and not cleaned.startswith('+'):
        cleaned = '+' + cleaned
    elif cleaned.startswith('6') and len(cleaned) == 9:
        cleaned = '+237' + cleaned
    return cleaned

@api_router.post("/auth/register")
async def register(user_data: UserCreate, response: Response):
    if not user_data.email and not user_data.whatsapp:
        raise HTTPException(status_code=400, detail="Email or WhatsApp number required")

    whatsapp = normalize_phone(user_data.whatsapp) if user_data.whatsapp else None

    if user_data.email:
        existing = await db.users.find_one({"email": user_data.email}, {"_id": 0})
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")

    if whatsapp:
        existing = await db.users.find_one({"whatsapp": whatsapp}, {"_id": 0})
        if existing:
            raise HTTPException(status_code=400, detail="WhatsApp number already registered")

    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed_pw = hash_password(user_data.password)

    user_doc = {
        "user_id": user_id,
        "email": user_data.email,
        "whatsapp": whatsapp,
        "password": hashed_pw,
        "name": user_data.name,
        "phone": user_data.phone or whatsapp,
        "picture": None,
        "role": user_data.role,
        "kyc_status": "not_submitted",
        "whatsapp_verified": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    await db.users.insert_one(user_doc)

    token = create_token(user_id)
    session_doc = {
        "user_id": user_id,
        "session_token": token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.user_sessions.insert_one(session_doc)

    response.set_cookie(
        key="session_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_HOURS * 3600,
        path="/"
    )

    user_response = {k: v for k, v in user_doc.items() if k != "_id" and k != "password"}
    return {"user": user_response, "token": token}

@api_router.post("/auth/register/whatsapp")
async def register_whatsapp(user_data: UserCreateWhatsApp, response: Response):
    whatsapp = normalize_phone(user_data.whatsapp)
    if not whatsapp:
        raise HTTPException(status_code=400, detail="Valid WhatsApp number required")

    existing = await db.users.find_one({"whatsapp": whatsapp}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="WhatsApp number already registered")

    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed_pw = hash_password(user_data.password)

    user_doc = {
        "user_id": user_id,
        "email": None,
        "whatsapp": whatsapp,
        "password": hashed_pw,
        "name": user_data.name,
        "phone": whatsapp,
        "picture": None,
        "role": user_data.role,
        "kyc_status": "not_submitted",
        "whatsapp_verified": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    await db.users.insert_one(user_doc)

    token = create_token(user_id)
    session_doc = {
        "user_id": user_id,
        "session_token": token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.user_sessions.insert_one(session_doc)

    response.set_cookie(
        key="session_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_HOURS * 3600,
        path="/"
    )

    user_response = {k: v for k, v in user_doc.items() if k != "_id" and k != "password"}
    return {"user": user_response, "token": token}

@api_router.post("/auth/login")
async def login(credentials: UserLogin, response: Response):
    identifier = credentials.identifier.strip()
    normalized_phone = normalize_phone(identifier)

    if '@' in identifier:
        user = await db.users.find_one({"email": identifier}, {"_id": 0})
    else:
        user = await db.users.find_one({"whatsapp": normalized_phone}, {"_id": 0})
        if not user:
            user = await db.users.find_one({"phone": normalized_phone}, {"_id": 0})

    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if not user.get("password") or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_token(user["user_id"])

    session_doc = {
        "user_id": user["user_id"],
        "session_token": token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.user_sessions.update_one(
        {"user_id": user["user_id"]},
        {"$set": session_doc},
        upsert=True
    )

    response.set_cookie(
        key="session_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_HOURS * 3600,
        path="/"
    )

    user_response = {k: v for k, v in user.items() if k != "password"}
    return {"user": user_response, "token": token}

@api_router.post("/auth/session")
async def exchange_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")

    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")

    async with httpx.AsyncClient() as client_http:
        try:
            emergent_response = await client_http.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_id}
            )
            if emergent_response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")

            user_data = emergent_response.json()
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Auth service error: {str(e)}")

    existing_user = await db.users.find_one({"email": user_data["email"]}, {"_id": 0})

    if existing_user:
        user_id = existing_user["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {
                "name": user_data.get("name", existing_user.get("name")),
                "picture": user_data.get("picture", existing_user.get("picture"))
            }}
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": user_data["email"],
            "password": None,
            "name": user_data.get("name", ""),
            "phone": None,
            "picture": user_data.get("picture"),
            "role": "client",
            "kyc_status": "not_submitted",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user_doc)

    token = create_token(user_id)
    session_doc = {
        "user_id": user_id,
        "session_token": token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.user_sessions.update_one(
        {"user_id": user_id},
        {"$set": session_doc},
        upsert=True
    )

    response.set_cookie(
        key="session_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_HOURS * 3600,
        path="/"
    )

    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password": 0})
    return {"user": user, "token": token}

@api_router.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    user_copy = {k: v for k, v in user.items() if k != "password"}
    return user_copy

@api_router.post("/auth/logout")
async def logout(response: Response, user: dict = Depends(get_current_user)):
    await db.user_sessions.delete_one({"user_id": user["user_id"]})
    response.delete_cookie("session_token", path="/")
    return {"message": "Logged out successfully"}

# ============ KYC ROUTES ============

@api_router.post("/kyc/submit")
async def submit_kyc(kyc_data: KYCSubmit, user: dict = Depends(get_current_user)):
    if user.get("kyc_status") == "verified":
        raise HTTPException(status_code=400, detail="KYC already verified")

    kyc_id = f"kyc_{uuid.uuid4().hex[:12]}"
    kyc_doc = {
        "kyc_id": kyc_id,
        "user_id": user["user_id"],
        "id_card_front": kyc_data.id_card_front,
        "id_card_back": kyc_data.id_card_back,
        "selfie": kyc_data.selfie,
        "status": "pending",
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "reviewed_at": None,
        "reviewed_by": None,
        "rejection_reason": None
    }

    await db.kyc_submissions.insert_one(kyc_doc)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"kyc_status": "pending"}})

    return {"message": "KYC submitted successfully", "kyc_id": kyc_id}

@api_router.get("/kyc/status")
async def get_kyc_status(user: dict = Depends(get_current_user)):
    kyc = await db.kyc_submissions.find_one({"user_id": user["user_id"]}, {"_id": 0, "id_card_front": 0, "id_card_back": 0, "selfie": 0})
    return {"kyc_status": user.get("kyc_status", "not_submitted"), "submission": kyc}

# ============ ADMIN ROUTES ============

@api_router.get("/admin/users")
async def admin_get_users(skip: int = 0, limit: int = 50, admin: dict = Depends(get_admin_user)):
    users = await db.users.find({}, {"_id": 0, "password": 0}).skip(skip).limit(limit).to_list(limit)
    total = await db.users.count_documents({})
    return {"users": users, "total": total}

@api_router.get("/admin/kyc/pending")
async def admin_get_pending_kyc(admin: dict = Depends(get_admin_user)):
    kyc_list = await db.kyc_submissions.find({"status": "pending"}, {"_id": 0}).to_list(100)
    return kyc_list

@api_router.get("/admin/kyc/{kyc_id}")
async def admin_get_kyc_detail(kyc_id: str, admin: dict = Depends(get_admin_user)):
    kyc = await db.kyc_submissions.find_one({"kyc_id": kyc_id}, {"_id": 0})
    if not kyc:
        raise HTTPException(status_code=404, detail="KYC submission not found")
    user = await db.users.find_one({"user_id": kyc["user_id"]}, {"_id": 0, "password": 0})
    return {"kyc": kyc, "user": user}

@api_router.post("/admin/kyc/{kyc_id}/approve")
async def admin_approve_kyc(kyc_id: str, admin: dict = Depends(get_admin_user)):
    kyc = await db.kyc_submissions.find_one({"kyc_id": kyc_id}, {"_id": 0})
    if not kyc:
        raise HTTPException(status_code=404, detail="KYC submission not found")
    await db.kyc_submissions.update_one(
        {"kyc_id": kyc_id},
        {"$set": {"status": "verified", "reviewed_at": datetime.now(timezone.utc).isoformat(), "reviewed_by": admin["user_id"]}}
    )
    await db.users.update_one({"user_id": kyc["user_id"]}, {"$set": {"kyc_status": "verified"}})
    return {"message": "KYC approved"}

@api_router.post("/admin/kyc/{kyc_id}/reject")
async def admin_reject_kyc(kyc_id: str, request: Request, admin: dict = Depends(get_admin_user)):
    body = await request.json()
    reason = body.get("reason", "Documents non conformes")
    kyc = await db.kyc_submissions.find_one({"kyc_id": kyc_id}, {"_id": 0})
    if not kyc:
        raise HTTPException(status_code=404, detail="KYC submission not found")
    await db.kyc_submissions.update_one(
        {"kyc_id": kyc_id},
        {"$set": {"status": "rejected", "reviewed_at": datetime.now(timezone.utc).isoformat(), "reviewed_by": admin["user_id"], "rejection_reason": reason}}
    )
    await db.users.update_one({"user_id": kyc["user_id"]}, {"$set": {"kyc_status": "rejected"}})
    return {"message": "KYC rejected"}

@api_router.get("/admin/stats")
async def admin_get_stats(admin: dict = Depends(get_admin_user)):
    total_users = await db.users.count_documents({})
    total_tontines = await db.tontines.count_documents({})
    active_tontines = await db.tontines.count_documents({"status": "active"})
    total_members = await db.tontine_members.count_documents({})
    pending_kyc = await db.kyc_submissions.count_documents({"status": "pending"})

    confirmed = await db.contributions.find({"status": "confirmed"}, {"_id": 0, "amount": 1}).to_list(10000)
    total_volume = sum(c["amount"] for c in confirmed)

    return {
        "total_users": total_users,
        "total_tontines": total_tontines,
        "active_tontines": active_tontines,
        "total_members": total_members,
        "total_volume": total_volume,
        "pending_kyc": pending_kyc
    }

@api_router.put("/admin/users/{user_id}/role")
async def admin_update_user_role(user_id: str, request: Request, admin: dict = Depends(get_admin_user)):
    body = await request.json()
    new_role = body.get("role")
    if new_role not in ["client", "owner", "admin"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": new_role}})
    return {"message": "Role updated"}


# ============================================================
# MODULE TONTINE - 9 MODULES
# ============================================================

# ============ MODULE 1: TONTINE GROUPS ============

class TontineCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    contribution_amount: float
    frequency: Literal["weekly", "biweekly", "monthly"] = "monthly"
    max_members: int
    start_date: str
    rules: Optional[str] = ""
    draw_method: Literal["random", "sequential", "auction"] = "sequential"
    is_premium: bool = False

class TontineUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    rules: Optional[str] = None
    contribution_amount: Optional[float] = None

@api_router.post("/tontine/create")
async def create_tontine(tontine: TontineCreate, user: dict = Depends(get_current_user)):
    if tontine.max_members > TONTINE_FREE_MEMBER_LIMIT and not tontine.is_premium:
        tontine.is_premium = True

    tontine_id = f"ton_{uuid.uuid4().hex[:12]}"
    invite_code = uuid.uuid4().hex[:8].upper()

    tontine_doc = {
        "tontine_id": tontine_id,
        "name": tontine.name,
        "description": tontine.description,
        "organizer_id": user["user_id"],
        "organizer_name": user.get("name", ""),
        "contribution_amount": tontine.contribution_amount,
        "frequency": tontine.frequency,
        "max_members": tontine.max_members,
        "current_members": 1,
        "start_date": tontine.start_date,
        "rules": tontine.rules,
        "draw_method": tontine.draw_method,
        "is_premium": tontine.is_premium,
        "invite_code": invite_code,
        "status": "recruiting",
        "current_cycle": 0,
        "total_cycles": tontine.max_members,
        "current_beneficiary_id": None,
        "payout_order": [],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.tontines.insert_one(tontine_doc)

    member_doc = {
        "member_id": f"mem_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "user_id": user["user_id"],
        "name": user.get("name", ""),
        "phone": user.get("phone") or user.get("whatsapp", ""),
        "role": "organizer",
        "status": "active",
        "joined_at": datetime.now(timezone.utc).isoformat(),
        "total_contributed": 0,
        "total_received": 0,
        "on_time_count": 0,
        "late_count": 0,
        "missed_count": 0
    }
    await db.tontine_members.insert_one(member_doc)

    existing_score = await db.tontine_scores.find_one({"user_id": user["user_id"]})
    if not existing_score:
        await db.tontine_scores.insert_one({
            "user_id": user["user_id"],
            "score": TONTINE_SCORE_INITIAL,
            "total_tontines": 1,
            "total_contributions": 0,
            "on_time_rate": 100.0,
            "history": [],
            "updated_at": datetime.now(timezone.utc).isoformat()
        })
    else:
        await db.tontine_scores.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"total_tontines": 1}}
        )

    return {**tontine_doc, "invite_link": f"/tontine/join/{invite_code}"}


@api_router.get("/tontine/my-tontines")
async def get_my_tontines(user: dict = Depends(get_current_user)):
    memberships = await db.tontine_members.find(
        {"user_id": user["user_id"], "status": {"$ne": "excluded"}},
        {"_id": 0}
    ).to_list(100)

    tontine_ids = [m["tontine_id"] for m in memberships]
    tontines = await db.tontines.find(
        {"tontine_id": {"$in": tontine_ids}},
        {"_id": 0}
    ).to_list(100)

    role_map = {m["tontine_id"]: m["role"] for m in memberships}
    for t in tontines:
        t["my_role"] = role_map.get(t["tontine_id"], "member")

    return tontines


@api_router.get("/tontine/{tontine_id}")
async def get_tontine(tontine_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")

    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    tontine["is_member"] = member is not None
    tontine["my_role"] = member["role"] if member else None

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "status": {"$ne": "excluded"}},
        {"_id": 0}
    ).to_list(100)
    tontine["members"] = members

    return tontine


@api_router.post("/tontine/join/{invite_code}")
async def join_tontine(invite_code: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"invite_code": invite_code}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Code d'invitation invalide")

    if tontine["status"] != "recruiting":
        raise HTTPException(status_code=400, detail="Cette tontine n'accepte plus de membres")

    if tontine["current_members"] >= tontine["max_members"]:
        raise HTTPException(status_code=400, detail="Tontine complete")

    existing = await db.tontine_members.find_one(
        {"tontine_id": tontine["tontine_id"], "user_id": user["user_id"]}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Vous etes deja membre")

    member_doc = {
        "member_id": f"mem_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine["tontine_id"],
        "user_id": user["user_id"],
        "name": user.get("name", ""),
        "phone": user.get("phone") or user.get("whatsapp", ""),
        "role": "member",
        "status": "active",
        "joined_at": datetime.now(timezone.utc).isoformat(),
        "total_contributed": 0,
        "total_received": 0,
        "on_time_count": 0,
        "late_count": 0,
        "missed_count": 0
    }
    await db.tontine_members.insert_one(member_doc)

    new_count = tontine["current_members"] + 1
    update = {"$set": {"current_members": new_count}}
    if new_count >= tontine["max_members"]:
        update["$set"]["status"] = "active"

    await db.tontines.update_one({"tontine_id": tontine["tontine_id"]}, update)

    existing_score = await db.tontine_scores.find_one({"user_id": user["user_id"]})
    if not existing_score:
        await db.tontine_scores.insert_one({
            "user_id": user["user_id"],
            "score": TONTINE_SCORE_INITIAL,
            "total_tontines": 1,
            "total_contributions": 0,
            "on_time_rate": 100.0,
            "history": [],
            "updated_at": datetime.now(timezone.utc).isoformat()
        })
    else:
        await db.tontine_scores.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"total_tontines": 1}}
        )

    return {"message": f"Bienvenue dans la tontine '{tontine['name']}'!", "tontine_id": tontine["tontine_id"]}


@api_router.delete("/tontine/{tontine_id}/members/{target_user_id}")
async def remove_member(tontine_id: str, target_user_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")
    if tontine["organizer_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut retirer un membre")

    await db.tontine_members.update_one(
        {"tontine_id": tontine_id, "user_id": target_user_id},
        {"$set": {"status": "removed"}}
    )
    await db.tontines.update_one(
        {"tontine_id": tontine_id},
        {"$inc": {"current_members": -1}}
    )
    return {"message": "Membre retire"}


# ============ MODULE 2: CONTRIBUTIONS ============

class ContributionCreate(BaseModel):
    payment_method: Literal["orange_money", "mtn_momo", "paypal"]
    phone_number: Optional[str] = None

class ContributionProof(BaseModel):
    proof_screenshot: str
    transaction_id: Optional[str] = None

@api_router.post("/tontine/{tontine_id}/contribute")
async def initiate_contribution(tontine_id: str, data: ContributionCreate, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")

    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Vous n'etes pas membre actif")

    existing = await db.contributions.find_one({
        "tontine_id": tontine_id,
        "user_id": user["user_id"],
        "cycle": tontine["current_cycle"],
        "status": {"$in": ["pending", "proof_submitted", "confirmed"]}
    })
    if existing:
        raise HTTPException(status_code=400, detail="Vous avez deja contribue pour ce cycle")

    beneficiary_id = tontine.get("current_beneficiary_id")
    beneficiary_phone = None
    beneficiary_name = None
    if beneficiary_id:
        beneficiary = await db.users.find_one({"user_id": beneficiary_id}, {"_id": 0})
        if beneficiary:
            beneficiary_phone = beneficiary.get("phone") or beneficiary.get("whatsapp")
            beneficiary_name = beneficiary.get("name", "")

    contribution_id = f"ctr_{uuid.uuid4().hex[:12]}"
    amount = tontine["contribution_amount"]

    contribution_doc = {
        "contribution_id": contribution_id,
        "tontine_id": tontine_id,
        "user_id": user["user_id"],
        "user_name": user.get("name", ""),
        "cycle": tontine["current_cycle"],
        "beneficiary_id": beneficiary_id,
        "beneficiary_name": beneficiary_name,
        "amount": amount,
        "late_fee": 0,
        "total_amount": amount,
        "payment_method": data.payment_method,
        "phone_number": data.phone_number,
        "beneficiary_phone": beneficiary_phone,
        "status": "pending",
        "proof_screenshot": None,
        "transaction_id": None,
        "is_late": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "confirmed_at": None
    }
    await db.contributions.insert_one(contribution_doc)

    if data.payment_method in ("orange_money", "mtn_momo"):
        target_phone = beneficiary_phone or "Non defini"
        operator = "Orange Money" if data.payment_method == "orange_money" else "MTN Mobile Money"
        clean_phone = (beneficiary_phone or "").replace("+237", "").replace(" ", "")
        ussd_link = f"tel:*126*1*{clean_phone}*{int(amount)}#" if clean_phone else None

        return {
            "contribution_id": contribution_id,
            "method": data.payment_method,
            "amount": amount,
            "currency": "XAF",
            "beneficiary_name": beneficiary_name,
            "beneficiary_phone": beneficiary_phone,
            "ussd_link": ussd_link,
            "instructions": (
                f"Envoyez {int(amount)} XAF a {beneficiary_name} ({target_phone}) via {operator}.\n"
                f"1. Composez *126#\n"
                f"2. Transfert d'argent\n"
                f"3. Numero: {target_phone}\n"
                f"4. Montant: {int(amount)} XAF\n"
                f"5. Confirmez avec votre PIN\n"
                f"6. Uploadez la capture d'ecran ici"
            )
        }

    elif data.payment_method == "paypal":
        usd_amount = round(amount / PAYPAL_USD_XAF_RATE, 2)
        return {
            "contribution_id": contribution_id,
            "method": "paypal",
            "amount_xaf": amount,
            "amount_usd": usd_amount,
            "beneficiary_name": beneficiary_name,
            "note": f"Cotisation tontine '{tontine['name']}' - Cycle {tontine['current_cycle'] + 1}"
        }


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/proof")
async def upload_contribution_proof(tontine_id: str, contribution_id: str, data: ContributionProof, user: dict = Depends(get_current_user)):
    contribution = await db.contributions.find_one(
        {"contribution_id": contribution_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")
    if contribution["status"] != "pending":
        raise HTTPException(status_code=400, detail="Contribution deja traitee")

    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {
            "status": "proof_submitted",
            "proof_screenshot": data.proof_screenshot,
            "transaction_id": data.transaction_id,
            "proof_submitted_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    return {"message": "Preuve envoyee. En attente de confirmation du beneficiaire.", "status": "proof_submitted"}


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/confirm")
async def beneficiary_confirm_contribution(tontine_id: str, contribution_id: str, user: dict = Depends(get_current_user)):
    contribution = await db.contributions.find_one({"contribution_id": contribution_id}, {"_id": 0})
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})

    if (contribution.get("beneficiary_id") != user["user_id"]
            and tontine.get("organizer_id") != user["user_id"]
            and user.get("role") != "admin"):
        raise HTTPException(status_code=403, detail="Seul le beneficiaire ou l'organisateur peut confirmer")

    if contribution["status"] != "proof_submitted":
        raise HTTPException(status_code=400, detail="Aucune preuve soumise")

    now = datetime.now(timezone.utc).isoformat()
    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {"status": "confirmed", "confirmed_at": now, "confirmed_by": user["user_id"]}}
    )

    await db.tontine_members.update_one(
        {"tontine_id": tontine_id, "user_id": contribution["user_id"]},
        {"$inc": {
            "total_contributed": contribution["amount"],
            "on_time_count": 0 if contribution.get("is_late") else 1,
            "late_count": 1 if contribution.get("is_late") else 0
        }}
    )

    if contribution.get("beneficiary_id"):
        await db.tontine_members.update_one(
            {"tontine_id": tontine_id, "user_id": contribution["beneficiary_id"]},
            {"$inc": {"total_received": contribution["amount"]}}
        )

    score_change = TONTINE_SCORE_ON_TIME if not contribution.get("is_late") else TONTINE_SCORE_LATE
    await _update_score(contribution["user_id"], score_change, f"Cotisation cycle {contribution['cycle']+1}" + (" (en retard)" if contribution.get("is_late") else ""))
    await _update_score(user["user_id"], TONTINE_SCORE_CONFIRM, "Confirmation rapide de reception")

    return {"message": "Cotisation confirmee!", "status": "confirmed"}


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/reject")
async def beneficiary_reject_contribution(tontine_id: str, contribution_id: str, request: Request, user: dict = Depends(get_current_user)):
    body = await request.json()
    reason = body.get("reason", "Paiement non recu")

    contribution = await db.contributions.find_one({"contribution_id": contribution_id}, {"_id": 0})
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})

    if (contribution.get("beneficiary_id") != user["user_id"]
            and tontine.get("organizer_id") != user["user_id"]
            and user.get("role") != "admin"):
        raise HTTPException(status_code=403, detail="Non autorise")

    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {"status": "rejected", "rejection_reason": reason}}
    )
    return {"message": "Cotisation rejetee", "status": "rejected"}


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/paypal-confirm")
async def paypal_confirm_contribution(tontine_id: str, contribution_id: str, request: Request, user: dict = Depends(get_current_user)):
    body = await request.json()
    paypal_order_id = body.get("paypal_order_id")

    contribution = await db.contributions.find_one(
        {"contribution_id": contribution_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    now = datetime.now(timezone.utc).isoformat()
    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {"status": "confirmed", "paypal_order_id": paypal_order_id, "confirmed_at": now}}
    )

    await db.tontine_members.update_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"]},
        {"$inc": {"total_contributed": contribution["amount"], "on_time_count": 1}}
    )
    if contribution.get("beneficiary_id"):
        await db.tontine_members.update_one(
            {"tontine_id": tontine_id, "user_id": contribution["beneficiary_id"]},
            {"$inc": {"total_received": contribution["amount"]}}
        )
    await _update_score(user["user_id"], TONTINE_SCORE_ON_TIME, f"Cotisation PayPal cycle {contribution['cycle']+1}")

    return {"message": "Cotisation PayPal confirmee!", "status": "confirmed"}


@api_router.get("/tontine/{tontine_id}/contributions")
async def get_contributions(tontine_id: str, cycle: Optional[int] = None, user: dict = Depends(get_current_user)):
    query = {"tontine_id": tontine_id}
    if cycle is not None:
        query["cycle"] = cycle
    contributions = await db.contributions.find(
        query, {"_id": 0, "proof_screenshot": 0}
    ).sort("created_at", -1).to_list(500)
    return contributions


@api_router.get("/tontine/{tontine_id}/contributions/{contribution_id}/proof")
async def get_contribution_proof(tontine_id: str, contribution_id: str, user: dict = Depends(get_current_user)):
    contribution = await db.contributions.find_one({"contribution_id": contribution_id}, {"_id": 0})
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")
    return contribution


# ============ MODULE 3: TONTINE SCORE (SCHUFA) ============

async def _update_score(user_id: str, points: int, reason: str):
    score_doc = await db.tontine_scores.find_one({"user_id": user_id})
    if not score_doc:
        score_doc = {
            "user_id": user_id,
            "score": TONTINE_SCORE_INITIAL,
            "total_tontines": 0,
            "total_contributions": 0,
            "on_time_rate": 100.0,
            "history": [],
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        await db.tontine_scores.insert_one(score_doc)

    new_score = max(0, min(TONTINE_SCORE_MAX, (score_doc.get("score", TONTINE_SCORE_INITIAL) + points)))

    history_entry = {
        "date": datetime.now(timezone.utc).isoformat(),
        "points": points,
        "reason": reason,
        "new_score": new_score
    }

    await db.tontine_scores.update_one(
        {"user_id": user_id},
        {
            "$set": {"score": new_score, "updated_at": datetime.now(timezone.utc).isoformat()},
            "$push": {"history": {"$each": [history_entry], "$slice": -50}},
            "$inc": {"total_contributions": 1 if points > 0 else 0}
        }
    )
    return new_score


@api_router.get("/tontine/score/me")
async def get_my_score(user: dict = Depends(get_current_user)):
    score = await db.tontine_scores.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not score:
        return {
            "user_id": user["user_id"],
            "score": TONTINE_SCORE_INITIAL,
            "level": "Nouveau",
            "total_tontines": 0,
            "total_contributions": 0,
            "on_time_rate": 100.0,
            "history": []
        }
    score["level"] = _get_score_level(score["score"])
    return score


@api_router.get("/tontine/score/{user_id}")
async def get_user_score(user_id: str, user: dict = Depends(get_current_user)):
    score = await db.tontine_scores.find_one({"user_id": user_id}, {"_id": 0})
    if not score:
        return {"user_id": user_id, "score": TONTINE_SCORE_INITIAL, "level": "Nouveau"}
    result = {
        "user_id": user_id,
        "score": score["score"],
        "level": _get_score_level(score["score"]),
        "total_tontines": score.get("total_tontines", 0),
        "total_contributions": score.get("total_contributions", 0),
        "on_time_rate": score.get("on_time_rate", 100.0)
    }
    result["history"] = score.get("history", [])[-10:]
    return result


def _get_score_level(score: int) -> str:
    if score >= 900: return "Excellent"
    elif score >= 750: return "Tres fiable"
    elif score >= 600: return "Fiable"
    elif score >= 450: return "Moyen"
    elif score >= 300: return "Risque"
    else: return "Tres risque"


# ============ MODULE 4: AUTO-DRAW + PENALTIES ============

@api_router.post("/tontine/{tontine_id}/draw")
async def execute_draw(tontine_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")
    if tontine["organizer_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut lancer le tirage")

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "status": "active"}, {"_id": 0}
    ).to_list(100)

    if not members:
        raise HTTPException(status_code=400, detail="Aucun membre actif")

    already_benefited = set(tontine.get("payout_order", []))
    eligible = [m for m in members if m["user_id"] not in already_benefited]

    if not eligible:
        raise HTTPException(status_code=400, detail="Tous les membres ont deja recu. La tontine est terminee.")

    if tontine["draw_method"] == "random":
        winner = random.choice(eligible)
    elif tontine["draw_method"] == "sequential":
        winner = eligible[0]
    else:
        scores = {}
        for m in eligible:
            s = await db.tontine_scores.find_one({"user_id": m["user_id"]})
            scores[m["user_id"]] = s["score"] if s else TONTINE_SCORE_INITIAL
        winner = max(eligible, key=lambda m: scores.get(m["user_id"], 0))

    new_cycle = tontine["current_cycle"] + 1
    new_payout_order = tontine.get("payout_order", []) + [winner["user_id"]]

    update_data = {
        "current_cycle": new_cycle,
        "current_beneficiary_id": winner["user_id"],
        "payout_order": new_payout_order
    }

    if new_cycle >= tontine["total_cycles"]:
        update_data["status"] = "completed"

    await db.tontines.update_one({"tontine_id": tontine_id}, {"$set": update_data})

    return {
        "message": f"Cycle {new_cycle}: {winner['name']} est le beneficiaire!",
        "cycle": new_cycle,
        "beneficiary": {"user_id": winner["user_id"], "name": winner["name"], "phone": winner.get("phone", "")},
        "remaining_cycles": tontine["total_cycles"] - new_cycle
    }


@api_router.get("/tontine/{tontine_id}/schedule")
async def get_payout_schedule(tontine_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "status": "active"}, {"_id": 0}
    ).to_list(100)

    member_map = {m["user_id"]: m for m in members}
    payout_order = tontine.get("payout_order", [])

    schedule = []
    for i, uid in enumerate(payout_order):
        m = member_map.get(uid, {})
        schedule.append({
            "cycle": i + 1,
            "user_id": uid,
            "name": m.get("name", "Inconnu"),
            "status": "completed" if i < tontine["current_cycle"] else (
                "current" if i == tontine["current_cycle"] - 1 else "upcoming"
            ),
            "amount_received": tontine["contribution_amount"] * (len(members) - 1)
        })

    scheduled_ids = set(payout_order)
    for m in members:
        if m["user_id"] not in scheduled_ids:
            schedule.append({
                "cycle": len(schedule) + 1,
                "user_id": m["user_id"],
                "name": m.get("name", "Inconnu"),
                "status": "not_drawn",
                "amount_received": tontine["contribution_amount"] * (len(members) - 1)
            })

    return {
        "tontine_id": tontine_id,
        "current_cycle": tontine["current_cycle"],
        "total_cycles": tontine["total_cycles"],
        "pot_per_cycle": tontine["contribution_amount"] * (len(members) - 1),
        "schedule": schedule
    }


@api_router.post("/tontine/{tontine_id}/penalties/check")
async def check_and_apply_penalties(tontine_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")
    if tontine["organizer_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Non autorise")

    current_cycle = tontine["current_cycle"]
    if current_cycle == 0:
        return {"message": "Aucun cycle en cours", "penalties": []}

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "status": "active"}, {"_id": 0}
    ).to_list(100)

    contributions = await db.contributions.find(
        {"tontine_id": tontine_id, "cycle": current_cycle - 1, "status": "confirmed"}, {"_id": 0}
    ).to_list(100)

    paid_users = {c["user_id"] for c in contributions}
    penalties = []

    for m in members:
        if m["user_id"] == tontine.get("current_beneficiary_id"):
            continue
        if m["user_id"] not in paid_users:
            await db.tontine_members.update_one(
                {"tontine_id": tontine_id, "user_id": m["user_id"]},
                {"$inc": {"missed_count": 1}}
            )
            new_score = await _update_score(m["user_id"], TONTINE_SCORE_MISSED, f"Cotisation manquee cycle {current_cycle}")

            updated_member = await db.tontine_members.find_one(
                {"tontine_id": tontine_id, "user_id": m["user_id"]}, {"_id": 0}
            )

            penalty_info = {
                "user_id": m["user_id"],
                "name": m.get("name", ""),
                "missed_count": updated_member.get("missed_count", 0),
                "score_penalty": TONTINE_SCORE_MISSED,
                "new_score": new_score,
                "auto_excluded": False
            }

            if updated_member.get("missed_count", 0) >= TONTINE_MAX_MISSED_BEFORE_EXCLUSION:
                await db.tontine_members.update_one(
                    {"tontine_id": tontine_id, "user_id": m["user_id"]},
                    {"$set": {"status": "excluded"}}
                )
                await db.tontines.update_one(
                    {"tontine_id": tontine_id},
                    {"$inc": {"current_members": -1}}
                )
                await _update_score(m["user_id"], -100, f"Exclu de la tontine apres {TONTINE_MAX_MISSED_BEFORE_EXCLUSION} absences")
                penalty_info["auto_excluded"] = True

            penalties.append(penalty_info)

    return {"message": f"{len(penalties)} membre(s) penalise(s)", "cycle": current_cycle, "penalties": penalties}


# ============ MODULE 5: REAL-TIME CHAT (WebSocket) ============

class ChatMessage(BaseModel):
    content: str
    recipient_id: Optional[str] = None

class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}
        self.user_connections: dict[str, WebSocket] = {}

    async def connect(self, websocket: WebSocket, tontine_id: str, user_id: str):
        await websocket.accept()
        if tontine_id not in self.active_connections:
            self.active_connections[tontine_id] = []
        self.active_connections[tontine_id].append(websocket)
        self.user_connections[user_id] = websocket

    def disconnect(self, websocket: WebSocket, tontine_id: str, user_id: str):
        if tontine_id in self.active_connections:
            if websocket in self.active_connections[tontine_id]:
                self.active_connections[tontine_id].remove(websocket)
        if user_id in self.user_connections:
            del self.user_connections[user_id]

    async def broadcast(self, tontine_id: str, message: dict, exclude_ws: WebSocket = None):
        if tontine_id in self.active_connections:
            for ws in self.active_connections[tontine_id]:
                if ws != exclude_ws:
                    try:
                        await ws.send_json(message)
                    except Exception:
                        pass

    async def send_dm(self, user_id: str, message: dict):
        ws = self.user_connections.get(user_id)
        if ws:
            try:
                await ws.send_json(message)
            except Exception:
                pass

ws_manager = ConnectionManager()

@app.websocket("/ws/chat/{tontine_id}")
async def websocket_chat(websocket: WebSocket, tontine_id: str):
    token_param = websocket.query_params.get("token")
    if not token_param:
        await websocket.close(code=4001)
        return

    try:
        payload = jwt.decode(token_param, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if not user:
            await websocket.close(code=4001)
            return
    except jwt.InvalidTokenError:
        await websocket.close(code=4001)
        return

    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user_id, "status": "active"}
    )
    if not member:
        await websocket.close(code=4003)
        return

    await ws_manager.connect(websocket, tontine_id, user_id)

    try:
        while True:
            data = await websocket.receive_json()
            content = data.get("content", "")
            recipient_id = data.get("recipient_id")

            if not content.strip():
                continue

            msg_doc = {
                "message_id": f"msg_{uuid.uuid4().hex[:12]}",
                "tontine_id": tontine_id,
                "sender_id": user_id,
                "sender_name": user.get("name", ""),
                "recipient_id": recipient_id,
                "content": content,
                "type": "dm" if recipient_id else "group",
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.messages.insert_one(msg_doc)
            msg_doc.pop("_id", None)

            if recipient_id:
                await ws_manager.send_dm(recipient_id, msg_doc)
                await websocket.send_json(msg_doc)
            else:
                await ws_manager.broadcast(tontine_id, msg_doc)

    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, tontine_id, user_id)


@api_router.get("/tontine/{tontine_id}/messages")
async def get_messages(tontine_id: str, limit: int = 50, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")
    messages = await db.messages.find(
        {"tontine_id": tontine_id, "type": "group"}, {"_id": 0}
    ).sort("created_at", -1).to_list(limit)
    return list(reversed(messages))


@api_router.get("/tontine/{tontine_id}/messages/dm/{other_user_id}")
async def get_dm_messages(tontine_id: str, other_user_id: str, limit: int = 50, user: dict = Depends(get_current_user)):
    messages = await db.messages.find(
        {
            "tontine_id": tontine_id,
            "type": "dm",
            "$or": [
                {"sender_id": user["user_id"], "recipient_id": other_user_id},
                {"sender_id": other_user_id, "recipient_id": user["user_id"]}
            ]
        },
        {"_id": 0}
    ).sort("created_at", -1).to_list(limit)
    return list(reversed(messages))


@api_router.post("/tontine/{tontine_id}/messages")
async def send_message_rest(tontine_id: str, msg: ChatMessage, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    msg_doc = {
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": user["user_id"],
        "sender_name": user.get("name", ""),
        "recipient_id": msg.recipient_id,
        "content": msg.content,
        "type": "dm" if msg.recipient_id else "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.messages.insert_one(msg_doc)
    msg_doc.pop("_id", None)

    if msg.recipient_id:
        await ws_manager.send_dm(msg.recipient_id, msg_doc)
    else:
        await ws_manager.broadcast(tontine_id, msg_doc)

    return msg_doc


# ============ MODULE 6: MONETIZATION ============

@api_router.get("/tontine/{tontine_id}/stats")
async def get_tontine_stats(tontine_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")

    members = await db.tontine_members.find({"tontine_id": tontine_id}, {"_id": 0}).to_list(100)
    contributions = await db.contributions.find({"tontine_id": tontine_id}, {"_id": 0, "proof_screenshot": 0}).to_list(1000)

    total_contributed = sum(c["amount"] for c in contributions if c["status"] == "confirmed")
    total_pending = sum(c["amount"] for c in contributions if c["status"] in ("pending", "proof_submitted"))
    on_time = sum(1 for c in contributions if c["status"] == "confirmed" and not c.get("is_late"))
    late = sum(1 for c in contributions if c["status"] == "confirmed" and c.get("is_late"))
    missed = sum(1 for c in contributions if c["status"] == "missed")

    active_members = [m for m in members if m["status"] == "active"]
    pot_per_cycle = tontine["contribution_amount"] * (len(active_members) - 1) if active_members else 0

    platform_fee_total = total_contributed * TONTINE_PLATFORM_FEE if tontine.get("is_premium") else 0

    return {
        "tontine_id": tontine_id,
        "name": tontine["name"],
        "status": tontine["status"],
        "current_cycle": tontine["current_cycle"],
        "total_cycles": tontine["total_cycles"],
        "contribution_amount": tontine["contribution_amount"],
        "pot_per_cycle": pot_per_cycle,
        "total_contributed": total_contributed,
        "total_pending": total_pending,
        "active_members": len(active_members),
        "collection_rate": round(on_time / max(on_time + late + missed, 1) * 100, 1),
        "on_time_payments": on_time,
        "late_payments": late,
        "missed_payments": missed,
        "platform_fee_total": platform_fee_total,
        "is_premium": tontine.get("is_premium", False)
    }


@api_router.get("/platform/stats")
async def get_platform_stats(user: dict = Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")

    total_tontines = await db.tontines.count_documents({})
    active_tontines = await db.tontines.count_documents({"status": "active"})
    premium_tontines = await db.tontines.count_documents({"is_premium": True})
    total_users = await db.users.count_documents({})
    total_members = await db.tontine_members.count_documents({})

    confirmed = await db.contributions.find(
        {"status": "confirmed"}, {"_id": 0, "amount": 1, "payment_method": 1}
    ).to_list(10000)

    total_volume = sum(c["amount"] for c in confirmed)
    paypal_volume = sum(c["amount"] for c in confirmed if c.get("payment_method") == "paypal")
    platform_fees = total_volume * TONTINE_PLATFORM_FEE
    paypal_spread = paypal_volume * 0.02

    return {
        "total_tontines": total_tontines,
        "active_tontines": active_tontines,
        "premium_tontines": premium_tontines,
        "total_users": total_users,
        "total_members": total_members,
        "total_volume_xaf": total_volume,
        "paypal_volume_xaf": paypal_volume,
        "estimated_platform_fees": platform_fees,
        "estimated_paypal_spread": paypal_spread,
        "estimated_total_revenue": platform_fees + paypal_spread
    }


# ============ MODULE 7: VOTING SYSTEM (ELECTIONS BUREAU) ============

class VoteCreate(BaseModel):
    title: str
    description: Optional[str] = None
    vote_type: Literal["bureau_election", "decision", "loan_approval"] = "bureau_election"
    position: Optional[str] = None
    candidates: Optional[List[str]] = None
    options: Optional[List[str]] = None
    duration_hours: int = 72

class CastVote(BaseModel):
    choice: str

@api_router.post("/tontine/{tontine_id}/votes/create")
async def create_vote(tontine_id: str, vote: VoteCreate, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut creer un vote")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine introuvable")

    if vote.vote_type == "bureau_election":
        if not vote.position:
            raise HTTPException(status_code=400, detail="Position requise pour une election")
        if not vote.candidates:
            members = await db.tontine_members.find(
                {"tontine_id": tontine_id, "status": "active"}, {"_id": 0, "user_id": 1, "name": 1}
            ).to_list(100)
            vote.candidates = [m["user_id"] for m in members]

    vote_doc = {
        "vote_id": f"vote_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "created_by": user["user_id"],
        "title": vote.title,
        "description": vote.description,
        "vote_type": vote.vote_type,
        "position": vote.position,
        "candidates": vote.candidates,
        "options": vote.options or [],
        "duration_hours": vote.duration_hours,
        "status": "open",
        "votes": {},
        "results": {},
        "winner": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "closes_at": (datetime.now(timezone.utc) + timedelta(hours=vote.duration_hours)).isoformat()
    }
    await db.tontine_votes.insert_one(vote_doc)
    vote_doc.pop("_id", None)

    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Systeme",
        "content": f"Nouveau vote: {vote.title} - Votez avant {vote.duration_hours}h!",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return vote_doc


@api_router.post("/tontine/{tontine_id}/votes/{vote_id}/cast")
async def cast_vote(tontine_id: str, vote_id: str, ballot: CastVote, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    vote_doc = await db.tontine_votes.find_one({"vote_id": vote_id, "tontine_id": tontine_id})
    if not vote_doc:
        raise HTTPException(status_code=404, detail="Vote introuvable")
    if vote_doc["status"] != "open":
        raise HTTPException(status_code=400, detail="Ce vote est ferme")
    if datetime.fromisoformat(vote_doc["closes_at"]) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Le delai de vote est expire")
    if user["user_id"] in vote_doc.get("votes", {}):
        raise HTTPException(status_code=400, detail="Vous avez deja vote")

    if vote_doc["vote_type"] == "bureau_election":
        if ballot.choice not in vote_doc.get("candidates", []):
            raise HTTPException(status_code=400, detail="Candidat invalide")
    elif vote_doc["vote_type"] == "decision":
        if ballot.choice not in vote_doc.get("options", []):
            raise HTTPException(status_code=400, detail="Option invalide")

    await db.tontine_votes.update_one(
        {"vote_id": vote_id},
        {"$set": {f"votes.{user['user_id']}": ballot.choice}}
    )

    return {"message": "Vote enregistre", "choice": ballot.choice}


@api_router.post("/tontine/{tontine_id}/votes/{vote_id}/close")
async def close_vote(tontine_id: str, vote_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut cloturer le vote")

    vote_doc = await db.tontine_votes.find_one({"vote_id": vote_id, "tontine_id": tontine_id})
    if not vote_doc:
        raise HTTPException(status_code=404, detail="Vote introuvable")
    if vote_doc["status"] != "open":
        raise HTTPException(status_code=400, detail="Vote deja ferme")

    votes = vote_doc.get("votes", {})
    tally = {}
    for voter_id, choice in votes.items():
        tally[choice] = tally.get(choice, 0) + 1

    winner = max(tally, key=tally.get) if tally else None

    await db.tontine_votes.update_one(
        {"vote_id": vote_id},
        {"$set": {"status": "closed", "results": tally, "winner": winner, "closed_at": datetime.now(timezone.utc).isoformat()}}
    )

    if vote_doc["vote_type"] == "bureau_election" and winner and vote_doc.get("position"):
        position = vote_doc["position"]
        await db.tontine_members.update_many(
            {"tontine_id": tontine_id, "bureau_position": position},
            {"$unset": {"bureau_position": ""}}
        )
        await db.tontine_members.update_one(
            {"tontine_id": tontine_id, "user_id": winner},
            {"$set": {"bureau_position": position}}
        )

    winner_name = winner
    if vote_doc["vote_type"] == "bureau_election" and winner:
        winner_member = await db.tontine_members.find_one(
            {"tontine_id": tontine_id, "user_id": winner}, {"_id": 0, "name": 1}
        )
        if winner_member:
            winner_name = winner_member["name"]

    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Systeme",
        "content": f"Vote termine: {vote_doc['title']} - Resultat: {winner_name} ({tally.get(winner, 0)} voix)",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return {"message": "Vote cloture", "results": tally, "winner": winner}


@api_router.get("/tontine/{tontine_id}/votes")
async def get_votes(tontine_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    votes = await db.tontine_votes.find(
        {"tontine_id": tontine_id}, {"_id": 0}
    ).sort("created_at", -1).to_list(100)

    for v in votes:
        if v.get("candidates"):
            candidate_names = {}
            for cid in v["candidates"]:
                m = await db.tontine_members.find_one(
                    {"tontine_id": tontine_id, "user_id": cid}, {"_id": 0, "name": 1}
                )
                candidate_names[cid] = m["name"] if m else cid
            v["candidate_names"] = candidate_names
        v["my_vote"] = v.get("votes", {}).get(user["user_id"])
        v["total_votes"] = len(v.get("votes", {}))
        v.pop("votes", None)

    return votes


@api_router.get("/tontine/{tontine_id}/bureau")
async def get_bureau(tontine_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    bureau_members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "bureau_position": {"$exists": True}},
        {"_id": 0, "user_id": 1, "name": 1, "bureau_position": 1}
    ).to_list(20)

    return bureau_members


# ============ MODULE 8: MEETING REPORTS ============

class MeetingCreate(BaseModel):
    title: str
    description: Optional[str] = None
    scheduled_at: str
    meeting_type: Literal["in_person", "video"] = "video"
    video_link: Optional[str] = None

class MeetingReport(BaseModel):
    summary: str
    decisions: Optional[List[str]] = None
    attendees: Optional[List[str]] = None
    next_steps: Optional[List[str]] = None
    recording_link: Optional[str] = None

@api_router.post("/tontine/{tontine_id}/meetings/create")
async def create_meeting(tontine_id: str, meeting: MeetingCreate, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut planifier une reunion")

    meeting_doc = {
        "meeting_id": f"meet_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "created_by": user["user_id"],
        "title": meeting.title,
        "description": meeting.description,
        "scheduled_at": meeting.scheduled_at,
        "meeting_type": meeting.meeting_type,
        "video_link": meeting.video_link,
        "status": "scheduled",
        "report": None,
        "attendees_confirmed": [],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.tontine_meetings.insert_one(meeting_doc)
    meeting_doc.pop("_id", None)

    type_label = "video-conference" if meeting.meeting_type == "video" else "presentielle"
    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Systeme",
        "content": f"Reunion {type_label} planifiee: {meeting.title} - {meeting.scheduled_at[:10]}",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return meeting_doc


@api_router.post("/tontine/{tontine_id}/meetings/{meeting_id}/confirm-attendance")
async def confirm_meeting_attendance(tontine_id: str, meeting_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    meeting = await db.tontine_meetings.find_one({"meeting_id": meeting_id, "tontine_id": tontine_id})
    if not meeting:
        raise HTTPException(status_code=404, detail="Reunion introuvable")

    if user["user_id"] not in meeting.get("attendees_confirmed", []):
        await db.tontine_meetings.update_one(
            {"meeting_id": meeting_id},
            {"$addToSet": {"attendees_confirmed": user["user_id"]}}
        )

    return {"message": "Presence confirmee"}


@api_router.post("/tontine/{tontine_id}/meetings/{meeting_id}/report")
async def submit_meeting_report(tontine_id: str, meeting_id: str, report: MeetingReport, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut soumettre le rapport")

    meeting = await db.tontine_meetings.find_one({"meeting_id": meeting_id, "tontine_id": tontine_id})
    if not meeting:
        raise HTTPException(status_code=404, detail="Reunion introuvable")

    report_doc = {
        "summary": report.summary,
        "decisions": report.decisions or [],
        "attendees": report.attendees or meeting.get("attendees_confirmed", []),
        "next_steps": report.next_steps or [],
        "recording_link": report.recording_link,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "submitted_by": user["user_id"]
    }

    await db.tontine_meetings.update_one(
        {"meeting_id": meeting_id},
        {"$set": {"report": report_doc, "status": "completed"}}
    )

    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Systeme",
        "content": f"Compte rendu disponible: {meeting['title']}",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return {"message": "Rapport soumis", "report": report_doc}


@api_router.get("/tontine/{tontine_id}/meetings")
async def get_meetings(tontine_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    meetings = await db.tontine_meetings.find(
        {"tontine_id": tontine_id}, {"_id": 0}
    ).sort("scheduled_at", -1).to_list(100)

    for meeting in meetings:
        confirmed_names = []
        for uid in meeting.get("attendees_confirmed", []):
            m = await db.tontine_members.find_one(
                {"tontine_id": tontine_id, "user_id": uid}, {"_id": 0, "name": 1}
            )
            if m:
                confirmed_names.append(m["name"])
        meeting["attendee_names"] = confirmed_names
        meeting["my_confirmed"] = user["user_id"] in meeting.get("attendees_confirmed", [])

    return meetings


@api_router.get("/tontine/{tontine_id}/meetings/{meeting_id}")
async def get_meeting_detail(tontine_id: str, meeting_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    meeting = await db.tontine_meetings.find_one(
        {"meeting_id": meeting_id, "tontine_id": tontine_id}, {"_id": 0}
    )
    if not meeting:
        raise HTTPException(status_code=404, detail="Reunion introuvable")

    confirmed_names = []
    for uid in meeting.get("attendees_confirmed", []):
        m = await db.tontine_members.find_one(
            {"tontine_id": tontine_id, "user_id": uid}, {"_id": 0, "name": 1}
        )
        if m:
            confirmed_names.append({"user_id": uid, "name": m["name"]})
    meeting["attendee_details"] = confirmed_names

    return meeting


# ============ MODULE 9: LOANS SYSTEM (EMPRUNTS) ============

class LoanRequest(BaseModel):
    amount: float
    reason: str
    repayment_cycles: int = 3

class LoanVote(BaseModel):
    approved: bool
    comment: Optional[str] = None

@api_router.post("/tontine/{tontine_id}/loans/request")
async def request_loan(tontine_id: str, loan: LoanRequest, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine introuvable")

    score = await db.tontine_scores.find_one({"user_id": user["user_id"]}, {"_id": 0})
    user_score = score["score"] if score else TONTINE_SCORE_INITIAL
    if user_score < 400:
        raise HTTPException(status_code=403, detail=f"TontineScore insuffisant ({user_score}/400 minimum)")

    max_loan = tontine["contribution_amount"] * loan.repayment_cycles
    if loan.amount > max_loan:
        raise HTTPException(status_code=400, detail=f"Montant max: {max_loan} XAF ({loan.repayment_cycles} cycles)")

    existing = await db.tontine_loans.find_one(
        {"tontine_id": tontine_id, "borrower_id": user["user_id"], "status": {"$in": ["pending", "approved", "active"]}},
        {"_id": 0}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Vous avez deja un emprunt en cours")

    active_members = await db.tontine_members.count_documents(
        {"tontine_id": tontine_id, "status": "active"}
    )

    loan_doc = {
        "loan_id": f"loan_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "borrower_id": user["user_id"],
        "borrower_name": user.get("name", ""),
        "amount": loan.amount,
        "reason": loan.reason,
        "repayment_cycles": loan.repayment_cycles,
        "repayment_per_cycle": round(loan.amount / loan.repayment_cycles, 2),
        "total_repaid": 0,
        "remaining": loan.amount,
        "interest_rate": 0.05,
        "total_with_interest": round(loan.amount * 1.05, 2),
        "status": "pending",
        "votes": {},
        "votes_needed": max(1, active_members // 2 + 1),
        "borrower_score": user_score,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.tontine_loans.insert_one(loan_doc)
    loan_doc.pop("_id", None)

    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Systeme",
        "content": f"Demande d'emprunt: {user.get('name', '')} demande {loan.amount} XAF - Votez!",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return loan_doc


@api_router.post("/tontine/{tontine_id}/loans/{loan_id}/vote")
async def vote_loan(tontine_id: str, loan_id: str, vote: LoanVote, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    loan = await db.tontine_loans.find_one({"loan_id": loan_id, "tontine_id": tontine_id})
    if not loan:
        raise HTTPException(status_code=404, detail="Emprunt introuvable")
    if loan["status"] != "pending":
        raise HTTPException(status_code=400, detail="Cet emprunt n'est plus en attente")
    if loan["borrower_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas voter pour votre propre emprunt")
    if user["user_id"] in loan.get("votes", {}):
        raise HTTPException(status_code=400, detail="Vous avez deja vote")

    vote_data = {"approved": vote.approved, "comment": vote.comment}
    await db.tontine_loans.update_one(
        {"loan_id": loan_id},
        {"$set": {f"votes.{user['user_id']}": vote_data}}
    )

    updated = await db.tontine_loans.find_one({"loan_id": loan_id})
    all_votes = updated.get("votes", {})
    approvals = sum(1 for v in all_votes.values() if v["approved"])
    rejections = sum(1 for v in all_votes.values() if not v["approved"])
    needed = updated["votes_needed"]

    status_update = None
    if approvals >= needed:
        status_update = "approved"
        await db.tontine_loans.update_one(
            {"loan_id": loan_id},
            {"$set": {"status": "active", "approved_at": datetime.now(timezone.utc).isoformat()}}
        )
        await db.messages.insert_one({
            "message_id": f"msg_{uuid.uuid4().hex[:12]}",
            "tontine_id": tontine_id,
            "sender_id": "system",
            "sender_name": "Systeme",
            "content": f"Emprunt approuve: {updated['borrower_name']} - {updated['amount']} XAF",
            "type": "group",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    elif rejections >= needed:
        status_update = "denied"
        await db.tontine_loans.update_one(
            {"loan_id": loan_id},
            {"$set": {"status": "denied", "denied_at": datetime.now(timezone.utc).isoformat()}}
        )
        await db.messages.insert_one({
            "message_id": f"msg_{uuid.uuid4().hex[:12]}",
            "tontine_id": tontine_id,
            "sender_id": "system",
            "sender_name": "Systeme",
            "content": f"Emprunt refuse: {updated['borrower_name']}",
            "type": "group",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    return {
        "message": "Vote enregistre",
        "approved": vote.approved,
        "current_approvals": approvals,
        "current_rejections": rejections,
        "votes_needed": needed,
        "loan_status": status_update or "pending"
    }


@api_router.post("/tontine/{tontine_id}/loans/{loan_id}/repay")
async def repay_loan(tontine_id: str, loan_id: str, user: dict = Depends(get_current_user)):
    loan = await db.tontine_loans.find_one({"loan_id": loan_id, "tontine_id": tontine_id})
    if not loan:
        raise HTTPException(status_code=404, detail="Emprunt introuvable")
    if loan["borrower_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Ce n'est pas votre emprunt")
    if loan["status"] != "active":
        raise HTTPException(status_code=400, detail="Emprunt non actif")

    repayment = loan["repayment_per_cycle"]
    new_total = loan["total_repaid"] + repayment
    new_remaining = loan["total_with_interest"] - new_total

    update = {"total_repaid": new_total, "remaining": max(0, new_remaining)}
    if new_remaining <= 0:
        update["status"] = "repaid"
        update["repaid_at"] = datetime.now(timezone.utc).isoformat()
        await _update_score(user["user_id"], 20, "loan_repaid")

    await db.tontine_loans.update_one({"loan_id": loan_id}, {"$set": update})

    if new_remaining <= 0:
        await db.messages.insert_one({
            "message_id": f"msg_{uuid.uuid4().hex[:12]}",
            "tontine_id": tontine_id,
            "sender_id": "system",
            "sender_name": "Systeme",
            "content": f"Emprunt rembourse: {loan['borrower_name']} a fini de rembourser {loan['amount']} XAF",
            "type": "group",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    return {
        "message": "Remboursement enregistre",
        "repayment": repayment,
        "total_repaid": new_total,
        "remaining": max(0, new_remaining),
        "status": update.get("status", "active")
    }


@api_router.get("/tontine/{tontine_id}/loans")
async def get_loans(tontine_id: str, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    loans = await db.tontine_loans.find(
        {"tontine_id": tontine_id}, {"_id": 0}
    ).sort("created_at", -1).to_list(100)

    for loan in loans:
        loan["my_vote"] = loan.get("votes", {}).get(user["user_id"])
        total_votes = len(loan.get("votes", {}))
        approvals = sum(1 for v in loan.get("votes", {}).values() if v.get("approved"))
        loan["approval_count"] = approvals
        loan["rejection_count"] = total_votes - approvals
        loan["total_votes"] = total_votes
        loan["is_mine"] = loan["borrower_id"] == user["user_id"]
        loan.pop("votes", None)

    return loans


# Root endpoint
@api_router.get("/")
async def root():
    return {"message": "TontineCam API - Tontine numerique au Cameroun", "version": "1.0"}

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
