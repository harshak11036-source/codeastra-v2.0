from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field


class ExportRequest(BaseModel):
    project_id: UUID
    format: Literal["pdf", "docx", "markdown", "csv"]
    include_original: bool = True
    include_checklist: bool = True
    include_questions: bool = True
    include_estimates: bool = True


class ExportResponse(BaseModel):
    download_url: str
    expires_at: str
    format: str