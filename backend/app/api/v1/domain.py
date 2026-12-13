from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel

from app.api.deps import get_current_user_id
from app.core.config import settings

router = APIRouter(prefix="/domains", tags=["Domain Explorer"])


class DomainCheckRequest(BaseModel):
    domain: str
    tlds: List[str] = ["com", "in", "io", "co", "net", "org"]


class DomainResult(BaseModel):
    domain: str
    tld: str
    available: Optional[bool] = None
    price_inr: Optional[float] = None
    registrar_links: dict


class RegistrarLink(BaseModel):
    name: str
    url: str
    verified: bool = True


@router.get("/registrars", response_model=List[RegistrarLink])
async def get_verified_registrars():
    """Get list of verified domain registrars."""
    return [
        RegistrarLink(
            name="GoDaddy",
            url="https://www.godaddy.com",
            verified=True
        ),
        RegistrarLink(
            name="Namecheap",
            url="https://www.namecheap.com",
            verified=True
        ),
        RegistrarLink(
            name="Hostinger",
            url="https://www.hostinger.in",
            verified=True
        ),
        RegistrarLink(
            name="BigRock",
            url="https://www.bigrock.in",
            verified=True
        ),
        RegistrarLink(
            name="Cloudflare Registrar",
            url="https://www.cloudflare.com/products/registrar/",
            verified=True
        ),
        RegistrarLink(
            name="Porkbun",
            url="https://porkbun.com",
            verified=True
        ),
    ]


@router.get("/check/{domain}")
async def check_domain_availability(
    domain: str,
    tlds: str = Query("com,in,io,co,net,org"),
):
    """Build verified registrar links for a domain.

    Accepts either a bare keyword ("acme") or a full domain ("acme.com").
    Live availability/pricing is intentionally not fetched (SSRF and registrar
    ToS); the response links to each registrar's own search page.
    """
    import re

    domain = domain.strip().lower()
    if domain.startswith("www."):
        domain = domain[4:]

    if "." in domain:
        # Full domain supplied: check exactly that domain, do not append TLDs.
        base, _, tld = domain.rpartition(".")
        domain = base
        tld_list = [tld] if tld else []
    else:
        tld_list = [t.strip() for t in tlds.split(",") if t.strip()]

    if not domain or not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)*", domain):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Enter a valid domain name, for example acme.com",
        )

    results = []
    for tld in tld_list:
        full_domain = f"{domain}.{tld}"
        registrar_links = {
            registrar: template.format(domain=full_domain)
            for registrar, template in settings.registrar_links.items()
        }

        results.append(DomainResult(
            domain=domain,
            tld=tld,
            available=None,
            price_inr=None,
            registrar_links=registrar_links,
        ))

    return {
        "message": "Use the links below to check availability and pricing on each registrar's site. We don't fetch live data to avoid SSRF risks and respect registrar ToS.",
        "results": results,
    }


@router.get("/suggestions/{keyword}")
async def get_domain_suggestions(
    keyword: str,
    tlds: str = Query("com,in,io,co,net,org"),
):
    """Get domain name suggestions based on a keyword."""
    import re

    keyword = keyword.strip().lower()
    if "." in keyword:
        keyword = keyword.rsplit(".", 1)[0]
    if not keyword or not re.fullmatch(r"[a-z0-9-]+", keyword):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Enter a single keyword, for example acme",
        )

    # Simple suggestions - in production could use a domain suggestion API
    prefixes = ["get", "my", "the", "app", "go", "try", "use", "hello", "hey"]
    suffixes = ["app", "hq", "lab", "studio", "works", "tech", "dev", "io", "ai", "online"]

    tld_list = [t.strip() for t in tlds.split(",")]

    suggestions = []
    for tld in tld_list[:3]:  # Limit TLDs for suggestions
        # Exact match
        suggestions.append(f"{keyword}.{tld}")

        # With prefixes
        for prefix in prefixes[:3]:
            suggestions.append(f"{prefix}{keyword}.{tld}")

        # With suffixes
        for suffix in suffixes[:3]:
            suggestions.append(f"{keyword}{suffix}.{tld}")

    # Limit and deduplicate
    unique_suggestions = list(dict.fromkeys(suggestions))[:20]

    # Generate registrar links for each
    results = []
    for domain in unique_suggestions:
        registrar_links = {}
        for registrar, template in settings.registrar_links.items():
            registrar_links[registrar] = template.format(domain=domain)
        results.append({
            "domain": domain,
            "registrar_links": registrar_links,
        })

    return {
        "keyword": keyword,
        "suggestions": results,
    }