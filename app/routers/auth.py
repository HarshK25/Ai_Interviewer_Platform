from datetime import datetime, timedelta, timezone
import secrets
from fastapi import APIRouter, HTTPException, Depends, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.database import get_db
from app.models.user import User
from app.services.email_service import email_service
from app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    UserResponse,
)
from app.utils.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.dependencies import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new candidate account."""
    # Check duplicate email
    result = await db.execute(select(User).where(User.email == payload.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role="candidate",
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLoginRequest, db: AsyncSession = Depends(get_db)):
    """Login and receive JWT access + refresh tokens."""
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    token_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )


@router.post("/token", response_model=TokenResponse, include_in_schema=False)
async def token_form_login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    """OAuth2 password flow endpoint used by Swagger UI Authorize dialog.
    Accepts form-encoded ``username`` (treated as email) + ``password``.
    """
    result = await db.execute(select(User).where(User.email == form_data.username))
    user = result.scalar_one_or_none()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    token_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(payload: RefreshTokenRequest, db: AsyncSession = Depends(get_db)):
    """Obtain a new access token using refresh token."""
    token_data = decode_token(payload.refresh_token)
    if not token_data or token_data.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    result = await db.execute(select(User).where(User.id == token_data.get("sub")))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    new_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    return TokenResponse(
        access_token=create_access_token(new_data),
        refresh_token=create_refresh_token(new_data),
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Get the currently authenticated user's profile."""
    return current_user


# ─── Forgot Password & Email OTP Verification ─────────────────────────────────
_RESET_CODES: dict[str, dict] = {}


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class VerifyResetCodeRequest(BaseModel):
    email: EmailStr
    code: str


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Generate and email a 6-digit verification code for password reset."""
    email_key = payload.email.strip().lower()
    result = await db.execute(select(User).where(func.lower(User.email) == email_key))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="No account found with that email address")

    code = f"{secrets.randbelow(900000) + 100000}"
    _RESET_CODES[email_key] = {
        "code": code,
        "expires_at": datetime.now(timezone.utc) + timedelta(minutes=10),
        "attempts": 0,
    }

    email_sent = False
    try:
        email_sent = await email_service.send_password_reset_code(
            to_email=user.email,
            candidate_name=user.full_name or "Candidate",
            code=code,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to send verification email: {exc}")

    resp = {
        "message": (
            f"A 6-digit verification code has been sent to {user.email}."
            if email_sent
            else f"Verification code generated for {user.email} (local dev mode — SendGrid not configured)."
        ),
        "email_sent": email_sent,
        "expires_in_minutes": 10,
    }
    if not email_sent:
        resp["dev_code"] = code
    return resp


@router.post("/verify-reset-code")
async def verify_reset_code(payload: VerifyResetCodeRequest):
    """Verify the 6-digit email OTP before setting a new password."""
    email_key = payload.email.strip().lower()
    entry = _RESET_CODES.get(email_key)
    if not entry:
        raise HTTPException(status_code=400, detail="No active verification code. Request a new code.")
    if datetime.now(timezone.utc) > entry["expires_at"]:
        _RESET_CODES.pop(email_key, None)
        raise HTTPException(status_code=400, detail="Verification code expired. Request a new code.")
    if entry["attempts"] >= 5:
        _RESET_CODES.pop(email_key, None)
        raise HTTPException(status_code=429, detail="Too many incorrect attempts. Request a new code.")

    if payload.code.strip() != entry["code"]:
        entry["attempts"] += 1
        raise HTTPException(status_code=400, detail="Invalid verification code. Please check your email.")

    return {"verified": True, "message": "Email verified. Choose your new password."}


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Reset the user's password after verifying the 6-digit email code."""
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    email_key = payload.email.strip().lower()
    entry = _RESET_CODES.get(email_key)
    if not entry or datetime.now(timezone.utc) > entry["expires_at"] or payload.code.strip() != entry["code"]:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    result = await db.execute(select(User).where(func.lower(User.email) == email_key))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="Account not found")

    user.hashed_password = hash_password(payload.new_password)
    await db.commit()
    _RESET_CODES.pop(email_key, None)

    return {"message": "Password updated successfully. You can now sign in."}
