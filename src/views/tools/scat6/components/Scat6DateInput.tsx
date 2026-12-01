import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Spacings from '../../../../../constants/Spacings';
import { SCAT, FONTS } from '../scat6Theme';

/** Date du jour au format AAAA-MM-JJ (heure locale). */
export const todayIso = () => isoOf(new Date());

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** « AAAA-MM-JJ » → Date locale à minuit (new Date('AAAA-MM-JJ') serait minuit UTC). */
const parseIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Champ date (AAAA-MM-JJ).
 * Web : sélecteur natif du navigateur. Mobile : bouton qui ouvre un calendrier (aucune librairie
 * de sélecteur de date dans l'application ; une saisie au clavier serait source d'erreurs de format).
 */
export const Scat6DateInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  /** Bordure rouge (date manquante après une tentative). */
  error?: boolean;
  accessibilityLabel?: string;
}> = ({ value, onChange, min, max, error, accessibilityLabel = 'Choisir une date' }) => {
  const [open, setOpen] = useState(false);

  if (Platform.OS === 'web') {
    return React.createElement('input', {
      type: 'date',
      value,
      min,
      max,
      'aria-label': accessibilityLabel,
      onChange: (e: any) => onChange(e.target.value),
      style: {
        fontFamily: 'Roboto',
        fontSize: 15,
        padding: '9px 12px',
        borderRadius: 12,
        border: `1.5px solid ${error ? SCAT.danger : value ? SCAT.blue : SCAT.line}`,
        color: SCAT.text,
        background: SCAT.card,
      },
    });
  }

  const label = value
    ? parseIso(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Choisir…';

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.field, value ? styles.fieldOn : null, error ? styles.fieldError : null]}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel} : ${label}`}
      >
        <Ionicons name="calendar-outline" size={18} color={value ? SCAT.blueDark : SCAT.faint} />
        <Text style={[styles.fieldText, !value && { color: SCAT.faint }]}>{label}</Text>
      </Pressable>
      {open && (
        <CalendarModal
          value={value}
          min={min}
          max={max}
          onClose={() => setOpen(false)}
          onPick={(v) => {
            setOpen(false);
            onChange(v);
          }}
        />
      )}
    </>
  );
};

/** Calendrier mensuel (semaine commençant le lundi), jours hors bornes grisés. */
const CalendarModal: React.FC<{
  value: string;
  min?: string;
  max?: string;
  onClose: () => void;
  onPick: (value: string) => void;
}> = ({ value, min, max, onClose, onPick }) => {
  const start = value ? parseIso(value) : max ? parseIso(max) : new Date();
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const today = todayIso();

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // lundi = 0
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= days; d++) out.push(isoOf(new Date(month.getFullYear(), month.getMonth(), d)));
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const outOfRange = (iso: string) => (!!min && iso < min) || (!!max && iso > max);
  const shift = (delta: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  const monthKey = isoOf(month).slice(0, 7);
  const canPrev = !min || min.slice(0, 7) < monthKey;
  const canNext = !max || max.slice(0, 7) > monthKey;

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer le calendrier">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.monthRow}>
            <Pressable
              onPress={() => canPrev && shift(-1)}
              style={[styles.nav, !canPrev && styles.navOff]}
              accessibilityRole="button"
              accessibilityLabel="Mois précédent"
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={20} color={SCAT.blueDark} />
            </Pressable>
            <Text style={styles.monthTitle}>
              {MONTHS[month.getMonth()]} {month.getFullYear()}
            </Text>
            <Pressable
              onPress={() => canNext && shift(1)}
              style={[styles.nav, !canNext && styles.navOff]}
              accessibilityRole="button"
              accessibilityLabel="Mois suivant"
              hitSlop={8}
            >
              <Ionicons name="chevron-forward" size={20} color={SCAT.blueDark} />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {WEEKDAYS.map((d, i) => (
              <Text key={`w${i}`} style={styles.weekday}>
                {d}
              </Text>
            ))}
            {cells.map((iso, i) =>
              iso ? (
                <Pressable
                  key={iso}
                  disabled={outOfRange(iso)}
                  onPress={() => onPick(iso)}
                  style={styles.cell}
                  accessibilityRole="button"
                  accessibilityState={{ selected: iso === value, disabled: outOfRange(iso) }}
                  accessibilityLabel={parseIso(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                >
                  {/* Rond de taille fixe centré dans la case : la case (1/7 de largeur) n'est pas toujours carrée. */}
                  <View style={[styles.day, iso === value && styles.daySelected, iso === today && iso !== value && styles.dayToday]}>
                    <Text style={[styles.dayText, iso === value && { color: SCAT.card }, outOfRange(iso) && { color: SCAT.line }]}>
                      {Number(iso.slice(8))}
                    </Text>
                  </View>
                </Pressable>
              ) : (
                <View key={`e${i}`} style={styles.cell} />
              )
            )}
          </View>

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.action} accessibilityRole="button">
              <Text style={styles.actionMuted}>Annuler</Text>
            </Pressable>
            {!outOfRange(today) && (
              <Pressable onPress={() => onPick(today)} style={styles.action} accessibilityRole="button">
                <Text style={styles.actionText}>Aujourd’hui</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SCAT.line,
    backgroundColor: SCAT.card,
    alignSelf: 'flex-start',
  },
  fieldOn: {
    borderColor: SCAT.blue,
  },
  fieldError: {
    borderColor: SCAT.danger,
  },
  fieldText: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: SCAT.text,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 37, 69, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacings.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: SCAT.card,
    borderRadius: 18,
    padding: Spacings.md,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacings.sm,
  },
  monthTitle: {
    fontFamily: FONTS.title,
    fontSize: 17,
    color: SCAT.blueInk,
    textTransform: 'capitalize',
  },
  nav: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: SCAT.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navOff: {
    opacity: 0.3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%`,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    width: `${100 / 7}%`,
    height: 28,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 28,
    color: SCAT.muted,
    textAlign: 'center',
  },
  day: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: {
    backgroundColor: SCAT.blue,
  },
  dayToday: {
    borderWidth: 1.5,
    borderColor: SCAT.blue,
  },
  dayText: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: SCAT.text,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacings.md,
    marginTop: Spacings.sm,
  },
  action: {
    paddingHorizontal: Spacings.sm,
    paddingVertical: 8,
  },
  actionText: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: SCAT.blueDark,
  },
  actionMuted: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: SCAT.muted,
  },
});
