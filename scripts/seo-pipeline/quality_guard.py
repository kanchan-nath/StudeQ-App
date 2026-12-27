#!/usr/bin/env python3
"""
StudeQ - Automated Quality Assurance, Humanizer & CTR Scoring Engine (v2)
Enforces:
- Zero AI slop words, zero em-dashes/en-dashes, zero invisible watermarks
- Natural human sentence-length burstiness (rhythm variance)
- US-CTR title/meta length & keyword relevance
- Help-first anti-spam ratio (limits promotional brand mentions)
- Verified internal StudeQ links & high-DA academic citations
- Composite Human & SEO Score (0-100, minimum 85 to pass)
"""

import sys
import json
import re
import math
import argparse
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


def collect_prose_only(post: dict) -> str:
    parts = [post.get("takeaway", "")]
    for sec in post.get("sections", []):
        parts.extend(sec.get("paragraphs", []))
    return " ".join(parts)


def compute_sentence_std_dev(text: str) -> float:
    clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    sentences = [s.strip() for s in re.split(r"[.!?]+", clean) if len(s.strip().split()) >= 3]
    if len(sentences) < 5:
        return 0.0
    lengths = [len(s.split()) for s in sentences]
    mean = sum(lengths) / len(lengths)
    variance = sum((x - mean) ** 2 for x in lengths) / len(lengths)
    return round(math.sqrt(variance), 2)


def audit_post(post: dict) -> tuple[list[str], dict]:
    rules = load_rules()
    seo = rules["seo_requirements"]
    violations = []
    score_breakdown = {
        "cleanliness": 25,
        "burstiness": 20,
        "ctr_onpage": 20,
        "help_first": 20,
        "authority": 15,
    }

    required = [
        "slug", "title", "description", "h1", "takeaway", "category",
        "readingTime", "publishedAt", "updatedAt", "author", "sections", "faqs",
    ]
    for field in required:
        if not post.get(field):
            violations.append(f"Missing required field: '{field}'")

    full_text = collect_article_text(post)
    word_count = len(full_text.split())
    min_words = seo["min_word_count"]
    if word_count < min_words:
        violations.append(f"Article too short ({word_count} words). Minimum {min_words} words required.")
        score_breakdown["help_first"] = max(0, score_breakdown["help_first"] - 10)

    sections = post.get("sections", [])
    if len(sections) < seo["min_sections"]:
        violations.append(f"Need at least {seo['min_sections']} sections, found {len(sections)}.")
    for idx, sec in enumerate(sections, start=1):
        if not isinstance(sec.get("id"), str) or not sec.get("id").strip():
            violations.append(f"Section {idx} is missing required 'id' field for Table of Contents anchor links.")
        if "bullets" in sec:
            violations.append(f"Section {idx} uses invalid key 'bullets' instead of 'items' (ArticleTemplate renders sec.items).")

    faqs = post.get("faqs", [])
    if len(faqs) < seo["min_faqs"]:
        violations.append(f"Need at least {seo['min_faqs']} FAQs, found {len(faqs)}.")
    for idx, faq in enumerate(faqs, start=1):
        if "question" in faq or "answer" in faq:
            violations.append(f"FAQ {idx} uses invalid keys 'question'/'answer' instead of 'q'/'a' (FaqAccordion renders item.q and item.a).")
        if not isinstance(faq.get("q"), str) or not faq.get("q").strip():
            violations.append(f"FAQ {idx} is missing non-empty 'q' field.")
        if not isinstance(faq.get("a"), str) or not faq.get("a").strip():
            violations.append(f"FAQ {idx} is missing non-empty 'a' field.")

    # Title & description length checks (US SERP CTR)
    title = post.get("title", "")
    desc = post.get("description", "")
    if len(title) > seo.get("max_title_chars", 60):
        violations.append(f"SEO title too long ({len(title)} chars, max {seo['max_title_chars']}).")
        score_breakdown["ctr_onpage"] -= 8
    elif len(title) < seo.get("min_title_chars", 28):
        score_breakdown["ctr_onpage"] -= 4

    if not (seo.get("min_description_chars", 135) <= len(desc) <= seo.get("max_description_chars", 160)):
        violations.append(
            f"Meta description length ({len(desc)} chars) outside {seo['min_description_chars']}-{seo['max_description_chars']}."
        )
        score_breakdown["ctr_onpage"] -= 8

    # Banned AI words
    slop_hits = []
    for word in rules.get("banned_ai_words", []):
        if re.search(rf"\b{re.escape(word)}\b", full_text, re.IGNORECASE):
            slop_hits.append(word)
            violations.append(f"Contains banned AI slop phrase: '{word}'.")
    if slop_hits:
        score_breakdown["cleanliness"] = max(0, score_breakdown["cleanliness"] - 8 * len(slop_hits))

    # Prohibited characters (em-dash, en-dash, zero-width)
    for ch in rules.get("prohibited_characters", []):
        if ch in full_text:
            violations.append(f"Contains prohibited character {repr(ch)} (em/en-dash or invisible watermark).")
            score_breakdown["cleanliness"] = max(0, score_breakdown["cleanliness"] - 10)

    # Prohibited patterns
    for pat in rules.get("prohibited_patterns", []):
        if pat in full_text:
            violations.append(f"Contains prohibited pattern: '{pat}'.")
            score_breakdown["cleanliness"] = max(0, score_breakdown["cleanliness"] - 10)

    # Sentence burstiness / human rhythm check
    prose = collect_prose_only(post)
    std_dev = compute_sentence_std_dev(prose)
    min_std = seo.get("min_sentence_std_dev", 4.0)
    if std_dev < min_std:
        violations.append(
            f"Robotic sentence rhythm detected (sentence length std_dev={std_dev}, min={min_std}). Mix short punchy sentences with detailed ones."
        )
        score_breakdown["burstiness"] = 8
    elif std_dev < min_std + 1.5:
        score_breakdown["burstiness"] = 16

    # Help-first anti-spam check (brand mention ratio)
    brand_mentions = len(re.findall(r"\bstudeq\b", full_text, re.IGNORECASE))
    brand_ratio = brand_mentions / max(word_count, 1)
    max_ratio = seo.get("max_brand_mention_ratio", 0.015)
    if brand_ratio > max_ratio:
        violations.append(
            f"Too promotional for help-first pillar ({brand_mentions} mentions of StudeQ, ratio={brand_ratio:.3f} > {max_ratio})."
        )
        score_breakdown["help_first"] = max(0, score_breakdown["help_first"] - 10)

    # Markdown links audit
    links = re.findall(r"\[([^\]]+)\]\(([^)]+)\)", full_text)
    internal_paths = seo["allowed_internal_paths"]
    high_da_domains = seo["high_da_domains"]

    found_internal = [url for _, url in links if any(url.startswith(p) for p in internal_paths)]
    if len(found_internal) < seo["min_internal_links"]:
        violations.append(
            f"Insufficient internal links ({len(found_internal)}/{seo['min_internal_links']}). "
            f"Include at least {seo.get('min_blog_internal_links', 2)} contextual /blog/<slug>/ links plus StudeQ feature links."
        )
        score_breakdown["authority"] = max(0, score_breakdown["authority"] - 6)

    # Blog-to-blog contextual internal link verification (against real published slugs in articles.js)
    articles_file = REPO_ROOT / "landing" / "src" / "data" / "articles.js"
    existing_blog_slugs = set()
    if articles_file.exists():
        existing_blog_slugs = set(re.findall(r'["\']?slug["\']?\s*:\s*["\']([^"\']+)["\']', articles_file.read_text(encoding="utf-8")))
    current_slug = post.get("slug", "")
    blog_links = [url for _, url in links if url.startswith("/blog/") and url.rstrip("/") != "/blog"]
    valid_blog_links = []
    for url in blog_links:
        target_slug = url.rstrip("/").split("/blog/")[-1]
        if target_slug == current_slug:
            violations.append(f"Self-referencing blog link '{url}' is not allowed.")
        elif existing_blog_slugs and target_slug not in existing_blog_slugs:
            violations.append(f"Broken or hallucinated blog link '{url}' (slug '{target_slug}' not found in articles.js).")
        else:
            valid_blog_links.append(url)

    min_blog_links = seo.get("min_blog_internal_links", 2)
    if len(valid_blog_links) < min_blog_links:
        violations.append(
            f"Insufficient contextual blog-to-blog links ({len(valid_blog_links)}/{min_blog_links}). "
            f"Weave at least {min_blog_links} links to related published StudeQ posts from current_topic.json -> related_blog_posts."
        )
        score_breakdown["authority"] = max(0, score_breakdown["authority"] - 6)

    found_external = [url for _, url in links if any(dom in url for dom in high_da_domains)]
    if len(found_external) < seo["min_external_citations"]:
        violations.append(
            f"Insufficient verified academic/high-DA citations ({len(found_external)}/{seo['min_external_citations']})."
        )
        score_breakdown["authority"] = max(0, score_breakdown["authority"] - 6)

    for _, url in links:
        if re.match(r"^/(register|login|signup|dashboard)(/|$)", url):
            violations.append(f"Broken relative app link '{url}'. Use https://app-studeq.onrender.com{url} or /features/.")

    total_score = sum(score_breakdown.values())
    min_score = seo.get("min_human_score", 85)
    if total_score < min_score:
        violations.append(f"Human & SEO composite score too low ({total_score}/100, minimum {min_score}).")

    metrics = {
        "word_count": word_count,
        "sections": len(sections),
        "faqs": len(faqs),
        "title_chars": len(title),
        "description_chars": len(desc),
        "sentence_std_dev": std_dev,
        "brand_mentions": brand_mentions,
        "internal_links": len(found_internal),
        "external_citations": len(found_external),
        "score_breakdown": score_breakdown,
        "total_score": total_score,
        "min_score": min_score,
    }
    return violations, metrics


def main():
    parser = argparse.ArgumentParser(description="StudeQ Humanizer & SEO Quality Gate v2")
    parser.add_argument("draft_path", type=str, help="Path to draft.json")
    parser.add_argument("--json", action="store_true", help="Output JSON report")
    args = parser.parse_args()

    file_path = Path(args.draft_path)
    if not file_path.exists():
        sys.stderr.write(f"[ERROR] File not found: {file_path}\n")
        sys.exit(1)

    post = json.loads(file_path.read_text(encoding="utf-8"))
    violations, metrics = audit_post(post)

    if args.json:
        print(json.dumps({"passed": len(violations) == 0, "metrics": metrics, "violations": violations}, indent=2))
        sys.exit(0 if not violations else 1)

    if violations:
        print("\n" + "=" * 60)
        print(f"QUALITY GATE FAILED: AUDIT REJECTED (Score: {metrics['total_score']}/100)")
        print("=" * 60)
        for v in violations:
            print(f"  - {v}")
        sys.exit(1)

    print("\n" + "=" * 60)
    print(f"QUALITY GATE PASSED: AUDIT APPROVED (Human & SEO Score: {metrics['total_score']}/100)")
    print("=" * 60)
    print(f"  - Words: {metrics['word_count']} | Sections: {metrics['sections']} | FAQs: {metrics['faqs']}")
    print(f"  - Title: {metrics['title_chars']} chars | Meta: {metrics['description_chars']} chars")
    print(f"  - Human Rhythm (Sentence StdDev): {metrics['sentence_std_dev']} | Brand mentions: {metrics['brand_mentions']}")
    print(f"  - Internal Links: {metrics['internal_links']} | Academic Citations: {metrics['external_citations']}")


if __name__ == "__main__":
    main()
