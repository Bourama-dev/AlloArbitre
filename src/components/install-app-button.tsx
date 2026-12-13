"use client";

import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "alloarbitre-install-dismissed";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Bouton « Installer AlloArbitre » : sur Android et ordinateur (Chrome, Edge),
 * ouvre la fenêtre d'installation du navigateur ; sur iPhone/iPad, où aucune
 * installation automatique n'existe, affiche les deux gestes à faire dans
 * Safari. Masqué quand l'application est déjà installée ou si l'utilisateur l'a fermé.
 */
export function InstallAppButton() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      /* stockage indisponible : on affiche quand même */
    }
    if (dismissed) return;

    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos) {
      setIos(true);
      setHidden(false);
    }
    // Le navigateur ne propose l'installation qu'à un site doté d'un service worker.
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* sans effet */
    }
  }

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") setHidden(true);
  }

  if (hidden) return null;

  return (
    <section className="card p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" className="w-10 h-10 rounded-xl shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold text-sm">Installer AlloArbitre</p>
            <p className="text-xs text-[var(--muted)]">
              Une icône sur votre écran d&apos;accueil, ouverture en plein écran comme une application.
            </p>
          </div>
        </div>
        <button type="button" onClick={dismiss} className="text-xs text-[var(--muted)] shrink-0" aria-label="Ne plus afficher">
          ✕
        </button>
      </div>

      {prompt && (
        <button type="button" onClick={install} className="btn btn-primary text-sm w-full sm:w-auto">
          Ajouter à l&apos;écran d&apos;accueil
        </button>
      )}

      {ios && !prompt && (
        <>
          <button type="button" onClick={() => setShowIosHelp((v) => !v)} className="btn btn-primary text-sm w-full sm:w-auto">
            Ajouter à l&apos;écran d&apos;accueil
          </button>
          {showIosHelp && (
            <ol className="text-sm space-y-1 list-decimal pl-5">
              <li>
                Dans <strong>Safari</strong>, appuyez sur le bouton <strong>Partager</strong>{" "}
                <span aria-hidden className="inline-block border border-[var(--border)] rounded px-1">⬆︎</span> en bas de
                l&apos;écran.
              </li>
              <li>
                Choisissez <strong>« Sur l&apos;écran d&apos;accueil »</strong>, puis <strong>Ajouter</strong>.
              </li>
              <li className="text-xs text-[var(--muted)] list-none -ml-5">
                Sur iPhone, l&apos;ajout ne peut pas se faire automatiquement : Apple impose ces deux gestes. Depuis un autre
                navigateur que Safari, ouvrez d&apos;abord le site dans Safari.
              </li>
            </ol>
          )}
        </>
      )}
    </section>
  );
}
