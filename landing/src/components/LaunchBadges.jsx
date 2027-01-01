import { LAUNCH_BADGES } from "@/data/site";
import styles from "./LaunchBadges.module.css";

export default function LaunchBadges() {
  if (!LAUNCH_BADGES.length) return null;

  return (
    <div
      className={styles.wrapper}
      data-testid="launch-badges"
      aria-label="Featured and launched on"
    >
      <span className={styles.label}>Featured on</span>
      <div className={styles.list}>
        {LAUNCH_BADGES.map((badge) => (
          <a
            key={badge.id}
            href={badge.href}
            target="_blank"
            rel="noopener"
            className={styles.badgeLink}
          >
            <img
              src={badge.imgSrc}
              width={badge.width}
              alt={badge.alt}
              className={styles.badgeImg}
            />
          </a>
        ))}
      </div>
    </div>
  );
}
