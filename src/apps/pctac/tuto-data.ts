/* ============================================================================
 * PC-Tac - Gendarmerie Nationale — données du tutoriel interactif.
 * Une étape = un élément désigné. `{{icone}}` affiche l'icône Material du bouton cité ;
 * `reveal` ouvre l'onglet ou le panneau qui contient l'élément avant de le surligner.
 * ==========================================================================*/

import type { TutoData, TutoStep } from '../../shared/types/tuto';
import { currentMode } from '@pctac/modes.js';

function st(title: string, body: string, selector: string | null, reveal: string[] = [], tip: string | null = null): TutoStep {
  return { title, body, terms: [], selector, tip, ...(reveal.length ? { reveal } : {}) };
}

const PLAN = ['#tab-view-plan'];
const CALQUES = [...PLAN, '#plan_btn_layers'];
const PLUS = [...PLAN, '#plan_btn_more'];
const DESSIN = [...PLAN, '#plan_btn_draw'];
const GPX = [...PLUS, '#plan_btn_gpx'];
const TCHAP = [...PLAN, '#tl_toggle'];
const DOCK = ['#dockToggleBtn'];
const MC = ['#tab-view-main-courante'];

export function pctacTutoData(): TutoData {
  const mode = currentMode();
  const adv = mode.adv.plural;
  const host = mode.host.plural;
  return {
    intro: {
      title: 'Bienvenue dans PC-Tac - Gendarmerie Nationale',
      text: "PC-Tac est le poste de commandement tactique de terrain. Il tient la main courante, les fiches des personnes, la carte annotée et le suivi des équipes. Tout est enregistré sur l'appareil, même hors réseau. Chaque étape désigne un élément réel de l'écran : « Montrer sur la page » l'entoure, puis Suivant passe au suivant.",
    },
    chapters: [
      {
        id: 'prise-en-main-pctac',
        icon: 'grid_view',
        title: 'Prise en main',
        summary: "Les sept onglets, le dock d'outils et les réglages d'affichage.",
        steps: [
          st('Les sept onglets', `La barre d'onglets donne accès aux sept vues : {{description}} Main Courante, {{${mode.adv.icon}}} ${adv}, {{${mode.host.icon}}} ${host}, {{shield_person}} Amis, {{photo_library}} Photos, {{map}} Plan et {{link}} Liens. Les touches 1 à 7 y mènent aussi. PC-Tac rouvre toujours le dernier onglet consulté.`, '#tab-view-main-courante'),
          st('Le dock d\'outils', "{{expand_more}} **Ouvrir/Réduire** déplie le dock du bas : archive, import, thème, écran scindé, plein écran, PDF et réinitialisation. Son état est mémorisé.", '#dockToggleBtn'),
          st('Thème clair ou sombre', "{{nightlight}} **Changer le thème** passe du sombre au clair et inversement. Le choix est gardé pour les prochaines ouvertures.", '#darkModeToggle', DOCK),
          st('Écran scindé', "{{splitscreen_vertical_add}} **Écran scindé** affiche deux onglets côte à côte, par exemple la main courante et le plan.", '#splitViewDockBtn', DOCK),
          st('Plein écran', "{{fullscreen}} **Plein écran** masque le navigateur. Un nouvel appui, ou Échap, revient à la fenêtre.", '#fullscreenToggle', DOCK),
          st('Les bandeaux d\'alerte', "En haut de page, un bandeau peut signaler : une nouvelle version prête ({{refresh}} Recharger), un stockage non persistant, ou une horloge d'appareil décalée. Chacun se ferme par sa croix.", null),
        ],
      },
      {
        id: 'main-courante',
        icon: 'description',
        title: 'Main courante',
        summary: "Saisir, retrouver et corriger les entrées du journal d'intervention.",
        steps: [
          st("L'heure de l'entrée", "Le champ heure est rempli tout seul et suit l'horloge. Dès que vous tapez dans Localisation ou Remarques, il se fige : l'entrée garde l'heure du début de saisie.", '#heure_input', MC),
          st('Le Pax concerné', "Choisissez qui agit ou qui est concerné. {{add}} **Créer un nouvel intervenant** ajoute une personne à la liste.", '#pax_select_container', MC),
          st('Localisation', "Le lieu de l'évènement. Les lieux déjà saisis sont proposés à la frappe.", '#lieu_input', MC),
          st('Remarques', "Le compte rendu de l'évènement, en texte libre.", '#remarques_input', MC),
          st('Ajouter au Log', "{{add_task}} **Ajouter au Log** inscrit l'entrée dans le journal (raccourci Ctrl+Entrée). Il n'y a rien d'autre à enregistrer : tout est sauvegardé automatiquement sur l'appareil.", '#addLogBtn', MC),
          st('Le journal', "Chaque ligne porte un bouton {{edit}} pour la corriger (date, heure, Pax) et un bouton {{delete}} pour la supprimer. Après une suppression, **Annuler** la remet en place pendant 10 secondes.", '#logTableContainer', MC),
          st('Rechercher', "{{search}} ouvre la recherche dans le journal : heure, Pax, lieu ou texte (raccourci /).", '#openSearchBtn', MC),
          st('Favoris', "L'étoile {{star}} à côté de l'heure marque une entrée importante. Ce bouton n'affiche que les favoris. Seules les entrées étoilées figurent dans la synthèse A3.", '#favorisLogBtn', MC),
          st("Ordre d'affichage", "{{swap_vert}} inverse l'ordre du journal : plus récentes ou plus anciennes en tête.", '#sortLogBtn', MC),
        ],
      },
      {
        id: 'fiches-photos-liens',
        icon: 'groups',
        title: 'Fiches, photos et liens',
        summary: `Les fiches ${adv}, ${host} et Amis, la galerie et les liens externes.`,
        steps: [
          st(`Fiches ${adv}`, `{{add}} **${mode.adv.newLabel}** ouvre une fiche vierge. Si la même personne existe déjà (même nom et prénom, ou même nom et date de naissance), PC-Tac propose d'ouvrir l'existante, de fusionner ou de créer quand même.`, '#view-adversaires .fiche-new-btn', ['#tab-view-adversaires']),
          st(`Fiches ${host}`, `L'onglet {{${mode.host.icon}}} **${host}** fonctionne de la même façon, pour les personnes menacées.`, '#tab-view-otages'),
          st('Forces amies', "Remplissez nom, unité, téléphone et mission, puis **Enregistrer l'ami**. Le tableau en dessous liste les unités engagées.", '#view-amis form, #friend_nom', ['#tab-view-amis']),
          st('Ajouter une photo', "{{add_a_photo}} Donnez un titre, une catégorie, choisissez le fichier puis **Ajouter**. Si la photo porte une position GPS, PC-Tac propose de poser un point sur le plan ; la position n'est jamais gardée dans l'image.", '#photo-form', ['#tab-view-photos']),
          st('La galerie', "Les photos s'affichent ici, filtrables par catégorie. Ouvrir une photo permet de l'agrandir et de l'annoter ({{draw}} Annoter). Une suppression s'annule pendant 10 secondes.", '#photo-board', ['#tab-view-photos']),
          st('Les liens externes', "{{location_on}} Google Maps et {{public}} Google Earth ouvrent la zone dans un outil externe. {{chat}} Tchap et {{forum}} WhatsApp ouvrent la messagerie.", '#view-liens', ['#tab-view-liens']),
        ],
      },
      {
        id: 'carte-points',
        icon: 'place',
        title: 'Le plan et ses points',
        summary: 'Chercher un lieu, poser et gérer des points, régler les calques.',
        steps: [
          st('Rechercher un lieu', "{{search}} **Recherche adresse / coordonnées GPS** : tapez une adresse ou des coordonnées (décimal, DMS ou MGRS) puis Entrée. La carte se centre et pose un repère bleu.", '#plan_btn_search', PLAN),
          st('Ajouter un point', "{{add_location}} **Ajouter un ping** ouvre la roue « Nouveau ping » au centre de la carte. Un appui long (½ s) sur la carte l'ouvre à l'endroit touché.", '#plan_btn_ping', PLAN),
          st('La roue « Nouveau ping »', "Choisissez un type : Adv (rouge), Otage (jaune), Inter (bleu), Oscar (vert) ou Inconnu (gris). {{apps}} **Catalogue** donne toutes les icônes, avec un filtre. Le point est posé et sa roue d'options s'ouvre.", null),
          st("La roue d'options d'un point", "Double appui sur un point : {{edit}} texte, diamètre, icône, couleur, {{lock_open}} verrou, {{my_location}} copie des coordonnées (décimal, DMS et MGRS) et {{delete}} suppression, annulable 10 secondes.", null),
          st('Déplacer un point', "Faites glisser un point : son texte et son cercle suivent. La nouvelle position est enregistrée au relâcher. Un point verrouillé ne bouge pas.", null),
          st('Calques et fond de carte', "{{layers}} **Calques et fond de carte** regroupe le fond, les surimpressions et la vue 3D. Un appui à côté, ou Échap, le referme.", '#plan_btn_layers', PLAN),
          st('Fond Plan IGN', "{{map}} remplace l'image satellite par la carte topographique couleur de l'IGN.", '#plan_btn_topo', CALQUES),
          st('Ombrage LiDAR HD', "{{landslide}} superpose le relief LiDAR de l'IGN. Chaque appui passe au suivant : sol nu (MNT), sursol (MNS), hauteur de végétation (MNH), puis arrêt.", '#plan_btn_lidar', CALQUES),
          st('Courbes de niveau', "{{altitude}} ajoute les courbes de niveau, sur l'image satellite comme sur le Plan IGN.", '#plan_btn_contours', CALQUES),
          st('Noms de rues', "{{signpost}} affiche ou masque les noms de rues et de lieux.", '#plan_btn_labels', CALQUES),
          st('Vue 3D', "{{deployed_code}} incline la carte et affiche le relief et les bâtiments. Un second appui revient à plat, nord en haut.", '#plan_btn_3d', CALQUES),
          st('Plein écran de la carte', "{{fullscreen}} agrandit la carte à tout l'écran. Échap revient à l'affichage normal.", '#plan_btn_fullscreen', PLAN),
          st('Légende', "La légende explique le code couleur des points d'équipe.", '#plan_legend', PLAN),
        ],
      },
      {
        id: 'dessin-mesures',
        icon: 'draw',
        title: 'Dessin et mesures',
        summary: 'Tracer, annoter, mesurer et figer les dessins.',
        steps: [
          st('Ouvrir les outils de dessin', "{{draw}} **Outils de dessin** ouvre le dock. Le refermer arrête l'outil en cours.", '#plan_btn_draw', PLAN),
          st('Choisir un outil', "{{timeline}} main levée, {{horizontal_rule}} ligne droite, {{crop_square}} rectangle, {{circle}} cercle, {{title}} texte libre, {{straighten}} mesure. Un second appui sur l'outil actif le désactive.", '#plan_draw_dock [data-tool]', DESSIN),
          st('Choisir la couleur', "Rouge, jaune, bleu, vert ou blanc : la pastille choisie colore les prochains tracés.", '#plan_draw_color_picker', DESSIN),
          st('Tracer', "À la souris, glissez sur la carte. Au doigt, un réticule apparaît : visez en déplaçant la carte, puis {{add_circle}} **Débuter tracé** et {{check_circle}} **Valider**.", '#plan_draw_dock', DESSIN),
          st('Modifier un dessin', "Un appui sélectionne le dessin et affiche ses poignées pour le déformer. Un double appui ouvre sa roue : texte, épaisseur, remplissage, verrou, suppression. Le nom d'un dessin se fait glisser le long du tracé et pivoter.", null),
          st('Mesurer distance et azimut', "Avec {{straighten}}, posez des points : chaque segment affiche sa distance et son azimut en nord vrai, nord magnétique et millièmes. Le total est précédé de Σ. Une mesure se sélectionne ensuite pour déplacer ses points ou la supprimer.", '#plan_draw_dock [data-tool="measure"]', DESSIN, "Un appui long sur l'outil mesure pose trois anneaux d'engagement autour du centre de la carte."),
          st('Annuler et rétablir', "{{undo}} **Annuler** (Ctrl+Z) et {{redo}} **Rétablir** (Ctrl+Y).", '#plan_draw_undo', DESSIN),
          st('Diamètres', "{{straighten}} affiche ou masque le diamètre écrit sous chaque cercle.", '#plan_draw_diameter_toggle', DESSIN),
          st('Verrou global', "{{lock_open}} fige d'un coup tous les points et dessins : plus de glisser, plus de poignées. Le cadenas passe en {{lock}} jaune. Le choix est gardé au rechargement.", '#plan_draw_lock', DESSIN),
          st('Tout effacer', "{{delete_sweep}} **Effacer tous les dessins**, après confirmation.", '#plan_draw_clear', DESSIN),
        ],
      },
      {
        id: 'outils-plus',
        icon: 'more_horiz',
        title: 'Capture, hors-ligne et traces GPX',
        summary: 'Le tiroir « Plus » : capture, zone hors-ligne, traces GPX.',
        steps: [
          st('Le tiroir « Plus »', "{{more_horiz}} **Plus d'outils** déplie la capture, la zone hors-ligne et les traces GPX.", '#plan_btn_more', PLAN),
          st('Capturer le plan', "{{photo_camera}} compose la carte et ses annotations en une image PNG et la télécharge.", '#plan_btn_capture', PLUS),
          st('Zone hors-ligne', "{{sim_card_download}} : tracez un rectangle sur la zone voulue, vérifiez le nombre de tuiles et le volume, puis confirmez. La carte de cette zone reste disponible sans réseau.", '#plan_btn_aoi', PLUS),
          st('Traces GPX', "{{route}} **Traces GPX importées** ouvre le panneau des traces.", '#plan_btn_gpx', PLUS),
          st('Importer des traces', "{{upload_file}} **Importer un .gpx** accepte plusieurs fichiers d'un coup. Chaque trace reçoit sa couleur et la carte se recadre dessus.", '#plan_gpx_import', GPX),
          st('La liste des traces', "Les traces sont rangées par journée, avec leur heure de début. Sur chaque ligne : la pastille change la couleur, {{visibility}} masque, {{delete}} supprime. Le menu {{more_horiz}} d'un jour agit sur tout le jour.", '#plan_gpx_list', GPX),
          st('Afficher ou masquer tout', "{{visibility}} masque ou réaffiche toutes les traces.", '#plan_gpx_all', GPX),
          st('Colorer les traces', "{{palette}} : une couleur par jour, ou la même couleur pour toutes.", '#plan_gpx_color', GPX),
          st('Rejouer en accéléré', "{{play_circle}} ouvre la lecture : {{pause}} lecture/pause, curseur, vitesse ×0,5 à ×4, temps réel ou progression.", '#plan_gpx_play', GPX),
          st('Tri et journées', "{{tune}} règle l'ordre de la liste et l'heure de début de la journée opérationnelle : une intervention de nuit reste dans le même jour. 0 = jour civil.", '#plan_gpx_settings', GPX),
        ],
      },
      {
        id: 'suivi-temps-reel-tchap',
        icon: 'share_location',
        title: 'Suivi des équipes (Tchap)',
        summary: 'Voir en direct la position des équipiers sur la carte.',
        steps: [
          st('Ouvrir le panneau', "{{share_location}} **Géoloc équipe (Tchap)** ouvre le panneau. La pastille indique l'état : grise à l'arrêt, jaune en connexion, verte à jour, rouge hors réseau.", '#tl_toggle', PLAN),
          st('Le salon Tchap', "Indiquez l'identifiant du salon. Ce doit être un **Forum non chiffré** : un salon chiffré est refusé avec un avertissement.", '#tl_room', TCHAP),
          st('Se connecter', "**Se connecter via ProConnect** affiche un lien et un code : ouvrez le lien, saisissez le code. La session se renouvelle ensuite seule, même après un rechargement.", '#tl_oidc', TCHAP, "En repli, « Token manuel » accepte un jeton collé à la main ; il n'est pas renouvelé et expire vite."),
          st('État de la connexion', "La ligne d'état et le journal en dessous indiquent chaque étape : Connexion…, Connecté, À jour.", '#tl_status', TCHAP),
          st('Les équipiers', "Chaque équipier apparaît sur la carte avec sa fonction et son nom. Dans la liste, choisissez sa fonction, suivez-le en direct ou centrez un groupe. **Lot** affecte une fonction à plusieurs équipiers d'un coup.", '#tl_ops', TCHAP, "Sans nouvelle position depuis six minutes, un équipier reste affiché en gris « perdu depuis N min ». « Retirer » l'enlève de votre écran."),
          st('Centrer', "**Centrer** recadre la carte sur toutes les équipes visibles.", '#tl_center', TCHAP),
          st('Arrêter', "**Stop** coupe le suivi et efface les marqueurs. Sans Stop, le suivi reprend seul au rechargement. Pendant le suivi, l'écran reste allumé.", '#tl_stop', TCHAP),
        ],
      },
      {
        id: 'sauvegarde-archive-export',
        icon: 'save',
        title: 'Sauvegarde, archive et PDF',
        summary: "Sauvegarde automatique, archive, passerelle OI, PDF et remise à zéro.",
        steps: [
          st('Sauvegarde automatique', "Il n'y a pas de bouton Enregistrer : chaque entrée, fiche, photo, point ou dessin est écrit aussitôt sur l'appareil, et reste disponible hors réseau.", null),
          st('Exporter une archive', "{{archive}} télécharge toute l'opération dans un seul fichier .pctac.zip (données, photos, traces). Le nom du fichier ne porte jamais de nom de personne.", '#exportJsonDockBtn', DOCK),
          st('Importer une archive', "{{unarchive}} restaure une archive .pctac.zip après confirmation. Elle remplace l'opération en cours ; les traces GPX, elles, sont fusionnées.", '#importJsonDockBtn', DOCK),
          st("Importer depuis l'OI", "{{move_to_inbox}} reprend les adversaires (avec photo), les photos et la carto (carroyage, épingles, dessins) depuis une archive .oi.zip de l'OI. Les fiches saisies au PC ne sont jamais écrasées ; un réimport remplace seulement ce qui vient de l'OI.", '#importOiDockBtn', DOCK),
          st('Générer le PDF', `{{picture_as_pdf}} crée le rapport de l'opération : complet en A4, ou synthèse en A3. Choisissez le thème clair pour imprimer, sombre pour projeter.`, '#previewPdfDockBtn', DOCK),
          st('Tout réinitialiser', "{{delete_forever}} ouvre « RESET COMPLET ». **Exporter l'archive puis effacer** sauvegarde d'abord et n'efface que si l'archive est enregistrée. **Effacer sans archive** supprime tout, définitivement.", '#resetDataDockBtn', DOCK),
        ],
      },
    ],
  };
}
