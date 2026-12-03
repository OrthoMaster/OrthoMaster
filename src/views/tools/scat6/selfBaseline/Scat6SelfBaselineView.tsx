import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Spacings from '../../../../../constants/Spacings';
import { Scat6SelfBaseline, deleteScat6SelfBaseline } from '../../../../services/v2/Scat6Service';
import { Scat6Button, Scat6Link, Scat6Notice } from '../components/Scat6UI';
import { invalidateScat6 } from '../scat6Queries';
import { formatDateTime } from '../scat6Format';
import { SCAT, FONTS } from '../scat6Theme';
import { Scat6SelfBaselineDetails } from './Scat6SelfBaselineDetails';

/**
 * Une baseline envoyée par le patient, depuis l'historique de la fiche : lecture seule, et « Retirer du dossier »
 * (importée par erreur, mauvais patient). Confirmation dans la fenêtre (pas de 2e Modal sur iOS).
 */
export const Scat6SelfBaselineView: React.FC<{
  item: Scat6SelfBaseline | null;
  birthYear: number;
  onClose: () => void;
}> = ({ item, birthYear, onClose }) => {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setConfirming(false);
    setError(null);
  }, [item]);

  const remove = async () => {
    if (!item) return;
    setBusy(true);
    try {
      await deleteScat6SelfBaseline(item.id);
      invalidateScat6(queryClient);
      onClose();
    } catch (e: any) {
      setError(e?.message ?? 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!item} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={[styles.page, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <View style={styles.headSpace} />
          <Text style={styles.title} numberOfLines={1}>
            Baseline du patient
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8}>
            <Ionicons name="close" size={26} color={SCAT.text} />
          </Pressable>
        </View>
        {item ? (
          <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + Spacings.lg }]}>
            <Scat6SelfBaselineDetails data={item.payload} birthYear={birthYear} />
            <Text style={styles.note}>Ajoutée au dossier le {formatDateTime(item.imported_at)}.</Text>
            {error ? <Scat6Notice tone="danger">{error}</Scat6Notice> : null}
            {confirming ? (
              <View style={styles.confirm}>
                <Scat6Notice tone="warning">
                  Retirer cette baseline du dossier ? Le patient pourra vous la renvoyer si besoin.
                </Scat6Notice>
                <View style={styles.row}>
                  <Scat6Button title="Annuler" variant="secondary" style={styles.flex} onPress={() => setConfirming(false)} />
                  <Scat6Button title="Retirer" variant="danger" style={styles.flex} loading={busy} onPress={remove} />
                </View>
              </View>
            ) : (
              <Scat6Link title="Retirer du dossier" icon="trash-outline" danger onPress={() => setConfirming(true)} />
            )}
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: SCAT.page },
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.sm,
    paddingHorizontal: Spacings.md,
    paddingVertical: Spacings.sm,
    backgroundColor: SCAT.card,
    borderBottomWidth: 1,
    borderBottomColor: SCAT.line,
  },
  headSpace: { width: 26 },
  title: { flex: 1, textAlign: 'center', fontFamily: FONTS.title, fontSize: 17, color: SCAT.text },
  body: { padding: Spacings.md, gap: Spacings.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  note: { fontFamily: FONTS.regular, fontSize: 13, color: SCAT.muted },
  confirm: { gap: Spacings.sm },
  row: { flexDirection: 'row', gap: Spacings.sm },
});
