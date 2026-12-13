import structlog
from fastapi import APIRouter, status
from pydantic import BaseModel, EmailStr, Field

router = APIRouter(prefix="/contact", tags=["Contact"])
logger = structlog.get_logger()


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    subject: str = Field(default="general", max_length=100)
    message: str = Field(min_length=1, max_length=5000)


class ContactResponse(BaseModel):
    success: bool
    message: str


@router.post("", response_model=ContactResponse, status_code=status.HTTP_201_CREATED)
async def submit_contact(data: ContactRequest):
    """Receive a contact-form message.

    Messages are written to the structured application log. A self-hosted
    deployment can forward these logs to email or a ticketing system without
    changing the API.
    """
    logger.info(
        "contact_message_received",
        name=data.name,
        email=data.email,
        subject=data.subject,
        message=data.message,
    )
    return ContactResponse(
        success=True,
        message="Thanks for reaching out. We'll get back to you within 24 hours.",
    )
