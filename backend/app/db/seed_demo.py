"""Demo dataset for the three role dashboards (client, developer, admin).

Run from the backend directory:

    python -m app.db.seed_demo

``seedDemoData()`` is idempotent: every record is looked up by a natural key
before being created, so running it again (or on every backend restart) never
duplicates data. It creates:

* one account per role (client@demo.com / dev@demo.com / admin@demo.com)
* one realistic project with extracted requirements, questions and a checklist
* meeting requests (one pending, one confirmed with a meeting link)
* chat messages on the project
* notifications for all three roles
"""
from datetime import datetime, timedelta, timezone

from passlib.context import CryptContext

from app.db.models import (
    ChatMessage,
    ChatRole,
    ChecklistItem,
    ChecklistStatus,
    Consultation,
    ConsultationStatus,
    Developer,
    ExtractedItem,
    ItemCategory,
    ItemLabel,
    Notification,
    NotificationRecipientKind,
    Profile,
    Project,
    ProjectStatus,
    Question,
    QuestionType,
    SkillLevel,
    SourceType,
    UserRole,
)
from app.db.session import SessionLocal

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

DEMO_PASSWORD = "Demo@1234"
PROJECT_TITLE = "E-commerce store for Demo Retail"
PROJECT_REQUEST = (
    "We need an e-commerce website with a product catalog, shopping cart, and "
    "secure checkout. Our budget is $8000 and we want to launch before the "
    "holiday season. The design should be modern and user-friendly. We will "
    "provide all product images and descriptions. Also need user login and an "
    "admin panel for managing orders."
)


def _profile(db, email: str, full_name: str, role: UserRole) -> Profile:
    user = db.query(Profile).filter(Profile.email == email).first()
    if user:
        print(f"exists: {email} ({role.value})")
        return user
    user = Profile(
        email=email,
        full_name=full_name,
        hashed_password=pwd_context.hash(DEMO_PASSWORD),
        role=role,
        token_version=0,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    print(f"created: {email} ({role.value}) / {DEMO_PASSWORD}")
    return user


def _developer(db) -> Developer:
    email = "dev@demo.com"
    dev = db.query(Developer).filter(Developer.email == email).first()
    if dev:
        print(f"exists: {email} (developer)")
        return dev
    dev = Developer(
        email=email,
        full_name="Demo Developer",
        hashed_password=pwd_context.hash(DEMO_PASSWORD),
        skill_level=SkillLevel.SENIOR,
        hourly_rate_inr=1800,
        skills=["React", "FastAPI", "PostgreSQL", "Tailwind CSS"],
        bio="Full-stack developer who turns approved briefs into working products.",
        is_active=True,
    )
    db.add(dev)
    db.commit()
    db.refresh(dev)
    print(f"created: {email} (developer) / {DEMO_PASSWORD}")
    return dev


def _notification(db, kind, recipient_id, title, message, link=None):
    exists = (
        db.query(Notification)
        .filter(
            Notification.recipient_kind == kind,
            Notification.recipient_id == recipient_id,
            Notification.title == title,
        )
        .first()
    )
    if exists:
        return
    db.add(
        Notification(
            recipient_kind=kind,
            recipient_id=recipient_id,
            title=title,
            message=message,
            link=link,
            is_read=False,
        )
    )
    db.commit()
    print(f"created: notification '{title}' for {kind.value}")


def seedDemoData() -> None:
    db = SessionLocal()
    try:
        admin = _profile(db, "admin@demo.com", "Demo Admin", UserRole.ADMIN)
        client = _profile(db, "client@demo.com", "Demo Client", UserRole.CLIENT)
        dev = _developer(db)

        # ---------------- Project + requirements ----------------
        project = (
            db.query(Project)
            .filter(Project.user_id == client.id, Project.title == PROJECT_TITLE)
            .first()
        )
        if not project:
            project = Project(
                user_id=client.id,
                title=PROJECT_TITLE,
                original_request=PROJECT_REQUEST,
                status=ProjectStatus.PLANNING,
            )
            db.add(project)
            db.commit()
            db.refresh(project)
            print(f"created: demo project '{PROJECT_TITLE}'")
        project_link = f"/brief-review/{project.id}"

        if db.query(ExtractedItem).filter(ExtractedItem.project_id == project.id).count() == 0:
            for category, label, content, quote in [
                (ItemCategory.DELIVERABLE, ItemLabel.CONFIRMED, "E-commerce website", "e-commerce website"),
                (ItemCategory.FEATURE, ItemLabel.CONFIRMED, "Product catalog", "product catalog"),
                (ItemCategory.FEATURE, ItemLabel.CONFIRMED, "Shopping cart and checkout", "shopping cart"),
                (ItemCategory.FEATURE, ItemLabel.CONFIRMED, "User login", "user login"),
                (ItemCategory.CONSTRAINT, ItemLabel.CONFIRMED, "Budget is $8000", "budget is $8000"),
                (ItemCategory.DATE, ItemLabel.UNCLEAR, "Launch before the holiday season (exact date?)", "holiday season"),
                (ItemCategory.FEATURE, ItemLabel.UNCLEAR, "Modern, user-friendly design", "modern"),
                (ItemCategory.RESPONSIBILITY, ItemLabel.CONFIRMED, "Client provides product images and descriptions", "We will provide"),
                (ItemCategory.RESPONSIBILITY, ItemLabel.MISSING, "Payment gateway provider not specified", None),
            ]:
                db.add(
                    ExtractedItem(
                        project_id=project.id,
                        category=category,
                        label=label,
                        content=content,
                        source_quote=quote,
                        source_type=SourceType.ORIGINAL,
                        position=0,
                    )
                )
            db.commit()
            print("created: extracted requirements")

        if db.query(Question).filter(Question.project_id == project.id).count() == 0:
            answered_at = datetime.now(timezone.utc) - timedelta(days=1)
            db.add_all([
                Question(
                    project_id=project.id,
                    question_text="Which payment gateway do you want to use for checkout?",
                    question_type=QuestionType.MULTIPLE_CHOICE,
                    options=[{"value": "stripe", "label": "Stripe"}, {"value": "razorpay", "label": "Razorpay"}, {"value": "paypal", "label": "PayPal"}],
                    answer="stripe",
                    answered_at=answered_at,
                ),
                Question(
                    project_id=project.id,
                    question_text="What is the exact launch date you are targeting?",
                    question_type=QuestionType.TEXT,
                    answer="December 15, before the holiday rush.",
                    answered_at=answered_at,
                ),
                Question(
                    project_id=project.id,
                    question_text="Roughly how many products will the catalog contain at launch?",
                    question_type=QuestionType.TEXT,
                ),
            ])
            db.commit()
            print("created: clarification questions")

        # ---------------- Checklist / tasks ----------------
        if db.query(ChecklistItem).filter(ChecklistItem.project_id == project.id).count() == 0:
            for title, description, status, priority, hours, assigned in [
                ("Build product catalog and search", "Catalog listing, filters, product detail pages.", ChecklistStatus.DONE, 9, 24, True),
                ("Implement cart and Stripe checkout", "Cart state, checkout flow, payment confirmation.", ChecklistStatus.IN_PROGRESS, 9, 28, True),
                ("User login and order history", "Email/password auth, profile, past orders.", ChecklistStatus.PENDING, 7, 16, True),
                ("Admin panel for orders", "Order management and basic sales analytics.", ChecklistStatus.PENDING, 6, 20, False),
            ]:
                db.add(
                    ChecklistItem(
                        project_id=project.id,
                        title=title,
                        description=description,
                        status=status,
                        priority=priority,
                        estimated_hours=hours,
                        assigned_dev_id=dev.id if assigned else None,
                    )
                )
            db.commit()
            print("created: checklist tasks (3 assigned to dev@demo.com, 1 unassigned)")

        # ---------------- Meeting requests ----------------
        if db.query(Consultation).filter(Consultation.project_id == project.id).count() == 0:
            db.add_all([
                Consultation(
                    project_id=project.id,
                    developer_id=dev.id,
                    client_id=client.id,
                    preferred_date=datetime.now(timezone.utc) + timedelta(days=3),
                    preferred_time="15:00",
                    timezone="Asia/Kolkata",
                    status=ConsultationStatus.REQUESTED,
                    notes="Checkout flow review: confirm Stripe scope and timeline.",
                ),
                Consultation(
                    project_id=project.id,
                    developer_id=dev.id,
                    client_id=client.id,
                    preferred_date=datetime.now(timezone.utc) + timedelta(days=6),
                    preferred_time="11:00",
                    timezone="Asia/Kolkata",
                    status=ConsultationStatus.CONFIRMED,
                    meeting_link="https://meet.google.com/demo-brief-review",
                    notes="Weekly progress sync on the e-commerce build.",
                ),
            ])
            db.commit()
            print("created: meeting requests (1 pending, 1 confirmed with link)")

        # ---------------- Chat messages ----------------
        if db.query(ChatMessage).filter(ChatMessage.project_id == project.id).count() == 0:
            db.add_all([
                ChatMessage(
                    project_id=project.id,
                    user_id=client.id,
                    role=ChatRole.USER,
                    content="Can you summarize what is confirmed for the checkout scope?",
                ),
                ChatMessage(
                    project_id=project.id,
                    user_id=client.id,
                    role=ChatRole.ASSISTANT,
                    content=(
                        "Confirmed for checkout: shopping cart, secure checkout, and Stripe "
                        "as the payment gateway (from your questionnaire answer). Still open: "
                        "exact launch date confirmation and refund policy."
                    ),
                ),
            ])
            db.commit()
            print("created: demo chat messages")

        # ---------------- Notifications (all three roles) ----------------
        consultation_link = f"/consultation/{project.id}"
        checklist_link = f"/checklist/{project.id}"
        _notification(
            db, NotificationRecipientKind.PROFILE, client.id,
            "Meeting accepted",
            f"Demo Developer accepted your meeting request for \"{PROJECT_TITLE}\" "
            "(meeting link: https://meet.google.com/demo-brief-review).",
            consultation_link,
        )
        _notification(
            db, NotificationRecipientKind.PROFILE, client.id,
            "Task updated by developer",
            f"Demo Developer moved task \"Implement cart and Stripe checkout\" to in progress in \"{PROJECT_TITLE}\".",
            checklist_link,
        )
        _notification(
            db, NotificationRecipientKind.DEVELOPER, dev.id,
            "New meeting request",
            f"Demo Client requested a meeting for \"{PROJECT_TITLE}\" on "
            f"{(datetime.now(timezone.utc) + timedelta(days=3)):%Y-%m-%d} 15:00 (Asia/Kolkata). "
            "Status: pending your response.",
            consultation_link,
        )
        _notification(
            db, NotificationRecipientKind.DEVELOPER, dev.id,
            "New task assigned",
            f"An admin assigned you \"Implement cart and Stripe checkout\" in \"{PROJECT_TITLE}\".",
            checklist_link,
        )
        _notification(
            db, NotificationRecipientKind.PROFILE, admin.id,
            "New meeting request",
            f"Demo Client requested Demo Developer for \"{PROJECT_TITLE}\". Status: pending.",
            consultation_link,
        )
        _notification(
            db, NotificationRecipientKind.PROFILE, admin.id,
            "Task updated by developer",
            f"Demo Developer moved task \"Implement cart and Stripe checkout\" to in progress in \"{PROJECT_TITLE}\".",
            checklist_link,
        )

        print("\nDemo dataset ready. Logins (password for all: Demo@1234):")
        print("  client@demo.com | dev@demo.com | admin@demo.com")
    finally:
        db.close()


if __name__ == "__main__":
    seedDemoData()
