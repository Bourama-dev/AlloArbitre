/**
 * Messages de communication auprès des arbitres (lancement d'AlloArbitre,
 * relances). Textes avec marqueurs {{LIEN}}, {{PRENOM}}, {{LICENCE}} remplacés
 * au moment de l'affichage. Fichier sans dépendance serveur : importé par la
 * page et par le composant client.
 */
export type MessageTemplate = {
  id: string;
  title: string;
  /** Quand l'envoyer. */
  when: string;
  text: string;
};

export const MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: "annonce",
    title: "Annonce",
    when: "Avant la mise en ligne, avec le tableau des licences en pièce jointe.",
    text: `🏀 AlloArbitre arrive bientôt !

Bonjour à tous,

Je suis heureux de vous annoncer l'arrivée prochaine d'AlloArbitre, l'application de gestion des désignations arbitrales du CD45.

🎯 Ce que l'application vous apporte :
• consulter vos prochaines désignations, avec l'adresse des gymnases,
• indiquer vos disponibilités directement en ligne,
• retrouver votre suivi de saison (matchs arbitrés, dossier).

📋 Comment créer votre compte ?
Vous trouverez ci-joint le tableau des numéros de licence FFBB. Pour activer votre compte, il vous faudra votre numéro de licence et votre date de naissance. Vous choisirez ensuite votre mot de passe. L'opération ne se fait qu'une seule fois.

Je vous enverrai très bientôt le lien de l'application. En cas de difficulté, contactez-moi directement.

Merci à tous pour votre implication dans l'arbitrage !

AlloArbitre : une nouvelle étape pour faciliter notre organisation. 🏀`,
  },
  {
    id: "lancement",
    title: "Lancement",
    when: "Le jour de la mise en ligne.",
    text: `🏀 AlloArbitre est en ligne !

Bonjour à tous,

L'application est disponible : 👉 {{LIEN}}

Pour activer votre compte, en 3 étapes :
1️⃣ Ouvrez le lien, puis appuyez sur « Activer mon compte ».
2️⃣ Saisissez votre numéro de licence (voir le tableau envoyé) et votre date de naissance.
3️⃣ Choisissez un mot de passe (8 caractères minimum). C'est tout !

Ensuite, connectez-vous avec votre adresse e-mail (ou votre numéro de licence) et votre mot de passe.

🔑 Mot de passe oublié ? Sur la page de connexion, appuyez sur « Mot de passe oublié ? », saisissez votre numéro de licence et votre date de naissance, puis choisissez-en un nouveau.

📱 Astuce : sur téléphone, ajoutez le site à votre écran d'accueil pour l'ouvrir comme une application.

Vous y retrouverez vos prochaines désignations, vos disponibilités à saisir (pensez à répondre avant la date limite) et votre suivi de saison.

❗ Un souci à l'activation ? Vérifiez votre numéro de licence et votre date de naissance. Après 5 essais incorrects, l'activation est bloquée une heure : contactez-moi alors pour recevoir un lien personnel.`,
  },
  {
    id: "relance",
    title: "Relance générale",
    when: "Environ une semaine après le lancement, au groupe.",
    text: `🏀 AlloArbitre : pensez à activer votre compte !

Bonjour à tous,

Merci à celles et ceux qui ont déjà activé leur compte AlloArbitre ! 🙌

Pour les autres, c'est rapide (2 minutes) : 👉 {{LIEN}}

1️⃣ Appuyez sur « Activer mon compte »
2️⃣ Saisissez votre n° de licence (tableau envoyé précédemment) et votre date de naissance
3️⃣ Choisissez un mot de passe (8 caractères minimum)

🔑 Déjà activé mais mot de passe oublié ? Sur la page de connexion, « Mot de passe oublié ? » avec votre n° de licence et votre date de naissance.

✅ Pourquoi c'est important :
• vous voyez vos désignations et l'adresse des gymnases sur votre téléphone,
• vous indiquez vos disponibilités sans passer par moi : sans réponse avant la date limite, vous risquez de ne pas être désigné,
• vous suivez votre saison (matchs arbitrés, dossier).

❗ Un souci ? Après 5 essais incorrects, l'activation est bloquée une heure. Écrivez-moi et je vous envoie un lien personnel.

Merci à tous ! 🏀`,
  },
  {
    id: "installation",
    title: "Ajout à l'écran d'accueil",
    when: "À envoyer avant le message sur les notifications (indispensable sur iPhone).",
    text: `📲 AlloArbitre sur votre écran d'accueil !

Bonjour à tous,

Vous pouvez maintenant installer AlloArbitre comme une application, avec son icône sur votre téléphone :

👉 Ouvrez {{LIEN}} et appuyez sur « Ajouter à l'écran d'accueil ».

• Android : confirmez « Installer », c'est tout.
• iPhone : dans Safari, appuyez sur le bouton Partager ⬆️ puis « Sur l'écran d'accueil » → Ajouter.

Ensuite, ouvrez AlloArbitre directement depuis l'icône : plein écran, plus rapide, et indispensable sur iPhone pour recevoir les notifications.

Merci ! 🏀`,
  },
  {
    id: "notifications",
    title: "Notifications de désignation",
    when: "Après le message sur l'ajout à l'écran d'accueil.",
    text: `🔔 Recevez vos désignations en notification !

Bonjour à tous,

AlloArbitre peut maintenant vous prévenir directement sur votre téléphone quand vous êtes désigné sur un match.

Pour l'activer :
1️⃣ Ouvrez AlloArbitre (sur iPhone : depuis l'icône ajoutée à l'écran d'accueil, c'est obligatoire).
2️⃣ Dans votre espace, appuyez sur « Activer les notifications ».
3️⃣ Acceptez quand votre téléphone vous le demande.

C'est à faire une fois par appareil. Vous recevrez ensuite le jour, l'heure, la division, les équipes et le gymnase de chaque nouvelle désignation.

Un souci ? Écrivez-moi. 🏀`,
  },
];

/** Relance individuelle (message privé), générée pour chaque arbitre sans compte. */
export const INDIVIDUAL_REMINDER = `Bonjour {{PRENOM}}, je vois que tu n'as pas encore activé ton compte AlloArbitre. Il te faut ton n° de licence {{LICENCE}} et ta date de naissance, ici : {{LIEN}} → « Activer mon compte ». Si tu as déjà activé ton compte mais oublié ton mot de passe : « Mot de passe oublié ? » sur la page de connexion. Si ça bloque, dis-moi et je t'envoie un lien personnel. Merci ! 🏀`;

export function fillTemplate(text: string, vars: { LIEN?: string; PRENOM?: string; LICENCE?: string }): string {
  return text
    .replaceAll("{{LIEN}}", vars.LIEN?.trim() || "[LIEN]")
    .replaceAll("{{PRENOM}}", vars.PRENOM ?? "")
    .replaceAll("{{LICENCE}}", vars.LICENCE ?? "[N° de licence]");
}

/** Match à pourvoir, tel qu'affiché dans le message « Matchs à couvrir ». */
export type OpenMatch = {
  /** Date et heure du gymnase, stockées en UTC (voir availability.slotOfMatch). */
  date: Date;
  division: string;
  homeTeam: string;
  awayTeam: string;
  venue: string | null;
  missing: number;
};

const TEAM_NUMBER = /\s*\(\d+\)\s*$/;

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s(-])([a-zà-ÿ])/g, (_m, sep: string, c: string) => sep + c.toUpperCase())
    .replace(/\s(Des|De|Du|La|Le|Les|Et|Au|Aux)(?=\s)/g, (m) => m.toLowerCase());
}

/**
 * Message au groupe listant les matchs qui n'ont pas encore tous leurs
 * arbitres, regroupés par jour. Texte prêt à copier (WhatsApp).
 */
export function buildOpenMatchesMessage(matches: OpenMatch[]): string {
  if (matches.length === 0) return "";
  const byDay = new Map<string, OpenMatch[]>();
  for (const m of [...matches].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    const day = m.date.toISOString().slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), m]);
  }
  const blocks = [...byDay.entries()].map(([day, list]) => {
    const label = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
      new Date(`${day}T00:00:00Z`)
    );
    const lines = list.map((m) => {
      const hour = m.date.toISOString().slice(11, 16).replace(":", "h");
      const teams = `${m.homeTeam.replace(TEAM_NUMBER, "")} – ${m.awayTeam.replace(TEAM_NUMBER, "")}`;
      const venue = m.venue ? ` · ${titleCase(m.venue)}` : "";
      return `• ${hour} · ${m.division} · ${teams}${venue} → ${m.missing} arbitre${m.missing > 1 ? "s" : ""} recherché${m.missing > 1 ? "s" : ""}`;
    });
    return `📅 ${label.charAt(0).toUpperCase()}${label.slice(1)}\n${lines.join("\n")}`;
  });

  return `🏀 Matchs à couvrir

Bonjour à tous,

Il nous manque encore plusieurs arbitres sur ces matchs :

${blocks.join("\n\n")}

Vous êtes disponible, même sur un seul de ces matchs ? Répondez-moi en privé svp

Merci d'avance pour votre aide ! 🏀`;
}
