from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, UploadFile, File, Form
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
JWT_SECRET = os.environ.get('JWT_SECRET', 'apartcam_secret_key_2025_cameroon')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 168  # 7 days

# Commission rate
COMMISSION_RATE = 0.10  # 10%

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

# Multi-day discounts for cars
CAR_DISCOUNTS = {
    3: 0.10,   # 3+ days: 10% off
    7: 0.20,   # 7+ days: 20% off
    30: 0.30   # 30+ days: 30% off
}

app = FastAPI()
api_router = APIRouter(prefix="/api")

# ============ MODELS ============

class UserCreate(BaseModel):
    email: Optional[EmailStr] = None
    password: str
    name: str
    phone: Optional[str] = None
    whatsapp: Optional[str] = None  # WhatsApp number for registration
    role: Literal["client", "owner"] = "client"

class UserCreateWhatsApp(BaseModel):
    whatsapp: str  # WhatsApp number (required)
    password: str
    name: str
    role: Literal["client", "owner"] = "client"

class UserLogin(BaseModel):
    identifier: str  # Email OR WhatsApp number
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
    id_card_front: str  # Base64 encoded image
    id_card_back: str   # Base64 encoded image
    selfie: str         # Base64 encoded image

class ApartmentCreate(BaseModel):
    title: str
    description: str
    location: str
    city: str
    price_per_night: float
    bedrooms: int
    bathrooms: int
    amenities: List[str] = []
    images: List[str] = []
    whatsapp_number: str

class ApartmentUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    city: Optional[str] = None
    price_per_night: Optional[float] = None
    bedrooms: Optional[int] = None
    bathrooms: Optional[int] = None
    amenities: Optional[List[str]] = None
    images: Optional[List[str]] = None
    whatsapp_number: Optional[str] = None
    is_available: Optional[bool] = None

class ApartmentResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    apartment_id: str
    owner_id: str
    title: str
    description: str
    location: str
    city: str
    price_per_night: float
    bedrooms: int
    bathrooms: int
    amenities: List[str]
    images: List[str]
    whatsapp_number: str
    is_available: bool
    rating: float
    reviews_count: int
    created_at: str

# Car Models
class CarCreate(BaseModel):
    brand: str
    model: str
    year: int
    description: str
    location: str
    city: str
    price_per_day: float
    price_with_driver: float  # Additional price for driver per day
    seats: int
    transmission: Literal["manual", "automatic"]
    fuel_type: Literal["essence", "diesel", "electric", "hybrid"]
    features: List[str] = []
    images: List[str] = []
    whatsapp_number: str

class CarUpdate(BaseModel):
    brand: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = None
    description: Optional[str] = None
    location: Optional[str] = None
    city: Optional[str] = None
    price_per_day: Optional[float] = None
    price_with_driver: Optional[float] = None
    seats: Optional[int] = None
    transmission: Optional[str] = None
    fuel_type: Optional[str] = None
    features: Optional[List[str]] = None
    images: Optional[List[str]] = None
    whatsapp_number: Optional[str] = None
    is_available: Optional[bool] = None

class CarResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    car_id: str
    owner_id: str
    brand: str
    model: str
    year: int
    description: str
    location: str
    city: str
    price_per_day: float
    price_with_driver: float
    seats: int
    transmission: str
    fuel_type: str
    features: List[str]
    images: List[str]
    whatsapp_number: str
    is_available: bool
    rating: float
    reviews_count: int
    created_at: str

class BookingCreate(BaseModel):
    item_type: Literal["apartment", "car"]
    item_id: str
    check_in: str
    check_out: str
    guests: Optional[int] = 1
    with_driver: Optional[bool] = False  # For cars
    payment_method: str

class BookingResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    booking_id: str
    item_type: str
    item_id: str
    user_id: str
    check_in: str
    check_out: str
    guests: int
    with_driver: bool
    subtotal: float
    discount_percent: float
    commission: float
    total_price: float
    owner_receives: float
    payment_method: str
    payment_status: str
    status: str
    created_at: str

class AvailabilityUpdate(BaseModel):
    dates: List[str]
    
class PaymentInitiate(BaseModel):
    booking_id: str
    payment_method: str
    phone_number: Optional[str] = None

class PaymentProofUpload(BaseModel):
    payment_id: str
    proof_screenshot: str  # Base64 encoded screenshot
    transaction_id: Optional[str] = None  # Optional transaction ID from mobile money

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

async def get_owner_user(request: Request) -> dict:
    user = await get_current_user(request)
    if user.get("role") not in ["owner", "admin"]:
        raise HTTPException(status_code=403, detail="Owner access required")
    return user

# ============ AUTH ROUTES ============

def normalize_phone(phone: str) -> str:
    """Normalize phone number to standard format"""
    if not phone:
        return None
    # Remove all non-digits except +
    cleaned = ''.join(c for c in phone if c.isdigit() or c == '+')
    # Ensure + prefix for Cameroon numbers
    if cleaned.startswith('237') and not cleaned.startswith('+'):
        cleaned = '+' + cleaned
    elif cleaned.startswith('6') and len(cleaned) == 9:
        cleaned = '+237' + cleaned
    return cleaned

@api_router.post("/auth/register")
async def register(user_data: UserCreate, response: Response):
    # Check if registering with email or whatsapp
    if not user_data.email and not user_data.whatsapp:
        raise HTTPException(status_code=400, detail="Email or WhatsApp number required")
    
    # Normalize WhatsApp number
    whatsapp = normalize_phone(user_data.whatsapp) if user_data.whatsapp else None
    
    # Check for existing user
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
        "whatsapp_verified": False,  # For future OTP verification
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
    """Register with WhatsApp number only"""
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
    # Try to find user by email or whatsapp
    identifier = credentials.identifier.strip()
    normalized_phone = normalize_phone(identifier)
    
    # Check if identifier looks like an email or phone
    if '@' in identifier:
        user = await db.users.find_one({"email": identifier}, {"_id": 0})
    else:
        user = await db.users.find_one({"whatsapp": normalized_phone}, {"_id": 0})
        if not user:
            # Also try with phone field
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
        {"$set": {
            "status": "verified",
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "reviewed_by": admin["user_id"]
        }}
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
        {"$set": {
            "status": "rejected",
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "reviewed_by": admin["user_id"],
            "rejection_reason": reason
        }}
    )
    await db.users.update_one({"user_id": kyc["user_id"]}, {"$set": {"kyc_status": "rejected"}})
    
    return {"message": "KYC rejected"}

@api_router.get("/admin/stats")
async def admin_get_stats(admin: dict = Depends(get_admin_user)):
    total_users = await db.users.count_documents({})
    total_owners = await db.users.count_documents({"role": "owner"})
    total_apartments = await db.apartments.count_documents({})
    total_cars = await db.cars.count_documents({})
    total_bookings = await db.bookings.count_documents({})
    
    # Calculate total commissions
    bookings = await db.bookings.find({"payment_status": "paid"}, {"_id": 0, "commission": 1}).to_list(10000)
    total_commissions = sum(b.get("commission", 0) for b in bookings)
    
    # Pending KYC
    pending_kyc = await db.kyc_submissions.count_documents({"status": "pending"})
    
    return {
        "total_users": total_users,
        "total_owners": total_owners,
        "total_apartments": total_apartments,
        "total_cars": total_cars,
        "total_bookings": total_bookings,
        "total_commissions": total_commissions,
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

# ============ APARTMENTS ROUTES ============

@api_router.get("/apartments", response_model=List[ApartmentResponse])
async def get_apartments(
    city: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    bedrooms: Optional[int] = None,
    skip: int = 0,
    limit: int = 20
):
    query = {"is_available": True}
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if min_price is not None:
        query["price_per_night"] = {"$gte": min_price}
    if max_price is not None:
        query.setdefault("price_per_night", {})["$lte"] = max_price
    if bedrooms:
        query["bedrooms"] = {"$gte": bedrooms}
    
    apartments = await db.apartments.find(query, {"_id": 0}).skip(skip).limit(limit).to_list(limit)
    return apartments

@api_router.get("/apartments/featured", response_model=List[ApartmentResponse])
async def get_featured_apartments():
    apartments = await db.apartments.find({"is_available": True}, {"_id": 0}).sort("rating", -1).limit(6).to_list(6)
    return apartments

@api_router.get("/apartments/{apartment_id}", response_model=ApartmentResponse)
async def get_apartment(apartment_id: str):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    return apartment

@api_router.post("/apartments", response_model=ApartmentResponse)
async def create_apartment(apartment: ApartmentCreate, user: dict = Depends(get_owner_user)):
    apartment_id = f"apt_{uuid.uuid4().hex[:12]}"
    apartment_doc = {
        "apartment_id": apartment_id,
        "owner_id": user["user_id"],
        **apartment.model_dump(),
        "is_available": True,
        "rating": 0.0,
        "reviews_count": 0,
        "unavailable_dates": [],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.apartments.insert_one(apartment_doc)
    response_doc = {k: v for k, v in apartment_doc.items() if k != "_id" and k != "unavailable_dates"}
    return response_doc

@api_router.put("/apartments/{apartment_id}", response_model=ApartmentResponse)
async def update_apartment(apartment_id: str, updates: ApartmentUpdate, user: dict = Depends(get_owner_user)):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if apartment["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {k: v for k, v in updates.model_dump().items() if v is not None}
    if update_data:
        await db.apartments.update_one({"apartment_id": apartment_id}, {"$set": update_data})
    
    updated = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0, "unavailable_dates": 0})
    return updated

@api_router.delete("/apartments/{apartment_id}")
async def delete_apartment(apartment_id: str, user: dict = Depends(get_owner_user)):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if apartment["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.apartments.delete_one({"apartment_id": apartment_id})
    return {"message": "Apartment deleted"}

@api_router.get("/apartments/{apartment_id}/availability")
async def get_apartment_availability(apartment_id: str):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0, "unavailable_dates": 1})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    return {"unavailable_dates": apartment.get("unavailable_dates", [])}

@api_router.put("/apartments/{apartment_id}/availability")
async def update_apartment_availability(apartment_id: str, availability: AvailabilityUpdate, user: dict = Depends(get_owner_user)):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if apartment["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.apartments.update_one(
        {"apartment_id": apartment_id},
        {"$set": {"unavailable_dates": availability.dates}}
    )
    return {"message": "Availability updated", "unavailable_dates": availability.dates}

@api_router.get("/my-apartments", response_model=List[ApartmentResponse])
async def get_my_apartments(user: dict = Depends(get_current_user)):
    apartments = await db.apartments.find({"owner_id": user["user_id"]}, {"_id": 0, "unavailable_dates": 0}).to_list(100)
    return apartments

# ============ CARS ROUTES ============

@api_router.get("/cars", response_model=List[CarResponse])
async def get_cars(
    city: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    seats: Optional[int] = None,
    transmission: Optional[str] = None,
    skip: int = 0,
    limit: int = 20
):
    query = {"is_available": True}
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if min_price is not None:
        query["price_per_day"] = {"$gte": min_price}
    if max_price is not None:
        query.setdefault("price_per_day", {})["$lte"] = max_price
    if seats:
        query["seats"] = {"$gte": seats}
    if transmission:
        query["transmission"] = transmission
    
    cars = await db.cars.find(query, {"_id": 0}).skip(skip).limit(limit).to_list(limit)
    return cars

@api_router.get("/cars/featured", response_model=List[CarResponse])
async def get_featured_cars():
    cars = await db.cars.find({"is_available": True}, {"_id": 0}).sort("rating", -1).limit(6).to_list(6)
    return cars

@api_router.get("/cars/{car_id}", response_model=CarResponse)
async def get_car(car_id: str):
    car = await db.cars.find_one({"car_id": car_id}, {"_id": 0})
    if not car:
        raise HTTPException(status_code=404, detail="Car not found")
    return car

@api_router.post("/cars", response_model=CarResponse)
async def create_car(car: CarCreate, user: dict = Depends(get_owner_user)):
    car_id = f"car_{uuid.uuid4().hex[:12]}"
    car_doc = {
        "car_id": car_id,
        "owner_id": user["user_id"],
        **car.model_dump(),
        "is_available": True,
        "rating": 0.0,
        "reviews_count": 0,
        "unavailable_dates": [],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.cars.insert_one(car_doc)
    response_doc = {k: v for k, v in car_doc.items() if k != "_id" and k != "unavailable_dates"}
    return response_doc

@api_router.put("/cars/{car_id}", response_model=CarResponse)
async def update_car(car_id: str, updates: CarUpdate, user: dict = Depends(get_owner_user)):
    car = await db.cars.find_one({"car_id": car_id}, {"_id": 0})
    if not car:
        raise HTTPException(status_code=404, detail="Car not found")
    if car["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {k: v for k, v in updates.model_dump().items() if v is not None}
    if update_data:
        await db.cars.update_one({"car_id": car_id}, {"$set": update_data})
    
    updated = await db.cars.find_one({"car_id": car_id}, {"_id": 0, "unavailable_dates": 0})
    return updated

@api_router.delete("/cars/{car_id}")
async def delete_car(car_id: str, user: dict = Depends(get_owner_user)):
    car = await db.cars.find_one({"car_id": car_id}, {"_id": 0})
    if not car:
        raise HTTPException(status_code=404, detail="Car not found")
    if car["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.cars.delete_one({"car_id": car_id})
    return {"message": "Car deleted"}

@api_router.get("/cars/{car_id}/availability")
async def get_car_availability(car_id: str):
    car = await db.cars.find_one({"car_id": car_id}, {"_id": 0, "unavailable_dates": 1})
    if not car:
        raise HTTPException(status_code=404, detail="Car not found")
    return {"unavailable_dates": car.get("unavailable_dates", [])}

@api_router.put("/cars/{car_id}/availability")
async def update_car_availability(car_id: str, availability: AvailabilityUpdate, user: dict = Depends(get_owner_user)):
    car = await db.cars.find_one({"car_id": car_id}, {"_id": 0})
    if not car:
        raise HTTPException(status_code=404, detail="Car not found")
    if car["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.cars.update_one(
        {"car_id": car_id},
        {"$set": {"unavailable_dates": availability.dates}}
    )
    return {"message": "Availability updated", "unavailable_dates": availability.dates}

@api_router.get("/my-cars", response_model=List[CarResponse])
async def get_my_cars(user: dict = Depends(get_current_user)):
    cars = await db.cars.find({"owner_id": user["user_id"]}, {"_id": 0, "unavailable_dates": 0}).to_list(100)
    return cars

# ============ BOOKINGS ROUTES ============

def calculate_car_discount(days: int) -> float:
    """Calculate discount based on rental duration"""
    discount = 0.0
    for min_days, disc in sorted(CAR_DISCOUNTS.items(), reverse=True):
        if days >= min_days:
            discount = disc
            break
    return discount

@api_router.post("/bookings", response_model=BookingResponse)
async def create_booking(booking: BookingCreate, user: dict = Depends(get_current_user)):
    # Get item details
    if booking.item_type == "apartment":
        item = await db.apartments.find_one({"apartment_id": booking.item_id}, {"_id": 0})
        if not item:
            raise HTTPException(status_code=404, detail="Apartment not found")
        price_per_day = item["price_per_night"]
    else:  # car
        item = await db.cars.find_one({"car_id": booking.item_id}, {"_id": 0})
        if not item:
            raise HTTPException(status_code=404, detail="Car not found")
        price_per_day = item["price_per_day"]
        if booking.with_driver:
            price_per_day += item.get("price_with_driver", 0)
    
    # Calculate days and price
    check_in = datetime.fromisoformat(booking.check_in)
    check_out = datetime.fromisoformat(booking.check_out)
    days = (check_out - check_in).days
    if days <= 0:
        raise HTTPException(status_code=400, detail="Invalid date range")
    
    subtotal = days * price_per_day
    
    # Apply discount for cars
    discount_percent = 0.0
    if booking.item_type == "car":
        discount_percent = calculate_car_discount(days)
    
    discount_amount = subtotal * discount_percent
    total_after_discount = subtotal - discount_amount
    
    # Calculate commission (10%)
    commission = total_after_discount * COMMISSION_RATE
    owner_receives = total_after_discount - commission
    
    booking_id = f"book_{uuid.uuid4().hex[:12]}"
    booking_doc = {
        "booking_id": booking_id,
        "item_type": booking.item_type,
        "item_id": booking.item_id,
        "user_id": user["user_id"],
        "owner_id": item.get("owner_id"),
        "check_in": booking.check_in,
        "check_out": booking.check_out,
        "guests": booking.guests or 1,
        "with_driver": booking.with_driver if booking.item_type == "car" else False,
        "days": days,
        "price_per_day": price_per_day,
        "subtotal": subtotal,
        "discount_percent": discount_percent * 100,
        "discount_amount": discount_amount,
        "commission": commission,
        "total_price": total_after_discount,
        "owner_receives": owner_receives,
        "payment_method": booking.payment_method,
        "payment_status": "pending",
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.bookings.insert_one(booking_doc)
    
    response = {k: v for k, v in booking_doc.items() if k != "_id" and k != "owner_id" and k != "days" and k != "price_per_day" and k != "discount_amount"}
    return response

@api_router.get("/bookings", response_model=List[BookingResponse])
async def get_my_bookings(user: dict = Depends(get_current_user)):
    bookings = await db.bookings.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return bookings

@api_router.get("/bookings/{booking_id}", response_model=BookingResponse)
async def get_booking(booking_id: str, user: dict = Depends(get_current_user)):
    booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking["user_id"] != user["user_id"] and booking.get("owner_id") != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    return booking

@api_router.get("/owner/bookings", response_model=List[BookingResponse])
async def get_owner_bookings(user: dict = Depends(get_current_user)):
    bookings = await db.bookings.find({"owner_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return bookings

@api_router.put("/bookings/{booking_id}/status")
async def update_booking_status(booking_id: str, status: str, user: dict = Depends(get_current_user)):
    booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    if booking.get("owner_id") != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.bookings.update_one({"booking_id": booking_id}, {"$set": {"status": status}})
    return {"message": "Status updated", "status": status}

# ============ PAYMENTS ROUTES ============

@api_router.post("/payments/initiate")
async def initiate_payment(payment: PaymentInitiate, user: dict = Depends(get_current_user)):
    booking = await db.bookings.find_one({"booking_id": payment.booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")

    payment_id = f"pay_{uuid.uuid4().hex[:12]}"

    # Get owner's phone number for mobile money P2P transfers
    owner = await db.users.find_one({"user_id": booking.get("owner_id")}, {"_id": 0})
    owner_phone = owner.get("phone") or owner.get("whatsapp") if owner else None

    # Get item details for the owner's whatsapp number (fallback)
    if not owner_phone:
        if booking["item_type"] == "apartment":
            item = await db.apartments.find_one({"apartment_id": booking["item_id"]}, {"_id": 0})
        else:
            item = await db.cars.find_one({"car_id": booking["item_id"]}, {"_id": 0})
        owner_phone = item.get("whatsapp_number") if item else None

    if payment.payment_method in ("orange_money", "mtn_momo"):
        reference = f"APTCAM-{payment_id[-8:].upper()}"
        payment_doc = {
            "payment_id": payment_id,
            "booking_id": payment.booking_id,
            "user_id": user["user_id"],
            "owner_id": booking.get("owner_id"),
            "amount": booking["total_price"],
            "currency": "XAF",
            "method": payment.payment_method,
            "phone_number": payment.phone_number,
            "owner_phone": owner_phone,
            "status": "pending",
            "reference": reference,
            "proof_screenshot": None,
            "transaction_id": None,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.payments.insert_one(payment_doc)

        if payment.payment_method == "orange_money":
            instructions = (
                f"1. Composez *126# sur votre téléphone Orange\n"
                f"2. Sélectionnez 'Transfert d'argent'\n"
                f"3. Entrez le numéro: {owner_phone}\n"
                f"4. Entrez le montant: {int(booking['total_price'])} XAF\n"
                f"5. Confirmez avec votre code PIN\n"
                f"6. Revenez ici et uploadez la capture d'écran de confirmation"
            )
        else:  # mtn_momo
            instructions = (
                f"1. Composez *126# sur votre téléphone MTN\n"
                f"2. Sélectionnez 'Transfert d'argent' (option 1)\n"
                f"3. Entrez le numéro: {owner_phone}\n"
                f"4. Entrez le montant: {int(booking['total_price'])} XAF\n"
                f"5. Confirmez avec votre code PIN\n"
                f"6. Revenez ici et uploadez la capture d'écran de confirmation"
            )

        return {
            "payment_id": payment_id,
            "method": payment.payment_method,
            "reference": reference,
            "amount": booking["total_price"],
            "currency": "XAF",
            "owner_phone": owner_phone,
            "instructions": instructions
        }

    elif payment.payment_method == "paypal":
        payment_doc = {
            "payment_id": payment_id,
            "booking_id": payment.booking_id,
            "user_id": user["user_id"],
            "owner_id": booking.get("owner_id"),
            "amount": booking["total_price"],
            "currency": "XAF",
            "method": "paypal",
            "status": "pending",
            "proof_screenshot": None,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.payments.insert_one(payment_doc)

        usd_amount = round(booking["total_price"] / 600, 2)

        return {
            "payment_id": payment_id,
            "method": "paypal",
            "amount_xaf": booking["total_price"],
            "amount_usd": usd_amount,
            "booking_id": payment.booking_id
        }

    raise HTTPException(status_code=400, detail="Invalid payment method")

@api_router.post("/payments/confirm")
async def confirm_payment(request: Request, user: dict = Depends(get_current_user)):
    """Confirm PayPal payment (auto-confirm) or legacy confirm."""
    body = await request.json()
    payment_id = body.get("payment_id")
    paypal_order_id = body.get("paypal_order_id")

    payment = await db.payments.find_one({"payment_id": payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")

    await db.payments.update_one(
        {"payment_id": payment_id},
        {"$set": {"status": "completed", "paypal_order_id": paypal_order_id}}
    )

    await db.bookings.update_one(
        {"booking_id": payment["booking_id"]},
        {"$set": {"payment_status": "paid", "status": "confirmed"}}
    )

    booking = await db.bookings.find_one({"booking_id": payment["booking_id"]}, {"_id": 0})
    check_in = datetime.fromisoformat(booking["check_in"])
    check_out = datetime.fromisoformat(booking["check_out"])

    dates_to_block = []
    current = check_in
    while current < check_out:
        dates_to_block.append(current.strftime("%Y-%m-%d"))
        current += timedelta(days=1)

    if booking["item_type"] == "apartment":
        await db.apartments.update_one(
            {"apartment_id": booking["item_id"]},
            {"$addToSet": {"unavailable_dates": {"$each": dates_to_block}}}
        )
    else:
        await db.cars.update_one(
            {"car_id": booking["item_id"]},
            {"$addToSet": {"unavailable_dates": {"$each": dates_to_block}}}
        )

    return {"message": "Payment confirmed", "status": "completed"}


@api_router.post("/payments/upload-proof")
async def upload_payment_proof(proof: PaymentProofUpload, user: dict = Depends(get_current_user)):
    """Client uploads a screenshot as proof of mobile money payment."""
    payment = await db.payments.find_one({"payment_id": proof.payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    if payment["status"] not in ("pending",):
        raise HTTPException(status_code=400, detail="Payment already processed")

    await db.payments.update_one(
        {"payment_id": proof.payment_id},
        {"$set": {
            "status": "proof_submitted",
            "proof_screenshot": proof.proof_screenshot,
            "transaction_id": proof.transaction_id,
            "proof_submitted_at": datetime.now(timezone.utc).isoformat()
        }}
    )

    await db.bookings.update_one(
        {"booking_id": payment["booking_id"]},
        {"$set": {"payment_status": "proof_submitted"}}
    )

    return {"message": "Preuve de paiement envoyée. En attente de confirmation du propriétaire.", "status": "proof_submitted"}


@api_router.post("/payments/{payment_id}/owner-confirm")
async def owner_confirm_payment(payment_id: str, user: dict = Depends(get_current_user)):
    """Owner confirms they received the mobile money payment."""
    payment = await db.payments.find_one({"payment_id": payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    booking = await db.bookings.find_one({"booking_id": payment["booking_id"]}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if booking.get("owner_id") != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    if payment["status"] != "proof_submitted":
        raise HTTPException(status_code=400, detail="No proof submitted for this payment")

    await db.payments.update_one(
        {"payment_id": payment_id},
        {"$set": {
            "status": "completed",
            "confirmed_by": user["user_id"],
            "confirmed_at": datetime.now(timezone.utc).isoformat()
        }}
    )

    await db.bookings.update_one(
        {"booking_id": payment["booking_id"]},
        {"$set": {"payment_status": "paid", "status": "confirmed"}}
    )

    # Block dates
    check_in = datetime.fromisoformat(booking["check_in"])
    check_out = datetime.fromisoformat(booking["check_out"])
    dates_to_block = []
    current = check_in
    while current < check_out:
        dates_to_block.append(current.strftime("%Y-%m-%d"))
        current += timedelta(days=1)

    if booking["item_type"] == "apartment":
        await db.apartments.update_one(
            {"apartment_id": booking["item_id"]},
            {"$addToSet": {"unavailable_dates": {"$each": dates_to_block}}}
        )
    else:
        await db.cars.update_one(
            {"car_id": booking["item_id"]},
            {"$addToSet": {"unavailable_dates": {"$each": dates_to_block}}}
        )

    return {"message": "Paiement confirmé. Réservation validée.", "status": "completed"}


@api_router.post("/payments/{payment_id}/owner-reject")
async def owner_reject_payment(payment_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Owner rejects a payment proof (not received or invalid)."""
    body = await request.json()
    reason = body.get("reason", "Paiement non reçu")

    payment = await db.payments.find_one({"payment_id": payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    booking = await db.bookings.find_one({"booking_id": payment["booking_id"]}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if booking.get("owner_id") != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    await db.payments.update_one(
        {"payment_id": payment_id},
        {"$set": {
            "status": "rejected",
            "rejection_reason": reason,
            "rejected_by": user["user_id"],
            "rejected_at": datetime.now(timezone.utc).isoformat()
        }}
    )

    await db.bookings.update_one(
        {"booking_id": payment["booking_id"]},
        {"$set": {"payment_status": "rejected"}}
    )

    return {"message": "Paiement rejeté.", "status": "rejected"}


@api_router.get("/owner/pending-payments")
async def get_owner_pending_payments(user: dict = Depends(get_current_user)):
    """Get all payments awaiting owner confirmation."""
    if user.get("role") not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Owner access required")

    payments = await db.payments.find(
        {"owner_id": user["user_id"], "status": "proof_submitted"},
        {"_id": 0, "proof_screenshot": 0}  # Exclude heavy screenshot data from list
    ).to_list(100)

    return payments


@api_router.get("/payments/{payment_id}/proof")
async def get_payment_proof(payment_id: str, user: dict = Depends(get_current_user)):
    """Get payment proof details including screenshot."""
    payment = await db.payments.find_one({"payment_id": payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    booking = await db.bookings.find_one({"booking_id": payment["booking_id"]}, {"_id": 0})

    # Allow access to payment owner, booking owner, or admin
    if (payment["user_id"] != user["user_id"]
            and booking.get("owner_id") != user["user_id"]
            and user.get("role") != "admin"):
        raise HTTPException(status_code=403, detail="Not authorized")

    return payment

# ============ CITIES ROUTES ============

@api_router.get("/cities")
async def get_cities():
    cities = [
        {"name": "Douala", "apartments_count": 0, "cars_count": 0},
        {"name": "Yaoundé", "apartments_count": 0, "cars_count": 0},
        {"name": "Bafoussam", "apartments_count": 0, "cars_count": 0},
        {"name": "Bamenda", "apartments_count": 0, "cars_count": 0},
        {"name": "Garoua", "apartments_count": 0, "cars_count": 0},
        {"name": "Maroua", "apartments_count": 0, "cars_count": 0},
        {"name": "Kribi", "apartments_count": 0, "cars_count": 0},
        {"name": "Limbe", "apartments_count": 0, "cars_count": 0}
    ]
    
    for city in cities:
        apt_count = await db.apartments.count_documents({"city": {"$regex": city["name"], "$options": "i"}, "is_available": True})
        car_count = await db.cars.count_documents({"city": {"$regex": city["name"], "$options": "i"}, "is_available": True})
        city["apartments_count"] = apt_count
        city["cars_count"] = car_count
    
    return cities

# ============ SEED DATA ============

@api_router.post("/seed")
async def seed_data():
    """Seed database with sample data"""
    # Create admin user if not exists
    admin_exists = await db.users.find_one({"email": "admin@apartcam.cm"}, {"_id": 0})
    if not admin_exists:
        admin_doc = {
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "email": "admin@apartcam.cm",
            "password": hash_password("admin123"),
            "name": "Admin ApartCam",
            "phone": "+237600000000",
            "picture": None,
            "role": "admin",
            "kyc_status": "verified",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(admin_doc)
    
    # Check if apartments already seeded
    apt_count = await db.apartments.count_documents({})
    if apt_count == 0:
        sample_apartments = [
            {
                "apartment_id": f"apt_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "title": "Appartement Moderne à Bonapriso",
                "description": "Magnifique appartement meublé avec vue sur la ville. Climatisation, WiFi, parking sécurisé. Idéal pour séjour d'affaires.",
                "location": "Bonapriso, près du Rond-Point Deido",
                "city": "Douala",
                "price_per_night": 35000,
                "bedrooms": 2,
                "bathrooms": 1,
                "amenities": ["WiFi", "Climatisation", "Parking", "TV", "Cuisine équipée"],
                "images": ["https://images.unsplash.com/photo-1600494448644-50b41080adbd?w=800", "https://images.unsplash.com/photo-1653974123446-3eeff06fb6fb?w=800"],
                "whatsapp_number": "+237690000001",
                "is_available": True,
                "rating": 4.8,
                "reviews_count": 24,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "apartment_id": f"apt_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "title": "Studio Cosy au Bastos",
                "description": "Studio entièrement équipé dans le quartier diplomatique. Sécurité 24h, gardien, eau chaude.",
                "location": "Bastos, Yaoundé",
                "city": "Yaoundé",
                "price_per_night": 25000,
                "bedrooms": 1,
                "bathrooms": 1,
                "amenities": ["WiFi", "Climatisation", "Sécurité 24h", "Eau chaude"],
                "images": ["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800", "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800"],
                "whatsapp_number": "+237670000002",
                "is_available": True,
                "rating": 4.5,
                "reviews_count": 18,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "apartment_id": f"apt_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "title": "Villa de Luxe à Kribi",
                "description": "Villa en bord de mer avec piscine privée. Parfait pour vacances en famille ou entre amis.",
                "location": "Kribi Plage",
                "city": "Kribi",
                "price_per_night": 85000,
                "bedrooms": 4,
                "bathrooms": 3,
                "amenities": ["Piscine", "Vue mer", "WiFi", "Climatisation", "Personnel", "Parking", "Jardin"],
                "images": ["https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800", "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800"],
                "whatsapp_number": "+237680000003",
                "is_available": True,
                "rating": 4.9,
                "reviews_count": 32,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "apartment_id": f"apt_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "title": "Appartement Familial à Akwa",
                "description": "Grand appartement de 3 chambres, idéal pour famille. Proche des commerces et restaurants.",
                "location": "Akwa, Boulevard de la Liberté",
                "city": "Douala",
                "price_per_night": 45000,
                "bedrooms": 3,
                "bathrooms": 2,
                "amenities": ["WiFi", "Climatisation", "Parking", "TV", "Lave-linge", "Cuisine équipée"],
                "images": ["https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800", "https://images.unsplash.com/photo-1560185007-c5ca9d2c014d?w=800"],
                "whatsapp_number": "+237691000004",
                "is_available": True,
                "rating": 4.6,
                "reviews_count": 15,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "apartment_id": f"apt_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "title": "Loft Artistique à Nlongkak",
                "description": "Loft unique avec décoration africaine contemporaine. Espace ouvert lumineux, parfait pour créatifs.",
                "location": "Nlongkak, Yaoundé",
                "city": "Yaoundé",
                "price_per_night": 30000,
                "bedrooms": 1,
                "bathrooms": 1,
                "amenities": ["WiFi", "Climatisation", "Terrasse", "Décoration unique"],
                "images": ["https://images.unsplash.com/photo-1536376072261-38c75010e6c9?w=800", "https://images.unsplash.com/photo-1600210492493-0946911123ea?w=800"],
                "whatsapp_number": "+237677000005",
                "is_available": True,
                "rating": 4.7,
                "reviews_count": 21,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "apartment_id": f"apt_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "title": "Bungalow à Limbe",
                "description": "Charmant bungalow avec vue sur le Mont Cameroun. Proche du jardin botanique et de la plage.",
                "location": "Limbe, Mile 4",
                "city": "Limbe",
                "price_per_night": 40000,
                "bedrooms": 2,
                "bathrooms": 1,
                "amenities": ["Vue montagne", "Jardin", "WiFi", "Parking", "Barbecue"],
                "images": ["https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800", "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800"],
                "whatsapp_number": "+237699000006",
                "is_available": True,
                "rating": 4.4,
                "reviews_count": 12,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            }
        ]
        await db.apartments.insert_many(sample_apartments)
    
    # Check if cars already seeded
    car_count = await db.cars.count_documents({})
    if car_count == 0:
        sample_cars = [
            {
                "car_id": f"car_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "brand": "Toyota",
                "model": "Land Cruiser Prado",
                "year": 2022,
                "description": "SUV luxueux parfait pour les déplacements en ville ou les voyages. Climatisation, GPS, sièges cuir.",
                "location": "Bonapriso, Douala",
                "city": "Douala",
                "price_per_day": 50000,
                "price_with_driver": 25000,
                "seats": 7,
                "transmission": "automatic",
                "fuel_type": "diesel",
                "features": ["Climatisation", "GPS", "Bluetooth", "Sièges cuir", "Caméra recul"],
                "images": ["https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=800", "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?w=800"],
                "whatsapp_number": "+237690100001",
                "is_available": True,
                "rating": 4.9,
                "reviews_count": 45,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "car_id": f"car_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "brand": "Mercedes-Benz",
                "model": "Classe E",
                "year": 2023,
                "description": "Berline de prestige idéale pour les rendez-vous d'affaires ou événements spéciaux.",
                "location": "Bastos, Yaoundé",
                "city": "Yaoundé",
                "price_per_day": 75000,
                "price_with_driver": 30000,
                "seats": 5,
                "transmission": "automatic",
                "fuel_type": "essence",
                "features": ["Climatisation", "GPS", "Bluetooth", "Sièges cuir", "Toit ouvrant", "Son premium"],
                "images": ["https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=800", "https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?w=800"],
                "whatsapp_number": "+237670100002",
                "is_available": True,
                "rating": 4.8,
                "reviews_count": 28,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "car_id": f"car_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "brand": "Toyota",
                "model": "Corolla",
                "year": 2021,
                "description": "Voiture économique et fiable pour les déplacements quotidiens. Faible consommation.",
                "location": "Akwa, Douala",
                "city": "Douala",
                "price_per_day": 25000,
                "price_with_driver": 15000,
                "seats": 5,
                "transmission": "automatic",
                "fuel_type": "essence",
                "features": ["Climatisation", "Bluetooth", "USB", "Économique"],
                "images": ["https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?w=800", "https://images.unsplash.com/photo-1590362891991-f776e747a588?w=800"],
                "whatsapp_number": "+237691100003",
                "is_available": True,
                "rating": 4.5,
                "reviews_count": 67,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "car_id": f"car_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "brand": "Mitsubishi",
                "model": "Pajero",
                "year": 2020,
                "description": "4x4 robuste parfait pour les routes difficiles et les excursions. Idéal pour Kribi ou le Nord.",
                "location": "Centre-ville, Yaoundé",
                "city": "Yaoundé",
                "price_per_day": 45000,
                "price_with_driver": 20000,
                "seats": 7,
                "transmission": "manual",
                "fuel_type": "diesel",
                "features": ["4x4", "Climatisation", "GPS", "Robuste", "Galerie de toit"],
                "images": ["https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=800", "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800"],
                "whatsapp_number": "+237677100004",
                "is_available": True,
                "rating": 4.6,
                "reviews_count": 34,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "car_id": f"car_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "brand": "Hyundai",
                "model": "H1",
                "year": 2022,
                "description": "Minibus confortable pour les groupes ou les transferts aéroport. Climatisé avec grand coffre.",
                "location": "Aéroport, Douala",
                "city": "Douala",
                "price_per_day": 60000,
                "price_with_driver": 25000,
                "seats": 9,
                "transmission": "automatic",
                "fuel_type": "diesel",
                "features": ["Climatisation", "Grand coffre", "Confort groupe", "Transfert aéroport"],
                "images": ["https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=800", "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800"],
                "whatsapp_number": "+237699100005",
                "is_available": True,
                "rating": 4.7,
                "reviews_count": 52,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "car_id": f"car_{uuid.uuid4().hex[:12]}",
                "owner_id": "system",
                "brand": "Range Rover",
                "model": "Sport",
                "year": 2023,
                "description": "SUV de luxe ultime. Parfait pour les VIP et les occasions spéciales.",
                "location": "Bonapriso, Douala",
                "city": "Douala",
                "price_per_day": 120000,
                "price_with_driver": 40000,
                "seats": 5,
                "transmission": "automatic",
                "fuel_type": "essence",
                "features": ["Luxe", "Climatisation", "GPS", "Sièges cuir", "Son premium", "Toit panoramique"],
                "images": ["https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?w=800", "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?w=800"],
                "whatsapp_number": "+237690200006",
                "is_available": True,
                "rating": 5.0,
                "reviews_count": 15,
                "unavailable_dates": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            }
        ]
        await db.cars.insert_many(sample_cars)
    
    apt_count = await db.apartments.count_documents({})
    car_count = await db.cars.count_documents({})
    return {"message": "Database seeded", "apartments": apt_count, "cars": car_count}

# ============================================================
# MODULE TONTINE - 6 MODULES SÉPARÉS
# ============================================================

# ============ MODULE 1: TONTINE GROUPS ============

class TontineCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    contribution_amount: float  # Montant cotisation en XAF
    frequency: Literal["weekly", "biweekly", "monthly"] = "monthly"
    max_members: int
    start_date: str  # ISO date
    rules: Optional[str] = ""  # Règles personnalisées
    draw_method: Literal["random", "sequential", "auction"] = "sequential"
    is_premium: bool = False  # Premium = paid tier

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
        "status": "recruiting",  # recruiting, active, completed, cancelled
        "current_cycle": 0,
        "total_cycles": tontine.max_members,
        "current_beneficiary_id": None,
        "payout_order": [],  # List of user_ids in payout order
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.tontines.insert_one(tontine_doc)

    # Add organizer as first member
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

    # Initialize score for organizer if not exists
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

    # Attach user's role in each tontine
    role_map = {m["tontine_id"]: m["role"] for m in memberships}
    for t in tontines:
        t["my_role"] = role_map.get(t["tontine_id"], "member")

    return tontines


@api_router.get("/tontine/{tontine_id}")
async def get_tontine(tontine_id: str, user: dict = Depends(get_current_user)):
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")

    # Check membership
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    tontine["is_member"] = member is not None
    tontine["my_role"] = member["role"] if member else None

    # Get members list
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
        raise HTTPException(status_code=400, detail="Tontine complète")

    existing = await db.tontine_members.find_one(
        {"tontine_id": tontine["tontine_id"], "user_id": user["user_id"]}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Vous êtes déjà membre")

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

    # Initialize score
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
    return {"message": "Membre retiré"}


# ============ MODULE 2: CONTRIBUTIONS ============

class ContributionCreate(BaseModel):
    payment_method: Literal["orange_money", "mtn_momo", "paypal"]
    phone_number: Optional[str] = None

class ContributionProof(BaseModel):
    proof_screenshot: str  # Base64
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
        raise HTTPException(status_code=403, detail="Vous n'êtes pas membre actif")

    # Check if already contributed this cycle
    existing = await db.contributions.find_one({
        "tontine_id": tontine_id,
        "user_id": user["user_id"],
        "cycle": tontine["current_cycle"],
        "status": {"$in": ["pending", "proof_submitted", "confirmed"]}
    })
    if existing:
        raise HTTPException(status_code=400, detail="Vous avez déjà contribué pour ce cycle")

    # Get beneficiary phone for this cycle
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

    # Calculate if late
    is_late = False
    late_fee = 0
    # Simple late detection: if contribution is made after expected cycle date
    # (In real app, this would compare against cycle deadline)

    contribution_doc = {
        "contribution_id": contribution_id,
        "tontine_id": tontine_id,
        "user_id": user["user_id"],
        "user_name": user.get("name", ""),
        "cycle": tontine["current_cycle"],
        "beneficiary_id": beneficiary_id,
        "beneficiary_name": beneficiary_name,
        "amount": amount,
        "late_fee": late_fee,
        "total_amount": amount + late_fee,
        "payment_method": data.payment_method,
        "phone_number": data.phone_number,
        "beneficiary_phone": beneficiary_phone,
        "status": "pending",  # pending, proof_submitted, confirmed, rejected, missed
        "proof_screenshot": None,
        "transaction_id": None,
        "is_late": is_late,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "confirmed_at": None
    }
    await db.contributions.insert_one(contribution_doc)

    # Build payment instructions
    if data.payment_method in ("orange_money", "mtn_momo"):
        target_phone = beneficiary_phone or "Non défini"
        ussd_code = "*126#" if data.payment_method == "orange_money" else "*126#"
        operator = "Orange Money" if data.payment_method == "orange_money" else "MTN Mobile Money"

        # Generate USSD deep link (tel: scheme for mobile)
        # Format: tel:*126*1*PHONE*AMOUNT#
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
                f"Envoyez {int(amount)} XAF à {beneficiary_name} ({target_phone}) via {operator}.\n"
                f"1. Composez {ussd_code}\n"
                f"2. Transfert d'argent\n"
                f"3. Numéro: {target_phone}\n"
                f"4. Montant: {int(amount)} XAF\n"
                f"5. Confirmez avec votre PIN\n"
                f"6. Uploadez la capture d'écran ici"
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
        raise HTTPException(status_code=400, detail="Contribution déjà traitée")

    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {
            "status": "proof_submitted",
            "proof_screenshot": data.proof_screenshot,
            "transaction_id": data.transaction_id,
            "proof_submitted_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    return {"message": "Preuve envoyée. En attente de confirmation du bénéficiaire.", "status": "proof_submitted"}


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/confirm")
async def beneficiary_confirm_contribution(tontine_id: str, contribution_id: str, user: dict = Depends(get_current_user)):
    """Beneficiary ('celui qui bouffe') confirms they received the money."""
    contribution = await db.contributions.find_one({"contribution_id": contribution_id}, {"_id": 0})
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})

    # Only beneficiary or organizer can confirm
    if (contribution.get("beneficiary_id") != user["user_id"]
            and tontine.get("organizer_id") != user["user_id"]
            and user.get("role") != "admin"):
        raise HTTPException(status_code=403, detail="Seul le bénéficiaire ou l'organisateur peut confirmer")

    if contribution["status"] != "proof_submitted":
        raise HTTPException(status_code=400, detail="Aucune preuve soumise")

    now = datetime.now(timezone.utc).isoformat()
    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {
            "status": "confirmed",
            "confirmed_at": now,
            "confirmed_by": user["user_id"]
        }}
    )

    # Update member stats
    await db.tontine_members.update_one(
        {"tontine_id": tontine_id, "user_id": contribution["user_id"]},
        {"$inc": {
            "total_contributed": contribution["amount"],
            "on_time_count": 0 if contribution.get("is_late") else 1,
            "late_count": 1 if contribution.get("is_late") else 0
        }}
    )

    # Update beneficiary's received total
    if contribution.get("beneficiary_id"):
        await db.tontine_members.update_one(
            {"tontine_id": tontine_id, "user_id": contribution["beneficiary_id"]},
            {"$inc": {"total_received": contribution["amount"]}}
        )

    # Update TontineScore
    score_change = TONTINE_SCORE_ON_TIME if not contribution.get("is_late") else TONTINE_SCORE_LATE
    await _update_score(contribution["user_id"], score_change, f"Cotisation cycle {contribution['cycle']+1}" + (" (en retard)" if contribution.get("is_late") else ""))

    # Also reward beneficiary for confirming quickly
    await _update_score(user["user_id"], TONTINE_SCORE_CONFIRM, "Confirmation rapide de réception")

    return {"message": "Cotisation confirmée!", "status": "confirmed"}


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/reject")
async def beneficiary_reject_contribution(tontine_id: str, contribution_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Beneficiary rejects a contribution proof."""
    body = await request.json()
    reason = body.get("reason", "Paiement non reçu")

    contribution = await db.contributions.find_one({"contribution_id": contribution_id}, {"_id": 0})
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})

    if (contribution.get("beneficiary_id") != user["user_id"]
            and tontine.get("organizer_id") != user["user_id"]
            and user.get("role") != "admin"):
        raise HTTPException(status_code=403, detail="Non autorisé")

    await db.contributions.update_one(
        {"contribution_id": contribution_id},
        {"$set": {"status": "rejected", "rejection_reason": reason}}
    )
    return {"message": "Cotisation rejetée", "status": "rejected"}


@api_router.post("/tontine/{tontine_id}/contribute/{contribution_id}/paypal-confirm")
async def paypal_confirm_contribution(tontine_id: str, contribution_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Auto-confirm PayPal contribution (diaspora)."""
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
        {"$set": {
            "status": "confirmed",
            "paypal_order_id": paypal_order_id,
            "confirmed_at": now
        }}
    )

    # Update stats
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

    return {"message": "Cotisation PayPal confirmée!", "status": "confirmed"}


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
    """Internal: update a user's TontineScore."""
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

    # Keep last 50 history entries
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
    """View another member's score (premium feature or free summary)."""
    score = await db.tontine_scores.find_one({"user_id": user_id}, {"_id": 0})
    if not score:
        return {"user_id": user_id, "score": TONTINE_SCORE_INITIAL, "level": "Nouveau"}

    # Free: only show score + level. Premium: full history
    result = {
        "user_id": user_id,
        "score": score["score"],
        "level": _get_score_level(score["score"]),
        "total_tontines": score.get("total_tontines", 0),
        "total_contributions": score.get("total_contributions", 0),
        "on_time_rate": score.get("on_time_rate", 100.0)
    }
    # TODO: gate detailed history behind premium check
    result["history"] = score.get("history", [])[-10:]  # Last 10 events
    return result


def _get_score_level(score: int) -> str:
    if score >= 900:
        return "Excellent"
    elif score >= 750:
        return "Très fiable"
    elif score >= 600:
        return "Fiable"
    elif score >= 450:
        return "Moyen"
    elif score >= 300:
        return "Risqué"
    else:
        return "Très risqué"


# ============ MODULE 4: AUTO-DRAW + PENALTIES ============

@api_router.post("/tontine/{tontine_id}/draw")
async def execute_draw(tontine_id: str, user: dict = Depends(get_current_user)):
    """Execute the draw for the next cycle. Only organizer can trigger."""
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")
    if tontine["organizer_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut lancer le tirage")

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "status": "active"},
        {"_id": 0}
    ).to_list(100)

    if not members:
        raise HTTPException(status_code=400, detail="Aucun membre actif")

    # Get members who haven't been beneficiary yet
    already_benefited = set(tontine.get("payout_order", []))
    eligible = [m for m in members if m["user_id"] not in already_benefited]

    if not eligible:
        raise HTTPException(status_code=400, detail="Tous les membres ont déjà reçu. La tontine est terminée.")

    # Draw based on method
    if tontine["draw_method"] == "random":
        winner = random.choice(eligible)
    elif tontine["draw_method"] == "sequential":
        # Sequential: by join order
        winner = eligible[0]
    else:
        # Auction: highest score goes first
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

    # Check if tontine is complete
    if new_cycle >= tontine["total_cycles"]:
        update_data["status"] = "completed"

    await db.tontines.update_one({"tontine_id": tontine_id}, {"$set": update_data})

    return {
        "message": f"Cycle {new_cycle}: {winner['name']} est le bénéficiaire!",
        "cycle": new_cycle,
        "beneficiary": {
            "user_id": winner["user_id"],
            "name": winner["name"],
            "phone": winner.get("phone", "")
        },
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

    # Add unscheduled members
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
    """Organizer checks for missed payments and applies penalties."""
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")
    if tontine["organizer_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Non autorisé")

    current_cycle = tontine["current_cycle"]
    if current_cycle == 0:
        return {"message": "Aucun cycle en cours", "penalties": []}

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id, "status": "active"}, {"_id": 0}
    ).to_list(100)

    # Find who hasn't contributed for current cycle
    contributions = await db.contributions.find(
        {"tontine_id": tontine_id, "cycle": current_cycle - 1, "status": "confirmed"},
        {"_id": 0}
    ).to_list(100)

    paid_users = {c["user_id"] for c in contributions}
    penalties = []

    for m in members:
        if m["user_id"] == tontine.get("current_beneficiary_id"):
            continue  # Beneficiary doesn't pay themselves
        if m["user_id"] not in paid_users:
            # Apply missed payment penalty
            await db.tontine_members.update_one(
                {"tontine_id": tontine_id, "user_id": m["user_id"]},
                {"$inc": {"missed_count": 1}}
            )
            new_score = await _update_score(m["user_id"], TONTINE_SCORE_MISSED, f"Cotisation manquée cycle {current_cycle}")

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

            # Auto-exclude if too many missed payments
            if updated_member.get("missed_count", 0) >= TONTINE_MAX_MISSED_BEFORE_EXCLUSION:
                await db.tontine_members.update_one(
                    {"tontine_id": tontine_id, "user_id": m["user_id"]},
                    {"$set": {"status": "excluded"}}
                )
                await db.tontines.update_one(
                    {"tontine_id": tontine_id},
                    {"$inc": {"current_members": -1}}
                )
                await _update_score(m["user_id"], -100, f"Exclu de la tontine '{tontine['name']}' après {TONTINE_MAX_MISSED_BEFORE_EXCLUSION} absences")
                penalty_info["auto_excluded"] = True

            penalties.append(penalty_info)

    return {
        "message": f"{len(penalties)} membre(s) pénalisé(s)",
        "cycle": current_cycle,
        "penalties": penalties
    }


# ============ MODULE 5: REAL-TIME CHAT (WebSocket) ============

class ChatMessage(BaseModel):
    content: str
    recipient_id: Optional[str] = None  # None = group message, set = DM


# WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}  # tontine_id -> [websockets]
        self.user_connections: dict[str, WebSocket] = {}  # user_id -> websocket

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
    # Extract token from query params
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

    # Verify membership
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
                "recipient_id": recipient_id,  # None = group, set = DM
                "content": content,
                "type": "dm" if recipient_id else "group",
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.messages.insert_one(msg_doc)
            msg_doc.pop("_id", None)

            if recipient_id:
                # DM: send to recipient and sender only
                await ws_manager.send_dm(recipient_id, msg_doc)
                await websocket.send_json(msg_doc)
            else:
                # Group: broadcast to all
                await ws_manager.broadcast(tontine_id, msg_doc)

    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, tontine_id, user_id)


# REST fallback for chat
@api_router.get("/tontine/{tontine_id}/messages")
async def get_messages(tontine_id: str, limit: int = 50, user: dict = Depends(get_current_user)):
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    # Group messages
    messages = await db.messages.find(
        {"tontine_id": tontine_id, "type": "group"},
        {"_id": 0}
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
    """REST fallback for sending messages (when WebSocket not available)."""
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

    # Try to broadcast via WebSocket too
    if msg.recipient_id:
        await ws_manager.send_dm(msg.recipient_id, msg_doc)
    else:
        await ws_manager.broadcast(tontine_id, msg_doc)

    return msg_doc


# ============ MODULE 6: MONETIZATION ============

@api_router.get("/tontine/{tontine_id}/stats")
async def get_tontine_stats(tontine_id: str, user: dict = Depends(get_current_user)):
    """Get detailed stats for a tontine (organizer view)."""
    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine not found")

    members = await db.tontine_members.find(
        {"tontine_id": tontine_id}, {"_id": 0}
    ).to_list(100)

    contributions = await db.contributions.find(
        {"tontine_id": tontine_id}, {"_id": 0, "proof_screenshot": 0}
    ).to_list(1000)

    total_contributed = sum(c["amount"] for c in contributions if c["status"] == "confirmed")
    total_pending = sum(c["amount"] for c in contributions if c["status"] in ("pending", "proof_submitted"))
    on_time = sum(1 for c in contributions if c["status"] == "confirmed" and not c.get("is_late"))
    late = sum(1 for c in contributions if c["status"] == "confirmed" and c.get("is_late"))
    missed = sum(1 for c in contributions if c["status"] == "missed")

    active_members = [m for m in members if m["status"] == "active"]
    excluded_members = [m for m in members if m["status"] == "excluded"]

    pot_per_cycle = tontine["contribution_amount"] * (len(active_members) - 1) if active_members else 0

    # Platform revenue (if premium)
    platform_fee_total = 0
    if tontine.get("is_premium"):
        platform_fee_total = total_contributed * TONTINE_PLATFORM_FEE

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
        "excluded_members": len(excluded_members),
        "collection_rate": round(on_time / max(on_time + late + missed, 1) * 100, 1),
        "on_time_payments": on_time,
        "late_payments": late,
        "missed_payments": missed,
        "platform_fee_total": platform_fee_total,
        "is_premium": tontine.get("is_premium", False)
    }


@api_router.get("/platform/stats")
async def get_platform_stats(user: dict = Depends(get_current_user)):
    """Admin: global platform monetization stats."""
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")

    total_tontines = await db.tontines.count_documents({})
    active_tontines = await db.tontines.count_documents({"status": "active"})
    premium_tontines = await db.tontines.count_documents({"is_premium": True})
    total_users = await db.users.count_documents({})
    total_members = await db.tontine_members.count_documents({})

    # Revenue from premium tontines
    confirmed = await db.contributions.find(
        {"status": "confirmed"}, {"_id": 0, "amount": 1, "payment_method": 1}
    ).to_list(10000)

    total_volume = sum(c["amount"] for c in confirmed)
    paypal_volume = sum(c["amount"] for c in confirmed if c.get("payment_method") == "paypal")
    platform_fees = total_volume * TONTINE_PLATFORM_FEE
    paypal_spread = paypal_volume * 0.02  # ~2% spread on PayPal conversions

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
    position: Optional[str] = None  # For bureau_election: president, treasurer, secretary
    candidates: Optional[List[str]] = None  # List of user_ids
    options: Optional[List[str]] = None  # For decision votes: option labels
    duration_hours: int = 72  # Default 3 days

class CastVote(BaseModel):
    choice: str  # user_id for elections, option text for decisions


@api_router.post("/tontine/{tontine_id}/votes/create")
async def create_vote(tontine_id: str, vote: VoteCreate, user: dict = Depends(get_current_user)):
    """Create a new vote/election in the tontine."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut créer un vote")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine introuvable")

    # Build candidates/options
    if vote.vote_type == "bureau_election":
        if not vote.position:
            raise HTTPException(status_code=400, detail="Position requise pour une élection")
        # All active members are candidates by default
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
        "votes": {},  # {user_id: choice}
        "results": {},
        "winner": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "closes_at": (datetime.now(timezone.utc) + timedelta(hours=vote.duration_hours)).isoformat()
    }
    await db.tontine_votes.insert_one(vote_doc)
    vote_doc.pop("_id", None)

    # Notify via chat
    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Système",
        "content": f"📊 Nouveau vote: {vote.title} — Votez avant {vote.duration_hours}h!",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return vote_doc


@api_router.post("/tontine/{tontine_id}/votes/{vote_id}/cast")
async def cast_vote(tontine_id: str, vote_id: str, ballot: CastVote, user: dict = Depends(get_current_user)):
    """Cast a vote."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    vote_doc = await db.tontine_votes.find_one({"vote_id": vote_id, "tontine_id": tontine_id})
    if not vote_doc:
        raise HTTPException(status_code=404, detail="Vote introuvable")
    if vote_doc["status"] != "open":
        raise HTTPException(status_code=400, detail="Ce vote est fermé")
    if datetime.fromisoformat(vote_doc["closes_at"]) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Le délai de vote est expiré")
    if user["user_id"] in vote_doc.get("votes", {}):
        raise HTTPException(status_code=400, detail="Vous avez déjà voté")

    # Validate choice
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

    return {"message": "Vote enregistré", "choice": ballot.choice}


@api_router.post("/tontine/{tontine_id}/votes/{vote_id}/close")
async def close_vote(tontine_id: str, vote_id: str, user: dict = Depends(get_current_user)):
    """Close a vote and compute results."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut clôturer le vote")

    vote_doc = await db.tontine_votes.find_one({"vote_id": vote_id, "tontine_id": tontine_id})
    if not vote_doc:
        raise HTTPException(status_code=404, detail="Vote introuvable")
    if vote_doc["status"] != "open":
        raise HTTPException(status_code=400, detail="Vote déjà fermé")

    # Tally results
    votes = vote_doc.get("votes", {})
    tally = {}
    for voter_id, choice in votes.items():
        tally[choice] = tally.get(choice, 0) + 1

    winner = max(tally, key=tally.get) if tally else None

    await db.tontine_votes.update_one(
        {"vote_id": vote_id},
        {"$set": {
            "status": "closed",
            "results": tally,
            "winner": winner,
            "closed_at": datetime.now(timezone.utc).isoformat()
        }}
    )

    # If bureau election, update member role
    if vote_doc["vote_type"] == "bureau_election" and winner and vote_doc.get("position"):
        position = vote_doc["position"]
        # Remove old position holder
        await db.tontine_members.update_many(
            {"tontine_id": tontine_id, f"bureau_position": position},
            {"$unset": {"bureau_position": ""}}
        )
        # Assign new position
        await db.tontine_members.update_one(
            {"tontine_id": tontine_id, "user_id": winner},
            {"$set": {"bureau_position": position}}
        )

    # Notify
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
        "sender_name": "Système",
        "content": f"📊 Vote terminé: {vote_doc['title']} — Résultat: {winner_name} ({tally.get(winner, 0)} voix)",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return {"message": "Vote clôturé", "results": tally, "winner": winner}


@api_router.get("/tontine/{tontine_id}/votes")
async def get_votes(tontine_id: str, user: dict = Depends(get_current_user)):
    """Get all votes for a tontine."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    votes = await db.tontine_votes.find(
        {"tontine_id": tontine_id}, {"_id": 0}
    ).sort("created_at", -1).to_list(100)

    # Enrich with candidate names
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
        # Hide individual votes for privacy
        v.pop("votes", None)

    return votes


@api_router.get("/tontine/{tontine_id}/bureau")
async def get_bureau(tontine_id: str, user: dict = Depends(get_current_user)):
    """Get current bureau members."""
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
    scheduled_at: str  # ISO datetime
    meeting_type: Literal["in_person", "video"] = "video"
    video_link: Optional[str] = None  # Zoom, Google Meet, etc.

class MeetingReport(BaseModel):
    summary: str
    decisions: Optional[List[str]] = None
    attendees: Optional[List[str]] = None  # user_ids
    next_steps: Optional[List[str]] = None
    recording_link: Optional[str] = None


@api_router.post("/tontine/{tontine_id}/meetings/create")
async def create_meeting(tontine_id: str, meeting: MeetingCreate, user: dict = Depends(get_current_user)):
    """Schedule a new meeting."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut planifier une réunion")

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

    # Notify
    type_label = "vidéo-conférence" if meeting.meeting_type == "video" else "présentielle"
    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Système",
        "content": f"📅 Réunion {type_label} planifiée: {meeting.title} — {meeting.scheduled_at[:10]}",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return meeting_doc


@api_router.post("/tontine/{tontine_id}/meetings/{meeting_id}/confirm-attendance")
async def confirm_meeting_attendance(tontine_id: str, meeting_id: str, user: dict = Depends(get_current_user)):
    """Confirm attendance for a meeting."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    meeting = await db.tontine_meetings.find_one({"meeting_id": meeting_id, "tontine_id": tontine_id})
    if not meeting:
        raise HTTPException(status_code=404, detail="Réunion introuvable")

    if user["user_id"] not in meeting.get("attendees_confirmed", []):
        await db.tontine_meetings.update_one(
            {"meeting_id": meeting_id},
            {"$addToSet": {"attendees_confirmed": user["user_id"]}}
        )

    return {"message": "Présence confirmée"}


@api_router.post("/tontine/{tontine_id}/meetings/{meeting_id}/report")
async def submit_meeting_report(tontine_id: str, meeting_id: str, report: MeetingReport, user: dict = Depends(get_current_user)):
    """Submit a meeting report/minutes."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member or member.get("role") != "organizer":
        raise HTTPException(status_code=403, detail="Seul l'organisateur peut soumettre le rapport")

    meeting = await db.tontine_meetings.find_one({"meeting_id": meeting_id, "tontine_id": tontine_id})
    if not meeting:
        raise HTTPException(status_code=404, detail="Réunion introuvable")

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

    # Notify
    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Système",
        "content": f"📝 Compte rendu disponible: {meeting['title']}",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return {"message": "Rapport soumis", "report": report_doc}


@api_router.get("/tontine/{tontine_id}/meetings")
async def get_meetings(tontine_id: str, user: dict = Depends(get_current_user)):
    """Get all meetings for a tontine."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    meetings = await db.tontine_meetings.find(
        {"tontine_id": tontine_id}, {"_id": 0}
    ).sort("scheduled_at", -1).to_list(100)

    # Enrich with attendee names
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
    """Get a single meeting with full report."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    meeting = await db.tontine_meetings.find_one(
        {"meeting_id": meeting_id, "tontine_id": tontine_id}, {"_id": 0}
    )
    if not meeting:
        raise HTTPException(status_code=404, detail="Réunion introuvable")

    # Enrich attendee names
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
    repayment_cycles: int = 3  # How many cycles to repay

class LoanVote(BaseModel):
    approved: bool
    comment: Optional[str] = None


@api_router.post("/tontine/{tontine_id}/loans/request")
async def request_loan(tontine_id: str, loan: LoanRequest, user: dict = Depends(get_current_user)):
    """Request a loan from the tontine fund."""
    member = await db.tontine_members.find_one(
        {"tontine_id": tontine_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0}
    )
    if not member:
        raise HTTPException(status_code=403, detail="Non membre")

    tontine = await db.tontines.find_one({"tontine_id": tontine_id}, {"_id": 0})
    if not tontine:
        raise HTTPException(status_code=404, detail="Tontine introuvable")

    # Check TontineScore — minimum 400 to request loans
    score = await db.tontine_scores.find_one({"user_id": user["user_id"]}, {"_id": 0})
    user_score = score["score"] if score else TONTINE_SCORE_INITIAL
    if user_score < 400:
        raise HTTPException(status_code=403, detail=f"TontineScore insuffisant ({user_score}/400 minimum)")

    # Max loan = contribution_amount × repayment_cycles
    max_loan = tontine["contribution_amount"] * loan.repayment_cycles
    if loan.amount > max_loan:
        raise HTTPException(status_code=400, detail=f"Montant max: {max_loan} XAF ({loan.repayment_cycles} cycles)")

    # Check no existing active loan
    existing = await db.tontine_loans.find_one(
        {"tontine_id": tontine_id, "borrower_id": user["user_id"], "status": {"$in": ["pending", "approved", "active"]}},
        {"_id": 0}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Vous avez déjà un emprunt en cours")

    # Count active members for voting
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
        "interest_rate": 0.05,  # 5% interest
        "total_with_interest": round(loan.amount * 1.05, 2),
        "status": "pending",  # pending → approved → active → repaid / denied
        "votes": {},  # {user_id: {approved: bool, comment: str}}
        "votes_needed": max(1, active_members // 2 + 1),  # Majority
        "borrower_score": user_score,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.tontine_loans.insert_one(loan_doc)
    loan_doc.pop("_id", None)

    # Notify
    await db.messages.insert_one({
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "tontine_id": tontine_id,
        "sender_id": "system",
        "sender_name": "Système",
        "content": f"💰 Demande d'emprunt: {user.get('name', '')} demande {loan.amount} XAF — Votez!",
        "type": "group",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return loan_doc


@api_router.post("/tontine/{tontine_id}/loans/{loan_id}/vote")
async def vote_loan(tontine_id: str, loan_id: str, vote: LoanVote, user: dict = Depends(get_current_user)):
    """Vote to approve or deny a loan request."""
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
        raise HTTPException(status_code=400, detail="Vous avez déjà voté")

    vote_data = {"approved": vote.approved, "comment": vote.comment}
    await db.tontine_loans.update_one(
        {"loan_id": loan_id},
        {"$set": {f"votes.{user['user_id']}": vote_data}}
    )

    # Check if enough votes to decide
    updated = await db.tontine_loans.find_one({"loan_id": loan_id})
    all_votes = updated.get("votes", {})
    approvals = sum(1 for v in all_votes.values() if v["approved"])
    rejections = sum(1 for v in all_votes.values() if not v["approved"])
    needed = updated["votes_needed"]

    status_update = None
    if approvals >= needed:
        status_update = "approved"
        # Also activate the loan
        await db.tontine_loans.update_one(
            {"loan_id": loan_id},
            {"$set": {"status": "active", "approved_at": datetime.now(timezone.utc).isoformat()}}
        )
        await db.messages.insert_one({
            "message_id": f"msg_{uuid.uuid4().hex[:12]}",
            "tontine_id": tontine_id,
            "sender_id": "system",
            "sender_name": "Système",
            "content": f"✅ Emprunt approuvé: {updated['borrower_name']} — {updated['amount']} XAF",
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
            "sender_name": "Système",
            "content": f"❌ Emprunt refusé: {updated['borrower_name']}",
            "type": "group",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    return {
        "message": "Vote enregistré",
        "approved": vote.approved,
        "current_approvals": approvals,
        "current_rejections": rejections,
        "votes_needed": needed,
        "loan_status": status_update or "pending"
    }


@api_router.post("/tontine/{tontine_id}/loans/{loan_id}/repay")
async def repay_loan(tontine_id: str, loan_id: str, user: dict = Depends(get_current_user)):
    """Record a loan repayment (one cycle's worth)."""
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

    update = {
        "total_repaid": new_total,
        "remaining": max(0, new_remaining)
    }
    if new_remaining <= 0:
        update["status"] = "repaid"
        update["repaid_at"] = datetime.now(timezone.utc).isoformat()
        # Bonus score for completing repayment
        await _update_score(user["user_id"], 20, "loan_repaid")

    await db.tontine_loans.update_one({"loan_id": loan_id}, {"$set": update})

    if new_remaining <= 0:
        await db.messages.insert_one({
            "message_id": f"msg_{uuid.uuid4().hex[:12]}",
            "tontine_id": tontine_id,
            "sender_id": "system",
            "sender_name": "Système",
            "content": f"💰 Emprunt remboursé: {loan['borrower_name']} a fini de rembourser {loan['amount']} XAF",
            "type": "group",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    return {
        "message": "Remboursement enregistré",
        "repayment": repayment,
        "total_repaid": new_total,
        "remaining": max(0, new_remaining),
        "status": update.get("status", "active")
    }


@api_router.get("/tontine/{tontine_id}/loans")
async def get_loans(tontine_id: str, user: dict = Depends(get_current_user)):
    """Get all loans for a tontine."""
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
        # Hide individual votes
        loan.pop("votes", None)

    return loans


# Root endpoint
@api_router.get("/")
async def root():
    return {"message": "ApartCam API - Réservation & Tontine au Cameroun", "version": "3.0"}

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
