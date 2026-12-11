"use client";

import { useState } from "react";

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Barre de recherche qui masque les lignes <tr data-search="…"> du conteneur
 * `targetId` ne contenant pas le texte saisi (sans accents ni casse).
 */
export function TableSearch({ targetId, placeholder = "Rechercher un arbitre…" }: { targetId: string; placeholder?: string }) {
  const [empty, setEmpty] = useState(false);

  function filter(value: string) {
    const term = normalize(value.trim());
    const rows = document.querySelectorAll<HTMLElement>(`#${targetId} tr[data-search]`);
    let visible = 0;
    rows.forEach((row) => {
      const match = !term || (row.dataset.search ?? "").includes(term);
      row.hidden = !match;
      if (match) visible += 1;
    });
    setEmpty(!!term && visible === 0);
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="search"
        onChange={(e) => filter(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="input w-full sm:w-64 text-sm"
      />
      {empty && <span className="text-xs text-[var(--muted)]">Aucun résultat</span>}
    </div>
  );
}
