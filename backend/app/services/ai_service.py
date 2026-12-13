import json
import logging
from abc import ABC, abstractmethod
from typing import Dict, List, Optional, Any, Literal
from uuid import UUID

from sqlalchemy.orm import Session
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from app.core.config import settings
from app.core.encryption import encryption_service
from app.db.models import AIProviderKey, Profile
from app.schemas.ai_provider import AIProviderInfo

logger = logging.getLogger(__name__)


def _is_retryable_provider_error(exc: BaseException) -> bool:
    """Do not retry auth/model/validation errors; they will never succeed.

    Retrying a bad key or an unavailable model only delays the local fallback
    by several seconds, which makes the no-key demo experience feel broken.
    """
    status_code = getattr(exc, "status_code", None)
    if status_code is None:
        status_code = getattr(getattr(exc, "response", None), "status_code", None)
    return status_code not in {400, 401, 403, 404, 422}


class AIProvider(ABC):
    """Abstract base class for AI providers."""

    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        pass

    @abstractmethod
    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        pass

    @property
    @abstractmethod
    def provider_name(self) -> str:
        pass

    @property
    @abstractmethod
    def available_models(self) -> List[str]:
        pass


class OpenAIProvider(AIProvider):
    provider_name = "openai"
    available_models = ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"]

    def __init__(self, api_key: str):
        from openai import AsyncOpenAI
        self.client = AsyncOpenAI(api_key=api_key)

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception(_is_retryable_provider_error),
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        kwargs = {
            "model": model or "gpt-4o-mini",
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format:
            kwargs["response_format"] = response_format

        response = await self.client.chat.completions.create(**kwargs)
        return response.choices[0].message.content or ""

    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(api_key=api_key)
            response = await client.models.list()
            models = [m.id for m in response.data if "gpt" in m.id.lower()]
            return True, "Connection successful", models[:10]
        except Exception as e:
            return False, f"Connection failed: {str(e)}", []


class AnthropicProvider(AIProvider):
    provider_name = "anthropic"
    available_models = ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022", "claude-3-opus-20240229"]

    def __init__(self, api_key: str):
        from anthropic import AsyncAnthropic
        self.client = AsyncAnthropic(api_key=api_key)

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception(_is_retryable_provider_error),
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        messages = [{"role": "user", "content": prompt}]

        kwargs = {
            "model": model or "claude-3-5-haiku-20241022",
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if system_prompt:
            kwargs["system"] = system_prompt

        response = await self.client.messages.create(**kwargs)
        return response.content[0].text if response.content else ""

    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        try:
            from anthropic import AsyncAnthropic
            client = AsyncAnthropic(api_key=api_key)
            # Test with a simple message
            response = await client.messages.create(
                model="claude-3-5-haiku-20241022",
                messages=[{"role": "user", "content": "Hi"}],
                max_tokens=10,
            )
            return True, "Connection successful", self.available_models
        except Exception as e:
            return False, f"Connection failed: {str(e)}", []


class GoogleProvider(AIProvider):
    provider_name = "google"
    available_models = ["gemini-1.5-pro", "gemini-1.5-flash", "gemini-1.0-pro"]

    def __init__(self, api_key: str):
        import google.generativeai as genai
        genai.configure(api_key=api_key)
        self.client = genai

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception(_is_retryable_provider_error),
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        model_instance = self.client.GenerativeModel(model or "gemini-1.5-flash")

        full_prompt = prompt
        if system_prompt:
            full_prompt = f"{system_prompt}\n\n{prompt}"

        generation_config = {
            "temperature": temperature,
            "max_output_tokens": max_tokens,
        }
        if response_format and response_format.get("type") == "json_object":
            generation_config["response_mime_type"] = "application/json"

        response = await model_instance.generate_content_async(full_prompt, generation_config=generation_config)
        return response.text or ""

    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        try:
            import google.generativeai as genai
            genai.configure(api_key=api_key)
            model = genai.GenerativeModel("gemini-1.5-flash")
            response = await model.generate_content_async("Hi", generation_config={"max_output_tokens": 10})
            return True, "Connection successful", self.available_models
        except Exception as e:
            return False, f"Connection failed: {str(e)}", []


class GroqProvider(AIProvider):
    provider_name = "groq"
    # Groq retires models regularly. These are the currently served chat models
    # (verified against GET https://api.groq.com/openai/v1/models).
    available_models = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]

    def __init__(self, api_key: str):
        from groq import AsyncGroq
        self.client = AsyncGroq(api_key=api_key)

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception(_is_retryable_provider_error),
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        kwargs = {
            "model": model or "openai/gpt-oss-120b",
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format:
            kwargs["response_format"] = response_format

        response = await self.client.chat.completions.create(**kwargs)
        return response.choices[0].message.content or ""

    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        try:
            from groq import AsyncGroq
            client = AsyncGroq(api_key=api_key)
            response = await client.chat.completions.create(
                model="openai/gpt-oss-20b",
                messages=[{"role": "user", "content": "Hi"}],
                max_tokens=10,
            )
            return True, "Connection successful", self.available_models
        except Exception as e:
            return False, f"Connection failed: {str(e)}", []


class TogetherProvider(AIProvider):
    """Together AI Provider - OpenAI compatible endpoint."""
    provider_name = "together"
    available_models = ["meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo", "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo"]

    def __init__(self, api_key: str):
        from openai import AsyncOpenAI
        self.client = AsyncOpenAI(
            api_key=api_key,
            base_url="https://api.together.xyz/v1",
        )

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception(_is_retryable_provider_error),
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        kwargs = {
            "model": model or "meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo",
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format:
            kwargs["response_format"] = response_format

        response = await self.client.chat.completions.create(**kwargs)
        return response.choices[0].message.content or ""

    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(
                api_key=api_key,
                base_url="https://api.together.xyz/v1",
            )
            response = await client.chat.completions.create(
                model="meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
                messages=[{"role": "user", "content": "Hi"}],
                max_tokens=10,
            )
            if response.choices:
                return True, "Connection successful", self.available_models
            return False, "No response from Together", []
        except Exception as e:
            return False, f"Connection failed: {str(e)}", []


class NVIDIAProvider(AIProvider):
    """NVIDIA API Provider - OpenAI compatible endpoint."""
    provider_name = "nvidia"
    available_models = [
        "nvidia/nemotron-3-ultra-550b-a55b",
        "nvidia/nemotron-3.5-lightning-30b-a3b",
        "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "z-ai/glm-5.3-flash",
        "minimaxai/minimax-m3.1-flash",
        "mistralai/mistral-large-4-1t-a52b",
        "google/gemma-3-12b-it",
    ]

    def __init__(self, api_key: str):
        from openai import AsyncOpenAI
        # NVIDIA uses OpenAI-compatible API with custom base URL
        self.client = AsyncOpenAI(
            api_key=api_key,
            base_url="https://integrate.api.nvidia.com/v1"
        )

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception(_is_retryable_provider_error),
    )
    async def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        model: Optional[str] = None,
    ) -> str:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        kwargs = {
            "model": model or "nvidia/nemotron-3-ultra-550b-a55b",
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format:
            kwargs["response_format"] = response_format

        response = await self.client.chat.completions.create(**kwargs)
        return response.choices[0].message.content or ""

    async def test_connection(self, api_key: str) -> tuple[bool, str, List[str]]:
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(
                api_key=api_key,
                base_url="https://integrate.api.nvidia.com/v1"
            )
            response = await client.chat.completions.create(
                model="nvidia/nemotron-3-ultra-550b-a55b",
                messages=[{"role": "user", "content": "Hi"}],
                max_tokens=10,
            )
            if response.choices:
                return True, "Connection successful", self.available_models
            return False, "No response from NVIDIA", []
        except Exception as e:
            return False, f"Connection failed: {str(e)}", []


# Provider registry
PROVIDER_CLASSES: Dict[str, type[AIProvider]] = {
    "openai": OpenAIProvider,
    "anthropic": AnthropicProvider,
    "google": GoogleProvider,
    "groq": GroqProvider,
    "together": TogetherProvider,
    "nvidia": NVIDIAProvider,
}


PROVIDER_INFO: Dict[str, AIProviderInfo] = {
    "openai": AIProviderInfo(
        provider="openai",
        name="OpenAI",
        models=["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
        description="Industry-leading models with strong reasoning and coding capabilities",
        website="https://openai.com",
        docs_url="https://platform.openai.com/docs",
    ),
    "anthropic": AIProviderInfo(
        provider="anthropic",
        name="Anthropic",
        models=["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022", "claude-3-opus-20240229"],
        description="Constitutional AI with strong safety and reasoning",
        website="https://anthropic.com",
        docs_url="https://docs.anthropic.com",
    ),
    "google": AIProviderInfo(
        provider="google",
        name="Google Gemini",
        models=["gemini-1.5-pro", "gemini-1.5-flash", "gemini-1.0-pro"],
        description="Large context window models with multimodal capabilities",
        website="https://ai.google.dev",
        docs_url="https://ai.google.dev/gemini-api/docs",
    ),
    "groq": AIProviderInfo(
        provider="groq",
        name="Groq",
        models=["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"],
        description="Ultra-fast inference on open-source models",
        website="https://groq.com",
        docs_url="https://console.groq.com/docs",
    ),
    "together": AIProviderInfo(
        provider="together",
        name="Together AI",
        models=["meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo", "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo"],
        description="Open-source model hosting with fast inference",
        website="https://together.ai",
        docs_url="https://docs.together.ai",
    ),
    "nvidia": AIProviderInfo(
        provider="nvidia",
        name="NVIDIA",
        models=[
            "nvidia/nemotron-3-ultra-550b-a55b",
            "nvidia/nemotron-3.5-lightning-30b-a3b",
            "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
            "z-ai/glm-5.3-flash",
            "minimaxai/minimax-m3.1-flash",
            "mistralai/mistral-large-4-1t-a52b",
            "google/gemma-3-12b-it",
        ],
        description="NVIDIA's accelerated AI platform with Nemotron and curated models",
        website="https://www.nvidia.com/en-us/ai/",
        docs_url="https://docs.nvidia.com/nim/",
    ),
}


class AIService:
    """Main AI service that handles provider selection and fallback."""

    def __init__(self):
        self._providers: Dict[str, AIProvider] = {}
        self._default_provider: Optional[str] = None

    def get_provider(self, provider_name: str, api_key: str) -> AIProvider:
        """Get or create a provider instance."""
        cache_key = f"{provider_name}:{api_key[:8]}"
        if cache_key not in self._providers:
            provider_class = PROVIDER_CLASSES.get(provider_name)
            if not provider_class:
                raise ValueError(f"Unknown provider: {provider_name}")
            self._providers[cache_key] = provider_class(api_key)
        return self._providers[cache_key]

    async def generate_with_fallback(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
        max_tokens: int = 4000,
        response_format: Optional[dict] = None,
        preferred_provider: Optional[str] = None,
        user_keys: Optional[Dict[str, str]] = None,
        user_models: Optional[Dict[str, str]] = None,
    ) -> tuple[str, str]:
        """
        Generate with fallback across providers.
        Returns (response, provider_used).
        """
        # Determine provider order
        providers_to_try = []
        if preferred_provider and preferred_provider in PROVIDER_CLASSES:
            providers_to_try.append(preferred_provider)
        
        # Add user's configured keys
        if user_keys:
            for p in user_keys:
                if p not in providers_to_try and p in PROVIDER_CLASSES:
                    providers_to_try.append(p)
        
        # Add default provider from env
        for env_provider in ["google", "openai", "anthropic", "groq", "together", "nvidia"]:
            env_key = getattr(settings, f"{env_provider.upper()}_API_KEY", None)
            if env_key and env_provider not in providers_to_try:
                providers_to_try.append(env_provider)

        last_error = None
        for provider_name in providers_to_try:
            try:
                api_key = None
                if user_keys and provider_name in user_keys:
                    api_key = user_keys[provider_name]
                else:
                    env_key = getattr(settings, f"{provider_name.upper()}_API_KEY", None)
                    if env_key:
                        api_key = env_key
                
                if not api_key:
                    continue

                provider = self.get_provider(provider_name, api_key)
                
                # Use user-selected model if available
                model = None
                if user_models and provider_name in user_models:
                    model = user_models[provider_name]
                
                response = await provider.generate(
                    prompt=prompt,
                    system_prompt=system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    response_format=response_format,
                    model=model,
                )
                return response, provider_name
            except Exception as e:
                last_error = e
                logger.warning(f"Provider {provider_name} failed: {e}")
                continue

        raise Exception(f"All providers failed. Last error: {last_error}")

    async def test_provider(self, provider_name: str, api_key: str) -> tuple[bool, str, List[str]]:
        """Test a provider connection."""
        if provider_name not in PROVIDER_CLASSES:
            return False, f"Unknown provider: {provider_name}", []
        provider = self.get_provider(provider_name, api_key)
        return await provider.test_connection(api_key)

    def get_available_providers(self) -> List[AIProviderInfo]:
        """Get list of all available providers with their info."""
        return list(PROVIDER_INFO.values())


def load_user_provider_keys(db: Session, user_id: str) -> Dict[str, str]:
    """Decrypt the user's saved AI keys for use by generation endpoints.

    Keys configured in Settings -> AI Providers previously only powered the
    "test connection" action. Extraction, question generation and chat now
    consume them as well, with the user's default provider tried first.
    """
    try:
        uid = UUID(str(user_id))
    except (TypeError, ValueError):
        return {}

    rows = (
        db.query(AIProviderKey)
        .filter(AIProviderKey.user_id == uid)
        .order_by(AIProviderKey.is_default.desc(), AIProviderKey.created_at)
        .all()
    )

    keys: Dict[str, str] = {}
    for row in rows:
        try:
            decrypted = encryption_service.decrypt(row.encrypted_key)
        except Exception:
            logger.warning("Could not decrypt saved %s provider key", row.provider)
            continue
        if decrypted:
            provider = str(getattr(row.provider, "value", row.provider))
            keys[provider] = decrypted
    return keys


def load_user_provider_models(db: Session, user_id: str) -> Dict[str, str]:
    """Load user's selected models for each provider."""
    try:
        uid = UUID(str(user_id))
    except (TypeError, ValueError):
        return {}

    rows = (
        db.query(AIProviderKey)
        .filter(AIProviderKey.user_id == uid)
        .all()
    )

    models: Dict[str, str] = {}
    for row in rows:
        if row.model:
            provider = str(getattr(row.provider, "value", row.provider))
            models[provider] = row.model
    return models


# Singleton
ai_service = AIService()