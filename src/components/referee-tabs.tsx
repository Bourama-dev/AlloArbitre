"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NavIcon, type NavIconName } from "@/components/nav-icons";

type Tab = { id: string; label: string; icon: NavIconName; href?: string };

/**
 * Barre du bas de l'espace arbitre : sections de la page (disponibilités,
 * désignations, suivi, compte) avec défilement doux et onglet actif suivi au
 * scroll. Les arbitres n'ont pas la navigation du staff. Sur ordinateur, où la
 * barre du bas est masquée, les mêmes entrées s'affichent en menu collé en haut.
 */
export function RefereeTabs({ tabs }: { tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    const els = tabs.filter((t) => !t.href).map((t) => document.getElementById(t.id)).filter((e): e is HTMLElement => !!e);
    if (els.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -60% 0px" }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [tabs]);

  function go(t: Tab) {
    setActive(t.id);
    try {
      navigator.vibrate?.(6);
    } catch {
      /* sans effet */
    }
    document.getElementById(t.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
    <nav
      className="hidden lg:flex fixed top-0 inset-x-0 z-40 justify-center gap-1 px-4 py-2 bg-[var(--surface)]/95 backdrop-blur border-b border-[var(--border)]"
      aria-label="Sections"
    >
      {tabs.map((t) => {
        const content = (
          <>
            <NavIcon name={t.icon} className="w-4 h-4" />
            {t.label}
          </>
        );
        const cls = "chip-btn inline-flex items-center gap-1.5";
        return t.href ? (
          <Link key={t.id} href={t.href} className={cls}>
            {content}
          </Link>
        ) : (
          <button key={t.id} type="button" className={cls} data-on={active === t.id} onClick={() => go(t)}>
            {content}
          </button>
        );
      })}
    </nav>
    <nav className="bottom-nav" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }} aria-label="Sections">
      {tabs.map((t) =>
        t.href ? (
          <Link key={t.id} href={t.href} className="tab" data-active={false}>
            <span className="tab-icon">
              <NavIcon name={t.icon} className="w-6 h-6" />
            </span>
            <span className="tab-label">{t.label}</span>
          </Link>
        ) : (
        <button
          key={t.id}
          type="button"
          className="tab"
          data-active={active === t.id}
          onClick={() => go(t)}
        >
          <span className="tab-icon">
            <NavIcon name={t.icon} className="w-6 h-6" />
          </span>
          <span className="tab-label">{t.label}</span>
        </button>
        )
      )}
    </nav>
    </>
  );
}
