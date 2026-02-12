from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import httpx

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

app = FastAPI()
api_router = APIRouter(prefix="/api")

# ============ MODELS ============

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    phone: Optional[str] = None
    is_owner: bool = False

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    email: str
    name: str
    phone: Optional[str] = None
    picture: Optional[str] = None
    is_owner: bool = False
    created_at: str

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

class BookingCreate(BaseModel):
    apartment_id: str
    check_in: str
    check_out: str
    guests: int
    payment_method: str  # 'paypal' or 'orange_money'

class BookingResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    booking_id: str
    apartment_id: str
    user_id: str
    check_in: str
    check_out: str
    guests: int
    total_price: float
    payment_method: str
    payment_status: str
    status: str
    created_at: str

class AvailabilityUpdate(BaseModel):
    dates: List[str]  # List of unavailable dates in ISO format
    
class PaymentInitiate(BaseModel):
    booking_id: str
    payment_method: str
    phone_number: Optional[str] = None  # For Orange Money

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
    # Check cookie first, then Authorization header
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
        
        # Check session in database
        session = await db.user_sessions.find_one({"user_id": user_id, "session_token": token}, {"_id": 0})
        if not session:
            raise HTTPException(status_code=401, detail="Session not found")
        
        # Check expiry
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

# ============ AUTH ROUTES ============

@api_router.post("/auth/register")
async def register(user_data: UserCreate, response: Response):
    # Check if user exists
    existing = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed_pw = hash_password(user_data.password)
    
    user_doc = {
        "user_id": user_id,
        "email": user_data.email,
        "password": hashed_pw,
        "name": user_data.name,
        "phone": user_data.phone,
        "picture": None,
        "is_owner": user_data.is_owner,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.users.insert_one(user_doc)
    
    # Create session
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
    
    # Create clean response without _id (MongoDB mutates the dict)
    user_response = {k: v for k, v in user_doc.items() if k != "_id" and k != "password"}
    return {"user": user_response, "token": token}

@api_router.post("/auth/login")
async def login(credentials: UserLogin, response: Response):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["user_id"])
    
    # Create/update session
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
    
    del user["password"]
    return {"user": user, "token": token}

@api_router.post("/auth/session")
async def exchange_session(request: Request, response: Response):
    """Exchange Emergent session_id for local session"""
    body = await request.json()
    session_id = body.get("session_id")
    
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")
    
    # Call Emergent Auth API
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
    
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data["email"]}, {"_id": 0})
    
    if existing_user:
        user_id = existing_user["user_id"]
        # Update user info
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {
                "name": user_data.get("name", existing_user.get("name")),
                "picture": user_data.get("picture", existing_user.get("picture"))
            }}
        )
    else:
        # Create new user
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": user_data["email"],
            "password": None,  # Google auth users don't have password
            "name": user_data.get("name", ""),
            "phone": None,
            "picture": user_data.get("picture"),
            "is_owner": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user_doc)
    
    # Create local session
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
async def create_apartment(apartment: ApartmentCreate, user: dict = Depends(get_current_user)):
    if not user.get("is_owner"):
        raise HTTPException(status_code=403, detail="Only owners can create apartments")
    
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
    del apartment_doc["unavailable_dates"]
    return apartment_doc

@api_router.put("/apartments/{apartment_id}", response_model=ApartmentResponse)
async def update_apartment(apartment_id: str, updates: ApartmentUpdate, user: dict = Depends(get_current_user)):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if apartment["owner_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {k: v for k, v in updates.model_dump().items() if v is not None}
    if update_data:
        await db.apartments.update_one({"apartment_id": apartment_id}, {"$set": update_data})
    
    updated = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0, "unavailable_dates": 0})
    return updated

@api_router.delete("/apartments/{apartment_id}")
async def delete_apartment(apartment_id: str, user: dict = Depends(get_current_user)):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if apartment["owner_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.apartments.delete_one({"apartment_id": apartment_id})
    return {"message": "Apartment deleted"}

@api_router.get("/apartments/{apartment_id}/availability")
async def get_availability(apartment_id: str):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0, "unavailable_dates": 1})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    return {"unavailable_dates": apartment.get("unavailable_dates", [])}

@api_router.put("/apartments/{apartment_id}/availability")
async def update_availability(apartment_id: str, availability: AvailabilityUpdate, user: dict = Depends(get_current_user)):
    apartment = await db.apartments.find_one({"apartment_id": apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if apartment["owner_id"] != user["user_id"]:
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

# ============ BOOKINGS ROUTES ============

@api_router.post("/bookings", response_model=BookingResponse)
async def create_booking(booking: BookingCreate, user: dict = Depends(get_current_user)):
    apartment = await db.apartments.find_one({"apartment_id": booking.apartment_id}, {"_id": 0})
    if not apartment:
        raise HTTPException(status_code=404, detail="Apartment not found")
    
    # Calculate total price
    check_in = datetime.fromisoformat(booking.check_in)
    check_out = datetime.fromisoformat(booking.check_out)
    nights = (check_out - check_in).days
    if nights <= 0:
        raise HTTPException(status_code=400, detail="Invalid date range")
    
    total_price = nights * apartment["price_per_night"]
    
    booking_id = f"book_{uuid.uuid4().hex[:12]}"
    booking_doc = {
        "booking_id": booking_id,
        "apartment_id": booking.apartment_id,
        "user_id": user["user_id"],
        "check_in": booking.check_in,
        "check_out": booking.check_out,
        "guests": booking.guests,
        "total_price": total_price,
        "payment_method": booking.payment_method,
        "payment_status": "pending",
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.bookings.insert_one(booking_doc)
    return booking_doc

@api_router.get("/bookings", response_model=List[BookingResponse])
async def get_my_bookings(user: dict = Depends(get_current_user)):
    bookings = await db.bookings.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return bookings

@api_router.get("/bookings/{booking_id}", response_model=BookingResponse)
async def get_booking(booking_id: str, user: dict = Depends(get_current_user)):
    booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking["user_id"] != user["user_id"]:
        # Check if user is apartment owner
        apartment = await db.apartments.find_one({"apartment_id": booking["apartment_id"]}, {"_id": 0})
        if not apartment or apartment["owner_id"] != user["user_id"]:
            raise HTTPException(status_code=403, detail="Not authorized")
    return booking

@api_router.get("/owner/bookings", response_model=List[BookingResponse])
async def get_owner_bookings(user: dict = Depends(get_current_user)):
    # Get all apartments owned by user
    apartments = await db.apartments.find({"owner_id": user["user_id"]}, {"_id": 0, "apartment_id": 1}).to_list(100)
    apartment_ids = [a["apartment_id"] for a in apartments]
    
    bookings = await db.bookings.find({"apartment_id": {"$in": apartment_ids}}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return bookings

@api_router.put("/bookings/{booking_id}/status")
async def update_booking_status(booking_id: str, status: str, user: dict = Depends(get_current_user)):
    booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    # Check if user is apartment owner
    apartment = await db.apartments.find_one({"apartment_id": booking["apartment_id"]}, {"_id": 0})
    if not apartment or apartment["owner_id"] != user["user_id"]:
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
    
    if payment.payment_method == "orange_money":
        # For Orange Money, we generate a payment reference
        # In production, this would call Orange Money API
        payment_doc = {
            "payment_id": payment_id,
            "booking_id": payment.booking_id,
            "user_id": user["user_id"],
            "amount": booking["total_price"],
            "currency": "XAF",
            "method": "orange_money",
            "phone_number": payment.phone_number,
            "status": "pending",
            "reference": f"APTCAM-{payment_id[-8:].upper()}",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.payments.insert_one(payment_doc)
        
        return {
            "payment_id": payment_id,
            "method": "orange_money",
            "reference": payment_doc["reference"],
            "amount": booking["total_price"],
            "currency": "XAF",
            "instructions": f"Composez *126# puis sélectionnez 'Paiement marchand'. Entrez le code: {payment_doc['reference']} et le montant: {int(booking['total_price'])} XAF"
        }
    
    elif payment.payment_method == "paypal":
        # For PayPal, return order info for frontend SDK
        payment_doc = {
            "payment_id": payment_id,
            "booking_id": payment.booking_id,
            "user_id": user["user_id"],
            "amount": booking["total_price"],
            "currency": "XAF",
            "method": "paypal",
            "status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.payments.insert_one(payment_doc)
        
        # Convert XAF to USD (approximate rate)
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
    body = await request.json()
    payment_id = body.get("payment_id")
    paypal_order_id = body.get("paypal_order_id")
    
    payment = await db.payments.find_one({"payment_id": payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Update payment status
    await db.payments.update_one(
        {"payment_id": payment_id},
        {"$set": {"status": "completed", "paypal_order_id": paypal_order_id}}
    )
    
    # Update booking status
    await db.bookings.update_one(
        {"booking_id": payment["booking_id"]},
        {"$set": {"payment_status": "paid", "status": "confirmed"}}
    )
    
    # Add unavailable dates to apartment
    booking = await db.bookings.find_one({"booking_id": payment["booking_id"]}, {"_id": 0})
    check_in = datetime.fromisoformat(booking["check_in"])
    check_out = datetime.fromisoformat(booking["check_out"])
    
    dates_to_block = []
    current = check_in
    while current < check_out:
        dates_to_block.append(current.strftime("%Y-%m-%d"))
        current += timedelta(days=1)
    
    await db.apartments.update_one(
        {"apartment_id": booking["apartment_id"]},
        {"$addToSet": {"unavailable_dates": {"$each": dates_to_block}}}
    )
    
    return {"message": "Payment confirmed", "status": "completed"}

# ============ CITIES ROUTES ============

@api_router.get("/cities")
async def get_cities():
    cities = [
        {"name": "Douala", "apartments_count": 0},
        {"name": "Yaoundé", "apartments_count": 0},
        {"name": "Bafoussam", "apartments_count": 0},
        {"name": "Bamenda", "apartments_count": 0},
        {"name": "Garoua", "apartments_count": 0},
        {"name": "Maroua", "apartments_count": 0},
        {"name": "Kribi", "apartments_count": 0},
        {"name": "Limbe", "apartments_count": 0}
    ]
    
    # Get counts
    for city in cities:
        count = await db.apartments.count_documents({"city": {"$regex": city["name"], "$options": "i"}, "is_available": True})
        city["apartments_count"] = count
    
    return cities

# ============ SEED DATA ============

@api_router.post("/seed")
async def seed_data():
    """Seed database with sample apartments"""
    # Check if already seeded
    count = await db.apartments.count_documents({})
    if count > 0:
        return {"message": "Database already seeded", "count": count}
    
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
            "images": [
                "https://images.unsplash.com/photo-1600494448644-50b41080adbd?w=800",
                "https://images.unsplash.com/photo-1653974123446-3eeff06fb6fb?w=800"
            ],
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
            "images": [
                "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800",
                "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800"
            ],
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
            "description": "Villa en bord de mer avec piscine privée. Parfait pour vacances en famille ou entre amis. Personnel de maison disponible.",
            "location": "Kribi Plage",
            "city": "Kribi",
            "price_per_night": 85000,
            "bedrooms": 4,
            "bathrooms": 3,
            "amenities": ["Piscine", "Vue mer", "WiFi", "Climatisation", "Personnel", "Parking", "Jardin"],
            "images": [
                "https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800",
                "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800"
            ],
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
            "images": [
                "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800",
                "https://images.unsplash.com/photo-1560185007-c5ca9d2c014d?w=800"
            ],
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
            "images": [
                "https://images.unsplash.com/photo-1536376072261-38c75010e6c9?w=800",
                "https://images.unsplash.com/photo-1600210492493-0946911123ea?w=800"
            ],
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
            "images": [
                "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800",
                "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800"
            ],
            "whatsapp_number": "+237699000006",
            "is_available": True,
            "rating": 4.4,
            "reviews_count": 12,
            "unavailable_dates": [],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
    ]
    
    await db.apartments.insert_many(sample_apartments)
    return {"message": "Database seeded", "count": len(sample_apartments)}

# Root endpoint
@api_router.get("/")
async def root():
    return {"message": "ApartCam API - Réservation d'appartements au Cameroun"}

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
