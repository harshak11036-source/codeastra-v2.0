import io
import zipfile
from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project
from app.schemas.export import ExportRequest, ExportResponse
from app.services.export_service import export_service

router = APIRouter(prefix="/export", tags=["Export"])


@router.post("/{project_id}/all")
async def export_all_formats(
    project_id: UUID,
    background_tasks: BackgroundTasks,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Export project in all formats (returns ZIP or multiple files)."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Generate all formats
    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
        # PDF
        pdf_buffer = export_service.generate_pdf(project, True)
        zip_file.writestr(f"{project.title.replace(' ', '_')}_brief.pdf", pdf_buffer.getvalue())

        # DOCX
        docx_buffer = export_service.generate_docx(project, True)
        zip_file.writestr(f"{project.title.replace(' ', '_')}_brief.docx", docx_buffer.getvalue())

        # Markdown
        md_content = export_service.generate_markdown(project)
        zip_file.writestr(f"{project.title.replace(' ', '_')}_brief.md", md_content)

        # CSV
        csv_buffer = export_service.generate_csv(project)
        zip_file.writestr(f"{project.title.replace(' ', '_')}_brief.csv", csv_buffer.getvalue())

        # Excel
        try:
            excel_buffer = export_service.generate_excel(project)
            zip_file.writestr(f"{project.title.replace(' ', '_')}_brief.xlsx", excel_buffer.getvalue())
        except Exception:
            pass  # Excel is optional

    zip_buffer.seek(0)

    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{project.title.replace(" ", "_")}_brief_all.zip"'
        }
    )


@router.post("/{project_id}/{format}", response_class=StreamingResponse)
async def export_project(
    project_id: UUID,
    format: str,
    background_tasks: BackgroundTasks,
    include_original: bool = True,
    include_checklist: bool = True,
    include_questions: bool = True,
    include_estimates: bool = True,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Export project in various formats."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    format = format.lower()
    valid_formats = ["pdf", "docx", "markdown", "md", "csv", "xlsx", "excel"]
    if format not in valid_formats:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid format. Must be one of: {valid_formats}"
        )

    # Normalize format
    if format == "md":
        format = "markdown"
    if format == "excel":
        format = "xlsx"

    try:
        if format == "pdf":
            buffer = export_service.generate_pdf(project, include_original)
            media_type = "application/pdf"
            filename = f"{project.title.replace(' ', '_')}_brief.pdf"

        elif format == "docx":
            buffer = export_service.generate_docx(project, include_original)
            media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            filename = f"{project.title.replace(' ', '_')}_brief.docx"

        elif format == "markdown":
            content = export_service.generate_markdown(project)
            buffer = io.BytesIO(content.encode('utf-8'))
            media_type = "text/markdown"
            filename = f"{project.title.replace(' ', '_')}_brief.md"

        elif format == "csv":
            buffer = export_service.generate_csv(project)
            media_type = "text/csv"
            filename = f"{project.title.replace(' ', '_')}_brief.csv"

        elif format == "xlsx":
            buffer = export_service.generate_excel(project)
            media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            filename = f"{project.title.replace(' ', '_')}_brief.xlsx"

        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Format not implemented: {format}"
            )

        return StreamingResponse(
            buffer,
            media_type=media_type,
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            }
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Export failed: {str(e)}"
        )
