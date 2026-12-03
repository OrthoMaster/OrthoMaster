import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import Spacings from '../../../../constants/Spacings';
import { DIAGNOSIS_LABEL, EXAM_KINDS, STEP_INFO, examLabel, sportLabel } from '../../../scat6/core/content';
import { formatScore } from '../../../scat6/core/scoring';
import { episodeIndex, formatInjury, sinceInjuryLabel } from '../../../scat6/core/injury';
import { MIN_AGE } from '../../../scat6/core/rules';
import { patientStatusLabel } from '../../../scat6/core/rts';
import type { ExamKind } from '../../../scat6/core/types';
import {
  Scat6AssessmentRow,
  Scat6SelfBaseline,
  deleteScat6Draft,
  getScat6Patient,
  updateScat6Rts,
} from '../../../services/v2/Scat6Service';
import { scat6Confirm, scat6Notify, showScat6Dialog } from './components/Scat6Dialog';
import { Scat6PatientForm } from './components/Scat6PatientForm';
import {
  Scat6Badge,
  Scat6Button,
  Scat6Card,
  Scat6Empty,
  Scat6Header,
  Scat6HeaderIconButton,
  Scat6Link,
  Scat6Notice,
  Scat6SectionTitle,
} from './components/Scat6UI';
import { EXAM_ICON } from './components/scat6Icons';
import { Scat6Evolution } from './components/Scat6Evolution';
import { Scat6PageSkeleton } from './components/Scat6Skeleton';
import { goUpToPatients, invalidateScat6, scat6PatientKey } from './scat6Queries';
import { formatDate, formatDateTime, relativeDay } from './scat6Format';
import { SCAT, FONTS, IS_WEB, PAGE_MAX_WIDTH, TAB_BAR_SPACE, useScat6Layout, useScat6PagePadding } from './scat6Theme';
import { selfBaselineSummary } from '../../../scat6/selfBaseline/payload';
import { Scat6SelfBaselineImport } from './selfBaseline/Scat6SelfBaselineImport';
import { Scat6SelfBaselineView } from './selfBaseline/Scat6SelfBaselineView';
import { pickPatientPdf } from './selfBaseline/pickPatientPdf';
import { Scat6ScrollView } from './components/Scat6ScrollView';

/**
 * Fiche patient (web) : commencer un examen, reprendre un brouillon, historique des examens signés.
 * GET /scat/patients/{id}
 */
export const Scat6PatientView = ({ navigation, route }: { navigation: any; route: any }) => {
  const { pagePadding, arrowBottom } = useScat6PagePadding();
  const patientId = Number(route.params?.patientId);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [kindsWidth, setKindsWidth] = useState(0);
  const { compact } = useScat6Layout();
  // Historique : 10 examens par page (du plus récent au plus ancien).
  const [page, setPage] = useState(0);
  // Baseline envoyée par le patient : ajout (scan mobile, ou PDF importé sur le web : texte lu) et lecture.
  const [importing, setImporting] = useState<{ text?: string } | null>(null);
  const [viewing, setViewing] = useState<Scat6SelfBaseline | null>(null);

  const { data: patient, isLoading, isError, refetch } = useQuery({
    queryKey: scat6PatientKey(patientId),
    queryFn: () => getScat6Patient(patientId),
    enabled: !!patientId,
  });

  // Retour : toujours à la liste des patients.
  const back = () => goUpToPatients(navigation);

  if (isLoading) return <Scat6PageSkeleton variant="patient" />;
  if (isError || !patient) {
    return (
      <View style={styles.page}>
        <Scat6Header title="Patient" onBack={back} />
        <Scat6Empty
          icon="person-outline"
          title="Patient introuvable"
          message="Il a peut-être été supprimé."
          action={<Scat6Button title="Réessayer" icon="refresh" variant="secondary" onPress={() => refetch()} />}
        />
      </View>
    );
  }

  const tooYoung = patient.age !== null && patient.age < MIN_AGE;
  const perRow = kindsWidth >= 4 * 210 + 3 * Spacings.md ? 4 : 2;
  const cardWidth = kindsWidth ? (kindsWidth - (perRow - 1) * Spacings.md) / perRow : undefined;
  const drafts = patient.assessments.filter((a) => a.status === 'draft');
  const done = patient.assessments.filter((a) => a.status === 'completed');
  // Choc de chaque examen signé (déduit de l'ordre des examens, voir buildEpisodes).
  const episodes = episodeIndex(done);
  // Historique : examens signés et baselines envoyées par le patient (indicatives), du plus récent au plus ancien.
  const selfBaselines = patient.self_baselines ?? [];
  const history: HistoryRow[] = [
    ...done.map((a): HistoryRow => ({ kind: 'exam', a, at: a.started_at ?? a.completed_at ?? '' })),
    ...selfBaselines.map((b): HistoryRow => ({ kind: 'self', b, at: b.completed_at ?? b.imported_at ?? '' })),
  ].sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
  const epOf = (row: HistoryRow | undefined) => (row?.kind === 'exam' ? episodes.get(row.a.uuid) : undefined);
  const pageCount = Math.max(1, Math.ceil(history.length / HISTORY_PAGE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = history.slice(currentPage * HISTORY_PAGE, (currentPage + 1) * HISTORY_PAGE);

  const activeRts = patient.rts.find((r) => r.status === 'active') ?? null;
  // Suivi ouvert mais dépassé : l'état du patient vient d'un examen plus récent (nouveau choc).
  const staleRts = !!activeRts && patient.status?.code !== 'rts';
  const status = patientStatusLabel(patient.status);

  /**
   * Retour au sport : ouvre le suivi en cours, sinon en démarre un. Si l'état du patient ne l'appelle pas
   * (pas de commotion retenue, diagnostic différé…), avertissement que le médecin peut passer.
   */
  const openRts = async () => {
    const lastExam = patient.assessments.find((a) => a.status === 'completed' && a.exam_kind !== 'baseline');
    if (activeRts && !staleRts) return navigation.navigate('scat6-rts', { rtsId: activeRts.id });
    if (activeRts && staleRts) {
      // Suivi resté ouvert pour un choc plus ancien : le rouvrir, ou le clôturer et suivre le nouveau choc.
      const choice = await new Promise<'old' | 'new' | null>((resolve) =>
        showScat6Dialog({
          title: 'Un ancien suivi est encore ouvert',
          message: `Le suivi de reprise du choc du ${formatDate(activeRts.injury_at)} (étape ${activeRts.current_step}/6) n’a pas été terminé, et un examen plus récent a été signé depuis.`,
          buttons: [
            { text: 'Annuler', style: 'cancel', onPress: () => resolve(null) },
            { text: 'Ouvrir l’ancien suivi', onPress: () => resolve('old') },
            { text: 'Le clôturer et suivre le nouveau choc', onPress: () => resolve('new') },
          ],
        })
      );
      if (choice === 'old') return navigation.navigate('scat6-rts', { rtsId: activeRts.id });
      if (choice !== 'new') return;
      try {
        await updateScat6Rts(activeRts.id, {
          current_step: activeRts.current_step,
          steps: activeRts.steps ?? {},
          setbacks: activeRts.setbacks ?? [],
          notes: activeRts.notes,
          close: true,
        });
        invalidateScat6(queryClient);
      } catch (e: any) {
        scat6Notify('Clôture impossible', e?.message);
        return;
      }
      return navigation.navigate('scat6-rts', { patientId: patient.id, injuryAt: localDay(lastExam?.injury_at) });
    }
    const warning: Record<string, string> = {
      retest: 'Diagnostic différé au dernier examen : un re-test est recommandé avant de démarrer la reprise.',
      sans_restriction: 'Dernier examen : pas de commotion retenue.',
      reprise: 'Le dernier suivi est terminé (compétition autorisée). Un nouveau suivi correspond à une nouvelle commotion.',
      none: 'Aucune commotion diagnostiquée dans l’application (diagnostic posé ailleurs, étapes déjà faites sur papier ?).',
    };
    const reason = patient.status?.code === 'commotion' ? null : warning[patient.status?.code ?? 'none'];
    if (reason && !(await scat6Confirm('Démarrer un suivi de reprise ?', reason, 'Continuer'))) return;
    navigation.navigate('scat6-rts', {
      patientId: patient.id,
      injuryAt: localDay(lastExam?.injury_at),
    });
  };

  const start = (kind: ExamKind) => {
    if (tooYoung) {
      scat6Notify('Moins de 13 ans', 'Le SCAT6 ne s’applique pas avant 13 ans. Utilisez le Child SCAT6.');
      return;
    }
    navigation.navigate('scat6-exam', { patientId: patient.id, kind });
  };

  /**
   * Carte « Baseline » : la faire avec le patient (« Commencer »), ou ajouter celle qu'il a faite dans son
   * application SCAT6 — scan du QR (mobile) ou PDF du patient (web). La boîte se ferme avant la fenêtre suivante.
   */
  const openBaseline = () => {
    const later = (fn: () => void) => setTimeout(fn, Platform.OS === 'ios' ? 450 : 0);
    showScat6Dialog({
      title: 'Baseline',
      message: IS_WEB
        ? 'Faites la baseline avec le patient, ou importez le PDF de la baseline qu’il a faite dans son application SCAT6 (indicative).'
        : 'Faites la baseline avec le patient, ou scannez le QR code de la baseline qu’il a faite dans son application SCAT6 (indicative).',
      buttons: [
        { text: 'Commencer', onPress: () => start('baseline') },
        IS_WEB
          ? { text: 'Importer le PDF du patient', onPress: importPdf }
          : { text: 'Scanner le QR code du patient', onPress: () => later(() => setImporting({})) },
        { text: 'Annuler', style: 'cancel' },
      ],
    });
  };

  const importPdf = async () => {
    const picked = await pickPatientPdf();
    if (!picked) return;
    if ('title' in picked) return scat6Notify(picked.title, picked.message);
    setImporting({ text: picked.text });
  };

  const removeDraft = async (a: Scat6AssessmentRow) => {
    const ok = await scat6Confirm(
      'Abandonner cet examen ?',
      `L’examen commencé le ${formatDateTime(a.started_at)} sera supprimé.`,
      'Abandonner',
      true
    );
    if (!ok) return;
    try {
      await deleteScat6Draft(a.uuid);
      invalidateScat6(queryClient);
    } catch (e: any) {
      scat6Notify('Suppression impossible', e?.message);
    }
  };

  return (
    <View style={styles.page}>
      {/* Téléphone : titre et sous-titre court (sport · année), « Modifier » en icône ; l'état passe dans la page. */}
      <Scat6Header
        title={patient.name}
        subtitle={
          compact
            ? `${sportLabel(patient.sport)} · ${patient.birth_year}`
            : `${sportLabel(patient.sport)} · né·e en ${patient.birth_year}${patient.age !== null ? ` (≈ ${patient.age} ans)` : ''}`
        }
        onBack={back}
        backLabel="Retour aux patients"
        rightInline
        right={
          compact ? (
            <Scat6HeaderIconButton icon="create-outline" accessibilityLabel="Modifier le patient" onPress={() => setEditing(true)} />
          ) : (
            <>
              {status && <Scat6Badge label={status.label} tone={status.tone} />}
              <Scat6Button title="Modifier" icon="create-outline" variant="light" small onPress={() => setEditing(true)} />
            </>
          )
        }
      />

      <Scat6ScrollView contentContainerStyle={[styles.scroll, pagePadding]} arrowBottom={arrowBottom} onRefresh={refetch}>
        <View style={styles.column}>

          {tooYoung && (
            <Scat6Notice tone="danger">
              Moins de 13 ans : le SCAT6 ne s’applique pas. Utilisez le Child SCAT6 (non disponible dans l’application).
            </Scat6Notice>
          )}
          {patient.notes ? <Scat6Notice>{patient.notes}</Scat6Notice> : null}

          {/* ---- Commencer ---- */}
          {!compact && (
            <Scat6SectionTitle title="Nouvel examen" hint="Au calme, après repos · 10 à 15 minutes · chronomètre, ruban de 3 m et mousse (facultative)." />
          )}
          {/* 4 cartes sur une ligne si la place le permet, sinon 2 × 2 (jamais 3 + 1). */}
          <View style={styles.kinds} onLayout={(e) => setKindsWidth(e.nativeEvent.layout.width)}>
            {EXAM_KINDS.map((k) => (
              <KindCard
                key={k.id}
                width={cardWidth}
                icon={EXAM_ICON[k.id]}
                title={k.label}
                hint={k.hint}
                tone={k.id === 'baseline' ? 'baseline' : 'exam'}
                recommended={k.id === 'baseline' && !patient.has_baseline}
                disabled={tooYoung}
                onPress={() => (k.id === 'baseline' ? openBaseline() : start(k.id))}
              />
            ))}
            {/* Retour au sport : 4e carte, à côté des examens. */}
            <KindCard
              width={cardWidth}
              tone="rts"
              icon="walk-outline"
              title="Retour au sport"
              hint={
                activeRts && !staleRts
                  ? `Étape ${activeRts.current_step}/6 en cours · choc du ${formatDate(activeRts.injury_at)}`
                  : staleRts
                    ? `Ancien suivi encore ouvert (choc du ${formatDate(activeRts!.injury_at)}) · nouveau choc depuis`
                    : 'Reprise en 6 étapes et certificat de reprise.'
              }
              recommended={patient.status?.code === 'commotion'}
              recommendedLabel="À démarrer"
              onPress={openRts}
            />
          </View>

          {/* ---- Suivis de reprise terminés ---- */}
          {patient.rts.some((r) => r.status !== 'active') && (
            <>
              <View style={styles.sectionGap} />
              <Scat6SectionTitle title="Suivis de reprise" />
              <View style={styles.table}>
                {patient.rts
                  .filter((r) => r.status !== 'active')
                  .map((r, i) => (
                    <Pressable
                      key={r.id}
                      style={({ hovered }: any) => [styles.tr, i % 2 === 1 && styles.trAlt, hovered && styles.trHover]}
                      onPress={() => navigation.navigate('scat6-rts', { rtsId: r.id })}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.td, styles.cDate]}>Choc du {formatDate(r.injury_at)}</Text>
                      <Text style={[styles.td, styles.cKind]}>
                        {r.status === 'completed' ? `Compétition autorisée le ${formatDate(r.completed_at)}` : `Clôturé à l’étape ${r.current_step}`}
                      </Text>
                      <View style={styles.cDiag}>
                        <Scat6Badge label={r.status === 'completed' ? 'Terminé' : 'Clôturé'} tone={r.status === 'completed' ? 'success' : 'neutral'} />
                      </View>
                      <View style={styles.cGo}>
                        <Ionicons name="chevron-forward" size={20} color={SCAT.blue} />
                      </View>
                    </Pressable>
                  ))}
              </View>
            </>
          )}

          {/* ---- Brouillons ---- */}
          {drafts.length > 0 && (
            <>
              <View style={styles.sectionGap} />
              <Scat6SectionTitle title="En cours" hint="Enregistrés automatiquement : reprenez là où vous vous êtes arrêté." />
              {drafts.map((a) => (
                // Téléphone : icône et texte sur une ligne, « Abandonner » et « Reprendre » sur la ligne du dessous.
                <View key={a.uuid} style={[styles.draft, compact && styles.draftCompact]}>
                  <View style={styles.draftInfo}>
                    <View style={styles.draftIcon}>
                      <Ionicons name="time-outline" size={22} color={SCAT.draft} />
                    </View>
                    <View style={styles.draftBody}>
                      <Text style={styles.draftTitle}>{examLabel(a.exam_kind)}</Text>
                      <Text style={styles.draftMeta}>
                        Commencé {relativeDay(a.started_at).toLowerCase()} · dernière étape :{' '}
                        {a.step && a.step in STEP_INFO ? STEP_INFO[a.step as keyof typeof STEP_INFO].title : 'démarrage'}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.draftActions, compact && styles.draftActionsCompact]}>
                    <Scat6Link title="Abandonner" icon="trash-outline" danger onPress={() => removeDraft(a)} />
                    <Scat6Button
                      title="Reprendre"
                      icon="play"
                      small
                      onPress={() => navigation.navigate('scat6-exam', { uuid: a.uuid })}
                    />
                  </View>
                </View>
              ))}
            </>
          )}

          {/* ---- Évolution (examens signés d'un même choc) ---- */}
          <Scat6Evolution assessments={patient.assessments} onOpen={(uuid) => navigation.navigate('scat6-report', { uuid })} />

          {/* ---- Historique ---- */}
          <View style={styles.sectionGap} />
          <Scat6SectionTitle
            title="Historique"
            hint={
              history.length
                ? [done.length ? `${done.length} examen(s) signé(s)` : null, selfBaselines.length ? `${selfBaselines.length} baseline(s) du patient` : null]
                    .filter(Boolean)
                    .join(' · ')
                : null
            }
          />
          {history.length === 0 ? (
            <Scat6Card>
              <Text style={styles.emptyText}>
                Aucun examen signé. {patient.has_baseline ? '' : 'Commencez par une baseline : les examens suivants s’y compareront.'}
              </Text>
            </Scat6Card>
          ) : (
            <View style={styles.table}>
              {!compact && (
              <View style={[styles.tr, styles.thead]}>
                <Text style={[styles.th, styles.cDate]}>Date</Text>
                <Text style={[styles.th, styles.cKind]}>Examen</Text>
                <Text style={[styles.th, styles.cNum]}>Symptômes</Text>
                <Text style={[styles.th, styles.cNum]}>Cognitif</Text>
                <Text style={[styles.th, styles.cNum]}>mBESS</Text>
                <Text style={[styles.th, styles.cDiag, styles.right]}>Commotion</Text>
                <View style={styles.cGo} />
              </View>
              )}
              {pageRows.map((row, i) => {
                if (row.kind === 'self') {
                  // Baseline envoyée par le patient : hors choc, marquée « patient · indicative ».
                  return (
                    <React.Fragment key={`self-${row.b.id}`}>
                      {i > 0 && epOf(pageRows[i - 1]) ? (
                        <View style={[styles.tr, styles.noChocRow]}>
                          <Text style={styles.noChocText}>Hors choc</Text>
                        </View>
                      ) : null}
                      <SelfHistoryRow b={row.b} compact={compact} alt={i % 2 === 1} onPress={() => setViewing(row.b)} />
                    </React.Fragment>
                  );
                }
                const a = row.a;
                return (
                <React.Fragment key={a.uuid}>
                {/* Un même choc regroupe ses examens (après un choc, re-tests) sous une ligne « Choc du … ». */}
                {episodes.get(a.uuid) && !(i > 0 && epOf(pageRows[i - 1]) === episodes.get(a.uuid)) ? (
                  <View style={[styles.tr, styles.chocRow]}>
                    <Ionicons name="flash-outline" size={16} color={SCAT.blueInk} />
                    <Text style={styles.chocText}>Choc du {formatInjury(episodes.get(a.uuid)!.injuryAt ?? a.started_at)}</Text>
                  </View>
                ) : null}
                {/* Une baseline n'appartient à aucun choc : ligne neutre, pour ne pas la ranger sous le choc du dessus. */}
                {!episodes.get(a.uuid) && i > 0 && epOf(pageRows[i - 1]) ? (
                  <View style={[styles.tr, styles.noChocRow]}>
                    <Text style={styles.noChocText}>Hors choc</Text>
                  </View>
                ) : null}
                {compact ? (
                  // Téléphone : 2 lignes — examen et diagnostic, puis date et scores.
                  <Pressable
                    style={({ pressed }: any) => [styles.tr, styles.trCompact, i % 2 === 1 && styles.trAlt, pressed && styles.trHover]}
                    onPress={() => navigation.navigate('scat6-report', { uuid: a.uuid })}
                    accessibilityRole="button"
                  >
                    <View style={styles.flex}>
                      <View style={styles.kindCell}>
                        <Ionicons name={EXAM_ICON[a.exam_kind]} size={16} color={SCAT.blueDark} />
                        <Text style={[styles.td, styles.flexShrink]} numberOfLines={1}>
                          {examLabel(a.exam_kind)}
                          {episodes.get(a.uuid)?.injuryAt ? (
                            <Text style={styles.since}>
                              {' '}
                              · {sinceInjuryLabel(episodes.get(a.uuid)!.injuryAt!, a.started_at ?? a.completed_at ?? Date.now())}
                            </Text>
                          ) : null}
                        </Text>
                      </View>
                      <Text style={styles.compactMeta}>
                        {formatDateTime(a.started_at ?? a.completed_at)} · sympt. {a.summary?.symptom_count ?? '—'}·{a.summary?.symptom_severity ?? '—'} · cogn.{' '}
                        {formatScore(a.summary?.cognitive_total ?? null, 50)} · mBESS {formatScore(a.summary?.mbess ?? null, 30)}
                      </Text>
                    </View>
                    {/* Sans en-têtes de colonnes : le libellé dit ce qu'il signifie (« Commotion », et non « Oui »). */}
                    {a.exam_kind === 'baseline' ? (
                      <Scat6Badge label="Baseline · médecin" tone="success" />
                    ) : a.diagnosis ? (
                      <Scat6Badge
                        label={DIAGNOSIS_SHORT[a.diagnosis]}
                        tone={a.diagnosis === 'oui' ? 'danger' : a.diagnosis === 'differe' ? 'warning' : 'neutral'}
                      />
                    ) : null}
                  </Pressable>
                ) : (
                <Pressable
                  style={({ hovered }: any) => [styles.tr, i % 2 === 1 && styles.trAlt, hovered && styles.trHover]}
                  onPress={() => navigation.navigate('scat6-report', { uuid: a.uuid })}
                  accessibilityRole="button"
                >
                  <Text style={[styles.td, styles.cDate]}>{formatDateTime(a.started_at ?? a.completed_at)}</Text>
                  <View style={[styles.cKind, styles.kindCell]}>
                    <Ionicons name={EXAM_ICON[a.exam_kind]} size={16} color={SCAT.blueDark} />
                    <Text style={styles.td}>
                      {examLabel(a.exam_kind)}
                      {episodes.get(a.uuid)?.injuryAt ? (
                        <Text style={styles.since}>
                          {' '}
                          · {sinceInjuryLabel(episodes.get(a.uuid)!.injuryAt!, a.started_at ?? a.completed_at ?? Date.now())}
                        </Text>
                      ) : null}
                    </Text>
                  </View>
                  <Text style={[styles.td, styles.cNum]}>
                    {a.summary?.symptom_count ?? '—'} · {a.summary?.symptom_severity ?? '—'}
                  </Text>
                  <Text style={[styles.td, styles.cNum]}>{formatScore(a.summary?.cognitive_total ?? null, 50)}</Text>
                  <Text style={[styles.td, styles.cNum]}>{formatScore(a.summary?.mbess ?? null, 30)}</Text>
                  <View style={styles.cDiag}>
                    {a.exam_kind === 'baseline' ? (
                      <Scat6Badge label="Baseline · médecin" tone="success" />
                    ) : a.diagnosis ? (
                      <Scat6Badge
                        label={DIAGNOSIS_LABEL[a.diagnosis]}
                        tone={a.diagnosis === 'oui' ? 'danger' : a.diagnosis === 'differe' ? 'warning' : 'neutral'}
                      />
                    ) : null}
                  </View>
                  <View style={styles.cGo}>
                    <Ionicons name="document-text-outline" size={20} color={SCAT.blue} />
                  </View>
                </Pressable>
                )}
                </React.Fragment>
                );
              })}
              {pageCount > 1 && (
                <View style={styles.pager}>
                  <Text style={styles.pagerText}>
                    {currentPage * HISTORY_PAGE + 1}–{currentPage * HISTORY_PAGE + pageRows.length} sur {history.length}
                  </Text>
                  <View style={styles.pagerButtons}>
                    <PagerButton icon="chevron-back" label="Page précédente" disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} />
                    {Array.from({ length: pageCount }, (_, k) => k)
                      // Peu de pages : toutes ; sinon la 1re, la dernière et les voisines de la page courante.
                      .filter((k) => pageCount <= 7 || k === 0 || k === pageCount - 1 || Math.abs(k - currentPage) <= 1)
                      .map((k, idx, arr) => (
                        <React.Fragment key={k}>
                          {idx > 0 && k - arr[idx - 1] > 1 && <Text style={styles.pagerGap}>…</Text>}
                          <PagerButton label={`Page ${k + 1}`} text={String(k + 1)} selected={k === currentPage} onPress={() => setPage(k)} />
                        </React.Fragment>
                      ))}
                    <PagerButton
                      icon="chevron-forward"
                      label="Page suivante"
                      disabled={currentPage === pageCount - 1}
                      onPress={() => setPage(currentPage + 1)}
                    />
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </Scat6ScrollView>

      <Scat6SelfBaselineImport
        visible={!!importing}
        text={importing?.text}
        patient={patient}
        onClose={() => setImporting(null)}
        onImported={() => {
          setImporting(null);
          setTimeout(
            () => scat6Notify('Baseline ajoutée', 'Elle apparaît dans l’historique, marquée « Baseline · patient », indicative.'),
            Platform.OS === 'ios' ? 450 : 0
          );
        }}
      />
      <Scat6SelfBaselineView item={viewing} birthYear={patient.birth_year} onClose={() => setViewing(null)} />

      <Scat6PatientForm
        visible={editing}
        patient={patient}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          invalidateScat6(queryClient);
        }}
        onDeleted={() => {
          setEditing(false);
          invalidateScat6(queryClient);
          goUpToPatients(navigation);
        }}
      />
    </View>
  );
};

/** AAAA-MM-JJ du choc en heure locale (le jour d'un choc sans heure est stocké à minuit local). */
const localDay = (iso: string | null | undefined) => {
  if (!iso) return undefined;
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Carte 3D d'un type d'examen (comme les cartes Outils). */
export const HISTORY_PAGE = 10;

/** Diagnostic en clair (téléphone : pas d'en-tête « Commotion » au-dessus de la colonne). */
const DIAGNOSIS_SHORT: Record<string, string> = {
  oui: 'Commotion',
  non: 'Pas de commotion',
  differe: 'Diagnostic différé',
};

const PagerButton: React.FC<{
  label: string;
  text?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
}> = ({ label, text, icon, selected, disabled, onPress }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ selected, disabled }}
    style={({ hovered }: any) => [styles.pageBtn, selected && styles.pageBtnOn, !selected && !disabled && hovered && styles.pageBtnHover]}
  >
    {icon ? (
      <Ionicons name={icon} size={16} color={disabled ? SCAT.faint : SCAT.blue} />
    ) : (
      <Text style={[styles.pageBtnText, selected && { color: SCAT.card }]}>{text}</Text>
    )}
  </Pressable>
);

type HistoryRow = { kind: 'exam'; a: Scat6AssessmentRow; at: string } | { kind: 'self'; b: Scat6SelfBaseline; at: string };

/**
 * Ligne d'historique d'une baseline envoyée par le patient : icône téléphone, « Baseline · patient » et
 * « indicative », pas de mBESS (non fait par le patient). Ouvre la lecture (et « Retirer du dossier »).
 */
const SelfHistoryRow: React.FC<{ b: Scat6SelfBaseline; compact: boolean; alt: boolean; onPress: () => void }> = ({ b, compact, alt, onPress }) => {
  const s = selfBaselineSummary(b.payload);
  const sym = s.symptoms ? `${s.symptoms.count}·${s.symptoms.severity}` : '—·—';
  const cogn = formatScore(s.total?.score ?? null, 50);
  const badge = <Scat6Badge label="Baseline · patient" tone="warning" icon="phone-portrait-outline" />;
  if (compact) {
    return (
      <Pressable
        style={({ pressed }: any) => [styles.tr, styles.trCompact, alt && styles.trAlt, pressed && styles.trHover]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Baseline envoyée par le patient, ${formatDateTime(b.completed_at)}, indicative`}
      >
        <View style={styles.flex}>
          <View style={styles.kindCell}>
            <Ionicons name="phone-portrait-outline" size={16} color={SCAT.warning} />
            <Text style={[styles.td, styles.flexShrink]} numberOfLines={1}>
              Baseline envoyée par le patient
            </Text>
          </View>
          <Text style={styles.compactMeta}>
            {formatDateTime(b.completed_at)} · sympt. {sym} · cogn. {cogn} · indicative
          </Text>
        </View>
        {badge}
      </Pressable>
    );
  }
  return (
    <Pressable
      style={({ hovered }: any) => [styles.tr, alt && styles.trAlt, hovered && styles.trHover]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Baseline envoyée par le patient, ${formatDateTime(b.completed_at)}, indicative`}
    >
      <Text style={[styles.td, styles.cDate]}>{formatDateTime(b.completed_at)}</Text>
      <View style={[styles.cKind, styles.kindCell]}>
        <Ionicons name="phone-portrait-outline" size={16} color={SCAT.warning} />
        <Text style={styles.td}>
          Baseline envoyée par le patient
          <Text style={styles.since}> · indicative</Text>
        </Text>
      </View>
      <Text style={[styles.td, styles.cNum]}>{sym.replace('·', ' · ')}</Text>
      <Text style={[styles.td, styles.cNum]}>{cogn}</Text>
      <Text style={[styles.td, styles.cNum]}>—</Text>
      <View style={styles.cDiag}>{badge}</View>
      <View style={styles.cGo}>
        <Ionicons name="eye-outline" size={20} color={SCAT.blue} />
      </View>
    </Pressable>
  );
};

/**
 * Couleur des cartes : examens en bleu Outils ; baseline en vert (même vert que les pointillés de baseline
 * des graphiques et le badge « Baseline » de l'historique) ; retour au sport en violet (suivi, pas un examen).
 */
const KIND_TONES = {
  exam: { bg: SCAT.blue, dark: SCAT.blueDark, hover: '#4F8DD8' },
  baseline: { bg: '#43A36E', dark: SCAT.success, hover: '#3B9563' },
  rts: { bg: SCAT.violet, dark: SCAT.violetDark, hover: '#8A75C0' },
};

const KindCard: React.FC<{
  width?: number;
  tone?: keyof typeof KIND_TONES;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  recommended?: boolean;
  recommendedLabel?: string;
  disabled?: boolean;
  onPress: () => void;
}> = ({ width, tone = 'exam', icon, title, hint, recommended, recommendedLabel = 'Recommandé', disabled, onPress }) => (
  /*
   * 3D comme les boutons : la tranche est un fond foncé sous la face (padding bas), et non un
   * borderBottom arrondi, mal dessiné sur iOS / Android (bords amincis aux coins).
   */
  <Pressable
    style={({ pressed }: any) => [
      styles.kind,
      { backgroundColor: KIND_TONES[tone].dark },
      width ? { width, flexGrow: 0, flexBasis: 'auto' } : null,
      pressed && !disabled && styles.kindPressed,
      disabled && styles.kindDisabled,
    ]}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={`Commencer : ${title}`}
  >
    {({ hovered }: any) => (
      <View style={[styles.kindFace, { backgroundColor: hovered && !disabled ? KIND_TONES[tone].hover : KIND_TONES[tone].bg }]}>
        {/* Icône en haut, puis titre et sous-titre. */}
        <View style={styles.kindIcon}>
          <Ionicons name={icon} size={24} color={SCAT.card} />
        </View>
        <View style={styles.kindTitleRow}>
          <Text style={styles.kindTitle}>{title}</Text>
          {recommended && <Scat6Badge label={recommendedLabel} tone="warning" icon="star" />}
        </View>
        <Text style={styles.kindHint}>{hint}</Text>
      </View>
    )}
  </Pressable>
);

const styles = StyleSheet.create({
  chocRow: {
    gap: Spacings.xs,
    alignItems: 'center',
    backgroundColor: SCAT.blueSoft,
  },
  noChocRow: {
    backgroundColor: '#F3F5F8',
    paddingVertical: 6,
  },
  noChocText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: SCAT.muted,
  },
  chocText: {
    fontFamily: FONTS.title,
    fontSize: 14,
    color: SCAT.blueInk,
  },
  since: {
    fontFamily: FONTS.medium,
    color: SCAT.blueDark,
  },
  flex: {
    flex: 1,
  },

  /* ---- Page ---- */
  page: {
    flex: 1,
    backgroundColor: SCAT.page,
  },
  scroll: {
    padding: Spacings.lg,
    paddingBottom: TAB_BAR_SPACE + Spacings.lg,
  },
  column: {
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH,
    alignSelf: 'center',
    gap: Spacings.md,
  },

  /* ---- Types d'examen ---- */
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.md,
  },
  // Tranche (fond foncé) : 6 px visibles sous la face ; enfoncée : 2 px et la carte descend de 4 px.
  kind: {
    flexGrow: 1,
    flexBasis: 200,
    borderRadius: 18,
    paddingBottom: 6,
  },
  kindPressed: {
    paddingBottom: 2,
    marginTop: 4,
  },
  kindFace: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: Spacings.xs,
    borderRadius: 18,
    padding: Spacings.md,
  },
  kindDisabled: {
    opacity: 0.45,
  },
  kindIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacings.xs,
  },
  kindTitle: {
    fontFamily: FONTS.title,
    fontSize: 18,
    color: SCAT.card,
  },
  kindHint: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: 'rgba(255,255,255,0.92)',
  },

  /* ---- Brouillons ---- */
  draft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
    backgroundColor: SCAT.card,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SCAT.draft,
    padding: Spacings.md,
  },
  // Téléphone : le texte garde sa ligne, « Abandonner » et « Reprendre » passent dessous.
  draftCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: Spacings.sm,
  },
  draftInfo: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
  },
  draftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.md,
  },
  // Ligne des boutons : séparée du texte par un filet, boutons à droite.
  draftActionsCompact: {
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: SCAT.line,
    paddingTop: Spacings.sm,
  },
  draftBody: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 180,
  },
  draftIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SCAT.draftSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftTitle: {
    fontFamily: FONTS.medium,
    fontSize: 16,
    color: SCAT.text,
  },
  draftMeta: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: SCAT.muted,
  },

  /* ---- Historique ---- */
  statusRow: {
    flexDirection: 'row',
  },
  // Espace au-dessus des titres de section (Suivis de reprise, En cours, Historique).
  sectionGap: {
    height: Spacings.sm,
  },
  trCompact: {
    gap: Spacings.sm,
    paddingVertical: 10,
  },
  flexShrink: {
    flexShrink: 1,
  },
  compactMeta: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: SCAT.muted,
    marginTop: 2,
  },
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacings.md,
    paddingVertical: Spacings.sm,
    borderTopWidth: 1,
    borderTopColor: SCAT.line,
  },
  pagerText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: SCAT.muted,
  },
  pagerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pagerGap: {
    fontFamily: FONTS.regular,
    color: SCAT.muted,
    paddingHorizontal: 2,
  },
  pageBtn: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnOn: {
    backgroundColor: SCAT.blue,
  },
  pageBtnHover: {
    backgroundColor: SCAT.blueSoft,
  },
  pageBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: SCAT.blueInk,
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: 15,
    color: SCAT.muted,
  },
  table: {
    backgroundColor: SCAT.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SCAT.line,
    overflow: 'hidden',
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.sm,
    paddingHorizontal: Spacings.md,
    paddingVertical: 12,
  },
  thead: {
    backgroundColor: SCAT.blueSoft,
    paddingVertical: 9,
  },
  trAlt: {
    backgroundColor: '#F8FAFD',
  },
  trHover: {
    backgroundColor: SCAT.blueSoft,
  },
  th: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    color: SCAT.blueDark,
  },
  td: {
    fontFamily: FONTS.body,
    fontSize: 15,
    color: SCAT.text,
  },
  cDate: {
    flex: 1.5,
  },
  cKind: {
    flex: 1.5,
  },
  kindCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cNum: {
    flex: 1,
    textAlign: 'right',
  },
  // Le badge (Oui, Baseline…) se cale à droite de sa colonne, sous « Commotion ».
  cDiag: {
    flex: 1.1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  right: {
    textAlign: 'right',
  },
  cGo: {
    width: 28,
    alignItems: 'flex-end',
  },
});
