import logging
from typing import List, Optional
from uuid import UUID

import httpx
from app.core.config import settings

logger = logging.getLogger(__name__)


class ReferenceService:
    """Service for fetching reference websites using web search APIs."""

    def __init__(self):
        self.tavily_api_key = settings.TAVILY_API_KEY
        self.serpapi_key = settings.SERPAPI_KEY

    def _get_fallback_references(self, query: str, max_results: int) -> List[dict]:
        """Return fallback reference templates when no API keys are configured."""
        query_lower = query.lower()
        
        # Template references based on common project types
        templates = {
            "ecommerce": [
                {"title": "Shopify", "url": "https://www.shopify.com", "snippet": "Leading ecommerce platform with customizable themes and app ecosystem", "score": 0.9, "thumbnail": None},
                {"title": "Stripe", "url": "https://stripe.com", "snippet": "Payment processing platform for online businesses", "score": 0.85, "thumbnail": None},
                {"title": "BigCommerce", "url": "https://www.bigcommerce.com", "snippet": "SaaS ecommerce platform for growing businesses", "score": 0.8, "thumbnail": None},
                {"title": "WooCommerce", "url": "https://woocommerce.com", "snippet": "Open-source ecommerce plugin for WordPress", "score": 0.75, "thumbnail": None},
            ],
            "saas": [
                {"title": "Stripe", "url": "https://stripe.com", "snippet": "Payment infrastructure for the internet", "score": 0.9, "thumbnail": None},
                {"title": "Auth0", "url": "https://auth0.com", "snippet": "Identity platform for authentication and authorization", "score": 0.85, "thumbnail": None},
                {"title": "AWS", "url": "https://aws.amazon.com", "snippet": "Cloud computing platform with scalable infrastructure", "score": 0.8, "thumbnail": None},
                {"title": "Vercel", "url": "https://vercel.com", "snippet": "Platform for frontend developers with edge network", "score": 0.75, "thumbnail": None},
            ],
            "portfolio": [
                {"title": "Behance", "url": "https://www.behance.net", "snippet": "Platform to showcase and discover creative work", "score": 0.9, "thumbnail": None},
                {"title": "Dribbble", "url": "https://dribbble.com", "snippet": "Community for designers to share work and get hired", "score": 0.85, "thumbnail": None},
                {"title": "Webflow", "url": "https://webflow.com", "snippet": "Visual web design tool with CMS and hosting", "score": 0.8, "thumbnail": None},
                {"title": "Framer", "url": "https://www.framer.com", "snippet": "Interactive design and prototyping tool", "score": 0.75, "thumbnail": None},
            ],
            "blog": [
                {"title": "Ghost", "url": "https://ghost.org", "snippet": "Open-source publishing platform for professional publishers", "score": 0.9, "thumbnail": None},
                {"title": "Substack", "url": "https://substack.com", "snippet": "Platform for independent writers to publish newsletters", "score": 0.85, "thumbnail": None},
                {"title": "Medium", "url": "https://medium.com", "snippet": "Open platform for reading and writing stories", "score": 0.8, "thumbnail": None},
                {"title": "WordPress", "url": "https://wordpress.com", "snippet": "Popular CMS powering over 40% of the web", "score": 0.75, "thumbnail": None},
            ],
            "mobile": [
                {"title": "React Native", "url": "https://reactnative.dev", "snippet": "Framework for building native apps with React", "score": 0.9, "thumbnail": None},
                {"title": "Flutter", "url": "https://flutter.dev", "snippet": "UI toolkit for building natively compiled applications", "score": 0.85, "thumbnail": None},
                {"title": "Expo", "url": "https://expo.dev", "snippet": "Platform for making universal React applications", "score": 0.8, "thumbnail": None},
                {"title": "Firebase", "url": "https://firebase.google.com", "snippet": "Backend platform for building mobile and web apps", "score": 0.75, "thumbnail": None},
            ],
        }
        
        # Match query to template category
        matched_templates = []
        for category, refs in templates.items():
            if category in query_lower or any(term in query_lower for term in category.split()):
                matched_templates.extend(refs)
        
        # If no specific match, use general web development references
        if not matched_templates:
            matched_templates = [
                {"title": "MDN Web Docs", "url": "https://developer.mozilla.org", "snippet": "Comprehensive web development documentation", "score": 0.9, "thumbnail": None},
                {"title": "CSS-Tricks", "url": "https://css-tricks.com", "snippet": "Web design and development articles and guides", "score": 0.85, "thumbnail": None},
                {"title": "Smashing Magazine", "url": "https://www.smashingmagazine.com", "snippet": "Articles on web design, development, and UX", "score": 0.8, "thumbnail": None},
                {"title": "A List Apart", "url": "https://alistapart.com", "snippet": "Web standards and best practices", "score": 0.75, "thumbnail": None},
            ]
        
        return matched_templates[:max_results]

    async def search_references(
        self,
        query: str,
        max_results: int = 10,
    ) -> List[dict]:
        """
        Search for reference websites using Tavily or SerpAPI.
        Returns a list of reference objects with title, url, snippet, and optional thumbnail.
        """
        # Try Tavily first (better for AI/tech queries)
        if self.tavily_api_key:
            try:
                return await self._search_tavily(query, max_results)
            except Exception as e:
                logger.warning(f"Tavily search failed: {e}")

        # Fallback to SerpAPI
        if self.serpapi_key:
            try:
                return await self._search_serpapi(query, max_results)
            except Exception as e:
                logger.warning(f"SerpAPI search failed: {e}")

        # No API keys configured - return fallback references
        logger.info("No web search API keys configured (TAVILY_API_KEY or SERPAPI_KEY). Using fallback references.")
        return self._get_fallback_references(query, max_results)

    async def _search_tavily(self, query: str, max_results: int) -> List[dict]:
        """Search using Tavily API."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                "https://api.tavily.com/search",
                json={
                    "api_key": self.tavily_api_key,
                    "query": query,
                    "search_depth": "basic",
                    "max_results": max_results,
                    "include_domains": [],
                    "exclude_domains": [],
                },
            )
            response.raise_for_status()
            data = response.json()

            results = []
            for result in data.get("results", [])[:max_results]:
                results.append({
                    "title": result.get("title", ""),
                    "url": result.get("url", ""),
                    "snippet": result.get("content", "")[:300],
                    "score": result.get("score", 0),
                    "thumbnail": None,  # Tavily doesn't provide thumbnails in basic search
                })
            return results

    async def _search_serpapi(self, query: str, max_results: int) -> List[dict]:
        """Search using SerpAPI (Google search)."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(
                "https://serpapi.com/search",
                params={
                    "api_key": self.serpapi_key,
                    "q": query,
                    "engine": "google",
                    "num": max_results,
                },
            )
            response.raise_for_status()
            data = response.json()

            results = []
            for result in data.get("organic_results", [])[:max_results]:
                results.append({
                    "title": result.get("title", ""),
                    "url": result.get("link", ""),
                    "snippet": result.get("snippet", "")[:300],
                    "score": 1.0,
                    "thumbnail": result.get("thumbnail"),
                })
            return results


reference_service = ReferenceService()
