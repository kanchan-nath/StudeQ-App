#!/usr/bin/env python3
"""
StudeQ - Master US Organic SEO Pipeline Orchestrator (v2)
Zero Git Operations (handled by separate workflow).

Coordinates:
- Stage 1 (discover): US-locked low-KD keyword discovery + PubMed/OpenAlex evidence.
- Stage 2 (publish): Humanizer & CTR Quality Gate v2 + injection into landing/src/data/articles.js.
- Stage 3 (verify): Next.js webpack static export (`npx next build --webpack`), `npm test`,
                    and explicit verification that the new canonical URL is present in `landing/out/sitemap.xml`.
"""

import sys
import json
import subprocess
import argparse
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
PIPELINE_DIR = REPO_ROOT / "scripts" / "seo-pipeline"
KEYWORD_ENGINE = PIPELINE_DIR / "keyword_engine.py"
QUALITY_GUARD = PIPELINE_DIR / "quality_guard.py"
BLOG_SYNC = PIPELINE_DIR / "blog_sync.py"
LANDING_DIR = REPO_ROOT / "landing"
SITEMAP_PATH = LANDING_DIR / "out" / "sitemap.xml"
SITE_DOMAIN = "https://studeq.onrender.com"


def run_part_a(seed: str = "", cluster: str = "", exclude_cluster: str = "", intent: str = "auto") -> dict:
    cmd = [sys.executable, str(KEYWORD_ENGINE), "--limit", "1", "--intent", intent, "--json"]
    if seed:
        cmd.extend(["--seed", seed])
    if cluster:
        cmd.extend(["--cluster", cluster])
    if exclude_cluster:
        cmd.extend(["--exclude-cluster", exclude_cluster])
    result = subprocess.run(cmd, capture_output=True, text=True, check=True)
    items = json.loads(result.stdout)
    if not items:
        raise RuntimeError("No US low-KD keywords discovered by keyword_engine.py")
    return items[0]


def run_verification(slug: str) -> bool:
    print("\n[VERIFY] Running Next.js webpack static build & test suite in landing/...")
    build_res = subprocess.run(
        ["npx", "next", "build", "--webpack"],
        cwd=LANDING_DIR,
        capture_output=True,
        text=True,
        timeout=240,
    )
    if build_res.returncode != 0:
        print("[ERROR] `npx next build --webpack` failed:")
        print(build_res.stdout[-1200:])
        print(build_res.stderr[-1200:])
        return False
    print("[VERIFY] `npx next build --webpack` passed!")

    test_res = subprocess.run(["npm", "test"], cwd=LANDING_DIR, capture_output=True, text=True, timeout=120)
    if test_res.returncode != 0:
        print("[ERROR] `npm test` failed:")
        print(test_res.stdout[-1200:])
        print(test_res.stderr[-1200:])
        return False
    print("[VERIFY] `npm test` passed!")

    expected_url = f"{SITE_DOMAIN}/blog/{slug}/"
    if not SITEMAP_PATH.exists():
        print(f"[ERROR] Expected sitemap.xml not found at {SITEMAP_PATH}")
        return False
    sitemap_xml = SITEMAP_PATH.read_text(encoding="utf-8")
    if expected_url not in sitemap_xml:
        print(f"[ERROR] New URL '{expected_url}' missing from {SITEMAP_PATH}!")
        return False
    print(f"[VERIFY] Confirmed in sitemap.xml: {expected_url}")
    return True


def main():
    parser = argparse.ArgumentParser(description="StudeQ Master US Organic SEO Pipeline (v2)")
    parser.add_argument("--step", choices=["discover", "publish", "full"], default="discover")
    parser.add_argument("--seed", type=str, default="", help="Optional seed keyword")
    parser.add_argument("--cluster", type=str, default="", help="Optional US topic cluster")
    parser.add_argument("--exclude-cluster", type=str, default="", help="Cluster to skip")
    parser.add_argument("--intent", choices=["auto", "informational", "commercial"], default="auto")
    parser.add_argument("--post-json", type=str, default="", help="Path to draft.json")
    parser.add_argument("--dry-run", action="store_true", help="Dry run mode")
    args = parser.parse_args()

    if args.step in ["discover", "full"]:
        print("=" * 60)
        print("STAGE 1: US LOW-KD KEYWORD DISCOVERY & ACADEMIC EVIDENCE")
        print("=" * 60)
        topic = run_part_a(
            seed=args.seed,
            cluster=args.cluster,
            exclude_cluster=args.exclude_cluster,
            intent=args.intent,
        )
        print(f"[TARGET MARKET]   : {topic['target_market']}")
        print(f"[CLUSTER]         : {topic['cluster']} ({topic['category']})")
        print(f"[WINNING KEYWORD] : {topic['keyword']}")
        print(f"[INTENT / KD]     : {topic['intent']} | {topic['kd_proxy']}")
        print(f"[TARGET SLUG]     : {topic['slug']}")
        print(f"[OPPORTUNITY]     : {topic['opportunity_score']}/100")
        print(f"[EVIDENCE]        : {len(topic.get('evidence', []))} studies found")
        for idx, study in enumerate(topic.get("evidence", []), 1):
            print(f"  {idx}. [{study['source']}] {study['title']} ({study['url']})")

        discovery_file = PIPELINE_DIR / "current_topic.json"
        discovery_file.write_text(json.dumps(topic, indent=2), encoding="utf-8")
        print(f"\n[SAVED] Topic payload written to: {discovery_file}")

    if args.step == "publish" or (args.step == "full" and args.post_json):
        if not args.post_json:
            print("[ERROR] Provide --post-json <path> to publish.")
            sys.exit(1)

        print("\n" + "=" * 60)
        print("STAGE 2: HUMANIZER & SEO QUALITY GATE + BLOG SYNC")
        print("=" * 60)

        subprocess.run([sys.executable, str(QUALITY_GUARD), args.post_json], check=True)

        sync_cmd = [sys.executable, str(BLOG_SYNC), "--file", args.post_json]
        if args.dry_run:
            sync_cmd.append("--dry-run")
        subprocess.run(sync_cmd, check=True)

        if not args.dry_run:
            post_data = json.loads(Path(args.post_json).read_text(encoding="utf-8"))
            slug = post_data.get("slug", "")
            if not run_verification(slug):
                sys.exit(1)
            live_url = f"{SITE_DOMAIN}/blog/{slug}/"
            print("\n" + "=" * 60)
            print("STAGE 3: PUBLISHED & SITEMAP.XML VERIFIED (ZERO GIT COMMITS)")
            print("=" * 60)
            print(f"Static Route  : landing/out/blog/{slug}/index.html")
            print(f"GSC Inspect   : {live_url}")
            print(f"Sitemap.xml   : {SITE_DOMAIN}/sitemap.xml (Updated & Verified)")


if __name__ == "__main__":
    main()
