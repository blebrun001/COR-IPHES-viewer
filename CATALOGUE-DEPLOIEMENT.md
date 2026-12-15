# Catalogue COR-IPHES : exploitation

Le site reste statique. Le générateur reconstruit le catalogue entier depuis les datasets directement présents dans `cor-iphes`, puis interroge OLS pour chaque code UBERON distinct. Le navigateur revalide uniquement `app/public/data/catalogue.json` au démarrage ; les métadonnées et fichiers 3D sont demandés lors d'une sélection.

## Préparation

Node.js 26.0.0 a été utilisé pour les tests ; Node.js 20 ou ultérieur est requis. Exécuter `npm test` depuis la racine du dépôt. Le serveur doit atteindre `https://dataverse.csuc.cat` et `https://www.ebi.ac.uk`. Le compte du planificateur doit pouvoir créer et renommer des fichiers dans le répertoire public de destination. Ce répertoire doit persister entre les déploiements et le fichier temporaire doit être sur le même système de fichiers que le catalogue.

Exemple à adapter aux chemins réels confirmés par Avellana :

```sh
/usr/bin/node /srv/cor-iphes/scripts/build-catalogue.mjs /srv/cor-iphes/app/public/data/catalogue.json >> /var/log/cor-iphes-catalogue.log 2>&1
```

Créer d'abord le répertoire `app/public/data`. La sortie indique la date UTC, la durée, le nombre de datasets examinés et retenus, le nombre de modèles et le code de sortie. Une erreur laisse la dernière version en place. Un fichier `.lock` empêche les exécutions simultanées ; après arrêt brutal, vérifier qu'aucun processus ne tourne avant de supprimer manuellement un verrou résiduel. Les échecs OLS réutilisent les termes du catalogue précédent ; sans terme précédent, ils empêchent la publication. Un inventaire vide ou sans modèles est refusé.

Exemple de crontab utilisateur pour un lancement à 03 h dans le fuseau du planificateur, après adaptation des chemins et vérification des droits :

```cron
0 3 * * * /usr/bin/node /srv/cor-iphes/scripts/build-catalogue.mjs /srv/cor-iphes/app/public/data/catalogue.json >> /var/log/cor-iphes-catalogue.log 2>&1
```

Servir JSON avec `Content-Type: application/json` et `Cache-Control: no-cache`, plus `ETag` ou `Last-Modified`. Consulter les journaux et relancer manuellement la commande en cas d'échec.

## Bascule et recette

Avant d'activer cette version du Viewer, réussir une première génération et contrôler l'URL publique du JSON, puis ouvrir le Viewer sur une origine HTTP (y compris sous un préfixe de chemin). Vérifier dans un navigateur vierge et avec l'ancien cache local que la recherche trouve deux spécimens par un terme anatomique et que, jusqu'à la sélection, la seule requête de données de collection concerne le catalogue. Tester l'ouverture de chaque modèle, les métadonnées, matériaux, textures, la comparaison A/B et le rechargement. Comparer les requêtes, octets transférés et temps jusqu'à la recherche avec l'ancienne version, à froid et à chaud. Contrôler le premier lancement planifié et conserver le site précédent pour revenir en arrière si nécessaire.

Le premier catalogue fourni sur la branche contient 53 spécimens et 2 442 modèles pour 54 datasets inventoriés. Si un dataset n’a pas de `latestVersion`, le générateur vérifie son inventaire public de versions. Seule une réponse explicite `OK` avec une liste vide confirme son exclusion. C’est le cas de `doi:10.34810/data2586` lors de la recette du 9 décembre 2026.

### Accès aux fichiers après sélection

Depuis localhost, CORA-RDR a servi certaines réponses de détail sans en-tête CORS autorisant la lecture par le navigateur. Tester un modèle depuis le domaine réel d’Avellana. Si ce domaine rencontre la même restriction, configurer un relais HTTPS de même origine vers l’API publique de CORA-RDR et ajouter dans le `head` de `app/index.html` :

```html
<meta name="dataverse-api-root" content="/cora-api">
```

Le chemin du relais est configurable. Exemple pour nginx :

```nginx
location /cora-api/ {
    limit_except GET { deny all; }
    proxy_ssl_server_name on;
    proxy_set_header Host dataverse.csuc.cat;
    proxy_set_header Authorization "";
    proxy_set_header Cookie "";
    proxy_pass https://dataverse.csuc.cat/api/;
}
```

Vérifier depuis le navigateur la lecture du détail, des OBJ, des MTL et des textures, y compris les éventuelles redirections de téléchargement.

## Mesure locale du 9 décembre 2026

Mesure ponctuelle dans Chrome, du début de navigation jusqu’à la disponibilité de l’index anatomique complet en mémoire. L’ancienne version (commit `0c111db`) consultait CORA-RDR via un relais local. Le nouveau Viewer lisait le JSON publié sur le serveur statique local. À froid, le délai mesuré passe de 46,4 s à 0,45 s et le nombre de réponses de données de collection de 55 à 1. Les corps de réponses avant compression totalisent respectivement 31,1 Mo et 352 005 octets. Lors d’une deuxième visite dans la même session, les délais mesurés étaient de 22,2 s et 0,10 s. Ces mesures décrivent cet essai local. Refaire la mesure sur l’hébergement Avellana après la bascule.

## Reconstruction de test sur GitHub Actions

Le [workflow GitHub Actions](https://github.com/blebrun001/COR-IPHES-viewer/actions/workflows/catalogue-pages.yml) teste la branche `test` et reconstruit le catalogue chaque nuit à 02 h 17 UTC. Le fichier `catalogue.json` est téléchargeable dans l’artefact `catalogue` de chaque exécution réussie. Pour lancer une reconstruction manuelle, choisir « Run workflow » sur `main`.

GitHub Pages est désactivé. Lors du test depuis cette origine, le navigateur bloquait la lecture des métadonnées CORA-RDR en raison des règles CORS.

## Remise en ligne GitHub Pages avec relais Cloudflare

Un relais Workers est préparé dans `cloudflare/`. Il autorise uniquement les lectures des détails de datasets et des fichiers CORA-RDR ; il transmet les réponses en flux, y compris les requêtes partielles. Les redirections vers un autre hôte sont refusées : si CORA-RDR utilise une autre destination pour certains fichiers, il faudra l'identifier et l'autoriser explicitement après vérification.

1. Depuis un compte Cloudflare disposant de Workers, installer ou lancer Wrangler et s'authentifier, puis déployer depuis la racine : `npx wrangler deploy --config cloudflare/wrangler.toml`. Voir la [documentation Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/workers/).
2. Dans les variables Actions du dépôt GitHub, créer `CORA_RELAY_URL` avec l'URL HTTPS du Worker suivie de `/api` (par exemple `https://cor-iphes-cora-relay.<sous-domaine>.workers.dev/api`).
3. Publier le workflow `.github/workflows/deploy-pages.yml` sur `main` et les modifications de l'application sur `test`. Dans les réglages Pages du dépôt, choisir **GitHub Actions** comme source, puis lancer « Deploy viewer to GitHub Pages » sur `main`. Le workflow teste et construit le catalogue depuis `main`, puis publie le contenu de `app` à la racine du site. Il refuse de publier si la variable manque.
4. Sur le site publié, ouvrir plusieurs modèles et vérifier les métadonnées, OBJ, MTL, textures et la comparaison. Contrôler les erreurs de téléchargement et redirections dans le navigateur. La reconstruction quotidienne nécessite l'accès de GitHub Actions à CORA-RDR et OLS.

Le Worker autorise l'origine `https://blebrun001.github.io` ; modifier cette valeur si le site change de domaine. Les quotas et les éventuels frais Cloudflare dépendent du forfait et du trafic de fichiers 3D.
