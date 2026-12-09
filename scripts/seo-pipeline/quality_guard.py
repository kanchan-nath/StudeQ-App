#!/usr/bin/env python3
"""
StudeQ - Automated Quality Assurance & Humanizer Gate
Enforces zero AI slop, zero em-dashes, proper internal/external links, and StudeQ static-export schema safety.
"""

import sys
import json
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
RULES_PATH = REPO_ROOT / "scripts" / "seo-pipeline" / "quality_rules.json"


def load_rules() -> dict:
    if not RULES_PATH.exists():
        sys.stderr.write(f"[ERROR] Quality rules file not found: {RULES_PATH}\n")
        sys.exit(1)
    return json.loads(RULES_PATH.read_text(encoding="utf-8"))


def collect_article_text(post: dict) -> str:
    parts = [
        post.get("title", ""),
        post.get("description", ""),
        post.get("h1", ""),
        post.get("takeaway", ""),
    ]
    for sec in post.get("sections", []):
        parts.append(sec.get("heading", ""))
        parts.extend(sec.get("paragraphs", []))
        parts.extend(sec.get("items", []))
    for faq in post.get("faqs", []):
        parts.append(faq.get("q", ""))
        parts.append(faq.get("a", ""))
    return "\n".join(parts)


def audit_post(post: dict) -> list[str]:
    rules = load_rules()
    violations = []

    required = ["slug", "title", "description", "h1", "takeaway", "category", "readingTime", "publishedAt", "updatedAt", "author", "sections", "faqs"]
    for field in required:
        if not post.get(field):
            violations.append(f"Missing required field: '{field}'")

    full_text = collect_article_text(post)
    word_count = len(full_text.split())
    min_words = rules["seo_requirements"]["min_word_count"]
    if word_count < min_words:
        violations.append(f"Article too short ({word_count} words). Minimum {min_words} words required.")

    sections = post.get("sections", [])
    min_sec = rules["seo_requirements"]["min_sections"]
    if len(sections) < min_sec:
        violations.append(f"Need at least {min_sec} sections, found {len(sections)}.")

    faqs = post.get("faqs", [])
    min_faqs = rules["seo_requirements"]["min_faqs"]
    if len(faqs) < min_faqs:
        violations.append(f"Need at least {min_faqs} FAQs, found {len(faqs)}.")

    # Banned AI words
    for word in rules.get("banned_ai_words", []):
        if re.search(rf"\b{re.escape(word)}\b", full_text, re.IGNORECASE):
            violations.append(f"Contains banned AI slop phrase: '{word}'.")

    # Prohibited characters (em-dash)
    for ch in rules.get("prohibited_characters", []):
        if ch in full_text:
            violations.append(f"Contains prohibited character '{ch}' (em-dash). Use commas, hyphens, or parentheses.")

    # Prohibited patterns
    for pat in rules.get("prohibited_patterns", []):
        if pat in full_text:
            violations.append(f"Contains prohibited pattern: '{pat}'.")

    # Markdown links audit
    links = re.findall(r"\[([^\]]+)\]\(([^)]+)\)", full_text)
    internal_paths = rules["seo_requirements"]["allowed_internal_paths"]
    high_da_domains = rules["seo_requirements"]["high_da_domains"]

    found_internal = [url for _, url in links if any(url.startswith(p) for p in internal_paths)]
    min_internal = rules["seo_requirements"]["min_internal_links"]
    if len(found_internal) < min_internal:
        violations.append(
            f"Insufficient internal links ({len(found_internal)}/{min_internal}). "
            f"Use markdown links to StudeQ pages like [Smart Quiz Maker](/features/quiz/) or [SM-2 Flashcards](/features/flashcard/)."
        )

    found_external = [url for _, url in links if any(dom in url for dom in high_da_domains)]
    min_external = rules["seo_requirements"]["min_external_citations"]
    if len(found_external) < min_external:
        violations.append(
            f"Insufficient academic/high-DA citations ({len(found_external)}/{min_external}). "
            f"Cite real PubMed/OpenAlex/APA/ERIC studies using markdown links."
        )

    # Disallow broken relative auth links in markdown
    for _, url in links:
        if re.match(r"^/(register|login|signup|dashboard)(/|$)", url):
            violations.append(f"Broken relative app link '{url}'. Use full app URL https://app-studeq.onrender.com{url} or link to /features/.")

    return violations


def main():
    if len(sys.argv) < 2:
        print("Usage: quality_guard.py <draft.json>")
        sys.exit(1)

    file_path = Path(sys.argv[1])
    if not file_path.exists():
        sys.stderr.write(f"[ERROR] File not found: {file_path}\n")
        sys.exit(1)

    post = json.loads(file_path.read_text(encoding="utf-8"))
    violations = audit_post(post)

    if violations:
        print("\n" + "=" * 60)
        print("QUALITY GATE FAILED: AUDIT REJECTED")
        print("=" * 60)
        for v in violations:
            print(f"  - {v}")
        sys.exit(1)

    print("\n" + "=" * 60)
    print("QUALITY GATE PASSED: AUDIT APPROVED")
    print("=" * 60)
    print("  - Zero em-dashes and zero AI slop words.")
    print("  - Word count, sections, and FAQs meet StudeQ SEO bar.")
    print("  - Verified internal StudeQ links and academic citations.")


if __name__ == "__main__":
    main()
