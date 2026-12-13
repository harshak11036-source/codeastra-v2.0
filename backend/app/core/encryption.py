import base64
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from app.core.config import settings


class EncryptionService:
    """Handles encryption/decryption of sensitive data like API keys."""

    def __init__(self):
        # Derive a 32-byte key from the base64-encoded encryption key
        key_bytes = base64.urlsafe_b64decode(settings.ENCRYPTION_KEY)
        if len(key_bytes) != 32:
            # If not 32 bytes, derive using PBKDF2
            kdf = PBKDF2HMAC(
                algorithm=hashes.SHA256(),
                length=32,
                salt=b"briefready-salt",  # In production, use a proper salt per key
                iterations=100000,
            )
            key_bytes = kdf.derive(key_bytes)
        self._fernet = Fernet(base64.urlsafe_b64encode(key_bytes))

    def encrypt(self, plaintext: str) -> str:
        """Encrypt a plaintext string and return base64-encoded ciphertext."""
        if not plaintext:
            return ""
        encrypted = self._fernet.encrypt(plaintext.encode())
        return base64.urlsafe_b64encode(encrypted).decode()

    def decrypt(self, ciphertext: str) -> str:
        """Decrypt a base64-encoded ciphertext string and return plaintext."""
        if not ciphertext:
            return ""
        try:
            encrypted_bytes = base64.urlsafe_b64decode(ciphertext.encode())
            decrypted = self._fernet.decrypt(encrypted_bytes)
            return decrypted.decode()
        except Exception:
            # If decryption fails (e.g., corrupted data), return empty string
            return ""


# Singleton instance
encryption_service = EncryptionService()