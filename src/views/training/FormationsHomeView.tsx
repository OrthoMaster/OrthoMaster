/**
 * Accueil de l'onglet Formations (mobile et web) : trois entrées.
 *  - E-learning → Mes formations (training-list)
 *  - Tutorat    → espace rendez-vous experts (booking), si le module est activé (Voyager : system.booking)
 *  - Diplôme    → pré-inscription au Diplôme Pharmacie (training-diploma)
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  Pressable,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  StatusBar,
  Platform,
  Dimensions,
  ImageSourcePropType,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';

import Colors from '../../../constants/Colors';
import Spacings from '../../../constants/Spacings';

import { getExpertRequests, getMyBookingSetup } from '../../services/v2/BookingService';
import { useAppFeatures } from '../../hooks/useAppFeatures';
import { EXPERT_REQUESTS_KEY } from '../booking/requests/RequestsView';
import { DIPLOMA_COLOR, DIPLOMA_COLOR_DARK } from './DiplomaView';

const IS_WEB = Platform.OS === 'web';
/** En-tête vert foncé, pour ne pas se confondre avec la carte E-learning (vert clair). */
const HEADER_COLOR = Colors.lgreenDark;
const isTablet = !IS_WEB && Dimensions.get('window').width >= 768;

/** Hauteur de la tranche : la face s'enfonce d'autant quand on appuie. */
const PRESS_DEPTH = 5;

/** Illustrations 3D hébergées sur S3 : modifiables sans nouvelle version de l'application. */
const ILLUSTRATION_BASE = 'https://content-orthomaster-prod.s3.eu-west-1.amazonaws.com/application-data/settings/formations';
const ILLUSTRATIONS = {
  elearning: { uri: `${ILLUSTRATION_BASE}/elearning.png` },
  tutorat: { uri: `${ILLUSTRATION_BASE}/tutorat.png` },
  diplome: { uri: `${ILLUSTRATION_BASE}/diplome.png` },
};

/** Part de la hauteur de l'illustration qui dépasse au-dessus de la carte. */
const POP_RATIO = 0.4;
const FACE_PADDING = Spacings.md;

/** Web : cartes centrées et limitées en largeur (comme sur mobile). */
const WEB_CARD_MAX_WIDTH = 640;
/**
 * Web, grand écran : deux cartes par ligne, la troisième centrée sur la ligne suivante ;
 * les trois ont la même largeur. En dessous de cette largeur utile : une colonne.
 */
const WEB_TWO_UP_CARD_MIN = 440;

/**
 * Animation de l'illustration, différente pour chaque carte : lente et discrète.
 *  - float  : flotte de haut en bas
 *  - sway   : se balance légèrement
 *  - breathe: grossit et rétrécit doucement
 */
type Motion = 'float' | 'sway' | 'breathe';

const useIllustrationMotion = (motion: Motion, active: boolean) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Ne bouge qu'une fois l'illustration affichée.
    if (!active) return;
    const half = motion === 'float' ? 2400 : motion === 'sway' ? 2800 : 3200;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: !IS_WEB }),
        Animated.timing(progress, { toValue: 0, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: !IS_WEB }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [motion, progress, active]);

  if (motion === 'float') {
    return [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }];
  }
  if (motion === 'sway') {
    return [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) }];
  }
  return [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }];
};

/**
 * Chargement des illustrations :
 *  - pending : squelette qui pulse à la place de l'image (texte et carte déjà utilisables)
 *  - loaded  : l'image apparaît en fondu + léger zoom, puis son animation démarre
 *  - error   : squelette fixe (sans pulsation), la carte reste utilisable
 */
type IllustrationStatus = 'pending' | 'loaded' | 'error';
type IllustrationKey = keyof typeof ILLUSTRATIONS;

/**
 * Les trois illustrations apparaissent ensemble ; passé ce délai, chacune apparaît
 * dès qu'elle est chargée, pour ne pas attendre la plus lente.
 */
const REVEAL_TOGETHER_TIMEOUT = 1500;
const REVEAL_DURATION = 250;

/** Pulsation du squelette, commune aux trois cartes (elles pulsent en même temps). */
const useSkeletonPulse = (active: boolean) => {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: !IS_WEB }),
        Animated.timing(pulse, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: !IS_WEB }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  return pulse;
};

/**
 * Disposition de la carte :
 *  - row         : illustration à gauche, texte à droite (mobile)
 *  - row-reverse : texte à gauche, illustration à droite (mobile, E-learning)
 */
type CardLayout = 'row' | 'row-reverse';

interface EntryCardProps {
  title: string;
  description: string;
  illustration: ImageSourcePropType;
  face: string;
  edge: string;
  badge?: number;
  layout: CardLayout;
  motion: Motion;
  /** Part de la hauteur de l'illustration au-dessus de la carte (POP_RATIO par défaut). */
  popRatio?: number;
  /** État de chargement de l'illustration. */
  status: IllustrationStatus;
  /** true : l'illustration chargée peut apparaître (les trois sont prêtes, ou délai dépassé). */
  canReveal: boolean;
  /** Pulsation partagée du squelette. */
  pulse: Animated.Value;
  onImageLoad: () => void;
  onImageError: () => void;
  onPress: () => void;
  style?: any;
}

const EntryCard: React.FC<EntryCardProps> = ({
  title, description, illustration, face, edge, badge, layout, motion, popRatio = POP_RATIO,
  status, canReveal, pulse, onImageLoad, onImageError, onPress, style,
}) => {
  const revealed = status === 'loaded' && canReveal;
  const motionTransform = useIllustrationMotion(motion, revealed);

  // Apparition de l'image : fondu + léger zoom ; le squelette disparaît en même temps.
  const reveal = useRef(new Animated.Value(0)).current;
  // Le squelette reste monté pendant le fondu, puis est retiré.
  const [skeletonGone, setSkeletonGone] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    Animated.timing(reveal, {
      toValue: 1,
      duration: REVEAL_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: !IS_WEB,
    }).start(({ finished }) => {
      if (finished) setSkeletonGone(true);
    });
  }, [revealed, reveal]);

  const imageScale = reveal.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  const skeletonOpacity = status === 'error'
    ? 0.5
    : Animated.multiply(
      pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
      reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
    );

  const press = useRef(new Animated.Value(0)).current;

  const animatePress = (toValue: number) => {
    Animated.timing(press, { toValue, duration: 90, useNativeDriver: !IS_WEB }).start();
  };

  const translateY = press.interpolate({ inputRange: [0, 1], outputRange: [0, PRESS_DEPTH] });

  // La hauteur de l'illustration dépend de la largeur de la carte (40 %) : mesurée au rendu.
  // Une marge en % se calcule sur la largeur du parent, pas sur la hauteur de l'image.
  const [size, setSize] = useState(0);
  const pop = Math.round(size * popRatio);

  return (
    <Pressable
      // Place au-dessus de la carte pour la partie de l'illustration qui dépasse.
      style={[styles.cardWrapper, style, { marginTop: pop }]}
      onPress={onPress}
      onPressIn={() => animatePress(1)}
      onPressOut={() => animatePress(0)}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={[styles.cardEdge, { backgroundColor: edge }]}>
        <Animated.View
          style={[
            styles.cardFace,
            layout === 'row-reverse' && styles.cardFaceReverse,
            { backgroundColor: face, transform: [{ translateY }] },
          ]}
        >
          {/* Illustration 3D sur 40 % de la largeur ; 40 % de sa hauteur dépasse du haut de la carte. */}
          <View
            style={[
              styles.illustrationBox,
              { marginTop: -(pop + FACE_PADDING), opacity: size ? 1 : 0 },
            ]}
            onLayout={(e) => {
              const next = Math.round(e.nativeEvent.layout.height);
              if (next !== size) setSize(next);
            }}
          >
            {/* Squelette à la place de l'image tant qu'elle n'est pas affichée. */}
            {!skeletonGone && (
              <Animated.View
                pointerEvents="none"
                style={[styles.skeleton, { opacity: skeletonOpacity }]}
              />
            )}
            {status !== 'error' && (
              // L'image se charge masquée (opacité 0), puis apparaît.
              <Animated.View style={[styles.illustration, { opacity: reveal, transform: [{ scale: imageScale }] }]}>
                <Animated.View style={[styles.illustration, { transform: motionTransform }]}>
                  <Image
                    source={illustration}
                    style={styles.illustration}
                    resizeMode="contain"
                    onLoad={onImageLoad}
                    onError={onImageError}
                  />
                </Animated.View>
              </Animated.View>
            )}
          </View>

          <View style={styles.texts}>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1}>{title}</Text>
              {!!badge && badge > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
                </View>
              )}
            </View>
            <Text style={styles.description} numberOfLines={3}>{description}</Text>
          </View>
        </Animated.View>
      </View>
    </Pressable>
  );
};

export const FormationsHomeView = ({ navigation }) => {

  // Barre d'onglets visible : l'espace rendez-vous (Tutorat) la masque en entrant.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web') navigation.getParent()?.setOptions({ tabBarStyle: { display: 'flex' } });
      // Heure, batterie… en blanc. <StatusBar> ne se réapplique pas au retour sur l'écran
      // (l'espace rendez-vous les passe en sombre) : on le refait à chaque prise de focus.
      if (Platform.OS !== 'web') {
        StatusBar.setBarStyle('light-content', true);
        if (Platform.OS === 'android') StatusBar.setBackgroundColor(HEADER_COLOR, true);
      }
    }, [navigation])
  );

  /* ---- Tutorat : seulement si le module est activé (Voyager : system.booking) ---- */
  const { booking: bookingEnabled } = useAppFeatures();

  /* ---- Tutorat : texte selon le rôle, pastille des demandes en attente (expert) ---- */
  const { data: bookingSetup } = useQuery({
    queryKey: ['booking', 'me'],
    queryFn: () => getMyBookingSetup(),
    staleTime: 60 * 1000,
    enabled: bookingEnabled,
  });
  const isExpert = bookingSetup?.is_expert === true;
  // Même requête que l'onglet Demandes : le chiffre suit la liste sans appel en plus.
  const { data: expertRequests } = useQuery({
    queryKey: EXPERT_REQUESTS_KEY,
    queryFn: async () => {
      const result = await getExpertRequests();
      if (!result) throw new Error('requests');
      return result;
    },
    enabled: bookingEnabled && isExpert,
  });
  const pendingRequests = expertRequests?.pending.length ?? 0;

  /* ---- Illustrations : squelette, puis apparition des trois ensemble ---- */
  const [imageStatus, setImageStatus] = useState<Record<IllustrationKey, IllustrationStatus>>({
    elearning: 'pending',
    tutorat: 'pending',
    diplome: 'pending',
  });
  const setStatus = useCallback((key: IllustrationKey, status: IllustrationStatus) => {
    // Un onLoad répété (image déjà affichée) ne change rien.
    setImageStatus((prev) => (prev[key] === status ? prev : { ...prev, [key]: status }));
  }, []);
  // Seulement les cartes affichées : sans Tutorat, son illustration n'est jamais chargée.
  const allSettled = (Object.keys(imageStatus) as IllustrationKey[])
    .filter((key) => key !== 'tutorat' || bookingEnabled)
    .every((key) => imageStatus[key] !== 'pending');
  const anyPending = !allSettled;

  const [revealTimedOut, setRevealTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setRevealTimedOut(true), REVEAL_TOGETHER_TIMEOUT);
    return () => clearTimeout(timer);
  }, []);
  const canReveal = allSettled || revealTimedOut;

  const pulse = useSkeletonPulse(anyPending);

  const illustrationProps = (key: IllustrationKey) => ({
    illustration: ILLUSTRATIONS[key],
    status: imageStatus[key],
    canReveal,
    pulse,
    onImageLoad: () => setStatus(key, 'loaded'),
    onImageError: () => setStatus(key, 'error'),
  });

  // Web : largeur utile mesurée ; deux cartes par ligne quand deux cartes assez larges y tiennent.
  const [bodyWidth, setBodyWidth] = useState(0);
  const usable = bodyWidth - Spacings.lg * 2;
  // Seulement avec 3 cartes (Tutorat activé) : à 2 cartes, une colonne centrée (pas de ligne à moitié vide).
  const twoUp = IS_WEB && bookingEnabled && usable >= WEB_TWO_UP_CARD_MIN * 2 + Spacings.lg;
  const cardStyle = !IS_WEB
    ? null
    : twoUp
      ? { width: Math.min(WEB_CARD_MAX_WIDTH, Math.floor((usable - Spacings.lg) / 2)) }
      : styles.cardWeb;
  // Mobile et web : côte à côte, E-learning et Diplôme inversées (texte à gauche).

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={HEADER_COLOR} />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Formations</Text>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={[styles.content, IS_WEB && styles.contentWebCentered, twoUp && styles.contentTwoUp]}
        onLayout={(e) => setBodyWidth(e.nativeEvent.layout.width)}
        showsVerticalScrollIndicator={false}
      >
        <EntryCard
          title="E-learning"
          description="Vos formations en ligne, à suivre à votre rythme."
          {...illustrationProps('elearning')}
          face={Colors.lgreen}
          edge={Colors.lgreenDark}
          layout="row-reverse"
          motion="float"
          onPress={() => navigation.navigate('training-list')}
          style={cardStyle}
        />
        {bookingEnabled && (
        <EntryCard
          title="Tutorat"
          description={
            isExpert
              ? 'Vos demandes, votre agenda et vos disponibilités.'
              : 'Échangez avec un expert sur un sujet de votre pratique.'
          }
          {...illustrationProps('tutorat')}
          face={Colors.lblue}
          edge={Colors.lblueDark}
          layout="row"
          motion="sway"
          // Mobile : illustration Tutorat un peu plus basse que les autres.
          popRatio={IS_WEB ? POP_RATIO : 0.3}
          badge={pendingRequests}
          onPress={() => navigation.navigate('booking')}
          style={cardStyle}
        />
        )}
        <EntryCard
          title="Diplôme"
          description="Pré-inscription au Diplôme Pharmacie."
          {...illustrationProps('diplome')}
          face={DIPLOMA_COLOR}
          edge={DIPLOMA_COLOR_DARK}
          layout="row-reverse"
          motion="breathe"
          onPress={() => navigation.navigate('training-diploma')}
          style={cardStyle}
        />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEADER_COLOR,
  },
  header: {
    height: IS_WEB || isTablet ? 100 : 60,
    backgroundColor: HEADER_COLOR,
    justifyContent: 'center',
    paddingHorizontal: Spacings.lg,
  },
  // Web : même titre que Diplôme, Mes formations, Médias, Outils, Mon équipe.
  headerTitle: {
    fontSize: IS_WEB ? 28 : 20,
    fontFamily: IS_WEB ? 'Poppins-Bold' : 'Poppins-Medium',
    color: Colors.white,
  },
  body: {
    flex: 1,
    backgroundColor: Colors.darkBackground,
  },
  // Place en haut et entre les cartes pour l'illustration qui dépasse.
  content: {
    padding: Spacings.lg,
    gap: Spacings.lg,
  },

  // Web, grand écran : 2 + 1, la dernière centrée.
  // Web : le bloc de cartes est centré verticalement dans la page (alignContent pour le cas 2 + 1).
  contentWebCentered: {
    flexGrow: 1,
    justifyContent: 'center',
    alignContent: 'center',
  },
  contentTwoUp: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'flex-start',
  },

  /* ---- Carte 3D ---- */
  cardWrapper: {},
  cardWeb: {
    width: '100%',
    maxWidth: WEB_CARD_MAX_WIDTH,
    alignSelf: 'center',
  },
  cardEdge: {
    borderRadius: 16,
    paddingBottom: PRESS_DEPTH,
  },
  cardFace: {
    borderRadius: 16,
    padding: FACE_PADDING,
    // Côté image / côté texte.
    paddingLeft: Spacings.sm,
    paddingRight: Spacings.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.sm,
  },
  cardFaceReverse: {
    flexDirection: 'row-reverse',
    paddingLeft: Spacings.lg,
    paddingRight: Spacings.sm,
  },
  // Carré : l'image (contain) garde ses proportions ; la place est réservée avant le chargement.
  // Marge haute négative (calculée au rendu) : le carré remonte au-dessus de la carte.
  illustrationBox: {
    width: '40%',
    // Carte très large (web sur une colonne, tablette) : l'image ne grossit pas au-delà.
    maxWidth: 220,
    aspectRatio: 1,
    // Calé en haut : 40 % au-dessus de la carte, même si le texte rend la carte plus haute.
    alignSelf: 'flex-start',
  },
  illustration: {
    width: '100%',
    height: '100%',
  },
  // Squelette : carré arrondi blanc translucide, en retrait comme l'image (contain).
  skeleton: {
    position: 'absolute',
    top: '10%',
    left: '10%',
    right: '10%',
    bottom: '10%',
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  texts: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xs,
  },
  title: {
    fontFamily: 'Poppins-Bold',
    fontSize: 20,
    color: Colors.white,
    flexShrink: 1,
  },
  description: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 20,
    color: Colors.white,
    marginTop: Spacings.xxxs,
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: 'Poppins-Bold',
    fontSize: 12,
    color: Colors.white,
  },
});
