from typing import List, Optional, Dict
from uuid import UUID

from sqlalchemy.orm import Session
from app.db.models import Project, Developer, ExtractedItem
from app.schemas.developer import DeveloperMatchResponse
from app.services.estimator_service import estimator_service, DEFAULT_RATES


class DeveloperMatchingService:
    """Service for matching projects to suitable developers."""

    # Skill keywords for matching
    SKILL_KEYWORDS = {
        "react": ["react", "next.js", "nextjs", "frontend", "web", "ui", "jsx", "tsx"],
        "vue": ["vue", "nuxt", "vue.js", "frontend"],
        "angular": ["angular", "frontend"],
        "node": ["node", "node.js", "backend", "api", "express", "nestjs"],
        "python": ["python", "django", "flask", "fastapi", "backend", "api"],
        "postgresql": ["postgresql", "postgres", "sql", "database", "db"],
        "mongodb": ["mongodb", "mongo", "nosql", "database"],
        "aws": ["aws", "cloud", "devops", "deploy", "ec2", "lambda", "rds"],
        "gcp": ["gcp", "google cloud", "firebase", "cloud"],
        "docker": ["docker", "container", "kubernetes", "k8s", "devops"],
        "typescript": ["typescript", "ts", "type-safe"],
        "tailwind": ["tailwind", "css", "styling", "ui"],
        "graphql": ["graphql", "apollo"],
        "rest": ["rest", "restful", "api"],
        "auth": ["auth", "authentication", "oauth", "jwt", "login"],
        "payment": ["payment", "stripe", "razorpay", "checkout", "billing"],
        "realtime": ["realtime", "websocket", "socket.io", "live"],
        "ai/ml": ["ai", "ml", "machine learning", "llm", "chatbot", "nlp"],
        "mobile": ["mobile", "ios", "android", "react native", "flutter", "app"],
        "testing": ["testing", "jest", "cypress", "playwright", "pytest"],
        "ci/cd": ["ci/cd", "github actions", "gitlab ci", "jenkins", "pipeline"],
    }

    def __init__(self):
        pass

    def analyze_project_requirements(self, project: Project) -> Dict:
        """Analyze project to determine required skills and complexity."""
        confirmed_items = [item for item in project.extracted_items if item.label == "confirmed"]
        all_items = [item for item in project.extracted_items if item.label in ("confirmed", "unclear")]

        # Extract keywords from confirmed items
        text = " ".join([item.content.lower() for item in all_items])

        # Detect required skills
        required_skills = []
        for skill, keywords in self.SKILL_KEYWORDS.items():
            if any(kw in text for kw in keywords):
                required_skills.append(skill)

        # Estimate complexity based on number of features and constraints
        feature_count = len([i for i in confirmed_items if i.category == "feature"])
        constraint_count = len([i for i in confirmed_items if i.category == "constraint"])
        deliverable_count = len([i for i in confirmed_items if i.category == "deliverable"])

        complexity_score = feature_count * 2 + constraint_count * 1.5 + deliverable_count * 1

        if complexity_score >= 20:
            complexity = "high"
        elif complexity_score >= 10:
            complexity = "medium"
        else:
            complexity = "low"

        # Determine recommended skill level
        if complexity == "high" or feature_count > 10:
            recommended_level = "senior"
        elif complexity == "medium" or feature_count > 5:
            recommended_level = "mid"
        else:
            recommended_level = "junior"

        return {
            "required_skills": required_skills,
            "complexity": complexity,
            "feature_count": feature_count,
            "recommended_level": recommended_level,
            "complexity_score": complexity_score,
        }

    def score_developer(self, developer: Developer, analysis: Dict) -> float:
        """Score a developer based on project requirements."""
        score = 0.0

        # Skill match (40% weight)
        dev_skills = [s.lower() for s in (developer.skills or [])]
        required = analysis["required_skills"]
        if required:
            matched = sum(1 for s in required if any(s in ds or ds in s for ds in dev_skills))
            skill_score = matched / len(required)
        else:
            skill_score = 0.5
        score += skill_score * 40

        # Skill level match (30% weight)
        level_order = {"junior": 1, "mid": 2, "senior": 3, "lead": 4, "architect": 5}
        dev_level = level_order.get(developer.skill_level, 2)
        req_level = level_order.get(analysis["recommended_level"], 2)

        if dev_level >= req_level:
            level_score = 1.0
        else:
            # Penalize under-qualified more than over-qualified
            level_score = max(0.3, dev_level / req_level)
        score += level_score * 30

        # Rate reasonableness (20% weight)
        # Prefer developers whose rates are in expected range
        expected_rate = DEFAULT_RATES.get(analysis["recommended_level"], 2000)
        dev_rate = float(developer.hourly_rate_inr)
        rate_ratio = dev_rate / expected_rate
        if 0.8 <= rate_ratio <= 1.5:
            rate_score = 1.0
        elif rate_ratio < 0.8:
            rate_score = 0.7  # Too cheap might indicate inexperience
        else:
            rate_score = max(0.5, 1.5 / rate_ratio)  # Expensive but maybe worth it
        score += rate_score * 20

        # Availability (10% weight) - placeholder, could check calendar
        score += 10 if developer.is_active else 0

        return round(score, 1)

    def find_best_match(
        self,
        db: Session,
        project: Project,
        limit: int = 3
    ) -> List[DeveloperMatchResponse]:
        """Find best developer matches for a project."""
        analysis = self.analyze_project_requirements(project)

        # Get active developers
        developers = db.query(Developer).filter(Developer.is_active == True).all()

        if not developers:
            return []

        # Score all developers
        scored = []
        for dev in developers:
            score = self.score_developer(dev, analysis)
            scored.append((dev, score))

        # Sort by score descending
        scored.sort(key=lambda x: x[1], reverse=True)

        # Build responses for top matches
        results = []
        for dev, score in scored[:limit]:
            # Calculate estimate
            rate = float(dev.hourly_rate_inr)
            # Rough estimate: 100-200 hours for typical project
            base_hours = 100 + analysis["feature_count"] * 5
            if analysis["complexity"] == "high":
                base_hours *= 1.5
            elif analysis["complexity"] == "low":
                base_hours *= 0.7

            estimated_cost = base_hours * rate

            # Build reason
            matched_skills = [s for s in analysis["required_skills"] if any(s in ds.lower() for ds in (dev.skills or []))]
            reason_parts = []
            if matched_skills:
                reason_parts.append(f"Strong match in: {', '.join(matched_skills)}")
            reason_parts.append(f"{dev.skill_level.title()} developer ({dev.skill_level} level recommended)")
            reason_parts.append(f"Rate: ₹{rate:,.0f}/hr")

            # Estimate breakdown
            breakdown = {
                "development_hours": round(base_hours),
                "rate_per_hour": rate,
                "development_cost": round(base_hours * rate),
                "testing_cost": round(base_hours * 0.2 * rate * 0.6),
                "infrastructure_estimate": 15000,
                "total": round(base_hours * rate * 1.12 + 15000),
            }

            results.append(DeveloperMatchResponse(
                recommended_developer=dev,
                reason="; ".join(reason_parts),
                estimated_cost_inr=breakdown["total"],
                cost_breakdown=breakdown,
                skill_level_reason=f"Project complexity: {analysis['complexity']} → Recommended: {analysis['recommended_level'].title()}"
            ))

        return results


developer_matching_service = DeveloperMatchingService()