from typing import List, Dict, Optional
from uuid import UUID
from decimal import Decimal

from app.db.models import EstimatorConfig, Developer, Project
from app.schemas.estimator import (
    EstimatorConfigResponse,
    EstimatorBreakdownItem,
    EstimatorBreakdownResponse,
)


# Default rates per skill level (INR/hour)
DEFAULT_RATES = {
    "junior": 1200,
    "mid": 1800,
    "senior": 2500,
    "lead": 3500,
    "architect": 4500,
}

# Complexity multipliers for base hours
COMPLEXITY_MULTIPLIERS = {
    "low": 0.7,
    "medium": 1.0,
    "high": 1.5,
}

# Base hours per feature by module type (rough estimates)
MODULE_BASE_HOURS = {
    "frontend": 8,      # hours per feature
    "backend": 10,
    "database": 6,
    "auth": 4,
    "api": 6,
    "ui/ux": 6,
    "testing": 3,
    "devops": 5,
    "mobile": 12,
    "ai/ml": 15,
    "integration": 8,
    "cms": 5,
    "ecommerce": 10,
    "dashboard": 8,
    "reporting": 6,
    "notification": 4,
    "search": 6,
    "file_storage": 4,
    "realtime": 8,
    "other": 8,
}


class EstimatorService:
    """Service for calculating project cost estimates with transparent formulas."""

    FORMULA = """
Total Cost = Development Cost + Testing Cost + Infrastructure Cost

Where:
- Development Cost = Σ(Module Hours × Rate per Hour)
- Module Hours = Base Hours × Feature Count × Complexity Multiplier × Team Size Factor
- Team Size Factor = 1.0 (solo) to 0.8 (team of 2+) with diminishing returns
- Testing Cost = Testing Hours × Testing Rate (typically 60% of dev rate)
- Infrastructure Cost = Monthly Infra Cost × Project Duration (months)
"""

    ASSUMPTIONS = [
        "All estimates are AI-generated and require developer verification before quoting",
        "Rates are based on Indian market averages (INR/hour)",
        "Complexity multipliers: Low=0.7x, Medium=1.0x, High=1.5x",
        "Team size factor: Solo=1.0, 2 people=0.9, 3+=0.8 (communication overhead)",
        "Testing rate = 60% of development rate",
        "Infrastructure costs are monthly estimates for hosting, databases, CDN, etc.",
        "Project duration estimated from total dev hours / (team_size × 160 hrs/month)",
        "No contingency buffer included - add 15-20% for risk",
    ]

    def __init__(self):
        pass

    def calculate_breakdown(
        self,
        configs: List[EstimatorConfig],
        developer: Optional[Developer] = None,
        project_duration_months: Optional[int] = None,
    ) -> EstimatorBreakdownResponse:
        """Calculate detailed cost breakdown."""
        # Determine rate
        if developer:
            rate = float(developer.hourly_rate_inr)
            skill_level = developer.skill_level
        else:
            rate = DEFAULT_RATES["senior"]
            skill_level = "senior"

        testing_rate = rate * 0.6

        items = []
        total_dev_cost = 0.0
        total_test_cost = 0.0
        total_infra_cost = 0.0

        for config in configs:
            # Calculate module hours
            base_hours = MODULE_BASE_HOURS.get(
                config.module_name.lower().replace(" ", "_"),
                MODULE_BASE_HOURS["other"]
            )

            complexity_mult = COMPLEXITY_MULTIPLIERS.get(config.complexity, 1.0)
            team_factor = 1.0 if config.team_size <= 1 else (0.9 if config.team_size == 2 else 0.8)

            # Use provided hours or calculate
            if config.developer_hours:
                dev_hours = float(config.developer_hours)
            else:
                dev_hours = base_hours * config.feature_count * complexity_mult * team_factor

            dev_cost = dev_hours * rate
            test_cost = float(config.testing_hours) * testing_rate
            infra_cost = float(config.infrastructure_monthly_inr) * (project_duration_months or self._estimate_duration(dev_hours, config.team_size))

            items.append(EstimatorBreakdownItem(
                module_name=config.module_name,
                complexity=config.complexity,
                feature_count=config.feature_count,
                developer_hours=round(dev_hours, 1),
                team_size=config.team_size,
                testing_hours=float(config.testing_hours),
                infrastructure_monthly_inr=float(config.infrastructure_monthly_inr),
                duration_months=project_duration_months or self._estimate_duration(dev_hours, config.team_size),
                rate_per_hour=rate,
                development_cost=round(dev_cost, 2),
                testing_cost=round(test_cost, 2),
                infrastructure_cost=round(infra_cost, 2),
                total_cost=round(dev_cost + test_cost + infra_cost, 2),
            ))

            total_dev_cost += dev_cost
            total_test_cost += test_cost
            total_infra_cost += infra_cost

        return EstimatorBreakdownResponse(
            items=items,
            total_development_cost=round(total_dev_cost, 2),
            total_testing_cost=round(total_test_cost, 2),
            total_infrastructure_cost=round(total_infra_cost, 2),
            grand_total=round(total_dev_cost + total_test_cost + total_infra_cost, 2),
            formula=self.FORMULA.strip(),
            assumptions=self.ASSUMPTIONS,
        )

    def _estimate_duration(self, dev_hours: float, team_size: int) -> int:
        """Estimate project duration in months."""
        hours_per_month = 160 * team_size * 0.7  # 70% utilization
        months = dev_hours / hours_per_month
        return max(1, round(months))

    def suggest_config_from_requirements(self, project: Project) -> List[dict]:
        """Suggest estimator configs based on extracted requirements."""
        suggestions = []

        # Analyze extracted items for module suggestions
        deliverables = [item for item in project.extracted_items if item.category == "deliverable" and item.label == "confirmed"]
        features = [item for item in project.extracted_items if item.category == "feature" and item.label == "confirmed"]

        # Simple heuristic mapping
        module_keywords = {
            "frontend": ["frontend", "ui", "interface", "web", "react", "vue", "angular", "website", "pages"],
            "backend": ["backend", "api", "server", "database", "auth", "authentication"],
            "mobile": ["mobile", "ios", "android", "app", "react native", "flutter"],
            "ecommerce": ["ecommerce", "shop", "cart", "payment", "checkout", "product"],
            "dashboard": ["dashboard", "admin", "analytics", "reporting", "charts"],
            "cms": ["cms", "content management", "blog", "posts", "pages"],
            "ai/ml": ["ai", "ml", "machine learning", "chatbot", "recommendation", "nlp"],
            "devops": ["deploy", "ci/cd", "docker", "kubernetes", "aws", "cloud"],
            "realtime": ["realtime", "websocket", "chat", "live", "notifications"],
            "search": ["search", "filter", "elasticsearch", "algolia"],
            "file_storage": ["upload", "file", "storage", "media", "images", "documents"],
            "integration": ["integration", "webhook", "third-party", "salesforce", "stripe", "api"],
        }

        detected_modules = set()
        all_text = " ".join([item.content.lower() for item in deliverables + features])

        for module, keywords in module_keywords.items():
            if any(kw in all_text for kw in keywords):
                detected_modules.add(module)

        # If no specific modules detected, default to frontend + backend
        if not detected_modules:
            detected_modules = {"frontend", "backend"}

        for module in detected_modules:
            # Estimate feature count from requirements
            feature_count = max(1, len([f for f in features if module in f.content.lower()]))
            suggestions.append({
                "module_name": module.replace("_", "/").title(),
                "complexity": "medium",
                "feature_count": feature_count,
                "team_size": 1,
                "testing_hours": feature_count * 2,
                "infrastructure_monthly_inr": 5000 if module in ["backend", "devops", "ai/ml"] else 2000,
            })

        return suggestions


estimator_service = EstimatorService()