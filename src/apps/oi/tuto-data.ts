/* ============================================================================
 * OI - Gendarmerie Nationale — données du tutoriel interactif.
 * Une étape = un élément désigné. `{{icone}}` affiche l'icône Material du bouton cité ;
 * `reveal` ouvre la page ou le panneau qui contient l'élément avant de le surligner.
 * ==========================================================================*/

import type { TutoData, TutoStep } from '../../shared/types/tuto';

function st(title: string, body: string, selector: string | null, reveal: string[] = [], tip: string | null = null): TutoStep {
  return { title, body, terms: [], selector, tip, ...(reveal.length ? { reveal } : {}) };
}

const FERMER = ['#oi_carto_btn_close', '[data-action="close-presentation-modal"]'];
const DOCK = [...FERMER, '#dockToggleBtn'];
const PAGE = (n: number): string[] => [...FERMER, `[data-step="${n}"]`];
const CARTE = ['[data-action="close-presentation-modal"]', '#dockToggleBtn', '#cartographyBtn'];
const DESSIN = [...CARTE, '#oi_carto_btn_draw'];
const CALQUES = [...CARTE, '#oi_carto_btn_layers'];
const PLUS = [...CARTE, '#oi_carto_btn_more'];
const APERCU = [...PAGE(7), '#previewBtn', '[data-tac-confirm="ok"]'];

export const oiTutoData: TutoData = {
  intro: {
    title: 'Bienvenue dans OI - Gendarmerie Nationale',
    text: "L'OI vous aide à rédiger un ordre initial complet : situation, adversaires, mission, articulation, PATRACDVR, carte et photos annotées, jusqu'au PDF. Tout est enregistré sur l'appareil, au fil de la frappe. Chaque étape désigne un élément réel de l'écran : « Montrer sur la page » ouvre la bonne page et l'entoure, puis Suivant passe au suivant.",
  },
  chapters: [
    {
      id: 'prise-en-main-oi',
      icon: 'grid_view',
      title: 'Prise en main',
      summary: "Les huit pages de l'ordre, le mode Express et le dock d'outils.",
      steps: [
        st('Les huit pages', "La barre du haut liste les huit pages de l'ordre : {{info}} Situation, {{person_search}} Adversaire, {{landscape}} Environnement, {{flag}} Mission, {{schedule}} Exécution, {{route}} Articulation, {{directions_car}} PATRACDVR et {{check_circle}} Finalisation. Touchez-en une pour y aller.", '[data-step="0"]', FERMER),
        st('Suivant et Précédent', "En bas de chaque page, **Suivant** et **Précédent** font avancer ou reculer d'une page.", '#nextBtn', PAGE(0)),
        st('OI Complet ou OI Express', "{{description}} **OI Complet** montre toutes les rubriques. {{bolt}} **OI Express** réduit l'ordre à l'essentiel pour une intervention rapide. Ce tutoriel décrit le mode Complet.", '#oiModeToggle', FERMER),
        st('Renommer une rubrique', "Le crayon {{edit}} à côté d'un titre renomme la rubrique ; la croix {{close}} la retire de l'ordre et du PDF.", 'button[title^="Renommer la section « Situation"]', PAGE(0)),
        st("Le dock d'outils", "{{expand_more}} **Réduire/Agrandir** replie ou déplie le dock flottant. Il regroupe les actions valables sur toutes les pages.", '#dockToggleBtn', FERMER),
        st('Aller à PC-Tac', "{{alt_route}} ouvre PC-Tac, le poste de commandement de terrain. L'OI reste enregistré.", '#pctacLink', DOCK),
        st('Exporter une archive', "{{archive}} télécharge tout l'ordre dans un seul fichier .oi.zip : champs et photos. C'est la sauvegarde à transmettre ou à garder.", '#exportArchiveBtn', DOCK),
        st('Importer une archive', "{{unarchive}} ouvre une archive .oi.zip et vous laisse choisir les parties à restaurer.", '#importArchiveBtn', DOCK),
        st('Réinitialiser', "{{delete_forever}} propose d'effacer la **Page active** ou **Tout**. Une confirmation est toujours demandée.", '#resetMenuBtn', DOCK),
        st('Thème clair ou sombre', "{{nightlight}} passe du sombre au clair et inversement. Le choix est gardé.", '#darkModeToggle', DOCK),
      ],
    },
    {
      id: 'rediger-oi',
      icon: 'edit_note',
      title: "Rédiger l'ordre",
      summary: 'Situation, environnement, mission et exécution, page par page.',
      steps: [
        st("Date de l'opération", "Page {{info}} Situation : saisissez la date de l'opération. Chaque champ est enregistré dès la frappe.", '#date_op', PAGE(0)),
        st('Situation générale', 'Décrivez le contexte général, puis la situation particulière dans le champ suivant.', '#situation_generale', PAGE(0)),
        st('Unités amies', "Page {{landscape}} Environnement : les unités en soutien. Suivent le terrain, l'éclairage, la population, les accès et le cadre juridique.", '#amies', PAGE(2)),
        st("Mission de l'unité", "Page {{flag}} Mission : le texte de mission, prérempli, à adapter.", '#missions_psig', PAGE(3)),
        st('Photos « Baptême terrain »', "{{photo_camera}} **Baptême terrain** ajoute deux photos du terrain au plus. Le PDF leur donne une page après la mission.", '[data-target="photo_container_bapteme_terrain_input"]', PAGE(3)),
        st("Date d'exécution", "Page {{schedule}} Exécution : la date et l'heure H, puis le corps de la mission.", '#date_execution', PAGE(4)),
        st('Corps de la mission', "Le déroulé de l'action, en texte libre.", '#action_body_text', PAGE(4)),
        st('Chronologie', "{{add_box}} **Ajouter Événement** insère une ligne : un repère (T0 à T5), une heure et une description. {{drag_indicator}} déplace une ligne, {{close}} la retire.", '[data-action="add-time-event"]', PAGE(4)),
        st('Hypothèses', "{{add_box}} **Créer Hypothèse** ajoute une hypothèse de déroulement.", '[data-action="add-hypothesis"]', PAGE(4)),
        st('Photos de cheminement', "{{photo_camera}} **Transport PSIG → PR** et **Transport PR → Domicile/LE** joignent les photos d'itinéraire.", '[data-target="photo_container_transport_pr_input"]', PAGE(4)),
      ],
    },
    {
      id: 'adversaires-oi',
      icon: 'person_search',
      title: 'Fiches adversaires',
      summary: 'Créer et remplir une fiche par adversaire.',
      steps: [
        st('Créer un adversaire', "Page {{person_search}} Adversaire : {{person_add}} **Créer Adversaire** ajoute une fiche : photos, identité, menace, moyens et modes d'action. Chaque fiche tient sur une page du PDF ; sa croix {{close}} la supprime.", '#createAdversaryBtn', PAGE(1)),
      ],
    },
    {
      id: 'articulation-oi',
      icon: 'route',
      title: 'Articulation',
      summary: 'Ordres de rame et de pénétration, équipes MOICP et ZMSPCP, effraction.',
      steps: [
        st('Ordre de la rame VL', "Page {{route}} Articulation : l'ordre des véhicules, repris du PATRACDVR. Glissez pour réordonner.", '#rame_vl_container', PAGE(5)),
        st('Ordre de pénétration', "L'ordre d'entrée des PAX dans l'objectif. Glissez pour réordonner.", '#ordre_penetration_container', PAGE(5)),
        st("Équipes d'intervention (MOICP)", "{{add_box}} **Créer MOICP** ajoute une équipe Inter : mission, objectif, itinéraire, points particuliers, conduite à tenir et place du chef.", '#addMoicpBtn', PAGE(5)),
        st('Appui et observation (ZMSPCP)', "{{add_box}} **Créer ZMSPCP** ajoute une équipe d'appui : zone, secteur, mission, place, conduite à tenir.", '#addZmspcpBtn', PAGE(5)),
        st('Cellule effraction', "{{add_box}} **Ajouter Cellule Effraction** décrit la porte (type, dormant, serrurerie, mesures) et les hypothèses d'effraction.", '#addEffractionBtn', PAGE(5)),
      ],
    },
    {
      id: 'patracdvr-oi',
      icon: 'directions_car',
      title: 'PATRACDVR',
      summary: 'Répartir le personnel dans les véhicules et générer le tableau.',
      steps: [
        st('Ajouter un VL', "Page {{directions_car}} PATRACDVR : {{local_taxi}} **Ajouter VL** crée un véhicule.", '#addManualVehicleBtn', PAGE(6)),
        st('Ajouter un PAX', "{{person_add}} **Ajouter PAX** crée un membre. Faites glisser sa pastille vers un véhicule. Un appui ouvre sa fiche ; un appui long propose **Cloner** ou **Supprimer**.", '#addManualMemberBtn', PAGE(6)),
        st('Créer une cellule', "{{electric_bolt}} **Cellule India**, {{visibility}} **Cellule AO** et {{hardware}} **Cellule Effraction** créent plusieurs PAX d'un coup.", '#cell_batch_buttons', PAGE(6)),
        st('Personnel à attribuer', "Les PAX sans véhicule attendent ici. La répartition alimente l'articulation et le PDF.", '#unassigned_members_container', PAGE(6)),
        st('Déplacement groupé', "{{checklist}} **Déplacement groupé** sélectionne plusieurs PAX, ou une cellule entière, puis les déplace d'un coup.", '#patracBatchToggleBtn', PAGE(6)),
        st("Configuration de l'unité", "{{settings}} **Configuration Unité** règle les listes proposées : fonctions, cellules, armes, équipements, tenues.", '#openUniteConfigBtn', PAGE(6)),
        st('PDF du PATRACDVR', "{{picture_as_pdf}} **PDF PATRACDVR** génère le tableau A4 paysage, regroupé par véhicule.", '#patracdvrPdfBtn', PAGE(6)),
        st('Réinitialiser le PATRACDVR', "{{delete_forever}} **Réinitialiser** efface tout le personnel et les véhicules, après confirmation.", '#resetPatracdvrBtn', PAGE(6)),
      ],
    },
    {
      id: 'cartographie-oi',
      icon: 'map',
      title: 'Cartographie',
      summary: 'Rechercher, poser des points, dessiner, régler les calques et capturer.',
      steps: [
        st('Ouvrir la carte', "{{map}} **Cartographie** ouvre la carte de préparation sans quitter l'ordre.", '#cartographyBtn', DOCK),
        st('Rechercher un lieu', "{{search}} cherche une adresse ou des coordonnées GPS (lat, lng). Un résultat recentre la carte.", '#oi_carto_btn_search', CARTE),
        st('Poser un point', "{{add_location}} ouvre « Ajouter un point » : membres du PATRACDVR, cyno, rame VL, VL cible, rassemblement. Touchez ensuite la carte pour le poser. Un appui sur un point posé ouvre sa roue : icône, couleur, nom, centrer, supprimer.", '#oi_carto_btn_ping', CARTE),
        st('Outils de dessin', "{{draw}} déplie le dock de dessin.", '#oi_carto_btn_draw', CARTE),
        st('Choisir un outil', "{{timeline}} trait libre, {{horizontal_rule}} ligne droite, {{crop_square}} rectangle, {{circle}} cercle, {{title}} texte, {{straighten}} mesure de distance et d'azimut.", '#oi_carto_draw_dock [data-tool="freehand"]', DESSIN),
        st('Couleur', 'Les pastilles choisissent la couleur des prochains tracés : rouge, jaune, bleu, vert, blanc.', '#oi_carto_draw_colors', DESSIN),
        st('Annuler et rétablir', "{{undo}} annule (Ctrl+Z), {{redo}} rétablit (Ctrl+Y).", '#oi_carto_draw_undo', DESSIN),
        st('Diamètres', "{{straighten}} affiche ou masque le diamètre des cercles.", '#oi_carto_draw_diameter_toggle', DESSIN),
        st('Verrou global', "{{lock_open}} verrouille la position de tous les points et dessins, pour ne rien déplacer par erreur. Le choix est gardé au rechargement.", '#oi_carto_draw_lock', DESSIN),
        st('Effacer les dessins', "{{delete_sweep}} efface tous les dessins, après confirmation.", '#oi_carto_draw_clear', DESSIN),
        st('Calques et fond de carte', "{{layers}} ouvre le panneau des calques.", '#oi_carto_btn_layers', CARTE),
        st('Fond Plan IGN', "{{map}} passe de l'image satellite à la carte IGN.", '#oi_carto_btn_topo', CALQUES),
        st('Ombrage LiDAR HD', "{{landslide}} montre le relief sous la végétation.", '#oi_carto_btn_lidar', CALQUES),
        st('Courbes de niveau', "{{altitude}} affiche les courbes de niveau.", '#oi_carto_btn_contours', CALQUES),
        st('Noms de rues', "{{signpost}} affiche les noms de rues.", '#oi_carto_btn_streets', CALQUES),
        st('Carroyage et grille MGRS', "{{grid_on}} affiche le carroyage tactique, {{grid_4x4}} la grille MGRS, {{bolt}} les lignes électriques.", '#oi_carto_layers_panel button[title*="carroyage"]', CALQUES),
        st('Vue 3D', "{{deployed_code}} bascule entre la vue à plat et le relief en 3D.", '#oi_carto_btn_3d', CALQUES),
        st('Plein écran', "{{fullscreen}} agrandit la carte à tout l'écran.", '#oi_carto_btn_fullscreen', CARTE),
        st("Plus d'outils", "{{more_horiz}} ouvre le tiroir de la capture et des libellés.", '#oi_carto_btn_more', CARTE),
        st('Libellés des points', "{{label}} affiche ou masque le nom des points.", '#oi_carto_btn_labels', PLUS),
        st('Capturer la carte', "{{photo_camera}} télécharge une image de la carte, ou l'envoie dans un champ photo de l'ordre.", '#oi_carto_btn_capture', PLUS),
        st('Fermer la carte', "{{close}} referme la carte. Points et dessins restent enregistrés.", '#oi_carto_btn_close', CARTE),
      ],
    },
    {
      id: 'annotation-oi',
      icon: 'draw',
      title: 'Annoter une photo',
      summary: "Les outils de la fenêtre « Annotation Photo », ouverte depuis une photo.",
      steps: [
        st('Ouvrir l\'annotation', "Sous chaque photo ajoutée, le bouton d'annotation ouvre la fenêtre « Annotation Photo ». Ajoutez d'abord une photo, par exemple dans Baptême terrain.", null),
        st('Bouger', "{{pan_tool}} **Bouger** sélectionne un objet et le déplace. Son cadre permet de le pivoter et de le redimensionner.", null),
        st('Zone, Axe et Box', "{{pin_drop}} **Zone** trace un cercle légendé. {{north_east}} **Axe** trace une flèche. {{crop_square}} **Box** trace un rectangle.", null),
        st('Texte et Membre', "{{title}} **Texte** pose un libellé. {{badge}} **Membre** pose la puce d'un équipier du PATRACDVR.", null),
        st('Réglages et couleur', "Les curseurs règlent rotation, trait, taille et opacité de l'objet choisi. Les pastilles donnent la couleur.", null),
        st('Corriger', "{{edit_note}} modifie un texte. {{undo}} annule, {{redo}} rétablit. {{delete}} supprime l'objet, {{delete_sweep}} efface tout.", null),
        st('Valider', "**Valider** incruste les annotations dans la photo. **Annuler** referme sans rien changer.", null),
      ],
    },
    {
      id: 'finalisation-pdf-oi',
      icon: 'picture_as_pdf',
      title: 'Finalisation et PDF',
      summary: 'Rédacteur, conduites à tenir, fond du PDF, aperçu et export.',
      steps: [
        st('Rédacteur', "Page {{check_circle}} Finalisation : le trigramme du rédacteur, puis l'unité.", '#trigramme_redacteur', PAGE(7)),
        st('Conduites à tenir', "Les conduites à tenir générales. Suivent NO GO, UDA et Liaison.", '#cat_generales', PAGE(7)),
        st('Fond du PDF', "{{add_photo_alternate}} **Choisir l'image** remplace le fond des pages. {{delete}} **Retirer le fond** revient au fond par défaut.", '[data-target="custom_bg_input"]', PAGE(7)),
        st('Aperçu', "{{visibility}} **Aperçu (Mode Présentation)** vérifie les données critiques, puis montre le PDF page par page.", '#previewBtn', PAGE(7)),
        st('Format', "**A4 Paysage** ou **16:9**. Le choix s'applique à l'aperçu et au PDF.", '#pdfFormatTrack', APERCU),
        st('Ordre des sections', "{{reorder}} change l'ordre des sections du PDF.", '#pdfSectionOrderToggleBtn', APERCU),
        st('Présenter ici', "{{slideshow}} **Présenter ici** ouvre la présentation plein écran dans un nouvel onglet : flèches, glissement, touche F pour le plein écran.", '#presentHereBtn', APERCU),
        st('Télécharger le PDF', "{{picture_as_pdf}} **Télécharger le PDF** enregistre l'ordre. Choisissez avant le thème (clair pour imprimer, sombre pour projeter) et la sortie (impression ou partage de moins de 10 Mo).", '#downloadPdfBtn', APERCU),
      ],
    },
  ],
};
