"""Seed the demo login entities (admin, developers, client).

Run from the backend container or a local environment with the app deps:

    python -m app.db.seed_accounts

The script is idempotent: existing accounts keep their passwords, and the
admin account is promoted to the admin role if it already existed.
"""
from datetime import datetime, timedelta, timezone

from passlib.context import CryptContext

from app.db.models import (
    ChecklistItem,
    ChecklistStatus,
    Consultation,
    ConsultationStatus,
    Developer,
    Profile,
    Project,
    ProjectStatus,
    SkillLevel,
    UserRole,
)
from app.db.session import SessionLocal

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

ACCOUNTS = {
    "admin": {
        "email": "admin@briefready.com",
        "password": "Admin@1234",
        "full_name": "BriefReady Owner",
    },
    "client": {
        "email": "client@briefready.com",
        "password": "Client@1234",
        "full_name": "Demo Client",
    },
}

DEVELOPERS = [
    {
        "email": "developer@briefready.com",
        "password": "Dev@1234",
        "full_name": "Demo Developer",
        "skill_level": SkillLevel.SENIOR,
        "hourly_rate_inr": 1800,
        "skills": ["React", "FastAPI", "PostgreSQL"],
        "bio": "Full-stack developer focused on brief-to-build delivery.",
    },
    {
        "email": "mani@briefready.com",
        "password": "Mani@1234",
        "full_name": "Mani",
        "skill_level": SkillLevel.MID,
        "hourly_rate_inr": 1200,
        "skills": ["React", "TypeScript", "Tailwind CSS"],
        "bio": "Frontend developer who turns briefs into polished interfaces.",
    },
    {
        "email": "giridhar@briefready.com",
        "password": "Giridhar@1234",
        "full_name": "Giridhar",
        "skill_level": SkillLevel.SENIOR,
        "hourly_rate_inr": 1600,
        "skills": ["Python", "FastAPI", "PostgreSQL"],
        "bio": "Backend developer focused on APIs, data models, and deployment.",
    },
]


def seed() -> None:
    db = SessionLocal()
    try:
        # Admin and client accounts live in profiles.
        for role, account in ACCOUNTS.items():
            user = (
                db.query(Profile)
                .filter(Profile.email == account["email"])
                .first()
            )
            if user:
                if role == "admin" and user.role != UserRole.ADMIN:
                    user.role = UserRole.ADMIN
                    db.commit()
                print(f"exists: {account['email']} ({role})")
                continue

            user = Profile(
                email=account["email"],
                full_name=account["full_name"],
                hashed_password=pwd_context.hash(account["password"]),
                role=UserRole.ADMIN if role == "admin" else UserRole.CLIENT,
                token_version=0,
            )
            db.add(user)
            db.commit()
            print(f"created: {account['email']} ({role}) / {account['password']}")

        # Developer logins live in the developers table. They are a separate
        # login entity from client/admin profiles.
        devs_by_email = {}
        for spec in DEVELOPERS:
            dev = (
                db.query(Developer)
                .filter(Developer.email == spec["email"])
                .first()
            )
            if dev:
                print(f"exists: {spec['email']} (developer)")
            else:
                dev = Developer(
                    email=spec["email"],
                    full_name=spec["full_name"],
                    hashed_password=pwd_context.hash(spec["password"]),
                    skill_level=spec["skill_level"],
                    hourly_rate_inr=spec["hourly_rate_inr"],
                    skills=spec["skills"],
                    bio=spec["bio"],
                    is_active=True,
                )
                db.add(dev)
                db.commit()
                db.refresh(dev)
                print(f"created: {spec['email']} (developer) / {spec['password']}")
            devs_by_email[spec["email"]] = dev

        dev = devs_by_email["developer@briefready.com"]

        # Give the demo client one project with work assigned to the demo
        # developer, so all three workspaces have something to show.
        client = (
            db.query(Profile)
            .filter(Profile.email == ACCOUNTS["client"]["email"])
            .first()
        )
        if client and dev:
            project = (
                db.query(Project)
                .filter(
                    Project.user_id == client.id,
                    Project.title == "Website relaunch for Acme",
                )
                .first()
            )
            if not project:
                project = Project(
                    user_id=client.id,
                    title="Website relaunch for Acme",
                    original_request=(
                        "We need a modern marketing website with a product "
                        "catalog, secure checkout, and an admin dashboard. "
                        "Launch before the holiday season on a modest budget."
                    ),
                    status=ProjectStatus.PLANNING,
                )
                db.add(project)
                db.commit()
                db.refresh(project)
                print(f"created: demo project '{project.title}'")

            if (
                db.query(ChecklistItem)
                .filter(ChecklistItem.project_id == project.id)
                .count()
                == 0
            ):
                for title, description, status, priority, hours in [
                    (
                        "Implement responsive marketing pages",
                        "Hero, features, pricing, and contact sections.",
                        ChecklistStatus.IN_PROGRESS,
                        9,
                        16,
                    ),
                    (
                        "Build product catalog and cart",
                        "Catalog listing, product detail, cart state, and checkout.",
                        ChecklistStatus.PENDING,
                        8,
                        24,
                    ),
                    (
                        "Wire up admin dashboard",
                        "Order management, product CRUD, and basic analytics.",
                        ChecklistStatus.PENDING,
                        7,
                        20,
                    ),
                ]:
                    db.add(
                        ChecklistItem(
                            project_id=project.id,
                            title=title,
                            description=description,
                            status=status,
                            priority=priority,
                            estimated_hours=hours,
                            assigned_dev_id=dev.id,
                        )
                    )
                db.commit()
                print("created: demo assignments for the developer")

            # Give Mani and Giridhar their own tasks on the same brief so both
            # developer logins have a populated workspace to check.
            extra_assignments = [
                (
                    "Set up deployment pipeline",
                    "CI/CD, staging environment, and production release.",
                    ChecklistStatus.PENDING,
                    6,
                    10,
                    "mani@briefready.com",
                ),
                (
                    "Add analytics and SEO metadata",
                    "Page analytics, sitemap, metadata, and social previews.",
                    ChecklistStatus.PENDING,
                    5,
                    8,
                    "giridhar@briefready.com",
                ),
            ]
            for title, description, item_status, priority, hours, email in extra_assignments:
                exists = (
                    db.query(ChecklistItem)
                    .filter(
                        ChecklistItem.project_id == project.id,
                        ChecklistItem.title == title,
                    )
                    .first()
                )
                if not exists:
                    db.add(
                        ChecklistItem(
                            project_id=project.id,
                            title=title,
                            description=description,
                            status=item_status,
                            priority=priority,
                            estimated_hours=hours,
                            assigned_dev_id=devs_by_email[email].id,
                        )
                    )
                    db.commit()
                    print(f"created: assignment for {email}")

            consultation_specs = {
                "developer@briefready.com": (3, "15:00", "Kick-off call to review the brief and timeline."),
                "mani@briefready.com": (4, "11:00", "Frontend scope and design review."),
                "giridhar@briefready.com": (5, "16:30", "Backend architecture and deployment review."),
            }
            for email, (days, time_value, notes) in consultation_specs.items():
                developer = devs_by_email[email]
                if (
                    db.query(Consultation)
                    .filter(
                        Consultation.project_id == project.id,
                        Consultation.developer_id == developer.id,
                    )
                    .count()
                    == 0
                ):
                    db.add(
                        Consultation(
                            project_id=project.id,
                            developer_id=developer.id,
                            client_id=client.id,
                            preferred_date=datetime.now(timezone.utc)
                            + timedelta(days=days),
                            preferred_time=time_value,
                            timezone="Asia/Kolkata",
                            status=ConsultationStatus.REQUESTED,
                            notes=notes,
                        )
                    )
                    db.commit()
                    print(f"created: consultation for {email}")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
