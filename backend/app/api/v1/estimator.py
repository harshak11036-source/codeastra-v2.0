from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project, EstimatorConfig, EstimatorComplexity, Developer
from app.schemas.estimator import (
    EstimatorConfigCreate, EstimatorConfigUpdate, EstimatorConfigResponse,
    EstimatorBreakdownResponse, EstimatorExportRequest
)
from app.services.estimator_service import estimator_service

router = APIRouter(prefix="/estimator", tags=["Estimator"])


@router.post("/{project_id}/configs", response_model=EstimatorConfigResponse, status_code=status.HTTP_201_CREATED)
async def create_estimator_config(
    project_id: UUID,
    data: EstimatorConfigCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Add a module configuration to the estimator."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    if data.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project ID mismatch"
        )

    config = EstimatorConfig(
        project_id=project_id,
        module_name=data.module_name,
        complexity=data.complexity,
        feature_count=data.feature_count,
        developer_hours=data.developer_hours,
        team_size=data.team_size,
        testing_hours=data.testing_hours,
        infrastructure_monthly_inr=data.infrastructure_monthly_inr,
    )
    db.add(config)
    db.commit()
    db.refresh(config)

    return EstimatorConfigResponse(
        id=config.id,
        project_id=config.project_id,
        module_name=config.module_name,
        complexity=config.complexity,
        feature_count=config.feature_count,
        developer_hours=config.developer_hours,
        team_size=config.team_size,
        testing_hours=config.testing_hours,
        infrastructure_monthly_inr=config.infrastructure_monthly_inr,
        created_at=config.created_at,
        updated_at=config.updated_at,
    )


@router.get("/{project_id}/configs", response_model=List[EstimatorConfigResponse])
async def get_estimator_configs(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get all estimator configurations for a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    configs = db.query(EstimatorConfig).filter(
        EstimatorConfig.project_id == project_id
    ).order_by(EstimatorConfig.created_at).all()

    return [
        EstimatorConfigResponse(
            id=config.id,
            project_id=config.project_id,
            module_name=config.module_name,
            complexity=config.complexity,
            feature_count=config.feature_count,
            developer_hours=config.developer_hours,
            team_size=config.team_size,
            testing_hours=config.testing_hours,
            infrastructure_monthly_inr=config.infrastructure_monthly_inr,
            created_at=config.created_at,
            updated_at=config.updated_at,
        )
        for config in configs
    ]


@router.patch("/{project_id}/configs/{config_id}", response_model=EstimatorConfigResponse)
async def update_estimator_config(
    project_id: UUID,
    config_id: UUID,
    data: EstimatorConfigUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update an estimator configuration."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    config = db.query(EstimatorConfig).filter(
        EstimatorConfig.id == config_id,
        EstimatorConfig.project_id == project_id
    ).first()

    if not config:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Estimator config not found"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(config, field, value)

    db.commit()
    db.refresh(config)

    return EstimatorConfigResponse(
        id=config.id,
        project_id=config.project_id,
        module_name=config.module_name,
        complexity=config.complexity,
        feature_count=config.feature_count,
        developer_hours=config.developer_hours,
        team_size=config.team_size,
        testing_hours=config.testing_hours,
        infrastructure_monthly_inr=config.infrastructure_monthly_inr,
        created_at=config.created_at,
        updated_at=config.updated_at,
    )


@router.get("/{project_id}/breakdown", response_model=EstimatorBreakdownResponse)
async def get_estimator_breakdown(
    project_id: UUID,
    developer_id: Optional[UUID] = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get detailed cost breakdown for a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    configs = db.query(EstimatorConfig).filter(
        EstimatorConfig.project_id == project_id
    ).all()

    if not configs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No estimator configurations found. Add modules first."
        )

    developer = None
    if developer_id:
        developer = db.query(Developer).filter(Developer.id == developer_id).first()

    breakdown = estimator_service.calculate_breakdown(configs, developer)
    return breakdown


@router.post("/{project_id}/suggest")
async def suggest_estimator_configs(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Suggest estimator configurations based on project requirements."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    suggestions = estimator_service.suggest_config_from_requirements(project)
    return {"suggestions": suggestions}


@router.delete("/{project_id}/configs/{config_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_estimator_config(
    project_id: UUID,
    config_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Delete an estimator configuration."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    config = db.query(EstimatorConfig).filter(
        EstimatorConfig.id == config_id,
        EstimatorConfig.project_id == project_id
    ).first()

    if not config:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Estimator config not found"
        )

    db.delete(config)
    db.commit()