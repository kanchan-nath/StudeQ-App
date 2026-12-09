#!/usr/bin/env python3
"""
StudeQ - SEO Keyword & Research Discovery Engine (Part A)
100% Free - Zero Paid API Dependencies

Features:
1. Google Autocomplete Alphabet Soup harvester for study / edtech / cognitive science queries.
2. Academic Evidence Retrieval (Live PubMed E-Utilities + OpenAlex free APIs).
3. Anti-Cannibalization Checker (cross-references landing/src/data/articles.js).
4. Opportunity Scoring Algorithm tailored for Study Science, Active Recall & AI Study Tools.
"""

import sys
import json
import re
import time
import random
import argparse
from pathlib import Path

try:
    import requests
except ImportError:
    import urllib.request
    import urllib.parse
    requests = None

try:
    import certifi
    import ssl
    SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())
except Exception:
    import ssl
    SSL_CONTEXT = ssl._create_unverified_context()

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
ARTICLES_PATH = REPO_ROOT / "landing" / "src" / "data" / "articles.js"

DEFAULT_SEEDS = [
    "active recall study method",
    "spaced repetition schedule",
    "ai quiz generator from pdf",
    "how to turn lecture notes into flashcards",
    "sm2 algorithm spaced repetition",
    "ai study tools for college students",
    "how to study for exams faster",
    "pdf to flashcards ai",
    "feynman technique studying",
    "how to memorize formulas faster",
    "cornell notes vs active recall",
    "best way to retain textbook chapters",
]

JUNK_PATTERNS = [
    r"meaning in [a-z]+",
    r"wallpaper",
    r"job",
    r"salary",
    r"definition dictionary",
    r"crack",
    r"mod apk",
    r"pirated",
]


def http_get_json(url: str, params: dict | None = None, timeout: int = 6) -> dict | list | None:
    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    try:
        if requests:
            r = requests.get(url, params=params, headers=headers, timeout=timeout)
            if r.status_code == 200:
                return r.json()
        else:
            import urllib.request
            import urllib.parse
            full_url = url
            if params:
                full_url = f"{url}?{urllib.parse.urlencode(params)}"
            req = urllib.request.Request(full_url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout, context=SSL_CONTEXT) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        sys.stderr.write(f"[WARN] HTTP GET error for '{url}': {e}\n")
    return None


def get_existing_slugs() -> set[str]:
    """Reads landing/src/data/articles.js and extracts existing slugs."""
    if not ARTICLES_PATH.exists():
        return set()
    content = ARTICLES_PATH.read_text(encoding="utf-8")
    return set(re.findall(r'slug:\s*["\']([^"\']+)["\']', content))


def query_google_autocomplete(query: str) -> list[str]:
    url = "https://suggestqueries.google.com/complete/search"
    raw = http_get_json(url, params={"client": "chrome", "q": query}, timeout=4)
    if isinstance(raw, list) and len(raw) > 1 and isinstance(raw[1], list):
        return [str(item).lower().strip() for item in raw[1]]
    return []


def harvest_alphabet_soup(seed: str, sample_limit: int = 8) -> list[str]:
    suggestions = set(query_google_autocomplete(seed))
    high_intent_prefixes = [
        f"{seed} how",
        f"{seed} why",
        f"{seed} vs",
        f"{seed} free",
        f"{seed} for students",
    ]
    for prefix in high_intent_prefixes:
        suggestions.update(query_google_autocomplete(prefix))
        time.sleep(0.12)

    letters = [chr(i) for i in range(ord("a"), ord("z") + 1)]
    for letter in letters[:sample_limit]:
        suggestions.update(query_google_autocomplete(f"{seed} {letter}"))
        time.sleep(0.08)

    return sorted(suggestions)


def is_valid_keyword(keyword: str, existing_slugs: set[str]) -> bool:
    kw = keyword.lower().strip()
    if len(kw.split()) < 3 or len(kw) > 80:
        return False
    for pattern in JUNK_PATTERNS:
        if re.search(pattern, kw):
            return False
    kw_slug = re.sub(r"[^a-z0-9]+", "-", kw).strip("-")
    for es in existing_slugs:
        if kw_slug == es or kw_slug in es or es in kw_slug:
            return False
    return True


def fetch_pubmed_evidence(query: str, max_studies: int = 3) -> list[dict]:
    """Queries PubMed E-Utilities API for peer-reviewed cognitive & learning studies."""
    studies = []
    search_data = http_get_json(
        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi",
        params={"db": "pubmed", "term": f"({query}) AND (\"retrieval practice\" OR \"spaced repetition\" OR \"academic performance\" OR \"cognitive psychology\" OR \"study skills\")", "retmode": "json", "retmax": max_studies, "sort": "relevance"},
        timeout=6,
    )
    pmids = (search_data or {}).get("esearchresult", {}).get("idlist", [])
    if not pmids:
        return studies

    sum_data = http_get_json(
        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi",
        params={"db": "pubmed", "id": ",".join(pmids), "retmode": "json"},
        timeout=6,
    )
    result_map = (sum_data or {}).get("result", {})
    for pmid in pmids:
        item = result_map.get(pmid)
        if not isinstance(item, dict):
            continue
        authors = item.get("authors") or []
        first_author = authors[0].get("name", "Academic Researcher") if authors else "Academic Researcher"
        studies.append({
            "source": "PubMed",
            "id": pmid,
            "title": item.get("title", "").rstrip("."),
            "journal": item.get("fulljournalname", item.get("source", "Peer-Reviewed Journal")),
            "pubdate": item.get("pubdate", ""),
            "first_author": first_author,
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
        })
    return studies


def fetch_openalex_evidence(query: str, max_studies: int = 3) -> list[dict]:
    """Fallback/complement using free OpenAlex API for education & AI learning research."""
    studies = []
    data = http_get_json(
        "https://api.openalex.org/works",
        params={"search": query, "per-page": max_studies, "sort": "cited_by_count:desc"},
        timeout=6,
    )
    for work in (data or {}).get("results", []):
        title = work.get("title")
        doi = work.get("doi") or work.get("id")
        if not title or not doi:
            continue
        authorships = work.get("authorships") or []
        first_author = (
            authorships[0].get("author", {}).get("display_name", "Academic Researcher")
            if authorships
            else "Academic Researcher"
        )
        studies.append({
            "source": "OpenAlex",
            "id": work.get("id", ""),
            "title": title,
            "journal": (work.get("primary_location") or {}).get("source", {}).get("display_name", "Academic Journal") if isinstance((work.get("primary_location") or {}).get("source"), dict) else "Academic Journal",
            "pubdate": str(work.get("publication_year", "")),
            "first_author": first_author,
            "url": doi,
        })
    return studies


def score_opportunity(keyword: str) -> int:
    score = 50
    words = keyword.split()
    if len(words) >= 5:
        score += 20
    elif len(words) == 4:
        score += 12

    intent_terms = ["how", "why", "vs", "best", "schedule", "active recall", "spaced repetition", "flashcards", "quiz", "pdf", "notes", "sm2", "faster"]
    for term in intent_terms:
        if term in keyword:
            score += 7
    return min(score, 100)


def infer_category(keyword: str) -> str:
    kw = keyword.lower()
    if any(t in kw for t in ["spaced repetition", "sm2", "memorize", "memory", "retention", "forgetting"]):
        return "Memory Science"
    if any(t in kw for t in ["quiz", "flashcard", "pdf", "rag", "ai"]):
        return "AI Study Workflows"
    if any(t in kw for t in ["framework", "10/20/70", "system"]):
        return "AI Frameworks"
    return "Study Techniques"


def discover_topics(seed: str = "", limit: int = 1) -> list[dict]:
    existing_slugs = get_existing_slugs()
    chosen_seed = seed.strip() if seed.strip() else random.choice(DEFAULT_SEEDS)
    raw_suggestions = harvest_alphabet_soup(chosen_seed)
    valid = [kw for kw in raw_suggestions if is_valid_keyword(kw, existing_slugs)]

    if not valid:
        # Fallback to another default seed if chosen seed was exhausted
        for alt_seed in DEFAULT_SEEDS:
            if alt_seed == chosen_seed:
                continue
            raw_suggestions = harvest_alphabet_soup(alt_seed, sample_limit=4)
            valid = [kw for kw in raw_suggestions if is_valid_keyword(kw, existing_slugs)]
            if valid:
                chosen_seed = alt_seed
                break

    scored = sorted(
        [{"keyword": kw, "opportunity_score": score_opportunity(kw)} for kw in valid],
        key=lambda x: x["opportunity_score"],
        reverse=True,
    )

    results = []
    for item in scored[:limit]:
        kw = item["keyword"]
        slug = re.sub(r"[^a-z0-9]+", "-", kw).strip("-")
        evidence = fetch_pubmed_evidence(kw, max_studies=2)
        if len(evidence) < 2:
            evidence.extend(fetch_openalex_evidence(f"{chosen_seed} learning retention", max_studies=3 - len(evidence)))
        results.append({
            "seed": chosen_seed,
            "keyword": kw,
            "slug": slug,
            "route": f"/blog/{slug}",
            "category": infer_category(kw),
            "opportunity_score": item["opportunity_score"],
            "evidence": evidence,
        })
    return results


def main():
    parser = argparse.ArgumentParser(description="StudeQ SEO Keyword & Research Discovery Engine")
    parser.add_argument("--seed", type=str, default="", help="Optional seed keyword")
    parser.add_argument("--limit", type=int, default=1, help="Number of topics to return")
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    topics = discover_topics(seed=args.seed, limit=args.limit)
    if args.json:
        print(json.dumps(topics, indent=2))
    else:
        for t in topics:
            print(f"{t['keyword']} (score={t['opportunity_score']}, slug={t['slug']})")


if __name__ == "__main__":
    main()
