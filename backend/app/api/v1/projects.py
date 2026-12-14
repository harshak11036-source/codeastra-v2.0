import logging
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.api.deps import get_db, get_current_user_id
from app.db.models import (
    Project, ProjectStatus, ExtractedItem, Question, ChecklistItem,
    Constraint, Developer, Consultation, VoiceTranscript, VoiceStatus,
    ItemCategory, ItemLabel, QuestionType, ChecklistStatus, ConstraintType,
    ConstraintSeverity, ConsultationStatus, EstimatorConfig
)
from app.schemas.project import (
    ProjectCreate, ProjectUpdate, ProjectResponse, ProjectListResponse, ProjectWithDetails
)
from app.services.extraction_service import extraction_service
from app.services.estimator_service import estimator_service
from app.services.reference_service import reference_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    data: ProjectCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Create a new project/brief."""
    project = Project(
        user_id=UUID(user_id),
        title=data.title,
        original_request=data.original_request,
        status=ProjectStatus.DRAFT,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.get("", response_model=List[ProjectListResponse])
async def list_projects(
    status_filter: Optional[str] = Query(None, alias="status"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """List user's projects."""
    query = db.query(Project).filter(Project.user_id == UUID(user_id))

    if status_filter:
        query = query.filter(Project.status == status_filter)

    projects = query.order_by(desc(Project.updated_at)).offset(offset).limit(limit).all()
    return projects


@router.get("/{project_id}", response_model=ProjectWithDetails)
async def get_project(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get project with all details."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    return project


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: UUID,
    data: ProjectUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(project, field, value)

    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Delete project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    db.delete(project)
    db.commit()


@router.post("/seed-demo", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def seed_demo_project(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Create a demo project with sample data for testing."""
    demo_request = (
        "Build a modern e-commerce website with secure checkout and product catalog. "
        "Launch it before the holiday season. The budget is around $8,000. "
        "Need user authentication, admin dashboard, payment integration with Stripe, "
        "inventory management, and mobile-responsive design. "
        "Must be PCI DSS compliant and load in under 3 seconds."
    )

    project = Project(
        user_id=UUID(user_id),
        title="E-commerce Website - Demo",
        original_request=demo_request,
        status=ProjectStatus.REVIEW,
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    # Add extracted items
    items_data = [
        {"category": "feature", "label": "confirmed", "content": "E-commerce website with product catalog", "source_quote": "e-commerce website with product catalog", "source_type": "original", "position": 0},
        {"category": "feature", "label": "confirmed", "content": "Secure checkout with payment integration", "source_quote": "secure checkout", "source_type": "original", "position": 1},
        {"category": "feature", "label": "confirmed", "content": "Payment integration with Stripe", "source_quote": "payment integration with Stripe", "source_type": "original", "position": 2},
        {"category": "feature", "label": "confirmed", "content": "Inventory management system", "source_quote": "inventory management", "source_type": "original", "position": 3},
        {"category": "feature", "label": "confirmed", "content": "Admin dashboard for management", "source_quote": "admin dashboard", "source_type": "original", "position": 4},
        {"category": "feature", "label": "confirmed", "content": "User authentication system", "source_quote": "user authentication", "source_type": "original", "position": 5},
        {"category": "feature", "label": "confirmed", "content": "Mobile-responsive design", "source_quote": "mobile-responsive design", "source_type": "original", "position": 6},
        {"category": "constraint", "label": "confirmed", "content": "PCI DSS compliance required", "source_quote": "PCI DSS compliant", "source_type": "original", "position": 7},
        {"category": "constraint", "label": "confirmed", "content": "Performance: load under 3 seconds", "source_quote": "load in under 3 seconds", "source_type": "original", "position": 8},
        {"category": "date", "label": "confirmed", "content": "Launch before holiday season", "source_quote": "Launch it before the holiday season", "source_type": "original", "position": 9},
        {"category": "constraint", "label": "confirmed", "content": "Budget around $8,000", "source_quote": "budget is around $8,000", "source_type": "original", "position": 10},
        {"category": "feature", "label": "unclear", "content": "Specific design preferences (modern vs classic)", "source_quote": "modern e-commerce website", "source_type": "original", "position": 11},
        {"category": "feature", "label": "missing", "content": "Content provider for product descriptions/images", "source_quote": None, "source_type": "original", "position": 12},
        {"category": "responsibility", "label": "missing", "content": "Who provides hosting and domain?", "source_quote": None, "source_type": "original", "position": 13},
        {"category": "responsibility", "label": "missing", "content": "Ongoing maintenance and support plan", "source_quote": None, "source_type": "original", "position": 14},
    ]

    for item_data in items_data:
        item = ExtractedItem(
            project_id=project.id,
            category=ItemCategory(item_data["category"]),
            label=ItemLabel(item_data["label"]),
            content=item_data["content"],
            source_quote=item_data["source_quote"],
            source_type=item_data["source_type"],
            position=item_data["position"],
        )
        db.add(item)

    # Add sample questions
    questions_data = [
        {"question_text": "What is your exact target launch date?", "question_type": QuestionType.TEXT, "options": None},
        {"question_text": "What is your budget range for this e-commerce website?", "question_type": QuestionType.BUDGET, "options": [{"value": "under_50k", "label": "Under $50,000"}, {"value": "50k_100k", "label": "$50,000 - $100,000"}, {"value": "100k_200k", "label": "$100,000 - $200,000"}, {"value": "200k_plus", "label": "$200,000+"}]},
        {"question_text": "Who will provide product data (descriptions, images, prices)?", "question_type": QuestionType.MULTIPLE_CHOICE, "options": [{"value": "client", "label": "Client provides all"}, {"value": "agency", "label": "Agency creates"}, {"value": "mixed", "label": "Mixed - client provides some, agency creates rest"}]},
        {"question_text": "Which payment gateways do you need?", "question_type": QuestionType.MULTIPLE_CHOICE, "options": [{"value": "stripe", "label": "Stripe"}, {"value": "paypal", "label": "PayPal"}, {"value": "both", "label": "Both Stripe and PayPal"}, {"value": "other", "label": "Other (specify)"}]},
        {"question_text": "Do you need multi-currency support?", "question_type": QuestionType.MULTIPLE_CHOICE, "options": [{"value": "yes", "label": "Yes, multiple currencies"}, {"value": "no", "label": "No, single currency only"}]},
    ]

    for q_data in questions_data:
        question = Question(
            project_id=project.id,
            question_text=q_data["question_text"],
            question_type=q_data["question_type"],
            options=q_data["options"],
        )
        db.add(question)

    # Add sample checklist items
    checklist_data = [
        {"title": "Set up Stripe account and API keys", "description": "Create Stripe account, configure webhooks, get API keys", "status": ChecklistStatus.PENDING, "priority": 10, "estimated_hours": 2.0},
        {"title": "Design product catalog UI", "description": "Create wireframes and high-fidelity mockups for product listing and detail pages", "status": ChecklistStatus.PENDING, "priority": 9, "estimated_hours": 8.0},
        {"title": "Implement user authentication", "description": "Registration, login, password reset, email verification", "status": ChecklistStatus.PENDING, "priority": 10, "estimated_hours": 12.0},
        {"title": "Build shopping cart and checkout flow", "description": "Cart page, shipping/billing forms, order summary, payment integration", "status": ChecklistStatus.PENDING, "priority": 10, "estimated_hours": 16.0},
        {"title": "Configure Stripe payment integration", "description": "Set up PaymentIntents, webhooks, test mode, PCI compliance", "status": ChecklistStatus.PENDING, "priority": 10, "estimated_hours": 8.0},
        {"title": "Implement inventory management", "description": "Stock tracking, low stock alerts, product variants", "status": ChecklistStatus.PENDING, "priority": 7, "estimated_hours": 10.0},
        {"title": "Create admin dashboard", "description": "Order management, product CRUD, user management, analytics", "status": ChecklistStatus.PENDING, "priority": 8, "estimated_hours": 20.0},
        {"title": "Mobile responsiveness testing", "description": "Test on iOS Safari, Chrome Android, various screen sizes", "status": ChecklistStatus.PENDING, "priority": 9, "estimated_hours": 6.0},
        {"title": "Performance optimization", "description": "Image optimization, caching, CDN, target <3s load time", "status": ChecklistStatus.PENDING, "priority": 8, "estimated_hours": 8.0},
        {"title": "Security audit and PCI compliance check", "description": "SSL, headers, input validation, PCI DSS self-assessment", "status": ChecklistStatus.PENDING, "priority": 10, "estimated_hours": 6.0},
    ]

    for cl in checklist_data:
        item = ChecklistItem(
            project_id=project.id,
            title=cl["title"],
            description=cl["description"],
            status=cl["status"],
            priority=cl["priority"],
            estimated_hours=cl["estimated_hours"],
        )
        db.add(item)

    # Add sample constraints
    constraints_data = [
        {"type": ConstraintType.TECHNICAL, "severity": ConstraintSeverity.HIGH, "constraint_text": "Must use Stripe for payments"},
        {"type": ConstraintType.REGULATORY, "severity": ConstraintSeverity.CRITICAL, "constraint_text": "PCI DSS compliance required"},
        {"type": ConstraintType.TECHNICAL, "severity": ConstraintSeverity.HIGH, "constraint_text": "Page load time under 3 seconds"},
        {"type": ConstraintType.BUDGET, "severity": ConstraintSeverity.HIGH, "constraint_text": "Budget around $8,000"},
        {"type": ConstraintType.TIMELINE, "severity": ConstraintSeverity.HIGH, "constraint_text": "Launch before holiday season"},
    ]

    for c in constraints_data:
        constraint = Constraint(
            project_id=project.id,
            type=c["type"],
            severity=c["severity"],
            constraint_text=c["constraint_text"],
        )
        db.add(constraint)

    # Add sample estimator config
    estimator_configs = [
        {"module_name": "Product Catalog", "complexity": "medium", "feature_count": 5, "developer_hours": 40.0, "team_size": 2, "testing_hours": 8.0, "infrastructure_monthly_inr": 5000},
        {"module_name": "Shopping Cart & Checkout", "complexity": "high", "feature_count": 8, "developer_hours": 80.0, "team_size": 2, "testing_hours": 16.0, "infrastructure_monthly_inr": 3000},
        {"module_name": "User Authentication", "complexity": "low", "feature_count": 4, "developer_hours": 24.0, "team_size": 1, "testing_hours": 4.0, "infrastructure_monthly_inr": 1000},
        {"module_name": "Payment Integration (Stripe)", "complexity": "medium", "feature_count": 3, "developer_hours": 32.0, "team_size": 1, "testing_hours": 8.0, "infrastructure_monthly_inr": 2000},
        {"module_name": "Admin Dashboard", "complexity": "high", "feature_count": 6, "developer_hours": 60.0, "team_size": 2, "testing_hours": 12.0, "infrastructure_monthly_inr": 4000},
    ]

    for ec in estimator_configs:
        config = EstimatorConfig(
            project_id=project.id,
            module_name=ec["module_name"],
            complexity=ec["complexity"],
            feature_count=ec["feature_count"],
            developer_hours=ec["developer_hours"],
            team_size=ec["team_size"],
            testing_hours=ec["testing_hours"],
            infrastructure_monthly_inr=ec["infrastructure_monthly_inr"],
        )
        db.add(config)

    db.commit()
    db.refresh(project)
    return project


@router.get("/{project_id}/references", response_model=List[dict])
async def get_project_references(
    project_id: UUID,
    query: Optional[str] = Query(None, description="Custom search query (defaults to project title + original request)"),
    max_results: int = Query(10, ge=1, le=20),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Fetch reference websites for a project using web search."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Use custom query or generate from project
    search_query = query or f"{project.title} {project.original_request}"

    try:
        references = await reference_service.search_references(
            query=search_query,
            max_results=max_results,
        )
        return references
    except Exception as e:
        logger.error(f"Reference search failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Reference search unavailable. Configure TAVILY_API_KEY or SERPAPI_KEY."
        )