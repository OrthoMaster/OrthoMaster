import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, TextInput, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Spacings from '../../../../../constants/Spacings';
import {
  QR_ERROR_DETAILS,
  QR_ERROR_MESSAGES,
  type QrError,
  type SelfBaselineQr,
  decodeSelfBaselineQr,
  sportFromQr,
} from '../../../../scat6/selfBaseline/payload';
import {
  Scat6Patient,
  getScat6Patients,
  importScat6SelfBaseline,
  isScat6Duplicate,
} from '../../../../services/v2/Scat6Service';
import { Scat6PatientForm } from '../components/Scat6PatientForm';
import { Scat6Badge, Scat6Button, Scat6Notice } from '../components/Scat6UI';
import { SCAT6_PATIENTS_KEY, invalidateScat6 } from '../scat6Queries';
import { SCAT, FONTS } from '../scat6Theme';
import { Scat6QrCamera } from './Scat6QrCamera';
import { Scat6SelfBaselineDetails } from './Scat6SelfBaselineDetails';

/** Patient cible connu d'avance (fiche patient). */
export type ImportTarget = Pick<Scat6Patient, 'id' | 'name' | 'birth_year'>;

type Step = 'scan' | 'preview' | 'pick' | 'confirm' | 'saving' | 'error';

/**
 * Ajouter au dossier une baseline envoyée par le patient (QR « SCAT6:2: » de l'application patient).
 *  - `text` donné (PDF importé sur le web) : on commence à l'aperçu ; sinon : caméra (mobile).
 *  - `patient` donné (fiche patient) : « Ajouter au dossier de … » ; sinon (liste des patients, mobile) :
 *    « Ajouter à un patient existant » (liste avec recherche, même année de naissance en tête, puis confirmation)
 *    ou « Créer un nouveau patient » (formulaire pré-rempli, puis ajout).
 * Année de naissance différente : avertissement, le médecin décide (D37). Déjà importée : refus du serveur (D38).
 * Une seule fenêtre pour toutes les étapes (iOS n'affiche pas deux Modal à la fois) ; le formulaire « Nouveau
 * patient » s'ouvre une fois cette fenêtre masquée.
 */
export const Scat6SelfBaselineImport: React.FC<{
  visible: boolean;
  text?: string | null;
  patient?: ImportTarget | null;
  onClose: () => void;
  /** Baseline enregistrée dans le dossier de ce patient. */
  onImported: (patientId: number) => void;
}> = ({ visible, text, patient, onClose, onImported }) => {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>('scan');
  const [data, setData] = useState<SelfBaselineQr | null>(null);
  const [error, setError] = useState<{ title: string; detail: string } | null>(null);
  const [target, setTarget] = useState<ImportTarget | null>(null);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const scanned = useRef(false);

  useEffect(() => {
    if (!visible) return;
    scanned.current = false;
    setTarget(patient ?? null);
    setSearch('');
    setError(null);
    setCreating(false);
    setFormOpen(false);
    if (text) read(text);
    else {
      setData(null);
      setStep('scan');
    }
  }, [visible]);

  const fromScan = !text;

  const read = (raw: string) => {
    const r = decodeSelfBaselineQr(raw);
    if ('error' in r) return showError(r.error);
    setData(r.data);
    setStep('preview');
  };

  const showError = (e: QrError) => {
    setError({ title: QR_ERROR_MESSAGES[e], detail: QR_ERROR_DETAILS[e] });
    setStep('error');
  };

  const onScanned = (raw: string) => {
    if (scanned.current) return;
    scanned.current = true;
    read(raw);
  };

  const rescan = () => {
    scanned.current = false;
    setError(null);
    setData(null);
    setStep('scan');
  };

  // Patients du médecin (choix d'un patient existant) : même année de naissance en tête.
  const { data: patients, isLoading: loadingPatients } = useQuery({
    queryKey: SCAT6_PATIENTS_KEY,
    queryFn: () => getScat6Patients(),
    enabled: visible && step === 'pick',
  });
  const choices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (patients ?? []).filter((p) => !q || p.name.toLowerCase().includes(q));
    const same = (p: Scat6Patient) => data?.by != null && p.birth_year === data.by;
    return [...list.filter(same), ...list.filter((p) => !same(p))];
  }, [patients, search, data]);

  const mismatch = (p: ImportTarget | null) => !!p && data?.by != null && p.birth_year !== data.by;

  const save = async (p: ImportTarget) => {
    if (!data) return;
    setStep('saving');
    try {
      await importScat6SelfBaseline(p.id, data);
      invalidateScat6(queryClient);
      onImported(p.id);
    } catch (e: any) {
      setError(
        isScat6Duplicate(e)
          ? { title: 'Baseline déjà importée', detail: `Cette baseline est déjà dans le dossier de ${p.name}.` }
          : { title: 'Enregistrement impossible', detail: e?.message ?? 'Erreur de connexion. Réessayez.' }
      );
      setStep('error');
    }
  };

  /** Ajout au patient choisi : confirmation (avec l'avertissement d'année si besoin), sauf depuis la fiche sans écart. */
  const choose = (p: ImportTarget) => {
    setTarget(p);
    if (patient && !mismatch(p)) save(p);
    else setStep('confirm');
  };

  // « Créer un nouveau patient » : cette fenêtre se masque, puis le formulaire s'ouvre (iOS : après la fermeture).
  const createPatient = () => {
    setCreating(true);
    setTimeout(() => setFormOpen(true), Platform.OS === 'ios' ? 450 : 0);
  };
  const closeForm = (then?: () => void) => {
    setFormOpen(false);
    setTimeout(() => {
      setCreating(false);
      then?.();
    }, Platform.OS === 'ios' ? 450 : 0);
  };

  const title =
    step === 'scan'
      ? 'Scanner la baseline du patient'
      : step === 'pick'
        ? 'Choisir le patient'
        : step === 'confirm'
          ? 'Confirmer'
          : 'Baseline du patient';

  return (
    <>
      <Modal visible={visible && !creating} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
        <View style={[styles.page, { paddingTop: insets.top }]}>
          <View style={styles.head}>
            {step === 'pick' || step === 'confirm' ? (
              <Pressable
                onPress={() => setStep(step === 'confirm' && !patient ? 'pick' : 'preview')}
                accessibilityRole="button"
                accessibilityLabel="Retour"
                hitSlop={8}
              >
                <Ionicons name="arrow-back" size={24} color={SCAT.text} />
              </Pressable>
            ) : (
              <View style={styles.headSpace} />
            )}
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8}>
              <Ionicons name="close" size={26} color={SCAT.text} />
            </Pressable>
          </View>

          {step === 'scan' ? (
            <Scat6QrCamera active={visible && step === 'scan' && !creating} onScanned={onScanned} onCancel={onClose} />
          ) : step === 'saving' ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={SCAT.blue} />
              <Text style={styles.centerText}>Enregistrement…</Text>
            </View>
          ) : step === 'error' && error ? (
            <View style={styles.center}>
              <Ionicons name="alert-circle-outline" size={48} color={SCAT.warning} />
              <Text style={styles.errorTitle}>{error.title}</Text>
              <Text style={styles.centerText}>{error.detail}</Text>
              <View style={styles.errorButtons}>
                {fromScan && !data ? <Scat6Button title="Scanner à nouveau" icon="qr-code-outline" onPress={rescan} /> : null}
                <Scat6Button title="Fermer" variant="secondary" onPress={onClose} />
              </View>
            </View>
          ) : step === 'pick' ? (
            <View style={styles.flex}>
              <View style={styles.searchBox}>
                <Ionicons name="search" size={20} color={SCAT.faint} />
                <TextInput
                  style={styles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Rechercher un patient"
                  placeholderTextColor={SCAT.faint}
                  autoCorrect={false}
                />
              </View>
              {loadingPatients ? (
                <ActivityIndicator style={styles.loading} color={SCAT.blue} />
              ) : choices.length === 0 ? (
                <View style={styles.body}>
                  <Scat6Notice>Aucun patient{search ? ` pour « ${search} »` : ''}.</Scat6Notice>
                </View>
              ) : (
                <ScrollView contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacings.lg }]} keyboardShouldPersistTaps="handled">
                  {choices.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => choose(p)}
                      style={({ pressed }) => [styles.patientRow, pressed && styles.patientRowPressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`${p.name}, né·e en ${p.birth_year}`}
                    >
                      <View style={styles.flex}>
                        <Text style={styles.patientName} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={styles.patientMeta}>Né·e en {p.birth_year}</Text>
                      </View>
                      {data?.by != null && p.birth_year === data.by ? <Scat6Badge label="Même année" tone="success" /> : null}
                      <Ionicons name="chevron-forward" size={20} color={SCAT.faint} />
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          ) : data ? (
            <>
              <ScrollView contentContainerStyle={styles.body}>
                {step === 'confirm' && target ? (
                  <View style={styles.confirm}>
                    <Text style={styles.confirmTitle}>Ajouter cette baseline au dossier de {target.name} ?</Text>
                    <Text style={styles.centerTextLeft}>
                      Elle apparaîtra dans l’historique comme « Baseline envoyée par le patient », indicative.
                    </Text>
                  </View>
                ) : null}
                <Scat6SelfBaselineDetails data={data} birthYear={target?.birth_year ?? null} />
              </ScrollView>
              <View style={[styles.foot, { paddingBottom: insets.bottom + Spacings.md }]}>
                {step === 'confirm' && target ? (
                  <>
                    <Scat6Button title="Retour" variant="secondary" style={styles.footButton} onPress={() => setStep(patient ? 'preview' : 'pick')} />
                    <Scat6Button title="Ajouter" icon="checkmark" style={styles.footButton} onPress={() => save(target)} />
                  </>
                ) : patient ? (
                  <>
                    <Scat6Button title="Annuler" variant="secondary" style={styles.footButton} onPress={onClose} />
                    <Scat6Button title="Ajouter au dossier" icon="checkmark" style={styles.footButton} onPress={() => choose(patient)} />
                  </>
                ) : (
                  <View style={styles.footColumn}>
                    <Scat6Button title="Ajouter à un patient existant" icon="people-outline" onPress={() => setStep('pick')} />
                    <Scat6Button title="Créer un nouveau patient" icon="person-add-outline" variant="secondary" onPress={createPatient} />
                  </View>
                )}
              </View>
            </>
          ) : null}
        </View>
      </Modal>

      {/* Nouveau patient pré-rempli (année de naissance, sport s'il existe dans OrthoMaster), puis ajout. */}
      <Scat6PatientForm
        visible={formOpen}
        initial={data ? { birth_year: data.by ?? undefined, sport: sportFromQr(data.sp) } : undefined}
        onClose={() => closeForm()}
        onSaved={(p) => {
          invalidateScat6(queryClient);
          closeForm(() => save(p));
        }}
      />
    </>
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
  headSpace: { width: 24 },
  title: { flex: 1, textAlign: 'center', fontFamily: FONTS.title, fontSize: 17, color: SCAT.text },
  body: { padding: Spacings.md, gap: Spacings.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacings.lg, gap: Spacings.sm },
  centerText: { fontFamily: FONTS.regular, fontSize: 15, color: SCAT.muted, textAlign: 'center' },
  centerTextLeft: { fontFamily: FONTS.regular, fontSize: 14, color: SCAT.muted },
  errorTitle: { fontFamily: FONTS.title, fontSize: 18, color: SCAT.text, textAlign: 'center' },
  errorButtons: { marginTop: Spacings.md, gap: Spacings.sm, alignSelf: 'stretch', maxWidth: 360, width: '100%', alignItems: 'stretch' },
  confirm: { gap: 6 },
  confirmTitle: { fontFamily: FONTS.title, fontSize: 18, color: SCAT.text },
  foot: {
    flexDirection: 'row',
    gap: Spacings.sm,
    paddingHorizontal: Spacings.md,
    paddingTop: Spacings.sm,
    backgroundColor: SCAT.card,
    borderTopWidth: 1,
    borderTopColor: SCAT.line,
  },
  footButton: { flex: 1 },
  footColumn: { flex: 1, gap: Spacings.sm },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xs,
    margin: Spacings.md,
    paddingHorizontal: Spacings.sm,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SCAT.line,
    backgroundColor: SCAT.card,
  },
  searchInput: { flex: 1, fontFamily: FONTS.regular, fontSize: 16, color: SCAT.text, paddingVertical: Spacings.xs },
  loading: { marginTop: Spacings.xl },
  list: { paddingHorizontal: Spacings.md },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.sm,
    paddingVertical: Spacings.sm,
    paddingHorizontal: Spacings.xs,
    borderBottomWidth: 1,
    borderBottomColor: SCAT.line,
    minHeight: 56,
  },
  patientRowPressed: { backgroundColor: SCAT.blueSoft },
  patientName: { fontFamily: FONTS.medium, fontSize: 16, color: SCAT.text },
  patientMeta: { fontFamily: FONTS.regular, fontSize: 13, color: SCAT.muted },
});
