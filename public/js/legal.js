import { mount, esc } from './ui.js';
import { api } from './api.js';

const PAGES = {
  mentions: (l) => {
    const value = (v, fallback) => (v ? esc(v) : `<span class="text-body-secondary">${fallback}</span>`);
    const missing = 'non renseigné';
    return `
    <h1 class="h3">Mentions légales</h1>
    <h2 class="h5">Éditeur</h2>
    <p>${value(l.publisher, 'Projet étudiant réalisé dans le cadre du BUT Informatique (Programmation Avancée, groupe G1)')}</p>
    <p><strong>Responsable de la publication :</strong> ${value(l.director, "l'équipe projet")}</p>
    <p><strong>Contact :</strong> ${value(l.contact, missing)}</p>
    <h2 class="h5">Hébergement</h2>
    <p><strong>Hébergeur :</strong> ${value(l.hostName, missing)}<br>
    <strong>Adresse :</strong> ${value(l.hostAddress, missing)}<br>
    <strong>Téléphone :</strong> ${value(l.hostPhone, missing)}</p>
    <h2 class="h5">Propriété intellectuelle</h2>
    <p>Les contenus pédagogiques et le code de la plateforme sont publiés sous licence MIT, sauf mention contraire.</p>`;
  },
  cgu: `
    <h1 class="h3">Conditions générales d'utilisation</h1>
    <h2 class="h5">1. Objet</h2><p>La plateforme permet d'apprendre des notions d'informatique en relevant des défis, QCM et boss.</p>
    <h2 class="h5">2. Compte</h2><p>L'inscription est gratuite. L'utilisateur garde ses identifiants confidentiels et reste responsable de l'usage de son compte.</p>
    <h2 class="h5">3. Bon usage</h2><p>Il est interdit de soumettre du code visant à nuire à la plateforme (attaque, contournement des limites, saturation), de tricher au classement ou de publier un contenu illicite. Tout manquement peut entraîner la suppression du compte.</p>
    <h2 class="h5">4. Points et certificats</h2><p>Les points, badges et certificats ont une valeur pédagogique et ne constituent pas un diplôme.</p>
    <h2 class="h5">5. Disponibilité</h2><p>La plateforme peut être verrouillée temporairement pour maintenance.</p>
    <h2 class="h5">6. Résiliation</h2><p>L'utilisateur peut supprimer son compte à tout moment depuis son profil.</p>`,
  privacy: `
    <h1 class="h3">Politique de confidentialité</h1>
    <h2 class="h5">Données collectées</h2><p>Adresse e-mail, pseudo, mot de passe (stocké uniquement sous forme hachée avec bcrypt), langue, tentatives, points, badges, certificats, signalements, et adresse IP dans le journal des actions de sécurité.</p>
    <h2 class="h5">Finalités et base légale</h2><p>Fournir le service (exécution du contrat), sécuriser la plateforme (intérêt légitime). Aucune publicité, aucune revente.</p>
    <h2 class="h5">Cookies</h2><p>Un seul cookie strictement nécessaire (session d'authentification). Aucun cookie de mesure d'audience ni de traceur tiers : aucun consentement n'est donc requis.</p>
    <h2 class="h5">Durée de conservation</h2><p>Les données sont conservées tant que le compte existe. Les sauvegardes sont conservées 7 jours.</p>
    <h2 class="h5">Vos droits</h2><p>Depuis votre profil, vous pouvez télécharger vos données (portabilité) et supprimer votre compte (effacement). Pour toute autre demande (rectification, opposition), contactez l'équipe projet. Vous pouvez aussi saisir la CNIL.</p>
    <h2 class="h5">Sécurité</h2><p>Communications chiffrées en HTTPS en production, mots de passe hachés, accès par rôle, limitation du nombre de requêtes et code exécuté dans un environnement isolé.</p>`,
};

export async function legal(ctx, params, page) {
  const content = PAGES[page] || PAGES.mentions;
  mount(typeof content === 'function' ? content(await api('/legal').catch(() => ({}))) : content);
}
