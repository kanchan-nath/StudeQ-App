"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import BrandLogo from "./BrandLogo";
import { FEATURE_DROPDOWN_LINKS } from "@/data/site";
import { appHref } from "@/lib/appUrl";
import styles from "./PublicNavbar.module.css";

export default function PublicNavbar() {
  const pathname = usePathname() || "/";
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (prefix) =>
    prefix === "/" ? pathname === "/" : pathname.startsWith(prefix);

  return (
    <header className={styles.headerWrap} data-testid="public-navbar">
      <div className={styles.pill}>
        <BrandLogo size={28} />

        <nav aria-label="Main navigation">
          <ul className={styles.navList}>
            <li
              className={styles.dropdownWrap}
              onMouseEnter={() => setFeaturesOpen(true)}
              onMouseLeave={() => setFeaturesOpen(false)}
            >
              <button
                type="button"
                className={`${styles.navLink} ${
                  isActive("/features") ? styles.navLinkActive : ""
                }`}
                aria-expanded={featuresOpen}
                aria-haspopup="true"
                onClick={() => setFeaturesOpen((prev) => !prev)}
              >
                Features
                <ChevronDown size={15} aria-hidden="true" />
              </button>

              {featuresOpen && (
                <div className={styles.dropdownMenu} role="menu">
                  {FEATURE_DROPDOWN_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      className={styles.dropdownItem}
                      onClick={() => setFeaturesOpen(false)}
                    >
                      <span className={styles.dropdownLabel}>{item.label}</span>
                      <span className={styles.dropdownDesc}>{item.desc}</span>
                    </Link>
                  ))}
                </div>
              )}
            </li>

            <li>
              <Link
                href="/pricing/"
                className={`${styles.navLink} ${
                  isActive("/pricing") ? styles.navLinkActive : ""
                }`}
              >
                Pricing
              </Link>
            </li>
            <li>
              <Link
                href="/blog/"
                className={`${styles.navLink} ${
                  isActive("/blog") ? styles.navLinkActive : ""
                }`}
              >
                Blog
              </Link>
            </li>
            <li>
              <Link
                href="/about/"
                className={`${styles.navLink} ${
                  isActive("/about") ? styles.navLinkActive : ""
                }`}
              >
                About
              </Link>
            </li>
          </ul>
        </nav>

        <div className={styles.rightCluster}>
          <Link href="/login/" className={styles.loginLink}>
            Log in
          </Link>
          <Link
            href="/register/"
            className={styles.ctaPill}
            data-testid="navbar-start-free"
          >
            <span>Start Free</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>

          <button
            type="button"
            className={styles.menuBtn}
            data-testid="mobile-menu-toggle"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className={styles.mobileDrawer} data-testid="mobile-drawer">
          <div className={styles.mobileGroupTitle}>Features</div>
          <div className={styles.mobileSubGrid}>
            {FEATURE_DROPDOWN_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles.mobileSubLink}
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <Link
            href="/pricing/"
            className={styles.mobileLink}
            onClick={() => setMobileOpen(false)}
          >
            Pricing
          </Link>
          <Link
            href="/blog/"
            className={styles.mobileLink}
            onClick={() => setMobileOpen(false)}
          >
            Blog
          </Link>
          <Link
            href="/about/"
            className={styles.mobileLink}
            onClick={() => setMobileOpen(false)}
          >
            About
          </Link>
          <div className={styles.mobileActions}>
            <Link
              href="/login/"
              className="btn-secondary"
              style={{ flex: 1 }}
              onClick={() => setMobileOpen(false)}
            >
              Log in
            </Link>
            <Link
              href="/register/"
              className="btn-primary"
              style={{ flex: 1 }}
              onClick={() => setMobileOpen(false)}
            >
              Start Free
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
