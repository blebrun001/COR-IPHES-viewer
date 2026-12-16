# COR-IPHES Viewer — évolutions proposées

**Réunion du 16 décembre 2026** · Comparaison avec la version actuellement en ligne sur [cor.iphes.cat](https://cor.iphes.cat/)

## Priorité : un catalogue disponible beaucoup plus rapidement

Dans la version actuelle, le visualiseur doit interroger CORA-RDR au démarrage pour reconstituer la liste des spécimens et des éléments anatomiques. La nouvelle version charge directement un catalogue préparé à l’avance : la recherche devient ainsi disponible sans attendre cette série de requêtes. Ce catalogue est régénéré chaque jour à partir de CORA-RDR pour intégrer les nouvelles publications ; les détails et les fichiers 3D ne sont chargés qu’au moment où l’on sélectionne un modèle. Lors d’un essai local du 9 décembre, avec un cache vide, le délai pour disposer de la recherche complète est passé de **46,4 secondes à 0,45 seconde**. Ce résultat devra être vérifié sur l’hébergement du site ; la mise en place de la régénération quotidienne et l’accès aux fichiers 3D restent à valider avec l’hébergeur.

**Concrètement :** un script Node.js interroge CORA-RDR et l’ontologie UBERON, puis produit un fichier `catalogue.json` ; GitHub Actions le reconstruit chaque jour et le visualiseur charge ce fichier en une seule requête au démarrage.

## Accès aux modèles : le problème CORS

Sur GitHub Pages, le navigateur bloquait certaines réponses de CORA-RDR parce que les deux services sont sur des domaines différents et que CORA-RDR n’autorisait pas leur lecture depuis cette adresse : le catalogue s’affichait, mais les modèles ne se chargeaient pas. La version GitHub Pages utilise désormais un relais Cloudflare qui récupère les données publiques de CORA-RDR et autorise leur lecture par le visualiseur. Pour le site IPHES, il faudra tester l’accès depuis son propre domaine et, si nécessaire, adapter ou installer un relais équivalent.

**Concrètement :** un Cloudflare Worker transmet à CORA-RDR les requêtes de lecture des métadonnées et fichiers 3D, puis ajoute à la réponse l’en-tête CORS autorisant l’origine GitHub Pages ; l’adresse de ce relais est injectée lors du déploiement.

## Autres nouveautés et améliorations

- **Accès direct au visualiseur :** la nouvelle version s’ouvre directement sur l’interface 3D, ce qui réduit les étapes avant la consultation de la collection.
- **Partage d’un modèle :** un bouton copie un lien vers le modèle principal sélectionné, permettant à un collègue de l’ouvrir directement.
- **Correction des mesures :** un bouton ou le raccourci Ctrl/Cmd + Z annule la dernière mesure, ce qui évite d’effacer toutes les mesures pour corriger une erreur.
- **Personnalisation de l’interface :** un choix de 35 thèmes remplace les deux thèmes clair et sombre, pour adapter les couleurs à ses préférences et au confort de lecture.
- **Préférences mémorisées :** les principaux réglages d’affichage, comme la projection, les textures et l’échelle, sont conservés après rechargement pour retrouver son environnement de travail.
- **Navigation dans la collection :** le panneau de taxonomie peut être replié et le nombre de spécimens affiché, ce qui libère de l’espace et rend la sélection plus lisible.
- **Outils mieux organisés :** les commandes sont regroupées par navigation, export, affichage et analyse, afin de retrouver plus facilement la fonction recherchée.

*Version préparée pour discussion ; les améliorations décrites concernent la nouvelle version et ne présument pas de leur mise en ligne sur le site IPHES.*
