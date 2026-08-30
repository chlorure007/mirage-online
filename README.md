# Mirage 0.1.2a — Zero Cost Alpha Hotfix

Hotfix du déploiement Render : l’interface PWA est maintenant servie depuis `public/` avec une copie de secours à la racine. Cela évite l’erreur `ENOENT ... public/index.html` observée lors du premier déploiement.

## Mise à jour depuis 0.1.2
Remplacez le contenu du dépôt GitHub par le contenu de cette archive puis validez un nouveau commit. Ne recréez ni le Blueprint Render, ni PostgreSQL, ni la clé Gemini. Render doit redéployer automatiquement le commit.

# MIRAGE 0.1.2 — Zero Cost Alpha

PWA multisupport (iPhone/iPad, Android, Windows, macOS) avec 8 crushs, conversations persistantes, mémoire et relation séparées par personnage.

## Ce qui change en 0.1.2

- Suppression complète de la dépendance OpenAI API.
- Génération via Gemini Developer API avec `gemini-2.5-flash-lite` par défaut.
- Configuration Render demandant `GEMINI_API_KEY` au lieu de `OPENAI_API_KEY`.
- Aucun fournisseur payant de secours : si le quota gratuit est atteint, Mirage affiche une erreur et n'effectue aucune bascule payante automatique.
- `/api/health` expose le provider, le modèle et `paidFallback:false`.

## Important sur « Zero Cost »

Le code est configuré pour utiliser le niveau sans frais de Gemini. Google impose des limites de quota au niveau gratuit et ses conditions peuvent évoluer. Une clé Gemini est tout de même nécessaire. Ne liez pas volontairement le projet à une facturation payante si votre objectif est de rester à 0 €.

Sur le niveau sans frais Gemini, Google indique que les contenus peuvent être utilisés pour améliorer ses produits. N'envoyez donc pas de données sensibles dans cette Alpha.

L'hébergement Render gratuit a lui aussi ses propres limites. Vérifiez les conditions Render au moment du déploiement.

## Déploiement Render

1. Remplacez le contenu de votre dépôt `mirage-online` par cette version (ou poussez ces fichiers sur `main`).
2. Dans Render, synchronisez/redéployez le Blueprint.
3. Lorsque Render demande `GEMINI_API_KEY`, créez une clé dans Google AI Studio et collez-la dans Render. Ne la mettez jamais dans GitHub.
4. `GEMINI_MODEL` est déjà défini à `gemini-2.5-flash-lite`.
5. Déployez le Blueprint.

Le Blueprint crée :
- `mirage-zero-cost-alpha` : Web Service Node/PWA ;
- `mirage-online-db` : PostgreSQL.

## Test de santé

Ouvrez `/api/health`. Une installation correcte renvoie notamment :

```json
{
  "ok": true,
  "version": "0.1.2",
  "provider": "gemini-free-tier",
  "model": "gemini-2.5-flash-lite",
  "paidFallback": false
}
```

## Test mémoire

À Khar : `Mon chat s'appelle Pixel.`

À Soren : `Comment s'appelle mon chat ?`

Soren ne doit pas savoir. Khar doit pouvoir retrouver Pixel.

## Local

```bash
npm install
cp .env.example .env
npm start
```

Il faut une base PostgreSQL et une clé Gemini dans `.env`.
