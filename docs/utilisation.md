# Guide d’utilisation

Installation et accès réseau : voir le [README](../README.md).

- [Prise en main](#prise-en-main)
- [Comptes et rôles](#comptes-et-rôles)
- [Adresse et équation de conversion](#adresse-et-équation-de-conversion)
- [Importer des variables (CSV)](#importer-des-variables-csv)
- [Seuils et alarmes](#seuils-et-alarmes)
- [Accessibilité](#accessibilité)
- [Supprimer une variable](#supprimer-une-variable)
- [Dépannage](#dépannage)

## Prise en main

1. **Configuration** → ajouter un automate : nom, adresse IP, port (502 par défaut), Unit ID.
2. **Configuration** → ajouter une ou plusieurs variables : automate, nom, adresse de registre,
   type de registre, type de donnée, unité, fréquence (ms). Une variable active est lue automatiquement.
   Pour en ajouter beaucoup, voir [Importer des variables](#importer-des-variables-csv).
3. **Tableau de bord** → choisir *Mesures réelles* dans « Source des données ».
   Le mode *Démonstration* affiche des valeurs simulées sans automate.
4. **Historique** → choisir une variable (ou toutes) et une période, puis **Afficher** ou **Exporter en CSV**.
5. **Alarmes** → voir les alarmes en cours et passées, les filtrer par variable ou par date, et les **Acquitter**.

## Comptes et rôles

Le premier administrateur se crée en ligne de commande (voir [Créer le premier compte](../README.md#4-créer-le-premier-compte)).
Il crée ensuite les autres comptes dans l’onglet **Utilisateurs** : identifiant, mot de passe et rôle,
puis change un rôle, donne un nouveau mot de passe (les sessions ouvertes du compte sont fermées)
ou supprime un compte. Un administrateur ne peut ni changer son propre rôle ni supprimer son compte,
et il reste toujours au moins un administrateur. Un changement de rôle s’applique immédiatement.

## Adresse et équation de conversion

- **Adresse** : `%MW400` (entier 16 bits), `%MD400` (entier 32 bits), `%MF400` (réel 32 bits) ou simplement `400`.
  Avec un préfixe `%MW`, `%MD` ou `%MF`, le type de registre, le type de donnée et l’ordre des mots se remplissent seuls ;
  ils restent modifiables.
- **Équation** : `x` est la valeur brute lue sur l’automate. Autorisé : nombres, `x`, `+ - * /` et parenthèses.
  Exemple : l’automate envoie `1976` pour 19,76 °C → équation `x / 100`. Vide = valeur brute.

La base garde toujours la valeur brute et la conversion est faite à l’affichage : corriger une équation corrige
aussi l’affichage des anciennes mesures. Les alarmes déjà enregistrées ne sont pas recalculées.

## Importer des variables (CSV)

**Configuration** → *Importer un fichier CSV* : choisir l’automate, puis le fichier. Le plus simple est de partir du modèle
proposé sur la page. La première ligne contient les noms des colonnes, dans n’importe quel ordre ; le séparateur est `;` ou `,`.

| Colonne | Contenu |
|---|---|
| `nom` (obligatoire) | Nom de la variable |
| `adresse` (obligatoire) | `%MW400`, `%MD400`, `%MF400` ou `400` |
| `unite`, `equation` | Comme dans le formulaire |
| `min`, `max` | Seuils d’alarme |
| `frequence_ms` | 1000 par défaut, 200 minimum |
| `historique` | `oui` pour conserver tout l’historique, `non` par défaut |
| `activee` | `oui` par défaut |
| `type_registre`, `type_donnees`, `ordre_mots` | Pour remplacer ce qui est déduit de l’adresse |

- S’il y a une erreur, **rien** n’est importé et chaque ligne en erreur est indiquée.
- Une variable dont l’adresse existe déjà sur l’automate est ignorée, jamais modifiée.
- 1000 variables maximum par fichier.

## Seuils et alarmes

1. Dans **Configuration**, modifier une variable et remplir *Seuil min* et / ou *Seuil max*
   (vide = pas de seuil). La valeur comparée est celle affichée, **après** l’équation de conversion :
   avec `x / 100`, écrire `80` pour 80 °C, pas `8000`.
2. Une alarme commence dès que la valeur dépasse un seuil. Une valeur exactement égale au seuil n’est pas une alarme.
3. Elle se termine quand la valeur est restée **10 secondes** de suite dans la plage, ce qui évite une alarme
   à chaque oscillation autour du seuil.
4. **Acquitter** (tous les rôles) enregistre qui a vu l’alarme et quand. Cela ne l’arrête pas :
   une alarme acquittée reste « En cours » tant que la valeur est hors plage.

Les alarmes sont détectées par le serveur, même si aucune page n’est ouverte. Le mode *Démonstration* n’en crée pas.
Si l’automate ne répond plus ou si la variable est désactivée, une alarme en cours le reste jusqu’aux lectures suivantes.

Pour essayer avec le [simulateur](../README.md#tester-avec-le-simulateur-modbus) : une variable sur le registre 100 (valeur 25)
avec un seuil max de `20` déclenche une alarme ; passer le seuil à `30` la termine après une dizaine de secondes.

## Accessibilité

Les états ne reposent jamais sur la couleur seule : chaque voyant a une forme, en plus de son texte.

| Voyant | État |
|---|---|
| Rond plein | Données récentes, variable connectée |
| Triangle | Données anciennes, en attente, alarme terminée à acquitter |
| Carré | Défaut de lecture, variable déconnectée, alarme |
| Anneau | Aucune lecture réelle (démonstration, en attente de données, non lue) |

Deux interrupteurs dans l’en-tête, combinables et mémorisés dans le navigateur :

- **Mode sombre** ;
- **Couleurs adaptées** : bleu, jaune et orange à la place du vert, de l’orange et du rouge, que les personnes
  daltoniennes (rouge-vert) confondent. Les seuils des graphiques suivent aussi.

Pour le démontrer dans Chrome : outils de développement → *Rendering* → *Emulate vision deficiencies* → *Deuteranopia*,
puis activer **Couleurs adaptées**.

## Supprimer une variable

Seuls un modérateur ou l’administrateur peuvent supprimer une variable. Si elle a des mesures ou des alarmes, l’application demande
une confirmation, car elles sont supprimées **définitivement** avec elle. Pour les garder, la **désactiver**.

## Dépannage

| Problème | Solution |
|---|---|
| `/api/health` indique `database: unavailable` | Attendre que `database` soit *healthy* (`docker compose ps`) |
| Impossible de se connecter après l’installation, ou mot de passe oublié | Créer le compte ou changer son mot de passe avec `create-user.js` (voir [Créer le premier compte](../README.md#4-créer-le-premier-compte)) |
| La valeur affichée est 10 ou 100 fois trop grande | Remplir l’équation de la variable, par exemple `x / 100` |
| Une variable n’affiche aucune mesure | `docker compose logs backend` : IP, port, Unit ID ou registre incorrect ; vérifier que la variable **et** l’automate sont actifs |
| Modification de `database/schema.sql` sans effet | Le script ne s’exécute qu’au premier démarrage. Pour une base existante, ajouter le même changement dans `backend/config/migrate.js`, appliqué à chaque démarrage du backend. En développement uniquement, repartir de zéro : `docker compose down -v` (**efface toutes les données, comptes compris**) |
| Accents ou « ° » mal affichés dans Excel | Ouvrir le CSV par double-clic (il est encodé en UTF-8 avec BOM) |
