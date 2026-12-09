#!/usr/bin/env python3
"""
StudeQ - Blog Ingestion & Humanizer Engine (Part B)
Safely formats, humanizes, validates, and injects blog posts into landing/src/data/articles.js.
"""

import sys
import json
import re
import argparse
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
ARTICLES_PATH = REPO_ROOT / "landing" / "src" / "data" / "articles.js"


def humanize_string(text: str) -> str:
    if "—" in text:
        text = text.replace(" — ", ", ").replace("—", " - ")
    return text


def humanize_post(post: dict) -> dict:
    for key in ["title", "description", "h1", "takeaway"]:
        if isinstance(post.get(key), str):
            post[key] = humanize_string(post[key])

    for sec in post.get("sections", []):
        if isinstance(sec.get("heading"), str):
            sec["heading"] = humanize_string(sec["heading"])
        sec["paragraphs"] = [humanize_string(p) for p in sec.get("paragraphs", [])]
        if "items" in sec and isinstance(sec["items"], list):
            sec["items"] = [humanize_string(i) for i in sec["items"]]

    for faq in post.get("faqs", []):
        if isinstance(faq.get("q"), str):
            faq["q"] = humanize_string(faq["q"])
        if isinstance(faq.get("a"), str):
            faq["a"] = humanize_string(faq["a"])

    return post


def format_js_post(post: dict) -> str:
    """Formats a Python dict into a valid JS object literal for landing/src/data/articles.js."""
    slug = post["slug"]
    route = post.get("route") or f"/blog/{slug}"
    obj = {
        "slug": slug,
        "route": route,
        "kind": "blog",
        "category": post["category"],
        "readingTime": post["readingTime"],
        "publishedAt": post["publishedAt"],
        "updatedAt": post["updatedAt"],
        "author": post["author"],
        "featured": bool(post.get("featured", False)),
        "title": post["title"],
        "description": post["description"],
        "h1": post["h1"],
        "takeaway": post["takeaway"],
        "sections": post["sections"],
        "faqs": post["faqs"],
    }
    raw_json = json.dumps(obj, indent=2, ensure_ascii=False)
    indented = "\n".join(f"  {line}" for line in raw_json.splitlines())
    return f"{indented},"


def inject_into_articles(js_post: str, slug: str, dry_run: bool = False) -> bool:
    if not ARTICLES_PATH.exists():
        sys.stderr.write(f"[ERROR] Articles file not found at: {ARTICLES_PATH}\n")
        return False

    content = ARTICLES_PATH.read_text(encoding="utf-8")
    if re.search(rf'["\']?slug["\']?\s*:\s*["\']{re.escape(slug)}["\']', content):
        sys.stderr.write(f"[ERROR] Slug '{slug}' already exists in {ARTICLES_PATH}\n")
        return False

    marker = "export const ARTICLES = ["
    if marker not in content:
        sys.stderr.write(f"[ERROR] Could not find '{marker}' in {ARTICLES_PATH}\n")
        return False

    new_content = content.replace(marker, f"{marker}\n{js_post}", 1)

    if dry_run:
        print("[DRY-RUN] Validated successfully. Target insertion preview:")
        print(js_post[:600] + ("\n..." if len(js_post) > 600 else ""))
        return True

    ARTICLES_PATH.write_text(new_content, encoding="utf-8")
    print(f"[SUCCESS] Injected '{slug}' into {ARTICLES_PATH}")
    return True


def main():
    parser = argparse.ArgumentParser(description="StudeQ Blog Sync Engine")
    parser.add_argument("--file", type=str, required=True, help="Path to draft.json")
    parser.add_argument("--dry-run", action="store_true", help="Preview without modifying articles.js")
    args = parser.parse_args()

    file_path = Path(args.file)
    if not file_path.exists():
        sys.stderr.write(f"[ERROR] File not found: {file_path}\n")
        sys.exit(1)

    post = json.loads(file_path.read_text(encoding="utf-8"))
    post = humanize_post(post)
    js_post = format_js_post(post)
    ok = inject_into_articles(js_post, post["slug"], dry_run=args.dry_run)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
