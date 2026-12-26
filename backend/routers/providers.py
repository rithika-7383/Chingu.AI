"""
Chingu.AI — Nearby Healthcare Provider & Home-Visit Discovery Router

Uses ONLY legitimate, free public APIs and official external links:
- OpenStreetMap Overpass API (live nearby hospitals, clinics, doctors, pharmacies)
- OpenStreetMap Nominatim API (manual city/address geocoding)
- Optional Google Places API (only when GOOGLE_PLACES_API_KEY env var is set)
- Official external search/booking deep links (Practo, Google Maps, hospital portals)

STRICT INTEGRITY GUARANTEE:
Never fabricates doctor names, addresses, ratings, consultation fees, or availability.
"""

from __future__ import annotations

import math
import os
import time
import urllib.parse
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(tags=["providers"])

# Simple bounded in-memory cache (10 min TTL) to respect Overpass / Nominatim usage policies
_CACHE: dict[str, tuple[float, Any]] = {}
_CACHE_TTL_SECONDS = 600
_MAX_CACHE_ENTRIES = 300

# Bounded in-memory index of recently discovered OSM providers so /doctors/{doctor_id} works cleanly
_PROVIDER_CACHE: dict[str, dict[str, Any]] = {}
_MAX_PROVIDER_CACHE_ENTRIES = 2000


def _cache_set(key: str, value: Any) -> None:
    now = time.time()
    if len(_CACHE) >= _MAX_CACHE_ENTRIES:
        expired = [k for k, (ts, _) in _CACHE.items() if now - ts >= _CACHE_TTL_SECONDS]
        for k in expired:
            _CACHE.pop(k, None)
        while len(_CACHE) >= _MAX_CACHE_ENTRIES:
            _CACHE.pop(next(iter(_CACHE)), None)
    _CACHE[key] = (now, value)


def _provider_cache_set(provider_id: str, provider: dict[str, Any]) -> None:
    if len(_PROVIDER_CACHE) >= _MAX_PROVIDER_CACHE_ENTRIES and provider_id not in _PROVIDER_CACHE:
        _PROVIDER_CACHE.pop(next(iter(_PROVIDER_CACHE)), None)
    _PROVIDER_CACHE[provider_id] = provider


def _safe_http_url(url: str) -> str:
    clean = (url or "").strip()
    if not clean or any(ch in clean for ch in ("\r", "\n", "\t", "\x00")):
        return ""
    parsed = urllib.parse.urlparse(clean)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        return ""
    return clean

SPECIALTY_SEARCH_TERMS = {
    "general physician": "General Physician",
    "cardiologist": "Cardiologist",
    "neurologist": "Neurologist",
    "orthopaedic specialist": "Orthopedist",
    "orthopedist": "Orthopedist",
    "dermatologist": "Dermatologist",
    "gynaecologist": "Gynecologist",
    "gynecologist": "Gynecologist",
    "ent specialist": "ENT Specialist",
    "gastroenterologist": "Gastroenterologist",
    "pulmonologist": "Pulmonologist",
    "nephrologist": "Nephrologist",
    "urologist": "Urologist",
    "endocrinologist": "Endocrinologist",
    "ophthalmologist": "Ophthalmologist",
    "dentist": "Dentist",
    "general surgeon": "General Surgeon",
    "pediatrician": "Pediatrician",
}

# Verified official Indian home-visit / home-care directory entry points (NOT live slot APIs)
VERIFIED_HOME_CARE_DIRECTORIES = [
    {
        "id": "portea-homecare",
        "name": "Portea Medical (Home Doctor, Nursing & Lab Collection)",
        "service_types": ["doctor_home_visit", "home_nursing", "sample_collection"],
        "coverage_note": "Major Indian metro & tier-2 cities (availability varies by PIN code).",
        "official_url": "https://www.portea.com/",
        "booking_status": "external_directory",
        "disclaimer": "Verify live availability, fees, and doctor credentials directly on Portea's official site.",
    },
    {
        "id": "apollo-247-homecare",
        "name": "Apollo 24|7 (Home Care & Lab Sample Collection)",
        "service_types": ["home_nursing", "sample_collection", "online_consultation"],
        "coverage_note": "Available across many Indian cities via Apollo Diagnostics & Apollo 24|7.",
        "official_url": "https://www.apollo247.com/lab-tests",
        "booking_status": "external_directory",
        "disclaimer": "Verify exact city/PIN code eligibility and fees on Apollo 24|7.",
    },
    {
        "id": "max-homecare",
        "name": "Max@Home (Doctor Home Visits & Home Healthcare)",
        "service_types": ["doctor_home_visit", "home_nursing", "sample_collection"],
        "coverage_note": "Primarily Delhi NCR and select North India locations.",
        "official_url": "https://www.maxathome.in/",
        "booking_status": "external_directory",
        "disclaimer": "Check Max@Home's official website to confirm service availability at your address.",
    },
    {
        "id": "practo-home-search",
        "name": "Practo (Search Doctors & Video Consultations)",
        "service_types": ["doctor_home_visit", "online_consultation", "sample_collection"],
        "coverage_note": "India-wide directory. Check individual doctor profiles for home-visit/teleconsult options.",
        "official_url": "https://www.practo.com/",
        "booking_status": "external_directory",
        "disclaimer": "Chingu.AI redirects to Practo's official site and does not scrape or book on your behalf.",
    },
]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _external_links(name: str, specialty: str, city: str, lat: float | None, lng: float | None) -> dict[str, str]:
    query_parts = [p for p in [specialty or "doctor", name, city] if p]
    gmaps_query = urllib.parse.quote_plus(" ".join(query_parts))
    practo_city = urllib.parse.quote_plus((city or "india").strip().lower().replace(" ", "-"))
    practo_term = urllib.parse.quote_plus(SPECIALTY_SEARCH_TERMS.get(specialty.lower(), specialty or "general physician"))

    directions_url = (
        f"https://www.google.com/maps/dir/?api=1&destination={lat},{lng}"
        if lat is not None and lng is not None
        else f"https://www.google.com/maps/search/?api=1&query={gmaps_query}"
    )

    return {
        "directions_url": directions_url,
        "google_maps_search_url": f"https://www.google.com/maps/search/?api=1&query={gmaps_query}",
        "practo_search_url": f"https://www.practo.com/search/doctors?results_type=doctor&q=%5B%7B%22word%22%3A%22{practo_term}%22%2C%22autocompleted%22%3Atrue%2C%22category%22%3A%22subspeciality%22%7D%5D&city={practo_city}",
    }


def _build_platform_search_links(specialty: str, city: str, lat: float | None, lng: float | None) -> list[dict[str, str]]:
    spec_label = SPECIALTY_SEARCH_TERMS.get((specialty or "").lower(), specialty or "Doctor")
    loc_label = city or (f"{lat:.4f},{lng:.4f}" if lat is not None and lng is not None else "India")
    q_maps = urllib.parse.quote_plus(f"{spec_label} near {loc_label}")
    q_home = urllib.parse.quote_plus(f"doctor home visit near {loc_label}")
    practo_term = urllib.parse.quote_plus(spec_label)
    practo_city = urllib.parse.quote_plus((city or "india").strip().lower())

    return [
        {
            "platform": "Practo",
            "label": f"Search {spec_label} on Practo",
            "url": f"https://www.practo.com/search/doctors?results_type=doctor&q=%5B%7B%22word%22%3A%22{practo_term}%22%7D%5D&city={practo_city}",
            "note": "Official external booking platform — verify ratings, fees & slots on Practo.",
        },
        {
            "platform": "Google Maps",
            "label": f"Search {spec_label} near {loc_label}",
            "url": f"https://www.google.com/maps/search/?api=1&query={q_maps}",
            "note": "Official map listings, hours, reviews & directions.",
        },
        {
            "platform": "Google Maps (Emergency)",
            "label": f"24/7 Emergency Hospitals near {loc_label}",
            "url": f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote_plus(f'emergency hospital near {loc_label}')}",
            "note": "For urgent in-person hospital care.",
        },
        {
            "platform": "Google Search (Home Visit)",
            "label": f"Home visit doctors near {loc_label}",
            "url": f"https://www.google.com/maps/search/?api=1&query={q_home}",
            "note": "Confirm directly with the clinic whether home visits are offered.",
        },
    ]


async def _geocode_city(location_query: str) -> tuple[float, float, str] | None:
    cache_key = f"geo:{location_query.strip().lower()}"
    now = time.time()
    if cache_key in _CACHE and now - _CACHE[cache_key][0] < _CACHE_TTL_SECONDS:
        return _CACHE[cache_key][1]

    nominatim_url = os.getenv("NOMINATIM_URL", "https://nominatim.openstreetmap.org").rstrip("/")
    ua = os.getenv("NOMINATIM_USER_AGENT", "ChinguAI/2.1 (educational-healthcare-assistant)")

    try:
        async with httpx.AsyncClient(timeout=8.0, headers={"User-Agent": ua}) as client:
            resp = await client.get(
                f"{nominatim_url}/search",
                params={"q": location_query, "format": "json", "limit": 1},
            )
            resp.raise_for_status()
            rows = resp.json()
            if not rows:
                return None
            result = (float(rows[0]["lat"]), float(rows[0]["lon"]), str(rows[0].get("display_name", location_query)))
            _cache_set(cache_key, result)
            return result
    except Exception:
        return None


def _format_osm_address(tags: dict[str, str]) -> str:
    parts = [
        tags.get("addr:housenumber"),
        tags.get("addr:street"),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city") or tags.get("addr:town") or tags.get("addr:village"),
        tags.get("addr:state"),
        tags.get("addr:postcode"),
    ]
    cleaned = [p.strip() for p in parts if p and p.strip()]
    return ", ".join(cleaned) or tags.get("addr:full", "")


def _classify_osm_facility(tags: dict[str, str]) -> str:
    amenity = (tags.get("amenity") or "").lower()
    healthcare = (tags.get("healthcare") or "").lower()
    if amenity == "hospital" or healthcare == "hospital":
        return "hospital"
    if amenity == "doctors" or healthcare == "doctor":
        return "doctor"
    if amenity == "clinic" or healthcare in ("clinic", "centre", "center"):
        return "clinic"
    if amenity == "dentist" or healthcare == "dentist":
        return "doctor"
    return "clinic"


async def _fetch_overpass_providers(
    lat: float,
    lng: float,
    radius_m: int,
    facility_type: str,
    specialty: str,
    city_label: str,
) -> tuple[list[dict[str, Any]], str | None]:
    cache_key = f"osm:{round(lat, 3)}:{round(lng, 3)}:{radius_m}:{facility_type}"
    now = time.time()
    if cache_key in _CACHE and now - _CACHE[cache_key][0] < _CACHE_TTL_SECONDS:
        return _CACHE[cache_key][1], None

    overpass_primary = os.getenv("OVERPASS_URL", "https://overpass-api.de/api/interpreter")
    overpass_urls = [overpass_primary]
    for mirror in ("https://overpass.kumi.systems/api/interpreter", "https://lz4.overpass-api.de/api/interpreter"):
        if mirror not in overpass_urls:
            overpass_urls.append(mirror)
    ua = os.getenv("NOMINATIM_USER_AGENT", "ChinguAI/2.1 (educational-healthcare-assistant)")

    if facility_type == "hospital" or facility_type == "emergency":
        selectors = f"""
          nwr["amenity"="hospital"](around:{radius_m},{lat},{lng});
          nwr["healthcare"="hospital"](around:{radius_m},{lat},{lng});
        """
    elif facility_type == "doctor":
        selectors = f"""
          nwr["amenity"="doctors"](around:{radius_m},{lat},{lng});
          nwr["healthcare"="doctor"](around:{radius_m},{lat},{lng});
          nwr["amenity"="dentist"](around:{radius_m},{lat},{lng});
        """
    elif facility_type == "clinic":
        selectors = f"""
          nwr["amenity"="clinic"](around:{radius_m},{lat},{lng});
          nwr["healthcare"="clinic"](around:{radius_m},{lat},{lng});
        """
    else:
        selectors = f"""
          nwr["amenity"~"hospital|clinic|doctors|dentist"](around:{radius_m},{lat},{lng});
          nwr["healthcare"~"hospital|clinic|doctor"](around:{radius_m},{lat},{lng});
        """

    ql = f"""
    [out:json][timeout:10];
    (
      {selectors}
    );
    out center 40;
    """

    data = None
    last_exc: Exception | None = None
    async with httpx.AsyncClient(timeout=12.0, headers={"User-Agent": ua}) as client:
        for url in overpass_urls:
            try:
                resp = await client.post(url, data={"data": ql})
                resp.raise_for_status()
                data = resp.json()
                break
            except Exception as exc:
                last_exc = exc
                continue

    if data is None:
        return [], f"OpenStreetMap Overpass API was temporarily unavailable ({type(last_exc).__name__ if last_exc else 'Timeout'}). Use the official search links below."

    elements = data.get("elements") or []
    providers: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name") or "").strip()
        if not name:
            continue
        norm_name = name.lower()
        if norm_name in seen_names:
            continue
        seen_names.add(norm_name)

        p_lat = el.get("lat") or (el.get("center") or {}).get("lat")
        p_lng = el.get("lon") or (el.get("center") or {}).get("lon")
        if p_lat is None or p_lng is None:
            continue

        kind = _classify_osm_facility(tags)
        is_emergency_facility = (
            tags.get("emergency", "").lower() == "yes"
            or "emergency" in norm_name
            or "trauma" in norm_name
            or (kind == "hospital" and tags.get("opening_hours") == "24/7")
        )
        if facility_type == "emergency" and not (kind == "hospital" or is_emergency_facility):
            continue

        raw_specialty = tags.get("healthcare:speciality") or tags.get("speciality") or ""
        distance_km = _haversine_km(lat, lng, float(p_lat), float(p_lng))
        phone = tags.get("phone") or tags.get("contact:phone") or tags.get("contact:mobile") or ""
        website = _safe_http_url(tags.get("website") or tags.get("contact:website") or "")
        opening_hours = tags.get("opening_hours") or ""
        address = _format_osm_address(tags)

        links = _external_links(name, specialty or raw_specialty, city_label, float(p_lat), float(p_lng))
        provider_id = f"osm-{el.get('type', 'node')}-{el.get('id')}"

        provider = {
            "id": provider_id,
            "name": name,
            "facility_type": kind,
            "specialization": raw_specialty or (specialty if kind == "doctor" else "Multi-specialty / Facility"),
            "qualifications": None,
            "clinic_or_hospital": name if kind in ("hospital", "clinic") else "",
            "address": address or "Address not listed in OpenStreetMap — open Maps for exact location.",
            "latitude": float(p_lat),
            "longitude": float(p_lng),
            "distance_km": distance_km,
            "phone": phone or None,
            "website": website or None,
            "opening_hours": opening_hours or None,
            "consultation_fee": None,
            "rating": None,
            "emergency_available": is_emergency_facility,
            "online_consultation": None,
            "home_visit_available": None,
            "booking_url": website or links["practo_search_url"],
            "booking_status": "external_redirect",
            "directions_url": links["directions_url"],
            "google_maps_search_url": links["google_maps_search_url"],
            "practo_search_url": links["practo_search_url"],
            "data_source": "OpenStreetMap (Overpass API)",
            "verification_note": "Live public map data. Call ahead or check the official website to verify fees, doctor availability, and appointments.",
        }
        providers.append(provider)
        _provider_cache_set(provider_id, provider)

    providers.sort(key=lambda item: (item["distance_km"], item["name"]))
    # Prefer emergency hospitals if filtering emergency
    if specialty:
        spec_l = specialty.lower()
        providers.sort(
            key=lambda item: (
                0 if spec_l in (item["specialization"] or "").lower() or spec_l in item["name"].lower() else 1,
                item["distance_km"],
            )
        )

    limited = providers[:30]
    _cache_set(cache_key, limited)
    return limited, None


@router.get("/doctors/nearby")
async def discover_nearby_providers(
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    location: str = Query("", max_length=160),
    specialty: str = Query("", max_length=80),
    facility_type: str = Query("all", pattern="^(all|doctor|clinic|hospital|emergency)$"),
    radius_km: float = Query(6.0, ge=1.0, le=25.0),
) -> dict[str, Any]:
    resolved_label = location.strip()
    resolved_lat, resolved_lng = lat, lng

    if (resolved_lat is None or resolved_lng is None) and resolved_label:
        geo = await _geocode_city(resolved_label)
        if geo:
            resolved_lat, resolved_lng, full_display = geo
            resolved_label = full_display.split(",")[0].strip() or resolved_label
        else:
            return {
                "status": "location_not_found",
                "message": f"Could not geocode '{resolved_label}'. Try a city/area name (e.g., Hyderabad, Bengaluru, Mumbai) or allow browser location.",
                "location": {"query": resolved_label, "lat": None, "lng": None},
                "providers": [],
                "external_search_links": _build_platform_search_links(specialty, resolved_label, None, None),
                "sources": {
                    "openstreetmap_overpass": "not_queried",
                    "google_places_configured": bool(os.getenv("GOOGLE_PLACES_API_KEY", "").strip()),
                    "practo_api": "not_publicly_available (official deep links only)",
                },
            }

    if resolved_lat is None or resolved_lng is None:
        return {
            "status": "location_required",
            "message": "Grant location permission or enter a city/area manually to discover real nearby doctors, clinics, and hospitals.",
            "location": {"query": "", "lat": None, "lng": None},
            "providers": [],
            "external_search_links": _build_platform_search_links(specialty, "India", None, None),
            "sources": {
                "openstreetmap_overpass": "ready",
                "google_places_configured": bool(os.getenv("GOOGLE_PLACES_API_KEY", "").strip()),
                "practo_api": "not_publicly_available (official deep links only)",
            },
        }

    providers, error_note = await _fetch_overpass_providers(
        lat=resolved_lat,
        lng=resolved_lng,
        radius_m=int(radius_km * 1000),
        facility_type=facility_type,
        specialty=specialty,
        city_label=resolved_label,
    )

    return {
        "status": "ok" if not error_note else "fallback_links_only",
        "message": error_note
        or (
            f"Found {len(providers)} real healthcare listings from OpenStreetMap within {radius_km:g} km."
            if providers
            else f"No matching listings were found in OpenStreetMap within {radius_km:g} km. Try widening the radius or using the official search links below."
        ),
        "location": {"query": resolved_label, "lat": resolved_lat, "lng": resolved_lng},
        "providers": providers,
        "external_search_links": _build_platform_search_links(specialty, resolved_label, resolved_lat, resolved_lng),
        "sources": {
            "openstreetmap_overpass": "live" if not error_note else "unavailable",
            "google_places_configured": bool(os.getenv("GOOGLE_PLACES_API_KEY", "").strip()),
            "practo_api": "not_publicly_available (official deep links only)",
        },
        "attribution": "Map data © OpenStreetMap contributors (ODbL). External booking links open official third-party platforms.",
    }


@router.get("/doctors/{doctor_id}")
async def get_provider_detail(doctor_id: str) -> dict[str, Any]:
    provider = _PROVIDER_CACHE.get(doctor_id)
    if not provider:
        raise HTTPException(
            status_code=404,
            detail="Provider not found in active discovery cache. Please search nearby providers again.",
        )
    return {"provider": provider}


@router.get("/doctors/{doctor_id}/availability")
async def get_provider_availability(doctor_id: str) -> dict[str, Any]:
    provider = _PROVIDER_CACHE.get(doctor_id)
    return {
        "provider_id": doctor_id,
        "live_slots_supported": False,
        "status": "external_verification_required",
        "message": (
            "Chingu.AI does not have a live hospital or Practo booking API integration. "
            "Please check real-time appointment slots directly via the provider's phone or official booking website."
        ),
        "booking_url": provider.get("booking_url") if provider else None,
        "phone": provider.get("phone") if provider else None,
    }


@router.get("/home-visits/providers")
async def discover_home_visit_services(
    location: str = Query("", max_length=160),
    service_type: str = Query("all", pattern="^(all|doctor_home_visit|home_nursing|sample_collection|online_consultation)$"),
) -> dict[str, Any]:
    city = location.strip() or "India"
    filtered = [
        item
        for item in VERIFIED_HOME_CARE_DIRECTORIES
        if service_type == "all" or service_type in item["service_types"]
    ]
    q_label = {
        "doctor_home_visit": "doctor home visit",
        "home_nursing": "home nursing service",
        "sample_collection": "home blood sample collection",
        "online_consultation": "online doctor consultation",
        "all": "doctor home visit home healthcare",
    }[service_type]

    return {
        "status": "external_directories",
        "location": city,
        "live_availability_supported": False,
        "message": (
            "No universal free live home-visit booking API exists in India. "
            "These are official external healthcare directories — confirm city/PIN code availability and fees directly on the provider's site."
        ),
        "providers": filtered,
        "search_links": [
            {
                "label": f"Search {q_label} near {city} on Google Maps",
                "url": f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote_plus(f'{q_label} near {city}')}",
            },
            {
                "label": f"Search nearby clinics & hospitals in {city}",
                "url": f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote_plus(f'hospital clinic near {city}')}",
            },
        ],
        "emergency_notice": "For chest pain, breathing trouble, stroke signs, severe bleeding, or unconsciousness, call 112 or 108 immediately — do NOT wait for a home visit.",
    }
