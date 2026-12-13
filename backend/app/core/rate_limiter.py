import time
from collections import defaultdict
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException, Request, status

from app.core.config import settings


class InMemoryRateLimiter:
    """Fixed-window rate limiter.

    State is per process, which is sufficient for a single backend instance.
    For multi-instance deployments use a shared Redis/Upstash limiter or an
    edge rate limiter in front of the API.
    """

    def __init__(
        self,
        max_requests: Optional[int] = None,
        window_seconds: Optional[int] = None,
        name: str = "default",
    ) -> None:
        self._requests: Dict[str, List[float]] = defaultdict(list)
        self._max_requests = max_requests or settings.RATE_LIMIT_REQUESTS
        self._window_seconds = window_seconds or settings.RATE_LIMIT_WINDOW_SECONDS
        self._name = name
        self._last_sweep = time.monotonic()

    def _client_ip(self, request: Request) -> str:
        if settings.TRUST_PROXY_HEADERS:
            forwarded = request.headers.get("X-Forwarded-For")
            if forwarded:
                return forwarded.split(",")[0].strip()
            real_ip = request.headers.get("X-Real-IP")
            if real_ip:
                return real_ip.strip()
        return request.client.host if request.client else "unknown"

    def _get_client_id(self, request: Request) -> str:
        if getattr(request.state, "user_id", None):
            return f"user:{request.state.user_id}"
        return f"ip:{self._client_ip(request)}"

    def _sweep(self, now: float) -> None:
        """Drop stale clients so the map cannot grow without bound."""
        if now - self._last_sweep < max(self._window_seconds, 60):
            return
        cutoff = now - self._window_seconds
        stale = [
            key
            for key, timestamps in self._requests.items()
            if not timestamps or timestamps[-1] <= cutoff
        ]
        for key in stale:
            self._requests.pop(key, None)
        self._last_sweep = now

    def _clean_old_requests(self, client_id: str, now: float) -> None:
        cutoff = now - self._window_seconds
        self._requests[client_id] = [
            timestamp
            for timestamp in self._requests[client_id]
            if timestamp > cutoff
        ]

    def is_allowed(self, request: Request) -> Tuple[bool, dict]:
        client_id = self._get_client_id(request)
        now = time.time()
        self._sweep(now)
        self._clean_old_requests(client_id, now)

        current_count = len(self._requests[client_id])
        if current_count >= self._max_requests:
            oldest = min(self._requests[client_id]) if self._requests[client_id] else now
            return False, {
                "limit": self._max_requests,
                "remaining": 0,
                "reset": int(oldest + self._window_seconds),
                "retry_after": max(int(oldest + self._window_seconds - now) + 1, 1),
            }

        self._requests[client_id].append(now)
        return True, {
            "limit": self._max_requests,
            "remaining": self._max_requests - current_count - 1,
            "reset": int(now + self._window_seconds),
        }

    def check_rate_limit(self, request: Request) -> None:
        allowed, headers = self.is_allowed(request)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please try again later.",
                headers={
                    "X-RateLimit-Limit": str(headers["limit"]),
                    "X-RateLimit-Remaining": str(headers["remaining"]),
                    "X-RateLimit-Reset": str(headers["reset"]),
                    "Retry-After": str(headers["retry_after"]),
                },
            )


rate_limiter = InMemoryRateLimiter(name="api")
auth_rate_limiter = InMemoryRateLimiter(
    max_requests=settings.AUTH_RATE_LIMIT_REQUESTS,
    window_seconds=settings.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    name="auth",
)

# Health checks and CORS preflights must never be throttled.
_SKIP_PATHS = {"/", "/health", "/health/live", "/health/ready", "/docs", "/openapi.json", "/redoc"}


async def rate_limit_dependency(request: Request) -> None:
    """General API rate limit (per user when authenticated, otherwise per IP)."""
    if request.method == "OPTIONS" or request.url.path in _SKIP_PATHS:
        return
    rate_limiter.check_rate_limit(request)


async def auth_rate_limit_dependency(request: Request) -> None:
    """Stricter limit for authentication endpoints to slow credential stuffing."""
    auth_rate_limiter.check_rate_limit(request)
