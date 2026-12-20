#!/usr/bin/env python3
"""
StudeQ - US-Targeted Low-KD Keyword & Research Discovery Engine (v2.1)
100% Free - Zero Paid API Dependencies

Features:
1. US-locked Google Autocomplete (gl=us&hl=en) Alphabet Soup harvester.
2. 6 rotating US student topic clusters (prevents same-day cluster overlap across twice-daily runs).
3. Search Intent classifier (Informational help-first vs. Commercial solution-first).
4. High-KD head-term blocker + Anti-Cannibalization check (exact + token overlap vs. articles.js).
5. Topical Related-Post Matcher: surfaces top 5 technically related published StudeQ blog posts
   for seamless in-flow blog-to-blog internal linking.
6. Academic Evidence Retrieval (Live PubMed E-Utilities + OpenAlex free APIs).
7. Optional GSC US CSV analyzer (--mode gsc-refresh) for striking-distance CTR opportunities.
"""

import sys
import json
import re
import csv
import time
import random
import argparse
from pathlib import Path

try:
    import requests
except ImportError:
    requests = None

try:
    import certifi
    import ssl
    SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())
except Exception:
    import ssl
    SSL_CONTEXT = ssl._create_unverified_context()

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
PIPELINE_DIR = REPO_ROOT / "scripts" / "seo-pipeline"
ARTICLES_PATH = REPO_ROOT / "landing" / "src" / "data" / "articles.js"
STATE_PATH = PIPELINE_DIR / "last_run_state.json"
GSC_DIR = PIPELINE_DIR / "gsc_data"

US_TOPIC_CLUSTERS = {
    "memory_science": {
        "category": "Memory Science",
        "seeds": [
            "how to remember what you read for college exams",
            "why do i forget everything I study before a test",
            "desirable difficulties in learning examples",
            "how to study without rereading notes",
            "chunking technique for memorizing biology",
            "working memory overload when studying",
        ],
    },
    "us_exams": {
        "category": "Study Techniques",
        "seeds": [
            "how to study for mcat without burning out",
            "how to cram for college finals effectively",
            "ap biology active recall study tips",
            "how to study for anatomy and physiology lab",
            "best way to study for cumulative final exams",
            "how to memorize organic chemistry reactions fast",
        ],
    },
    "note_workflows": {
        "category": "AI Study Workflows",
        "seeds": [
            "how to study from powerpoint lecture slides",
            "how to take notes on dense textbook chapters",
            "turn lecture pdf into study guide free",
            "how to study canvas lecture slides fast",
            "outline method vs cornell notes college",
            "how to condense 100 pages of notes before exam",
        ],
    },
    "flashcard_systems": {
        "category": "AI Study Workflows",
        "seeds": [
            "how to stop getting overwhelmed by anki reviews",
            "cloze deletion flashcards examples for students",
            "quizlet alternative free spaced repetition",
            "how many flashcards should i study a day",
            "how to make flashcards from pdf automatically",
            "spaced repetition schedule for 2 weeks before exam",
        ],
    },
    "focus_habits": {
        "category": "Study Techniques",
        "seeds": [
            "how to study when you have zero motivation college",
            "how to stop procrastinating on exam prep",
            "how to beat illusion of competence studying",
            "how to study for 3 hours without phone distractions",
            "pretesting effect before reading a chapter",
            "self explanation study method examples",
        ],
    },
    "ai_comparisons": {
        "category": "AI Study Workflows",
        "seeds": [
            "free ai quiz generator from lecture slides",
            "best free ai flashcard maker from pdf",
            "ai study tool that cites your pdf pages",
            "notebooklm vs flashcard apps for exams",
            "how to use ai to quiz yourself without cheating",
            "free quizlet alternative with spaced repetition",
        ],
    },
}

JUNK_PATTERNS = [
    r"meaning in [a-z]+",
    r"\bin hindi\b",
    r"\bin tamil\b",
    r"\bin telugu\b",
    r"\bin urdu\b",
    r"\bupsc\b",
    r"\bneet\b",
    r"\bjee\b",
    r"\bcbse\b",
    r"wallpaper",
    r"\bjob\b",
    r"\bsalary\b",
    r"definition dictionary",
    r"\bcrack\b",
    r"mod apk",
    r"pirated",
    r"reddit login",
    r"youtube mp3",
]

HIGH_KD_HEAD_TERMS = [
    "best ai tools for teachers",
    "quiz generator for teachers",
    "ai tools for teachers",
    "test generator for teachers",
    "study tips",
    "how to study",
    "flashcards",
    "ai study tool",
]

COMMERCIAL_MARKERS = [
    "best ", "alternative", "alternatives", "free ", "app", "apps",
    "tool", "tools", "generator", "maker", " vs ", "website", "software", "platform",
]

INFORMATIONAL_MARKERS = [
    "how to", "why ", "what is", "when to", "guide", "method",
    "technique", "examples", "schedule", "tips", "routine", "without",
]

STOPWORDS = {
    "how", "to", "the", "a", "an", "for", "of", "in", "on", "with",
    "and", "or", "is", "are", "do", "does", "you", "your", "my", "i",
    "best", "way", "what", "why", "from", "pdf", "free",
}


def http_get_json(url: str, params: dict | None = None, timeout: int = 6) -> dict | list | None:
    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
    }
    try:
        if requests:
            r = requests.get(url, params=params, headers=headers, timeout=timeout)
            if r.status_code == 200:
                return r.json()
        else:
            import urllib.request
            import urllib.parse
            full_url = f"{url}?{urllib.parse.urlencode(params)}" if params else url
            req = urllib.request.Request(full_url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout, context=SSL_CONTEXT) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        sys.stderr.write(f"[WARN] HTTP GET error for '{url}': {e}\n")
    return None


def get_existing_posts_metadata() -> list[dict]:
    """Extracts slug, route, title, and category for all published blog posts in articles.js."""
    if not ARTICLES_PATH.exists():
        return []
    content = ARTICLES_PATH.read_text(encoding="utf-8")
    posts = []
    slug_matches = list(re.finditer(r'["\']?slug["\']?\s*:\s*["\']([^"\']+)["\']', content))
    for idx, m in enumerate(slug_matches):
        start = m.start()
        end = slug_matches[idx + 1].start() if idx + 1 < len(slug_matches) else len(content)
        block = content[start:end]
        slug = m.group(1)
        route_m = re.search(r'["\']?route["\']?\s*:\s*["\']([^"\']+)["\']', block)
        title_m = re.search(r'["\']?title["\']?\s*:\s*["\']([^"\']+)["\']', block)
        cat_m = re.search(r'["\']?category["\']?\s*:\s*["\']([^"\']+)["\']', block)
        route = route_m.group(1) if route_m else f"/blog/{slug}"
        if not route.startswith("/blog/"):
            continue
        posts.append({
            "slug": slug,
            "route": route.rstrip("/") + "/",
            "title": title_m.group(1) if title_m else slug.replace("-", " ").title(),
            "category": cat_m.group(1) if cat_m else "Study Techniques",
        })
    return posts


def get_existing_slugs() -> set[str]:
    if not ARTICLES_PATH.exists():
        return set()
    content = ARTICLES_PATH.read_text(encoding="utf-8")
    return set(re.findall(r'["\']?slug["\']?\s*:\s*["\']([^"\']+)["\']', content))


def find_related_existing_posts(keyword: str, category: str, limit: int = 5) -> list[dict]:
    """Finds the most technically/topically related existing StudeQ blog posts for in-flow internal linking."""
    posts = get_existing_posts_metadata()
    kw_tokens = set(re.sub(r"[^a-z0-9]+", " ", keyword.lower()).split()) - STOPWORDS
    scored = []
    for item in posts:
        p_tokens = set(re.sub(r"[^a-z0-9]+", " ", f"{item['slug']} {item['title']}".lower()).split()) - STOPWORDS
        overlap = len(kw_tokens & p_tokens)
        cat_bonus = 2 if item["category"].lower() == category.lower() else 0
        scored.append((overlap * 3 + cat_bonus, item))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [entry[1] for entry in scored[:limit]]


def load_last_state() -> dict:
    if STATE_PATH.exists():
        try:
            return json.loads(STATE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_last_state(cluster: str, slug: str, intent: str) -> None:
    state = load_last_state()
    history = state.get("recent_clusters", [])
    history.append(cluster)
    state["last_cluster"] = cluster
    state["last_slug"] = slug
    state["last_intent"] = intent
    state["recent_clusters"] = history[-6:]
    STATE_PATH.write_text(json.dumps(state, indent=2), encoding="utf-8")


def query_google_autocomplete_us(query: str) -> list[str]:
    """Queries Google Autocomplete locked strictly to United States English."""
    url = "https://suggestqueries.google.com/complete/search"
    raw = http_get_json(
        url,
        params={"client": "chrome", "gl": "us", "hl": "en", "q": query},
        timeout=5,
    )
    if isinstance(raw, list) and len(raw) > 1 and isinstance(raw[1], list):
        return [str(item).lower().strip() for item in raw[1]]
    return []


def harvest_us_longtails(seed: str, sample_limit: int = 6) -> list[str]:
    suggestions = set(query_google_autocomplete_us(seed))
    us_modifiers = [
        f"{seed} college",
        f"{seed} reddit",
        f"{seed} without",
        f"{seed} free",
        f"{seed} fast",
    ]
    for mod in us_modifiers:
        suggestions.update(query_google_autocomplete_us(mod))
        time.sleep(0.10)

    letters = ["a", "b", "c", "f", "h", "m", "p", "q", "s", "w"]
    for letter in letters[:sample_limit]:
        suggestions.update(query_google_autocomplete_us(f"{seed} {letter}"))
        time.sleep(0.08)

    return sorted(suggestions)


def classify_intent(keyword: str) -> str:
    kw = f" {keyword.lower()} "
    comm_hits = sum(1 for m in COMMERCIAL_MARKERS if m in kw)
    info_hits = sum(1 for m in INFORMATIONAL_MARKERS if m in kw)
    if comm_hits > info_hits:
        return "Commercial"
    return "Informational"


def token_overlap_too_high(kw_slug: str, existing_slugs: set[str]) -> bool:
    kw_tokens = set(kw_slug.split("-")) - STOPWORDS
    if not kw_tokens:
        return True
    for es in existing_slugs:
        if kw_slug == es or kw_slug in es or es in kw_slug:
            return True
        es_tokens = set(es.split("-")) - STOPWORDS
        if not es_tokens:
            continue
        overlap = len(kw_tokens & es_tokens) / max(len(kw_tokens | es_tokens), 1)
        if overlap >= 0.55:
            return True
    return False


def is_valid_us_low_kd_keyword(keyword: str, existing_slugs: set[str]) -> bool:
    kw = keyword.lower().strip()
    words = kw.split()
    if len(words) < 4 or len(kw) > 85:
        return False
    if kw in HIGH_KD_HEAD_TERMS:
        return False
    for pattern in JUNK_PATTERNS:
        if re.search(pattern, kw):
            return False
    if kw.endswith(" reddit"):
        return False
    kw_slug = re.sub(r"[^a-z0-9]+", "-", kw).strip("-")
    if token_overlap_too_high(kw_slug, existing_slugs):
        return False
    return True


def score_us_low_kd_opportunity(keyword: str, target_intent: str = "auto") -> dict:
    words = keyword.split()
    intent = classify_intent(keyword)
    score = 45

    if 5 <= len(words) <= 8:
        score += 24
    elif len(words) == 4:
        score += 14
    elif len(words) > 8:
        score += 16

    help_signals = [
        "how to", "without", "college", "exam", "finals", "mcat", "ap ",
        "anatomy", "chemistry", "biology", "lecture", "slides", "pdf",
        "flashcards", "spaced repetition", "active recall", "anki", "quizlet",
        "procrastinating", "overwhelmed", "forget", "retain", "memorize",
    ]
    hits = sum(1 for s in help_signals if s in keyword)
    score += min(hits * 6, 24)

    if target_intent != "auto" and intent.lower() == target_intent.lower():
        score += 10
    elif target_intent == "auto" and intent == "Informational":
        score += 5

    if len(words) >= 6:
        kd_proxy = "Low (<30% est.)"
    elif len(words) == 5:
        kd_proxy = "Low-Medium (25-40% est.)"
    else:
        kd_proxy = "Medium (35-50% est.)"

    return {
        "keyword": keyword,
        "intent": intent,
        "kd_proxy": kd_proxy,
        "opportunity_score": min(score, 100),
    }


def fetch_pubmed_evidence(query: str, max_studies: int = 3) -> list[dict]:
    studies = []
    search_data = http_get_json(
        "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi",
        params={
            "db": "pubmed",
            "term": f"({query}) AND (\"retrieval practice\" OR \"spaced repetition\" OR \"academic performance\" OR \"cognitive psychology\" OR \"study skills\" OR \"memory\")",
            "retmode": "json",
            "retmax": max_studies,
            "sort": "relevance",
        },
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
        source_obj = (work.get("primary_location") or {}).get("source")
        journal = source_obj.get("display_name", "Academic Journal") if isinstance(source_obj, dict) else "Academic Journal"
        studies.append({
            "source": "OpenAlex",
            "id": work.get("id", ""),
            "title": title,
            "journal": journal,
            "pubdate": str(work.get("publication_year", "")),
            "first_author": first_author,
            "url": doi,
        })
    return studies


def pick_cluster(requested_cluster: str = "", exclude_cluster: str = "") -> str:
    if requested_cluster and requested_cluster in US_TOPIC_CLUSTERS:
        return requested_cluster
    state = load_last_state()
    last_cluster = exclude_cluster or state.get("last_cluster", "")
    candidates = [c for c in US_TOPIC_CLUSTERS.keys() if c != last_cluster]
    return random.choice(candidates)


def discover_gsc_striking_distance(limit: int = 5) -> list[dict]:
    pages_csv = GSC_DIR / "Pages.csv"
    if not pages_csv.exists():
        return []
    targets = []
    with pages_csv.open("r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            url = (row.get("Top pages") or "").strip()
            if "/blog/" not in url:
                continue
            try:
                impr = int(row.get("Impressions", "0"))
                clicks = int(row.get("Clicks", "0"))
                pos = float(row.get("Position", "100"))
            except ValueError:
                continue
            if impr >= 5 and 3.0 <= pos <= 25.0 and clicks <= 1:
                slug = url.rstrip("/").split("/blog/")[-1]
                targets.append({
                    "mode": "gsc-refresh",
                    "slug": slug,
                    "url": url,
                    "impressions": impr,
                    "clicks": clicks,
                    "position": pos,
                })
    targets.sort(key=lambda x: (x["position"], -x["impressions"]))
    return targets[:limit]


def discover_topics(
    seed: str = "",
    cluster: str = "",
    exclude_cluster: str = "",
    intent: str = "auto",
    limit: int = 1,
) -> list[dict]:
    existing_slugs = get_existing_slugs()
    chosen_cluster = pick_cluster(cluster, exclude_cluster)
    cluster_cfg = US_TOPIC_CLUSTERS[chosen_cluster]

    chosen_seed = seed.strip() if seed.strip() else random.choice(cluster_cfg["seeds"])
    raw_suggestions = harvest_us_longtails(chosen_seed)
    valid = [kw for kw in raw_suggestions if is_valid_us_low_kd_keyword(kw, existing_slugs)]

    if not valid:
        for alt_seed in cluster_cfg["seeds"]:
            if alt_seed == chosen_seed:
                continue
            raw_suggestions = harvest_us_longtails(alt_seed, sample_limit=4)
            valid = [kw for kw in raw_suggestions if is_valid_us_low_kd_keyword(kw, existing_slugs)]
            if valid:
                chosen_seed = alt_seed
                break

    if not valid and is_valid_us_low_kd_keyword(chosen_seed, existing_slugs):
        valid = [chosen_seed]

    scored = sorted(
        [score_us_low_kd_opportunity(kw, target_intent=intent) for kw in valid],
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
        related_posts = find_related_existing_posts(kw, cluster_cfg["category"], limit=5)
        results.append({
            "target_market": "United States (en-US)",
            "cluster": chosen_cluster,
            "seed": chosen_seed,
            "keyword": kw,
            "slug": slug,
            "route": f"/blog/{slug}",
            "category": cluster_cfg["category"],
            "intent": item["intent"],
            "kd_proxy": item["kd_proxy"],
            "opportunity_score": item["opportunity_score"],
            "related_blog_posts": related_posts,
            "evidence": evidence,
        })
        save_last_state(chosen_cluster, slug, item["intent"])
    return results


def main():
    parser = argparse.ArgumentParser(description="StudeQ US Low-KD SEO Keyword & Research Engine (v2.1)")
    parser.add_argument("--seed", type=str, default="", help="Optional seed keyword")
    parser.add_argument("--cluster", type=str, default="", help="Optional topic cluster")
    parser.add_argument("--exclude-cluster", type=str, default="", help="Cluster to avoid (e.g. morning run's cluster)")
    parser.add_argument("--intent", choices=["auto", "informational", "commercial"], default="auto")
    parser.add_argument("--mode", choices=["discover", "gsc-refresh"], default="discover")
    parser.add_argument("--limit", type=int, default=1, help="Number of topics to return")
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    if args.mode == "gsc-refresh":
        targets = discover_gsc_striking_distance(limit=args.limit)
        print(json.dumps(targets, indent=2))
        return

    topics = discover_topics(
        seed=args.seed,
        cluster=args.cluster,
        exclude_cluster=args.exclude_cluster,
        intent=args.intent,
        limit=args.limit,
    )
    if args.json:
        print(json.dumps(topics, indent=2))
    else:
        for t in topics:
            print(f"[{t['cluster']} | {t['intent']} | {t['kd_proxy']}] {t['keyword']} (score={t['opportunity_score']}, slug={t['slug']})")


if __name__ == "__main__":
    main()
