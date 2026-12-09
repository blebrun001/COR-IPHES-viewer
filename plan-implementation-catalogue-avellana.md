# Catalogue nocturne COR-IPHES — plan d’implémentation

## Mission et critère de réussite

Implémenter la décision du 9 décembre 2026 dans le Viewer statique existant. Avellana Digital déploie une fois le Viewer et un générateur planifié sur son infrastructure. Les publications suivantes dans CORA-RDR apparaissent après la prochaine génération réussie, sans livraison du site. La cadence proposée est quotidienne, de nuit. L’horaire, le fuseau et l’environnement d’exécution sont à convenir avec Avellana.

**Test décisif.** Dans un navigateur neuf, ouvrir `app/index.html`, chercher un terme anatomique présent dans deux spécimens jamais ouverts et retrouver les deux dans les résultats. Jusqu’au choix d’un résultat, le navigateur ne doit demander qu’un catalogue pour les données de collection, sans appeler CORA-RDR ni OLS et sans télécharger d’OBJ, de MTL ou de texture. Les ressources statiques du Viewer sont hors de ce décompte.

## 1. Fixer la référence avant de modifier le code

- Dans `app/public/js/data/dataverseClient.js`, suivre `listDatasets()`, les fonctions d’extraction du spécimen et `buildModelIndex()`. La collection actuelle est constituée des datasets directement listés dans `cor-iphes/contents`. Un spécimen est proposé si son index contient au moins un modèle. La clé de modèle est la chaîne représentant l’identifiant Dataverse du fichier OBJ retenu.
- Dans `app/public/js/ui/search.js`, relever les champs envoyés à `buildSearchTarget()` pour les spécimens et les éléments, le format des résultats et les règles de classement. Aujourd’hui `buildSearchIndex()` prépare tous les DOI, même après lecture du cache local. Suivre aussi ses rappels après sélection et après enrichissement UBERON.
- Préparer deux petits jeux de métadonnées Dataverse en fixtures. Inclure un os commun, un code UBERON avec synonyme, des chemins OBJ/MTL et un homonyme dans deux répertoires. Ajouter un dataset valide sans OBJ. Capturer les couples DOI/clé, libellés, résultats et filtres produits par les règles actuelles. Ils serviront de référence commune au générateur et au Viewer.

## 2. Définir les données publiées

Publier un seul document JSON, par exemple `app/public/data/catalogue.json`, accessible sur la même origine que le Viewer. Résoudre son URL relativement au module lecteur ou à la page du Viewer pour accepter une installation sous un préfixe. Le fichier contient les données nécessaires aux sélecteurs et à la recherche. Les détails complets et les fichiers 3D restent accessibles par le client Dataverse existant.

| Champ proposé | Contrat de la version 1 |
|---|---|
| `schemaVersion`, `generatedAt` | Entier `1` et date UTC ISO 8601 de la génération. Une version inconnue déclenche une erreur de lecture explicite. |
| `datasets[]` | Une entrée par spécimen avec modèle. Conserver `value` (DOI), `identifier`, `label`, `taxonomyPath` et `specimenSummary` dans les formats des sélecteurs actuels. Conserver le tri actuel. |
| `datasets[].models[]` | Une entrée par modèle retenu par `buildModelIndex()`, avec `key` (chaîne), `displayName`, `optionLabel` calculé par la règle existante et `uberonCode` (chaîne avec zéros initiaux, ou `null`). L’identité d’un résultat est le couple DOI/clé. |
| `uberonTerms` | Dictionnaire par code distinct, avec libellé et tableau des synonymes utilisables par la recherche. Partagé entre tous les modèles portant ce code. |

Conserver les champs textuels dans le JSON. Construire les jetons de recherche en mémoire à la lecture avec la normalisation actuelle. Ne sérialiser ni les `Map` du moteur 3D, ni les réponses Dataverse complètes. Garder les libellés d’interface traduits côté Viewer.

## 3. Construire et publier le catalogue chez Avellana

1. Ajouter un point d’entrée proposé `scripts/build-catalogue.mjs`, exécutable avec Node.js et une destination explicite. Choisir et tester avec Avellana une version de Node capable de charger les modules ES partagés. Extraire les fonctions pures de projection du spécimen, d’indexation des fichiers et de formatage UBERON dans des modules importables depuis le générateur et le navigateur, sans DOM ni stockage local. Garder les exports existants utilisés par l’interface.
2. Lire `/api/dataverses/cor-iphes/contents`, filtrer les entrées dataset, reconstruire leur DOI comme dans le client, puis lire `/api/datasets/:persistentId/?persistentId=<DOI encodé>` pour chacun. Utiliser les métadonnées publiques de `latestVersion`. Limiter la concurrence (valeur initiale proposée : quatre DOI) et prévoir délais limites et reprises bornées pour les erreurs transitoires. Traiter toutes les entrées du périmètre actuel.
3. Vérifier le statut de chaque réponse et la présence du tableau `files` avant d’indexer. Un tableau valide sans OBJ exclut le spécimen. Un DOI en erreur ou une réponse mal formée fait échouer la génération. Le `catch` de `listDatasets()` tolère actuellement les erreurs par DOI : partager ses extracteurs, sans reprendre ce comportement pour la publication.
4. Résoudre les codes UBERON distincts avec les règles de `data/uberonSynonymsClient.js`. Réutiliser les termes du dernier catalogue si OLS est temporairement indisponible. Pour un code nouveau, distinguer une absence de terme confirmée (recherche par nom et code toujours disponible) d’un incident réseau sans valeur antérieure (différer la publication). Aucun appel OLS du visiteur n’est nécessaire pour rendre les synonymes publiés recherchables.
5. Valider le document entier : version, types, DOI uniques, clés uniques par DOI, concordance avec les modèles retenus et traitement réussi de tous les datasets énumérés. Protéger le catalogue précédent contre un inventaire anormalement vide : sortir en erreur et signaler le cas pour vérification avant toute publication vide.
6. Écrire un fichier temporaire dans le répertoire de destination, le relire et le valider, puis le renommer à l’emplacement public sur le même système de fichiers. Exclure les exécutions concurrentes via le planificateur ou un verrou libéré en fin de processus. Une erreur laisse la dernière version publique en place. Journaliser dates, durée, datasets examinés/retenus, modèles, erreurs et code de sortie. Une reconstruction complète prend en compte ajouts, modifications et suppressions.

## 4. Brancher le Viewer

1. Ajouter un lecteur de catalogue qui vérifie la réponse HTTP et le schéma avant de rendre les données disponibles. Dans `ui/modelController.js`, remplacer les deux chemins de `initDatasets()` (cache local et inventaire API) par cette lecture. Ignorer l’ancien `localStorage.dataverseCache`, qui contient uniquement les spécimens. Utiliser la revalidation HTTP à l’ouverture et au rechargement manuel. Le bouton de rechargement relit la version publiée et ne déclenche aucun travail serveur.
2. Préparer les sélecteurs, la taxonomie et l’index de recherche à partir du même document. Adapter `ui/search.js` pour parcourir les modèles du catalogue et le dictionnaire UBERON en réutilisant le format des entrées attendu par `performSearch()`. Supprimer la préparation globale par `ensureDatasetPrepared()` et le rafraîchissement OLS côté navigateur pour cet index. Vérifier tous les appels à `buildSearchIndex()` afin qu’un changement de spécimen ne reconstruise pas inutilement l’index. Préserver le contrôle des réponses obsolètes en cas de rechargements rapprochés.
3. Garder le catalogue distinct de `DataverseClient.datasetCache`. Une entrée sommaire injectée dans ce cache empêcherait `ensureDatasetPrepared(doi)` de demander les métadonnées complètes. Lors d’une sélection, utiliser le DOI puis la clé OBJ pour ouvrir le modèle exact via les chemins existants. Préserver panneau de métadonnées, MTL, textures et comparaison A/B. Si le modèle a disparu entre deux générations, signaler son indisponibilité et laisser les autres résultats consultables.
4. En cas de premier chargement impossible ou de schéma inconnu, afficher un état d’erreur avec possibilité de réessayer. Lors d’une actualisation ratée avec un catalogue valide déjà en mémoire, garder cette version utilisable. Ne pas vider l’état actif avant validation du remplaçant. Traduire les messages ajoutés dans `app/public/i18n/{ca,en,es,fr}.json`.

## 5. Recette à livrer avec la modification

| Vérification | Résultat attendu |
|---|---|
| Parité sur les fixtures | Mêmes spécimens, modèles, clés, libellés, filtres taxonomiques et résultats pour un terme partagé, un attribut du spécimen, un code UBERON et un synonyme. Le dataset sans OBJ est exclu. |
| Première visite et retour avec ancien cache | La recherche globale fonctionne avant toute sélection. Le journal réseau satisfait le test décisif dans les deux cas. Un second chargement peut revalider le JSON par HTTP 304. |
| Ouverture depuis les résultats | Le couple DOI/clé ouvre le bon os. Vérifier métadonnées, matériaux, textures, puis comparaison entre deux spécimens. Simuler aussi une clé devenue indisponible. |
| Deux générations successives | Modifier un libellé, ajouter un modèle et en retirer un. Après publication et rechargement, les résultats reflètent les trois changements sans livraison du Viewer. |
| Panne et concurrence | Simuler un DOI en erreur, un JSON tronqué, une panne OLS et deux lancements simultanés. Vérifier le comportement prévu pour chacun, la lisibilité continue du fichier public et l’absence de remplacement partiel. |
| Gain observé | Comparer avant/après sur le même inventaire, navigateur et profil réseau, cache froid puis chaud. Consigner le nombre de requêtes, le poids transféré et le temps jusqu’à la première recherche globale utilisable. |

## 6. Déploiement unique et remise

- Remettre le code, les fixtures, la commande de test et un mode opératoire Avellana indiquant version de Node testée, commande exacte avec chemins absolus, droits d’écriture, accès sortants à CORA-RDR et OLS, consultation des journaux et relance manuelle. Le Viewer reste hébergé comme site statique.
- Faire confirmer par Avellana le planificateur disponible, le chemin du répertoire servi et sa persistance pendant les déploiements. Programmer par exemple un lancement à 03 h dans le fuseau convenu. Configurer le serveur HTTP pour envoyer le type JSON et permettre la revalidation (`Cache-Control: no-cache` avec `ETag` ou `Last-Modified`).
- Pour la bascule, réussir une première génération, vérifier le JSON depuis son URL publique, puis activer le Viewer modifié. Tester la recherche sur deux spécimens et contrôler le premier lancement planifié. Conserver la version précédente du site pour pouvoir la rétablir si la recette en production échoue.

**Définition de terminé pour l’IA chargée du développement.** Fournir le générateur, l’intégration Viewer, les tests reproductibles et les instructions de déploiement. Dans le compte rendu, distinguer les vérifications réalisées sur fixtures, celles réalisées avec CORA-RDR et les opérations restant à effectuer par Avellana sur son hébergement.
