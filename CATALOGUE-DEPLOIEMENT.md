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

## Site de test GitHub Pages

Le [Viewer de test](https://blebrun001.github.io/COR-IPHES-viewer/app/index.html) est publié à partir de la branche `test`. Le [workflow GitHub Actions](https://github.com/blebrun001/COR-IPHES-viewer/actions/workflows/catalogue-pages.yml) est planifié depuis la branche par défaut `main`, chaque nuit à 02 h 17 UTC. Pour publier immédiatement une modification de `test`, lancer « Run workflow » en choisissant `main`.

Le job teste le code, génère le catalogue, puis déploie les fichiers statiques. Si la construction échoue, GitHub Pages conserve le déploiement précédent. Le champ `generatedAt` du [catalogue publié](https://blebrun001.github.io/COR-IPHES-viewer/app/public/data/catalogue.json) donne la date UTC des données consultables. Pour tester la 3D depuis Pages, CORA-RDR doit autoriser l’origine `https://blebrun001.github.io` sur les réponses de métadonnées et de téléchargement.
