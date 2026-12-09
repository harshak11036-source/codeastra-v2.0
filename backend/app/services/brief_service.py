"""
Brief Service - Core business logic for BriefReady
"""

from typing import Optional, Dict, Any, List
from datetime import datetime
import re
import uuid
import logging

logger = logging.getLogger(__name__)


class BriefService:
    """Service class for brief generation and management"""
    
    VAGUE_TERMS = [
        "fast", "quick", "modern", "simple", "user-friendly", "robust", 
        "scalable", "snappy", "intuitive", "seamless", "clean", "responsive",
        "real-time", "mobile-friendly", "asap", "urgent", "latest", "advanced",
        "powerful", "fast-loading", "smooth", "huge", "many", "several", "easy",
        "basic", "standard", "top-notch", "premium", "state-of-the-art", "cutting-edge"
    ]
    
    @staticmethod
    def generate_id() -> str:
        """Generate a unique project ID"""
        return f"proj_{uuid.uuid4().hex[:12]}"
    
    @staticmethod
    def generate_uuid() -> str:
        """Generate a UUID for questions/checklist items"""
        return f"{uuid.uuid4().hex[:8]}"
    
    @staticmethod
    def classify_requirement(content: str, raw_text: str) -> Dict[str, Any]:
        """
        Classify a requirement as confirmed, unclear, or missing
        based on source text analysis
        """
        # Check if directly stated in text
        is_direct = content.lower() in raw_text.lower()
        
        classification = "confirmed" if is_direct else "unclear"
        confidence = 0.95 if is_direct else 0.6
        
        # Find source phrase
        source_phrase = content[:100] if len(content) > 100 else content
        
        return {
            "classification": classification,
            "confidence": confidence,
            "sourcePhrase": source_phrase
        }
    
    @staticmethod
    def detect_vague_term(term: str, context: str, position: tuple) -> Dict[str, Any]:
        """
        Detect if a term is vague and provide analysis
        """
        importance = "high" if term.upper() in ["ASAP", "URGENT"] else "medium"
        
        interpretations = BriefService.get_interpretations(term)
        suggested_questions = BriefService.get_suggested_questions(term)
        
        return {
            "term": term,
            "location": {"start": position[0], "end": position[1]},
            "context": context,
            "whyUnclear": f"'{term}' is subjective and requires specific definition",
            "interpretations": interpretations,
            "suggestedQuestions": suggested_questions,
            "importance": importance
        }
    
    @staticmethod
    def get_interpretations(term: str) -> List[str]:
        """Get possible interpretations for a vague term"""
        interpretations_map = {
            "fast": ["Page load < 2s", "API < 200ms", "LCP < 2.5s"],
            "simple": ["3-click workflow", "No training required", "Intuitive navigation"],
            "user-friendly": ["WCAG AA", "Mobile-first", "<3 clicks to key action"],
            "scalable": ["Support 10k users", "Horizontal scaling", "Microservices"],
            "modern": ["Recent design system", "Minimalist aesthetic", "Dark mode"],
            "ASAP": ["24h turnaround", "By Friday", "Same-week"],
        }
        return interpretations_map.get(term.lower(), [f"Define what '{term}' means for this project"])
    
    @staticmethod
    def get_suggested_questions(term: str) -> List[str]:
        """Get suggested questions for a vague term"""
        return [
            f"What does '{term}' mean in this context?",
            f"Can you provide specific metrics or examples?"
        ]
    
    @staticmethod
    def generate_tier_recommendations(budget: Optional[float], requirements_count: int) -> List[Dict[str, Any]]:
        """Generate service tier recommendations based on budget and scope"""
        tiers = []
        
        is_starter_rec = budget is None or (15000 <= budget <= 30000)
        is_professional_rec = budget is not None and budget >= 45000
        is_enterprise_rec = budget is not None and budget >= 100000
        
        tiers.append({
            "name": "starter",
            "description": "Essential features for small projects",
            "includedFeatures": [
                "Core features (up to 5)",
                "Basic design & responsiveness",
                "Standard security",
                "Email support"
            ],
            "excludedFeatures": [
                "Advanced integrations",
                "Custom workflows",
                "Enterprise security"
            ],
            "estimatedPrice": {"min": 15000, "max": 30000, "currency": "USD"},
            "estimatedTimeline": {"min": "4 weeks", "max": "8 weeks"},
            "isRecommended": is_starter_rec
        })
        
        tiers.append({
            "name": "professional",
            "description": "Full-featured solution with integrations",
            "includedFeatures": [
                "All Starter features",
                "Advanced integrations",
                "Custom workflows",
                "Role-based access",
                "Priority support"
            ],
            "excludedFeatures": [
                "Custom AI/ML",
                "On-premise deployment"
            ],
            "estimatedPrice": {"min": 45000, "max": 85000, "currency": "USD"},
            "estimatedTimeline": {"min": "8 weeks", "max": "16 weeks"},
            "isRecommended": is_professional_rec
        })
        
        tiers.append({
            "name": "enterprise",
            "description": "Enterprise-grade with maximum customization",
            "includedFeatures": [
                "All Professional features",
                "Multi-region deployment",
                "Custom AI/ML models",
                "White-label solution",
                "Dedicated account manager",
                "SLA guarantees"
            ],
            "excludedFeatures": [],
            "estimatedPrice": {"min": 100000, "max": 250000, "currency": "USD"},
            "estimatedTimeline": {"min": "16 weeks", "max": "32 weeks"},
            "isRecommended": is_enterprise_rec
        })
        
        return tiers


# Convenience function for backward compatibility
async def generate_brief(request_text: str, project_name: Optional[str] = None) -> Dict[str, Any]:
    """Generate a complete project brief from request text"""
    service = BriefService()
    
    project_id = service.generate_id()
    created_at = datetime.utcnow().isoformat()
    
    # Simple requirement extraction
    lines = [l.strip() for l in request_text.split('\n') if l.strip() and len(l.strip()) > 20]
    
    requirements = []
    for line in lines[:10]:  # Limit to prevent overload
        req_type = "feature"
        if any(w in line.lower() for w in ["budget", "cost", "price", "$"]):
            req_type = "budget"
        elif any(w in line.lower() for w in ["deadline", "due", "by", "launch"]):
            req_type = "deadline"
        elif any(w in line.lower() for w in ["integrate", "connect", "api"]):
            req_type = "constraint"
        
        classification_result = service.classify_requirement(line, request_text)
        
        requirements.append({
            "id": f"req_{service.generate_uuid()}",
            "type": req_type,
            "content": line,
            "classification": classification_result["classification"],
            "confidence": classification_result["confidence"],
            "sourcePhrase": classification_result["sourcePhrase"]
        })
    
    # Detect vague terms
    vague_terms = []
    for term in service.VAGUE_TERMS:
        if term.lower() in request_text.lower():
            pos = request_text.lower().find(term.lower())
            context_start = max(0, pos - 30)
            context_end = min(len(request_text), pos + len(term) + 30)
            context = request_text[context_start:context_end]
            
            vague_terms.append(service.detect_vague_term(term, context, (pos, pos + len(term))))
    
    return {
        "id": project_id,
        "projectName": project_name or "Untitled Project",
        "originalRequest": request_text,
        "requirements": requirements,
        "vagueTerms": vague_terms,
        "createdAt": created_at,
        "updatedAt": created_at
    }