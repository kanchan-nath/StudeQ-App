import React from "react";
import { Link, Outlet } from "react-router-dom";
import styles from "./AuthLayout.module.css";

const LANDING_URL = import.meta.env.VITE_LANDING_URL || "https://studeq.onrender.com";

const AuthLayout = () => {
    return (
        <div className={styles.layout}>
            <header className={styles.header}>
                <a href={LANDING_URL} className={styles.logo}>
                    Stude<span>Q</span>
                </a>
                <a href={`${LANDING_URL}/`} className={styles.backLink}>
                    ← Back to home
                </a>
            </header>

            <main className={styles.main}>
                <Outlet />
            </main>

            <footer className={styles.footer}>
                <p className={styles.footerText}>© 2026 StudeQ Inc.</p>
            </footer>
        </div>
    );
};

export default AuthLayout;