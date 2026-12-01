"use client";

import Link from "next/link";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

interface SmoothNavLinkProps {
  href: string;
  targetId: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export default function SmoothNavLink({
  href,
  targetId,
  className,
  style,
  children,
}: SmoothNavLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (typeof window === "undefined") return;
    if (window.location.pathname !== "/") return;

    const target = document.getElementById(targetId);
    if (!target) return;

    event.preventDefault();
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
    window.history.replaceState(null, "", `#${targetId}`);
  }

  return (
    <Link href={href} onClick={handleClick} className={className} style={style}>
      {children}
    </Link>
  );
}
