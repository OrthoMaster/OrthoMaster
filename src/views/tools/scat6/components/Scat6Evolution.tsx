import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import Spacings from '../../../../../constants/Spacings';
import { episodeIndex, sinceInjuryLabel } from '../../../../scat6/core/injury';
import { COMPARE_DOMAINS, formatScore } from '../../../../scat6/core/scoring';
import { examLabel } from '../../../../scat6/core/content';
import type { Scat6Summary } from '../../../../scat6/core/types';
import type { Scat6AssessmentRow } from '../../../../services/v2/Scat6Service';
import { SCAT, FONTS, useScat6Layout } from '../scat6Theme';
import { Scat6SectionTitle } from './Scat6UI';

/** Domaines suivis dans les graphiques (un graphique par domaine : jamais deux échelles). */
const DOMAINS: (keyof Scat6Summary)[] = ['symptom_count', 'symptom_severity', 'cognitive_total', 'mbess'];

/** Nombre d'examens affichés (axe X) ; « Tous » = null. Au-delà de 10 : un graphique par ligne. */
const RANGES: (number | null)[] = [10, 30, 50, null];
const DEFAULT_RANGE = 10;
const WIDE_AFTER = 10;

const CHART_H = 150;
const PAD = { top: 22, right: 22, bottom: 34, left: 38 };
/** Largeur minimale d'une étiquette de l'axe X : en dessous, on n'en affiche qu'une sur n. */
const LABEL_MIN_W = 64;
const TIP_W = 210;

const examTime = (a: Scat6AssessmentRow) => new Date(a.started_at ?? a.completed_at ?? 0).getTime();
const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';

interface Point {
  uuid: string;
  /** « Après un choc · H+5 », « Re-test · J+2 »… */
  kind: string;
  /** Étiquette courte de l'axe : « H+5 », « J+2 ». */
  label: string;
  date: string;
  value: number | null;
  /** Baseline de référence à cette date (la dernière signée avant l'examen), ou null. */
  ref: { value: number | null; date: string; uuid: string } | null;
  /** Relié au point précédent ? Seulement dans un même choc. */
  connect: boolean;
}

/**
 * Évolution des scores des examens après un choc et re-tests, du plus ancien au plus récent.
 *
 * La baseline n'est pas un point dans le temps mais le repère de comparaison : ligne pointillée
 * horizontale. Chaque examen est comparé à la baseline en vigueur à sa date (la dernière signée avant lui,
 * comme le rapport et le PDF) : une nouvelle baseline fait « marche » à partir de sa date.
 * Le trait des valeurs s'interrompt à chaque nouveau choc. Aucun seuil : valeurs et écarts seulement.
 */
export const Scat6Evolution: React.FC<{
  assessments: Scat6AssessmentRow[];
  /** Ouvre l'examen (même action qu'une ligne de l'historique). */
  onOpen: (uuid: string) => void;
}> = ({ assessments, onOpen }) => {
  const [range, setRange] = useState<number | null>(DEFAULT_RANGE);
  const { compact } = useScat6Layout();
  const [gridWidth, setGridWidth] = useState(0);

  const { exams, baselines, episodes } = useMemo(() => {
    const done = assessments.filter((a) => a.status === 'completed').sort((a, b) => examTime(a) - examTime(b));
    return {
      exams: done.filter((a) => a.exam_kind !== 'baseline'),
      baselines: done.filter((a) => a.exam_kind === 'baseline'),
      episodes: episodeIndex(done),
    };
  }, [assessments]);

  const total = exams.length;
  const shown = range === null ? exams : exams.slice(-range);
  // Baseline en vigueur pour chaque examen affiché : la dernière signée avant lui. Examens antérieurs
  // à toute baseline : la 1re baseline (faite après coup) sert de repère, pour ne pas laisser de vide.
  const refs = shown.map((e) => [...baselines].reverse().find((b) => examTime(b) <= examTime(e)) ?? baselines[0] ?? null);

  // Rien à suivre : il faut un point face à une baseline, ou au moins deux examens.
  if (total === 0 || (total < 2 && !refs[0])) return null;

  const wide = shown.length > WIDE_AFTER;
  // Peu d'examens : 4 graphiques sur une ligne si la place le permet, sinon 2 × 2. Plus de 10 : un par ligne.
  const perRow = wide ? 1 : gridWidth >= 4 * 300 + 3 * Spacings.md ? 4 : gridWidth >= 2 * 250 + Spacings.md ? 2 : 1;
  const chartWidth = gridWidth ? (gridWidth - (perRow - 1) * Spacings.md) / perRow : undefined;

  const pointsFor = (key: keyof Scat6Summary): Point[] =>
    shown.map((e, i) => {
      const prev = shown[i - 1];
      const episode = episodes.get(e.uuid);
      const at = e.started_at ?? e.completed_at;
      const since = episode?.injuryAt ? sinceInjuryLabel(episode.injuryAt, at ?? Date.now()) : null;
      const ref = refs[i];
      return {
        uuid: e.uuid,
        kind: `${examLabel(e.exam_kind)}${since ? ` · ${since}` : ''}`,
        label: since ?? '—',
        date: shortDate(at),
        value: e.summary ? e.summary[key] : null,
        ref: ref ? { value: ref.summary ? ref.summary[key] : null, date: shortDate(ref.started_at ?? ref.completed_at), uuid: ref.uuid } : null,
        connect: !!prev && !!episode && episodes.get(prev.uuid) === episode,
      };
    });

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <View style={styles.headTitle}>
          <Scat6SectionTitle
            title="Évolution"
            hint={
              // Téléphone : le nombre d'examens seulement.
              compact
                ? `${shown.length < total ? `${shown.length} derniers sur ${total}` : total} examen${total > 1 ? 's' : ''}`
                : `${shown.length < total ? `${shown.length} derniers examens sur ${total}` : `${total} examen(s)`} · pointillés verts : baseline de référence (valeur en vert sur l’axe) · survolez ou touchez un point pour le détail`
            }
          />
        </View>
        <RangeFilter range={range} total={total} onChange={setRange} />
      </View>
      <View style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
        {DOMAINS.map((key) => {
          const domain = COMPARE_DOMAINS.find((d) => d.key === key)!;
          return (
            <MiniChart
              key={key}
              width={chartWidth}
              title={domain.label}
              max={domain.max ?? 1}
              higherIsWorse={domain.higherIsWorse}
              points={pointsFor(key)}
              onOpen={onOpen}
            />
          );
        })}
      </View>
    </View>
  );
};

/** 10 · 30 · 50 · Tous. Une option qui montrerait déjà tous les examens est inactive (sauf « Tous »). */
const RangeFilter: React.FC<{ range: number | null; total: number; onChange: (r: number | null) => void }> = ({ range, total, onChange }) => {
  const off = total <= WIDE_AFTER;
  return (
    <View style={[styles.range, off && styles.rangeOff]} accessibilityRole="radiogroup" accessibilityLabel="Nombre d’examens affichés">
      {RANGES.map((r) => {
        const disabled = off || (r !== null && r >= total);
        // L'option active est celle qui correspond à ce qui est affiché.
        const effective = range === null || range >= total ? null : range;
        const selected = !off && effective === r;
        return (
          <Pressable
            key={String(r)}
            disabled={disabled}
            onPress={() => onChange(r)}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            style={({ hovered }: any) => [styles.rangeItem, selected && styles.rangeItemOn, !disabled && !selected && hovered && styles.rangeItemHover]}
          >
            <Text style={[styles.rangeText, selected && styles.rangeTextOn, disabled && styles.rangeTextOff]}>{r === null ? 'Tous' : r}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const signed = (v: number) => (v > 0 ? `+${Math.round(v * 10) / 10}` : `${Math.round(v * 10) / 10}`);

const MiniChart: React.FC<{
  width?: number;
  title: string;
  max: number;
  higherIsWorse: boolean;
  points: Point[];
  onOpen: (uuid: string) => void;
}> = ({ width: cardWidth, title, max, higherIsWorse, points, onOpen }) => {
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  // Le détail suit la souris ; un court délai permet de passer du point au détail (lien « Voir l'examen »).
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const closeSoon = () => {
    keepOpen();
    closeTimer.current = setTimeout(() => setHover(null), 200);
  };
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const known = points.map((p, i) => ({ ...p, i })).filter((p): p is Point & { i: number; value: number } => p.value !== null);
  const last = known[known.length - 1];

  const n = points.length;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = CHART_H - PAD.top - PAD.bottom;
  const step = n > 1 ? plotW / (n - 1) : plotW;
  const x = (i: number) => PAD.left + (n === 1 ? plotW / 2 : i * step);
  const y = (v: number) => PAD.top + plotH - (Math.min(v, max) / max) * plotH;

  // Valeurs : relie deux examens réalisés consécutifs d'un même choc.
  let path = '';
  for (let k = 0; k < known.length; k++) {
    const p = known[k];
    const prev = known[k - 1];
    const linked = !!prev && points.slice(prev.i + 1, p.i + 1).every((q) => q.connect);
    path += `${linked ? 'L' : 'M'}${x(p.i)},${y(p.value)} `;
  }

  // Baseline : un palier par baseline en vigueur, du milieu avant le 1er examen concerné au milieu après le dernier.
  const half = n > 1 ? step / 2 : plotW / 2;
  const edge = (i: number, side: -1 | 1) =>
    Math.min(PAD.left + plotW, Math.max(PAD.left, x(i) + side * (n > 1 ? half : plotW / 2)));
  const refRuns: { from: number; to: number; value: number; date: string }[] = [];
  points.forEach((p, i) => {
    if (!p.ref || p.ref.value === null) return;
    const run = refRuns[refRuns.length - 1];
    if (run && run.to === i - 1 && points[run.to].ref?.uuid === p.ref.uuid) run.to = i;
    else refRuns.push({ from: i, to: i, value: p.ref.value, date: p.ref.date });
  });

  // Valeurs de baseline sur l'axe : la plus récente d'abord ; une plus ancienne trop proche est omise
  // (elle reste lisible dans le détail d'un point).
  const axisRefs: number[] = [];
  [...refRuns].reverse().forEach((r) => {
    if (!axisRefs.some((v) => Math.abs(y(v) - y(r.value)) < 12)) axisRefs.push(r.value);
  });

  // Une étiquette d'axe sur `every`, ancrée sur le dernier examen.
  const every = Math.max(1, Math.ceil(LABEL_MIN_W / Math.max(1, step)));
  const labelled = (i: number) => (n - 1 - i) % every === 0;

  // Point détaillé : survolé (web), sinon touché / cliqué.
  const active = hover ?? pinned;
  const hitHalf = Math.min(28, half);
  const anchor = (i: number) => (n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle');
  const tip = active !== null ? points[active] : null;

  return (
    // Le détail d'un point peut déborder sur le graphique voisin : ce graphique passe au-dessus.
    <View style={[styles.chart, cardWidth ? { width: cardWidth, flexGrow: 0, flexBasis: 'auto' } : null, active !== null && { zIndex: 5 }]}>
      <Text style={styles.chartTitle}>{title}</Text>
      <Text style={styles.chartSub}>
        {last ? `Dernier : ${formatScore(last.value)} (${last.label}, ${last.date})` : 'non réalisé'}
        {last?.ref && last.ref.value !== null ? ` · baseline ${formatScore(last.ref.value)}` : ''}
        {` · ${higherIsWorse ? 'plus bas' : 'plus haut'} = mieux`}
      </Text>
      <View onLayout={onLayout} style={{ height: CHART_H }}>
        {width > 0 && (
          <Svg width={width} height={CHART_H}>
            {/* Axe : 0 et maximum seulement, discrets. */}
            <Line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke={SCAT.line} strokeWidth={1} />
            <Line x1={PAD.left} x2={width - PAD.right} y1={y(max)} y2={y(max)} stroke={SCAT.line} strokeWidth={1} strokeDasharray="2 4" />
            {!axisRefs.some((v) => Math.abs(y(v) - y(0)) < 12) && (
              <SvgText x={PAD.left - 6} y={y(0) + 4} fontSize={11} fill={SCAT.muted} textAnchor="end" fontFamily="Roboto">
                0
              </SvgText>
            )}
            {!axisRefs.some((v) => Math.abs(y(v) - y(max)) < 12) && (
              <SvgText x={PAD.left - 6} y={y(max) + 4} fontSize={11} fill={SCAT.muted} textAnchor="end" fontFamily="Roboto">
                {max}
              </SvgText>
            )}

            {/* Baseline(s) de référence : pointillés horizontaux ; leur valeur sur l'axe, en vert (jamais sur les points). */}
            {refRuns.map((r, k) => (
              <Line key={k} x1={edge(r.from, -1)} x2={edge(r.to, 1)} y1={y(r.value)} y2={y(r.value)} stroke={SCAT.success} strokeWidth={1.75} strokeDasharray="6 5" />
            ))}
            {axisRefs.map((v) => (
              <SvgText key={`v${v}`} x={PAD.left - 6} y={y(v) + 4} fontSize={11} fontWeight="bold" fill={SCAT.success} textAnchor="end" fontFamily="Roboto">
                {formatScore(v)}
              </SvgText>
            ))}

            {path && <Path d={path} stroke={SCAT.blue} strokeWidth={2} fill="none" strokeLinejoin="round" />}
            {known.map((p) => {
              const on = p.i === active;
              const r = on ? 6 : n > 30 ? 3 : 4.5;
              return (
                <Circle
                  key={p.i}
                  cx={x(p.i)}
                  cy={y(p.value)}
                  r={r}
                  fill={on ? SCAT.blueDark : SCAT.blue}
                  stroke={SCAT.card}
                  strokeWidth={n > 30 && !on ? 1 : 2}
                />
              );
            })}
            {points.map((p, i) =>
              labelled(i) ? (
                <React.Fragment key={i}>
                  <SvgText x={x(i)} y={CHART_H - 18} fontSize={11} fill={i === active ? SCAT.text : SCAT.muted} textAnchor={anchor(i)} fontFamily="Roboto">
                    {p.label}
                  </SvgText>
                  <SvgText x={x(i)} y={CHART_H - 5} fontSize={10} fill={SCAT.faint} textAnchor={anchor(i)} fontFamily="Roboto">
                    {p.date}
                  </SvgText>
                </React.Fragment>
              ) : null
            )}
          </Svg>
        )}
        {/* Zones de survol / clic, plus larges que les points. */}
        {width > 0 &&
          points.map((p, i) => (
            <Pressable
              key={i}
              {...({
                onHoverIn: () => {
                  keepOpen();
                  setHover(i);
                },
                onHoverOut: closeSoon,
              } as any)}
              onPress={() => setPinned(pinned === i ? null : i)}
              accessibilityLabel={`${title}, ${p.kind} ${p.date} : ${p.value === null ? 'non réalisé' : formatScore(p.value)}`}
              style={[styles.hit, { left: x(i) - hitHalf, width: 2 * hitHalf }]}
            />
          ))}

        {/* Détail du point survolé / touché : valeur, écart à la baseline, lien vers l'examen. */}
        {tip && active !== null && width > 0 && (
          <View
            {...({ onMouseEnter: keepOpen, onMouseLeave: closeSoon } as any)}
            style={[
              styles.tip,
              {
                left: Math.min(width - TIP_W, Math.max(0, x(active) - TIP_W / 2)),
                ...(tip.value !== null && y(tip.value) > CHART_H / 2 ? { bottom: CHART_H - y(tip.value) + 12 } : { top: (tip.value !== null ? y(tip.value) : PAD.top) + 12 }),
              },
            ]}
          >
            <View style={styles.tipHead}>
              <Text style={styles.tipKind} numberOfLines={1}>
                {tip.kind}
              </Text>
              <Pressable
                onPress={() => {
                  setPinned(null);
                  setHover(null);
                }}
                accessibilityLabel="Fermer"
                hitSlop={8}
              >
                <Ionicons name="close" size={16} color={SCAT.muted} />
              </Pressable>
            </View>
            <Text style={styles.tipDate}>{tip.date}</Text>
            <Text style={styles.tipValue}>
              {tip.value === null ? 'non réalisé' : formatScore(tip.value)}
              {tip.value !== null && tip.ref && tip.ref.value !== null ? (
                <Text
                  style={[
                    styles.tipDelta,
                    tip.value !== tip.ref.value &&
                      ((tip.value > tip.ref.value) !== higherIsWorse ? styles.tipDeltaBetter : styles.tipDeltaWorse),
                  ]}
                >
                  {'  '}
                  {tip.value === tip.ref.value ? '= baseline' : `${signed(tip.value - tip.ref.value)} vs baseline (${formatScore(tip.ref.value)})`}
                </Text>
              ) : null}
            </Text>
            <Pressable
              onPress={() => onOpen(tip.uuid)}
              style={({ hovered }: any) => [styles.tipLink, hovered && styles.tipLinkHover]}
              {...({ onHoverIn: keepOpen } as any)}
              accessibilityRole="link"
            >
              <Ionicons name="document-text-outline" size={16} color={SCAT.blue} />
              <Text style={styles.tipLinkText}>Voir l’examen</Text>
              <Ionicons name="chevron-forward" size={14} color={SCAT.blue} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  // Espace au-dessus du titre, comme les autres sections de la fiche.
  wrap: {
    gap: Spacings.sm,
    marginTop: Spacings.sm,
  },
  // Le filtre passe sous le titre quand la place manque (téléphone).
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: Spacings.md,
  },
  headTitle: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 260,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.md,
  },

  /* ---- Filtre 10 / 30 / 50 / Tous ---- */
  range: {
    flexDirection: 'row',
    backgroundColor: SCAT.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: SCAT.line,
    padding: 3,
    gap: 2,
  },
  rangeOff: {
    opacity: 0.5,
  },
  rangeItem: {
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    alignItems: 'center',
  },
  rangeItemOn: {
    backgroundColor: SCAT.blue,
  },
  rangeItemHover: {
    backgroundColor: SCAT.blueSoft,
  },
  rangeText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: SCAT.blueInk,
  },
  rangeTextOn: {
    color: SCAT.card,
  },
  rangeTextOff: {
    color: SCAT.faint,
  },

  /* ---- Graphique ---- */
  chart: {
    flexGrow: 1,
    flexBasis: 300,
    backgroundColor: SCAT.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SCAT.line,
    padding: Spacings.md,
    gap: 2,
  },
  chartTitle: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: SCAT.text,
  },
  chartSub: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: SCAT.muted,
  },
  hit: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },

  /* ---- Détail d'un point ---- */
  tip: {
    position: 'absolute',
    width: TIP_W,
    zIndex: 10,
    backgroundColor: SCAT.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SCAT.blueLine,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 1,
    shadowColor: '#0B2545',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  tipHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tipKind: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: SCAT.blueInk,
  },
  tipDate: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: SCAT.muted,
  },
  tipValue: {
    fontFamily: FONTS.title,
    fontSize: 16,
    color: SCAT.text,
    marginTop: 2,
  },
  tipDelta: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: SCAT.muted,
  },
  tipDeltaBetter: {
    fontFamily: FONTS.medium,
    color: SCAT.success,
  },
  tipDeltaWorse: {
    fontFamily: FONTS.medium,
    color: SCAT.danger,
  },
  tipLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: SCAT.blueSoft,
  },
  tipLinkHover: {
    backgroundColor: SCAT.blueLine,
  },
  tipLinkText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: SCAT.blue,
  },
});
