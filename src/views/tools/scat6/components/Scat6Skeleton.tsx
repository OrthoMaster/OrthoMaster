import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Spacings from '../../../../../constants/Spacings';
import { SCAT, useScat6Layout, useScat6PagePadding } from '../scat6Theme';

/**
 * Squelettes de chargement de l'espace SCAT6 : la forme de l'écran s'affiche tout de suite
 * (en-tête bleu, cartes, lignes), en pulsation douce, à la place d'un indicateur au centre.
 * Une seule animation par squelette, partagée par toutes ses formes (contexte).
 */

const PulseContext = createContext<Animated.AnimatedInterpolation<number> | null>(null);

const PulseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [value]);
  const opacity = value.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  return <PulseContext.Provider value={opacity}>{children}</PulseContext.Provider>;
};

/** Forme grise (ou blanche translucide sur l'en-tête bleu) qui pulse. */
const Bone: React.FC<{ style?: StyleProp<ViewStyle>; light?: boolean }> = ({ style, light }) => {
  const opacity = useContext(PulseContext) ?? 1;
  return <Animated.View style={[styles.bone, light && styles.boneLight, { opacity }, style]} />;
};

/** Bande bleue à la place de Scat6Header (mêmes hauteurs et marges, zone sûre comprise). */
const HeaderSkeleton: React.FC<{ back?: boolean }> = ({ back = true }) => {
  const insets = useSafeAreaInsets();
  const { compact } = useScat6Layout();
  return (
    <View
      style={[
        styles.header,
        { paddingTop: Spacings.sm + insets.top, minHeight: (compact ? 72 : 100) + insets.top },
        compact && { paddingHorizontal: Spacings.md },
      ]}
    >
      {back && <Bone light style={styles.headerBack} />}
      <View style={styles.flex}>
        <Bone light style={{ width: '55%', height: compact ? 20 : 24 }} />
        <Bone light style={{ width: '35%', height: 12, marginTop: 8 }} />
      </View>
    </View>
  );
};

/** Carte blanche contenant quelques lignes de texte. */
const CardSkeleton: React.FC<{ lines?: number; title?: boolean; height?: number; style?: StyleProp<ViewStyle> }> = ({
  lines = 3,
  title = true,
  height,
  style,
}) => (
  <View style={[styles.card, height ? { height } : null, style]}>
    {title && <Bone style={{ width: '40%', height: 16, marginBottom: 6 }} />}
    {Array.from({ length: lines }, (_, i) => (
      <Bone key={i} style={{ width: i === lines - 1 ? '60%' : '100%', height: 11 }} />
    ))}
  </View>
);

/** Lignes d'une liste (patients, examens) : pastille ronde, deux lignes de texte. */
export const Scat6ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <PulseProvider>
    <View style={styles.list}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, i < rows - 1 && styles.rowLine]}>
          <Bone style={styles.avatar} />
          <View style={[styles.flex, { gap: 8 }]}>
            <Bone style={{ width: '50%', height: 13 }} />
            <Bone style={{ width: '80%', height: 10 }} />
          </View>
        </View>
      ))}
    </View>
  </PulseProvider>
);

/** Corps de la liste des patients : 3 tuiles, recherche, cartes. */
export const Scat6PatientsSkeleton: React.FC = () => {
  const { compact } = useScat6Layout();
  return (
    <PulseProvider>
      <View style={styles.stack}>
        <View style={styles.tiles}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.card, styles.tile]}>
              <Bone style={{ width: compact ? 28 : 40, height: 22, alignSelf: compact ? 'center' : 'flex-start' }} />
              <Bone style={{ width: '70%', height: 10, alignSelf: compact ? 'center' : 'flex-start' }} />
            </View>
          ))}
        </View>
        <Bone style={styles.search} />
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.card, styles.patientCard]}>
            <Bone style={styles.avatarLarge} />
            <View style={[styles.flex, { gap: 8 }]}>
              <Bone style={{ width: '55%', height: 16 }} />
              <Bone style={{ width: '75%', height: 11 }} />
              <Bone style={{ width: '40%', height: 18, borderRadius: 9 }} />
            </View>
          </View>
        ))}
      </View>
    </PulseProvider>
  );
};

type PageVariant = 'patient' | 'report' | 'rts' | 'exam' | 'space';

/**
 * Écran entier en chargement : en-tête + corps selon l'écran.
 *  - patient : 4 cartes « nouvel examen », graphique, historique
 *  - report  : bannière, tableau des scores, détails
 *  - rts     : étapes du suivi
 *  - exam    : barre d'étape, questions
 *  - space   : arrivée dans l'espace (liste des patients)
 */
export const Scat6PageSkeleton: React.FC<{ variant: PageVariant }> = ({ variant }) => {
  const { compact } = useScat6Layout();
  const { pagePadding } = useScat6PagePadding();
  const body = (() => {
    switch (variant) {
      case 'patient':
        return (
          <>
            <View style={styles.kinds}>
              {[0, 1, 2, 3].map((i) => (
                <Bone key={i} style={[styles.kind, compact ? styles.kindHalf : styles.kindQuarter]} />
              ))}
            </View>
            <Bone style={{ width: 140, height: 18, marginTop: Spacings.md }} />
            <CardSkeleton lines={4} height={180} />
            <Bone style={{ width: 120, height: 18, marginTop: Spacings.md }} />
            <Scat6ListSkeletonInner rows={4} />
          </>
        );
      case 'report':
        return (
          <>
            <View style={[styles.card, styles.banner]}>
              <Bone style={styles.bannerIcon} />
              <View style={[styles.flex, { gap: 8 }]}>
                <Bone style={{ width: '60%', height: 20 }} />
                <Bone style={{ width: '85%', height: 11 }} />
                <Bone style={{ width: '45%', height: 11 }} />
              </View>
            </View>
            <CardSkeleton lines={9} />
            <CardSkeleton lines={4} />
          </>
        );
      case 'rts':
        return (
          <>
            <CardSkeleton lines={2} title={false} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <View key={i} style={[styles.card, styles.step]}>
                <Bone style={styles.stepDot} />
                <View style={[styles.flex, { gap: 8 }]}>
                  <Bone style={{ width: '60%', height: 15 }} />
                  <Bone style={{ width: '90%', height: 10 }} />
                </View>
              </View>
            ))}
          </>
        );
      case 'exam':
        return (
          <>
            <Bone style={{ width: 180, height: 22 }} />
            <CardSkeleton lines={2} title={false} />
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.card, { gap: 10 }]}>
                <Bone style={{ width: '70%', height: 13 }} />
                <View style={styles.answers}>
                  <Bone style={styles.answer} />
                  <Bone style={styles.answer} />
                </View>
              </View>
            ))}
          </>
        );
      default:
        return <Scat6PatientsSkeleton />;
    }
  })();

  return (
    <PulseProvider>
      <View style={styles.page}>
        <HeaderSkeleton back={variant !== 'space'} />
        <View style={[styles.stack, pagePadding, { paddingBottom: 0 }]}>{body}</View>
      </View>
    </PulseProvider>
  );
};

/** Liste sans son propre contexte (dans une page qui en a déjà un). */
const Scat6ListSkeletonInner: React.FC<{ rows: number }> = ({ rows }) => (
  <View style={styles.list}>
    {Array.from({ length: rows }, (_, i) => (
      <View key={i} style={[styles.row, i < rows - 1 && styles.rowLine]}>
        <View style={[styles.flex, { gap: 8 }]}>
          <Bone style={{ width: '45%', height: 13 }} />
          <Bone style={{ width: '75%', height: 10 }} />
        </View>
        <Bone style={{ width: 70, height: 20, borderRadius: 10 }} />
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  page: {
    flex: 1,
    backgroundColor: SCAT.page,
    overflow: 'hidden',
  },
  stack: {
    gap: Spacings.md,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  bone: {
    backgroundColor: '#E3E9F1',
    borderRadius: 6,
  },
  boneLight: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },

  /* ---- En-tête ---- */
  header: {
    backgroundColor: SCAT.blue,
    paddingHorizontal: Spacings.lg,
    paddingBottom: Spacings.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.sm,
  },
  headerBack: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },

  /* ---- Cartes ---- */
  card: {
    backgroundColor: SCAT.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SCAT.line,
    padding: Spacings.md,
    gap: 8,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacings.sm,
  },
  tile: {
    flex: 1,
  },
  search: {
    height: 46,
    borderRadius: 14,
  },
  patientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarLarge: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  list: {
    backgroundColor: SCAT.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SCAT.line,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
    padding: Spacings.md,
  },
  rowLine: {
    borderBottomWidth: 1,
    borderBottomColor: '#F0F3F7',
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.md,
  },
  kind: {
    height: 150,
    borderRadius: 18,
  },
  kindHalf: {
    width: '47%',
    flexGrow: 1,
  },
  kindQuarter: {
    width: '22%',
    flexGrow: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
  },
  bannerIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
  },
  stepDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  answers: {
    flexDirection: 'row',
    gap: Spacings.xs,
  },
  answer: {
    flex: 1,
    height: 40,
    borderRadius: 20,
  },
});
