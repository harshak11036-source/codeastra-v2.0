from functools import lru_cache
from typing import List, Optional

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_SECRET_VALUES = {
    "",
    "secret",
    "changeme",
    "change-me",
    "change-me-to-a-random-32-byte-secret",
    "your-secret-key-min-32-chars-change-in-production",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # Loading both lets the backend run from the repo root (uvicorn
        # --app-dir backend) and from backend/ (Alembic, Render, Docker).
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "BriefReady"
    APP_ENV: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    FRONTEND_URL: str = "http://localhost:3000"
    # Optional regex for dynamic preview origins, e.g.
    # ^https://briefready-.*\.vercel\.app$
    CORS_ORIGIN_REGEX: Optional[str] = None
    # Public API origin used when absolute URLs are needed. Optional; relative
    # URLs are preferred so the frontend can target its configured API origin.
    PUBLIC_API_URL: Optional[str] = None
    # Trust X-Forwarded-For / X-Forwarded-Proto from a reverse proxy or load
    # balancer. Enable this only when the app is not directly exposed.
    TRUST_PROXY_HEADERS: bool = False

    # Database (PostgreSQL)
    DATABASE_URL: str
    DATABASE_POOL_SIZE: int = 5
    DATABASE_MAX_OVERFLOW: int = 5
    AUTO_CREATE_TABLES: bool = True
    RUN_MIGRATIONS: bool = False

    # Redis is reserved for future distributed rate limiting/caching. The app
    # currently uses in-process state and does not require Redis to run.
    REDIS_URL: str = "redis://localhost:6379/0"

    # Encryption (for AI provider keys) - generate with:
    # python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    ENCRYPTION_KEY: str

    # AI Providers (optional defaults - users bring their own keys)
    OPENAI_API_KEY: Optional[str] = None
    ANTHROPIC_API_KEY: Optional[str] = None
    GOOGLE_API_KEY: Optional[str] = None
    GROQ_API_KEY: Optional[str] = None
    TOGETHER_API_KEY: Optional[str] = None
    NVIDIA_API_KEY: Optional[str] = None

    # Reference Website Fetching (Feature 5)
    TAVILY_API_KEY: Optional[str] = None
    SERPAPI_KEY: Optional[str] = None

    # Authentication
    PASSWORD_MIN_LENGTH: int = 8
    PASSWORD_MAX_BYTES: int = 72  # bcrypt's hard limit

    # Rate Limiting
    # A single page can issue several API calls; keep this high enough that
    # ordinary navigation does not trip the limiter. Auth endpoints have their
    # own, much stricter bucket below.
    RATE_LIMIT_REQUESTS: int = 300
    RATE_LIMIT_WINDOW_SECONDS: int = 60
    AUTH_RATE_LIMIT_REQUESTS: int = 10
    AUTH_RATE_LIMIT_WINDOW_SECONDS: int = 60

    # File Upload
    MAX_UPLOAD_SIZE_MB: int = 25
    ALLOWED_AUDIO_TYPES: str = (
        "audio/wav,audio/x-wav,audio/wave,audio/mp3,audio/mpeg,audio/x-mp3,"
        "audio/ogg,audio/webm,audio/m4a,audio/x-m4a,audio/mp4"
    )
    UPLOAD_STORAGE_PATH: str = "./uploads"
    UPLOAD_STORAGE_BACKEND: str = "local"  # "local" or "supabase"
    VOICE_UPLOAD_URL_EXPIRE_MINUTES: int = 60

    # Supabase Storage (recommended for production). When these are set,
    # recordings are stored in Supabase Storage instead of local disk.
    SUPABASE_URL: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_STORAGE_BUCKET: str = "briefready-uploads"

    # Cookies (bearer tokens are also supported for cross-origin clients).
    COOKIE_SECURE: Optional[bool] = None
    COOKIE_SAMESITE: str = "lax"

    # Email (optional)
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USER: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    EMAIL_FROM: str = "noreply@briefready.local"

    # Domain Explorer (verified registrars)
    REGISTRAR_LINKS_GODADDY: str = "https://www.godaddy.com/domainsearch/find?domainToCheck={domain}"
    REGISTRAR_LINKS_NAMECHEAP: str = "https://www.namecheap.com/domains/registration/results/?domain={domain}"
    REGISTRAR_LINKS_HOSTINGER: str = "https://www.hostinger.in/domain-checker?domain={domain}"
    REGISTRAR_LINKS_BIGROCK: str = "https://www.bigrock.in/domain-registration/?domain={domain}"
    REGISTRAR_LINKS_CLOUDFLARE: str = "https://dash.cloudflare.com/register/{domain}"
    REGISTRAR_LINKS_PORKBUN: str = "https://porkbun.com/check_domain?domain={domain}"

    @field_validator("DATABASE_URL")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        value = value.strip()
        if value.startswith("postgres://"):
            value = "postgresql://" + value[len("postgres://"):]
        return value

    @field_validator("FRONTEND_URL")
    @classmethod
    def _normalize_frontend_url(cls, value: str) -> str:
        origins = [
            origin.strip().rstrip("/")
            for origin in value.split(",")
            if origin.strip()
        ]
        return ",".join(origins) or "http://localhost:3000"

    @field_validator("CORS_ORIGIN_REGEX", "PUBLIC_API_URL", "SUPABASE_URL")
    @classmethod
    def _strip_optional_url(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return value.strip().rstrip("/") or None

    @field_validator("APP_ENV")
    @classmethod
    def _normalize_app_env(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("COOKIE_SAMESITE")
    @classmethod
    def _normalize_cookie_samesite(cls, value: str) -> str:
        value = value.strip().lower()
        if value not in {"lax", "strict", "none"}:
            raise ValueError("COOKIE_SAMESITE must be lax, strict, or none.")
        return value

    @model_validator(mode="after")
    def _validate_settings(self):
        if bool(self.SUPABASE_URL) != bool(self.SUPABASE_SERVICE_ROLE_KEY):
            raise ValueError(
                "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must both be set "
                "to enable Supabase Storage."
            )

        if self.is_production:
            if self.DEBUG:
                raise ValueError("DEBUG must be false when APP_ENV=production.")
            if (
                self.SECRET_KEY in _INSECURE_SECRET_VALUES
                or len(self.SECRET_KEY) < 32
            ):
                raise ValueError(
                    "SECRET_KEY must be a unique value of at least 32 characters "
                    "in production."
                )
            if (
                not self.ENCRYPTION_KEY
                or "change-me" in self.ENCRYPTION_KEY.lower()
                or "your-" in self.ENCRYPTION_KEY.lower()
            ):
                raise ValueError(
                    "ENCRYPTION_KEY must be a real Fernet key in production."
                )
            if self.COOKIE_SECURE is False:
                raise ValueError("COOKIE_SECURE cannot be false in production.")
            if not self.DATABASE_URL.startswith(("postgresql://", "postgresql+")):
                raise ValueError("DATABASE_URL must be a PostgreSQL URL in production.")
            if any(
                origin.startswith(("http://localhost", "http://127.0.0.1"))
                or not origin.startswith("https://")
                for origin in self.cors_origins
            ):
                raise ValueError(
                    "FRONTEND_URL must contain HTTPS origins in production."
                )
            if self.CORS_ORIGIN_REGEX and not self.CORS_ORIGIN_REGEX.lstrip(
                "^"
            ).startswith("https://"):
                raise ValueError(
                    "CORS_ORIGIN_REGEX must match HTTPS origins in production."
                )
            if self.PUBLIC_API_URL and not self.PUBLIC_API_URL.startswith(
                "https://"
            ):
                raise ValueError(
                    "PUBLIC_API_URL must use HTTPS in production."
                )

        return self

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"

    @property
    def cookie_secure(self) -> bool:
        if self.COOKIE_SECURE is not None:
            return self.COOKIE_SECURE
        return self.is_production

    @property
    def cookie_samesite(self) -> str:
        # The SPA authenticates with bearer tokens, so SameSite=Lax is the safer
        # default even when the frontend and API are on different origins. Set
        # COOKIE_SAMESITE=none explicitly only for cross-site cookie auth.
        return self.COOKIE_SAMESITE

    @property
    def cors_origins(self) -> List[str]:
        return [origin for origin in self.FRONTEND_URL.split(",") if origin]

    @property
    def allowed_audio_types_list(self) -> List[str]:
        return [t.strip() for t in self.ALLOWED_AUDIO_TYPES.split(",") if t.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def supabase_storage_enabled(self) -> bool:
        return bool(self.SUPABASE_URL and self.SUPABASE_SERVICE_ROLE_KEY)

    @property
    def registrar_links(self) -> dict:
        return {
            "godaddy": self.REGISTRAR_LINKS_GODADDY,
            "namecheap": self.REGISTRAR_LINKS_NAMECHEAP,
            "hostinger": self.REGISTRAR_LINKS_HOSTINGER,
            "bigrock": self.REGISTRAR_LINKS_BIGROCK,
            "cloudflare": self.REGISTRAR_LINKS_CLOUDFLARE,
            "porkbun": self.REGISTRAR_LINKS_PORKBUN,
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
