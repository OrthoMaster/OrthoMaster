import { useEffect, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions } from 'react-native';

import Colors from '../../../../constants/Colors';
import Spacings from '../../../../constants/Spacings';
import { useFloatingTabBarInset } from '../../../component/booking/FloatingTabBar';

/**
 * Couleurs de l'espace SCAT6 : le bleu de l'en-tête Outils (Colors.blue), décliné.
 * Fond de page clair : l'examen se fait au cabinet, l'écran doit rester lisible à distance.
 */
export const SCAT = {
  /* ---- Bleu Outils ---- */
  blue: Colors.blue,
  /** Tranche des cartes 3D et texte bleu sur fond clair (contraste ≥ 4.5:1 sur blanc). */
  blueDark: '#3B72B9',
  blueInk: Colors.blueDark2,
  blueSoft: '#E8F1FC',
  blueLine: '#C9DCF4',

  /* ---- Page ---- */
  page: '#F3F6FA',
  card: Colors.white,
  line: '#E1E8F0',
  text: Colors.text,
  muted: '#6B7385',
  faint: '#9AA2B5',

  /* ---- États ---- */
  success: '#2E8B57',
  successSoft: '#E6F4EC',
  warning: '#B26A00',
  warningSoft: '#FFF4DE',
  warningLine: '#F5C46B',
  danger: Colors.danger,
  dangerDark: '#B71C1C',
  dangerSoft: '#FDECEA',
  /** « Non » des questions Oui / Non : une couleur à part du bleu du « Oui ». */
  violet: '#7E68B5',
  violetDark: '#5D4A93',
  /** Brouillon : orange de l'application. */
  draft: Colors.primary,
  draftSoft: Colors.primaryLightBackground,
};

/** Sévérité d'un symptôme 0 → 6 : du blanc au bleu foncé (le rouge reste réservé aux alertes). */
export const SEVERITY_COLORS = ['#FFFFFF', '#DCE9FA', '#BBD4F4', '#8FB8EC', '#5C96DF', '#3B72B9', '#24508F'];
export const SEVERITY_TEXT = [SCAT.muted, SCAT.blueInk, SCAT.blueInk, SCAT.blueInk, '#FFFFFF', '#FFFFFF', '#FFFFFF'];

export const IS_WEB = Platform.OS === 'web';

/** Largeur de la barre latérale de l'application (AppTab.web) : le contenu est le reste. Mobile : pas de barre. */
export const WEB_SIDEBAR_WIDTH = IS_WEB ? 200 : 0;

/** En dessous : mise en page « téléphone » (éléments empilés, libellés au-dessus des réponses). */
export const COMPACT_WIDTH = 600;

/** Largeur disponible pour le contenu (fenêtre moins la barre latérale web) et mode compact. */
export const useScat6Layout = () => {
  const { width } = useWindowDimensions();
  const contentWidth = width - WEB_SIDEBAR_WIDTH;
  return { contentWidth, compact: contentWidth < COMPACT_WIDTH };
};
/** Colonne de lecture des pages (listes, fiches). */
export const PAGE_MAX_WIDTH = 1120;
/** Hauteur de la barre d'onglets flottante + marges, à laisser libre en bas des pages. */
export const TAB_BAR_SPACE = 66 + 16 * 2;

export const FONTS = {
  title: 'Poppins-Bold',
  medium: 'Poppins-Medium',
  regular: 'Poppins-Regular',
  body: 'Roboto',
};

/**
 * Marges des pages avec la barre d'onglets flottante : réduites sur téléphone, et en bas la place
 * de la barre (zone sûre comprise : barre d'accueil de l'iPhone).
 */
export const useScat6PagePadding = () => {
  const { compact } = useScat6Layout();
  const barSpace = useFloatingTabBarInset();
  const bottom = Math.max(barSpace, TAB_BAR_SPACE);
  return {
    pagePadding: {
      paddingHorizontal: compact ? Spacings.md : Spacings.lg,
      paddingTop: compact ? Spacings.md : Spacings.lg,
      paddingBottom: bottom + Spacings.lg,
    },
    /** Flèche « défiler vers le bas » : au-dessus de la barre d'onglets. */
    arrowBottom: bottom + Spacings.xs,
  };
};

/**
 * Mobile : clavier ouvert ? Les barres fixées en bas (onglets flottants, actions de l'examen) se masquent :
 * sur Android la fenêtre se redimensionne et elles remonteraient par-dessus le champ en cours de saisie.
 */
export const useKeyboardOpen = () => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
};
