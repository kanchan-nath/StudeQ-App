import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import fs from "node:fs";
import path from "node:path";
import BrandLogo from "../components/BrandLogo.jsx";

describe("BrandLogo & StudeQ Brand Asset System", () => {
  it("renders full lockup with SVG mark and StudeQ wordmark", () => {
    const { container } = render(
      <MemoryRouter>
        <BrandLogo to="/dashboard" size="md" />
      </MemoryRouter>
    );

    const link = screen.getByTestId("brand-logo");
    expect(link).toHaveAttribute("href", "/dashboard");
    expect(link).toHaveTextContent("StudeQ");
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("renders compact mark-only variant with accessible aria-label", () => {
    const { container } = render(
      <MemoryRouter>
        <BrandLogo to="/dashboard" compact />
      </MemoryRouter>
    );

    const link = screen.getByTestId("brand-logo");
    expect(link).toHaveAttribute("aria-label", "StudeQ");
    expect(link).not.toHaveTextContent("StudeQ");
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("generates unique SVG gradient IDs when multiple logos render on the same page", () => {
    const { container } = render(
      <MemoryRouter>
        <BrandLogo to="/dashboard" testId="header-logo" />
        <BrandLogo to="/dashboard" size="xs" testId="footer-logo" />
      </MemoryRouter>
    );

    const gradients = Array.from(container.querySelectorAll("linearGradient")).map((el) => el.id);
    expect(gradients.length).toBe(4);
    expect(new Set(gradients).size).toBe(4);
  });

  it("supports dark theme contrast classes", () => {
    render(
      <MemoryRouter>
        <BrandLogo theme="dark" />
      </MemoryRouter>
    );

    const logo = screen.getByTestId("brand-logo");
    expect(logo.innerHTML).toContain("text-[#fbfaf6]");
    expect(logo.innerHTML).toContain("text-[#c4b5fd]");
  });

  it("ships all required favicon, PWA, and Google Search assets in client/public", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const requiredAssets = [
      "favicon.svg",
      "favicon.ico",
      "favicon-16x16.png",
      "favicon-32x32.png",
      "favicon-48x48.png",
      "favicon-96x96.png",
      "apple-touch-icon.png",
      "logo.svg",
      "studeq-wordmark-light.svg",
      "studeq-wordmark-dark.svg",
      "og-image.png",
      "icons/icon-192.png",
      "icons/icon-512.png",
    ];

    for (const relPath of requiredAssets) {
      const fullPath = path.join(publicDir, relPath);
      expect(fs.existsSync(fullPath), `Missing brand asset: ${relPath}`).toBe(true);
      expect(fs.statSync(fullPath).size, `Empty brand asset: ${relPath}`).toBeGreaterThan(0);
    }
  });
});
