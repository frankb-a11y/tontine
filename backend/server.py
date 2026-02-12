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

# Root endpoint
@api_router.get("/")
async def root():
    return {"message": "ApartCam API - Réservation d'appartements et voitures au Cameroun", "version": "2.0"}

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
