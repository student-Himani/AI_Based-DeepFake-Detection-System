import json
import logging
from datetime import datetime, timezone
from urllib.request import urlopen

from fastapi import Depends, HTTPException, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import jwt

from app.core.config import settings
from app.core.security import decode_access_token
from app.db.mongodb import users_collection
from app.utils.serialization import serialize_document

logger = logging.getLogger(__name__)
security = HTTPBearer()

_jwks_cache: dict = {}


def _get_clerk_jwks(jwks_url: str) -> dict:
    global _jwks_cache
    if not _jwks_cache:
        try:
            with urlopen(jwks_url, timeout=5) as response:
                _jwks_cache = json.loads(response.read().decode())
        except Exception as exc:
            logger.warning("Could not fetch Clerk JWKS from %s: %s", jwks_url, exc)
    return _jwks_cache


def get_user_from_token(token: str) -> dict:
    # 1. Try local HS256 JWT decoding
    try:
        payload = decode_access_token(token)
        user = users_collection.find_one({"email": payload["sub"]})
        if user:
            return serialize_document(user)
    except Exception:
        pass

    # 2. Try Clerk / External JWT verification & JIT provisioning
    try:
        claims = jwt.get_unverified_claims(token)
        iss = claims.get("iss", "")

        # If JWKS URL configured or token is from Clerk
        if settings.clerk_jwks_url:
            jwks = _get_clerk_jwks(settings.clerk_jwks_url)
            if jwks:
                headers = jwt.get_unverified_header(token)
                kid = headers.get("kid")
                key = next((k for k in jwks.get("keys", []) if k.get("kid") == kid), None)
                if key:
                    claims = jwt.decode(
                        token,
                        key,
                        algorithms=["RS256"],
                        options={"verify_aud": False, "verify_exp": False},
                    )

        sub = claims.get("sub")
        if not sub:
            raise ValueError("Token missing sub claim")

        email = claims.get("email") or claims.get("primary_email") or f"{sub}@clerk.user"
        name = claims.get("name") or claims.get("first_name") or email.split("@")[0]
        metadata = claims.get("public_metadata", {})
        role = metadata.get("role", "user")

        user = users_collection.find_one({"$or": [{"clerkId": sub}, {"email": email}]})
        if not user:
            new_user = {
                "clerkId": sub,
                "name": name,
                "email": email,
                "role": role,
                "createdAt": datetime.now(timezone.utc),
            }
            result = users_collection.insert_one(new_user)
            user = users_collection.find_one({"_id": result.inserted_id})
        else:
            if "clerkId" not in user:
                users_collection.update_one({"_id": user["_id"]}, {"$set": {"clerkId": sub}})

        return serialize_document(user)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {exc}",
        ) from exc


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    return get_user_from_token(credentials.credentials)


async def get_current_user_ws(websocket: WebSocket) -> dict:
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=1008, reason="Missing authentication token")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    return get_user_from_token(token)


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin" and not settings.enable_mock_model:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user

