import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

import Spacings from '../../../../../constants/Spacings';
import {
  type Score,
  type SelfBaselineQr,
  qrSportLabel,
  selfBaselineSummary,
  skippedLabels,
} from '../../../../scat6/selfBaseline/payload';
import { Scat6Badge, Scat6Notice } from '../components/Scat6UI';
import { formatDateTime } from '../scat6Format';
import { SCAT, FONTS } from '../scat6Theme';

const fmt = (s: Score) => (s ? `${s.score} / ${s.max}` : 'Non réalisé');

/**
 * Contenu d'une baseline envoyée par le patient : provenance, scores (mêmes règles que l'application patient),
 * parties non réalisées. Toujours marquée « indicative ». `birthYear` : année du dossier, pour l'avertissement.
 */
export const Scat6SelfBaselineDetails: React.FC<{ data: SelfBaselineQr; birthYear?: number | null }> = ({ data, birthYear }) => {
  const s = selfBaselineSummary(data);
  const mismatch = birthYear != null && data.by != null && data.by !== birthYear;
  const rows: [string, string][] = [
    ['Symptômes habituels (nombre)', s.symptoms ? `${s.symptoms.count} / ${s.symptoms.countMax}` : 'Non réalisé'],
    ['Symptômes habituels (gravité)', s.symptoms ? `${s.symptoms.severity} / ${s.symptoms.severityMax}` : 'Non réalisé'],
    ['Orientation', fmt(s.orientation)],
    ['Mémoire immédiate', fmt(s.immediate)],
    ['Concentration', fmt(s.concentration)],
    ['Mémoire différée', fmt(s.delayed)],
    ['Total cognitif', s.total ? `${s.total.score} / ${s.total.max}` : 'Non calculé (un test manque)'],
  ];
  const skipped = skippedLabels(data);
  const sport = qrSportLabel(data.sp);

  return (
    <View style={styles.wrap}>
      <View style={styles.badges}>
        <Scat6Badge label="Baseline envoyée par le patient" tone="info" icon="phone-portrait-outline" />
        <Scat6Badge label="Indicative" tone="warning" />
      </View>
      <Scat6Notice>
        Auto-évaluation faite par le patient dans son application SCAT6. Indicative : elle ne remplace pas une baseline
        faite avec vous et n’est jamais comparée à vos examens SCAT6.
      </Scat6Notice>
      {mismatch && (
        <Scat6Notice tone="warning">
          L’année de naissance ne correspond pas (QR : {data.by} · dossier : {birthYear}). Vérifiez qu’il s’agit bien du
          même patient.
        </Scat6Notice>
      )}

      <View style={styles.meta}>
        <Meta label="Faite le" value={formatDateTime(data.d)} />
        <Meta label="Année de naissance" value={data.by != null ? String(data.by) : 'Non indiquée'} />
        {sport ? <Meta label="Sport déclaré" value={sport} /> : null}
        <Meta label="Liste de mots" value={data.l} />
      </View>

      <View style={styles.table}>
        {rows.map(([label, value], i) => (
          <View key={label} style={[styles.row, i > 0 && styles.rowLine]} accessible accessibilityLabel={`${label} : ${value}`}>
            <Text style={[styles.label, i === rows.length - 1 && styles.strong]}>{label}</Text>
            <Text style={[styles.value, i === rows.length - 1 && styles.strong, value.startsWith('Non') && styles.muted]}>{value}</Text>
          </View>
        ))}
      </View>
      {s.symptoms && s.symptoms.missing > 0 ? (
        <Text style={styles.note}>{s.symptoms.missing} symptôme(s) sans réponse, comptés nulle part.</Text>
      ) : null}
      {skipped.length > 0 ? <Text style={styles.note}>Non réalisé : {skipped.join(' · ')}</Text> : null}
    </View>
  );
};

const Meta: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.metaRow}>
    <Text style={styles.metaLabel}>{label}</Text>
    <Text style={styles.metaValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  wrap: { gap: Spacings.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacings.sm },
  meta: { gap: 6 },
  metaRow: { flexDirection: 'row', gap: Spacings.sm },
  metaLabel: { fontFamily: FONTS.regular, fontSize: 14, color: SCAT.muted, minWidth: 150 },
  metaValue: { fontFamily: FONTS.medium, fontSize: 14, color: SCAT.text, flexShrink: 1 },
  table: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: SCAT.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacings.md, paddingVertical: 10, paddingHorizontal: 4 },
  rowLine: { borderTopWidth: 1, borderTopColor: SCAT.line },
  label: { flex: 1, fontFamily: FONTS.regular, fontSize: 15, color: SCAT.text },
  value: { fontFamily: FONTS.medium, fontSize: 15, color: SCAT.text },
  strong: { fontFamily: FONTS.title },
  muted: { color: SCAT.muted, fontFamily: FONTS.regular },
  note: { fontFamily: FONTS.regular, fontSize: 13, color: SCAT.muted },
});
