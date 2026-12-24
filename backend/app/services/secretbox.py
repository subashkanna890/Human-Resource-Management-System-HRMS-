"""Encrypts values that must be read back, such as mail server passwords."""
import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import String
from sqlalchemy.types import TypeDecorator

PREFIX = "enc:"


def _box() -> Fernet:
    from app.services.auth import _secret

    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(b"mail-passwords" + _secret()).digest()))


class EncryptedString(TypeDecorator):
    impl = String
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return PREFIX + _box().encrypt(value.encode()).decode() if value else value

    def process_result_value(self, value, dialect):
        if not value or not value.startswith(PREFIX):
            return value  # saved before encryption was added
        try:
            return _box().decrypt(value[len(PREFIX):].encode()).decode()
        except InvalidToken:
            return ""  # the secret file changed: the password has to be entered again
