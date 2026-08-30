# MIRAGE 0.1.1 — Online Alpha

Première version de Mirage pensée pour être déployée sur une URL HTTPS et utilisée depuis iPhone/iPad, macOS, Windows et Android.

## Inclus

- PWA Eight Hearts : Soren, Khar, Ronan, Maeve, Noah, Mara, Elias et Cassian.
- Conversations persistantes dans PostgreSQL.
- Mémoire et relation séparées par personnage.
- Synchronisation multi-appareil avec identifiant + code privé.
- Mode laboratoire.
- API OpenAI appelée exclusivement côté serveur.
- `render.yaml` pour créer le Web Service et PostgreSQL sur Render.
- `/api/health` pour vérifier serveur + base.

## Déploiement Render

1. Décompresse ce dossier et place-le dans un dépôt GitHub/GitLab/Bitbucket.
2. Dans Render : **New → Blueprint** et connecte le dépôt.
3. Render lit `render.yaml` et prépare le Web Service + PostgreSQL.
4. Quand Render le demande, renseigne `OPENAI_API_KEY` comme secret. Ne la mets jamais dans Git.
5. Lance le Blueprint. Quand le service est déployé, ouvre son URL `https://...onrender.com`.
6. Clique **Créer ma partie**. Mirage affiche un identifiant et un code de synchronisation : conserve-les dans un gestionnaire de mots de passe.
7. Sur un autre appareil, ouvre la même URL et utilise **Me reconnecter** avec ces deux valeurs.

## Test local avec PostgreSQL

Crée une base PostgreSQL locale, puis :

```bash
cp .env.example .env
npm install
npm start
```

Ouvre `http://localhost:8787`.

## Sécurité Alpha

Le code de synchronisation est stocké sous forme de hash SHA-256 côté base. Le navigateur conserve néanmoins l'identifiant et le code dans son stockage local pour éviter une reconnexion à chaque ouverture. Pour une bêta publique, il faudra remplacer ce mécanisme Alpha par une authentification complète (passkey/OAuth/email), ajouter limitation de débit, politiques de rétention et protections supplémentaires.

## Modèle

`OPENAI_MODEL` vaut `gpt-5` par défaut. Il peut être remplacé par une autre référence de modèle compatible avec la Responses API sans modifier le client.

## Données

`schema.sql` est appliqué au démarrage avec des `CREATE TABLE IF NOT EXISTS`. Pour une version de production, passer à de vraies migrations versionnées.
