import React, { useEffect, useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Spacings from '../../../../../constants/Spacings';
import { DUAL_TASK_SEQUENCE, INSTRUCTIONS, MBESS_ERRORS, MBESS_STANCES } from '../../../../scat6/core/content';
import { dualTaskBest, mbess, tandemGait } from '../../../../scat6/core/scoring';
import { Scat6Button, Scat6Card, Scat6Choice, Scat6Instruction, Scat6Link, Scat6Notice, Scat6SectionTitle, Scat6YesNo } from '../components/Scat6UI';
import { Scat6Counter, Scat6Stopwatch } from '../components/Scat6Widgets';
import { SCAT, FONTS, useScat6Layout } from '../scat6Theme';
import { ScoreTile } from './StepsHistory';
import type { StepProps } from './stepTypes';

/* ===================== 4 · ÉQUILIBRE (mBESS) ===================== */

/**
 * Animation des 3 positions, selon le pied testé (non dominant) : personnage et vue de dessus des pieds
 * en miroir. Rapport largeur / hauteur 720 × 400.
 */
const MBESS_DEMO = {
  droite: require('../../../../../assets/scat6/mbess.gif'),
  gauche: require('../../../../../assets/scat6/mbess-gauche.gif'),
};
const DEMO_WIDTH = 460;

/**
 * 3 positions × 20 s, yeux fermés, mains sur les hanches, pieds nus. 1 point par erreur (10 au plus
 * par position) ; position non tenue 5 s → 10. Mousse facultative.
 */
export const BalanceStep: React.FC<StepProps> = ({ exam, data, showMissing, target }) => {
  const m = data.tests.mbess;

  // Pied testé (non dominant) : gauche par défaut (modifiable).
  useEffect(() => {
    if (!m.foot) exam.patchTests({ mbess: { ...m, foot: 'gauche' } });
  }, [m.foot]);

  const set = (surface: 'firm' | 'foam', i: number, v: number) => {
    const arr = [...(m[surface] ?? [null, null, null])];
    arr[i] = Math.min(10, v);
    exam.patchTests({ mbess: { ...m, [surface]: arr } });
  };

  const stances = (surface: 'firm' | 'foam') => (
    <View style={styles.stances}>
      {MBESS_STANCES.map((s, i) => {
        const value = (m[surface] ?? [])[i] ?? null;
        return (
          <Scat6Card
            key={`${surface}-${s.key}`}
            ref={target(`${surface}-${i}`)}
            highlight={showMissing && value === null}
            style={styles.stance}
          >
            <View>
              <Text style={styles.stanceTitle}>{s.label}</Text>
              <Text style={[styles.help, styles.stanceHint]}>{s.hint}</Text>
            </View>
            {/* Fin des 20 s : un compteur vide passe à 0, l'examinateur n'ajoute que les erreurs comptées. */}
            <Scat6Stopwatch target={20} startLabel="Démarrer 20 s" compact onStop={() => value === null && set(surface, i, 0)} />
            <Scat6Counter label="Erreurs" value={value} max={10} onChange={(v) => set(surface, i, v)} />
            <Scat6Link title="Position non tenue 5 s : noter 10" onPress={() => set(surface, i, 10)} />
          </Scat6Card>
        );
      })}
    </View>
  );

  const firm = mbess(m.firm);
  const foam = mbess(m.foam);
  const { compact } = useScat6Layout();
  // Démonstration : 460 px au plus, toute la largeur de la carte sur téléphone (rapport 720 × 400 gardé).
  const [demoSpace, setDemoSpace] = useState(0);
  const demoWidth = demoSpace ? Math.min(DEMO_WIDTH, demoSpace) : DEMO_WIDTH;

  return (
    <>
      <Scat6Card ref={target('foot')} highlight={showMissing && !m.foot}>
        <Scat6SectionTitle
          title="Pied testé (non dominant)"
          right={
            <View style={styles.row}>
              <Scat6Choice label="Gauche" selected={m.foot === 'gauche'} onPress={() => exam.patchTests({ mbess: { ...m, foot: 'gauche' } })} />
              <Scat6Choice label="Droit" selected={m.foot === 'droite'} onPress={() => exam.patchTests({ mbess: { ...m, foot: 'droite' } })} />
            </View>
          }
        />
        <Text style={styles.help}>Yeux fermés, mains sur les hanches, pieds nus, sans strapping. 20 secondes par position.</Text>
      </Scat6Card>

      {/* Démonstration animée des 3 positions et erreurs à compter. */}
      <Scat6Card>
        <Scat6SectionTitle title="Comment réaliser le test" />
        <View style={styles.demo} onLayout={(e) => setDemoSpace(e.nativeEvent.layout.width)}>
          <View style={[styles.demoFrame, { width: demoWidth }]}>
            <Image
              source={MBESS_DEMO[m.foot ?? 'gauche']}
              style={{ width: demoWidth, height: (demoWidth * 400) / 720 }}
              resizeMode="contain"
              accessibilityLabel="Animation : pieds joints, tandem, unipodal ; yeux fermés, mains sur les hanches ; pied dominant et non dominant indiqués"
            />
          </View>
          <View style={styles.errors}>
            <Text style={styles.errorsTitle}>Chaque erreur coûte 1 point</Text>
            {MBESS_ERRORS.map((e) => (
              <View key={e} style={styles.errorItem}>
                <Ionicons name="close-circle" size={18} color={SCAT.danger} />
                <Text style={styles.errorText}>{e}</Text>
              </View>
            ))}
            <Text style={styles.errorsNote}>
              On compte au maximum 10 erreurs par position (score de 0 à 10). Si le patient ne tient pas la position au moins 5 secondes,
              notez 10.
            </Text>
          </View>
        </View>
      </Scat6Card>

      <Scat6SectionTitle title="Sol ferme" />
      {stances('firm')}

      {m.foam ? (
        <>
          <Scat6SectionTitle
            title="Sol instable"
            right={<Scat6Link title="Retirer le test sur sol instable" icon="close" onPress={() => exam.patchTests({ mbess: { ...m, foam: null } })} />}
          />
          {stances('foam')}
        </>
      ) : (
        <Scat6Button
          title="Ajouter le test sur sol instable (mousse), facultatif"
          icon="add"
          variant="secondary"
          onPress={() => exam.patchTests({ mbess: { ...m, foam: [null, null, null] } })}
          // Téléphone : libellé complet sur deux lignes, bouton sur toute la largeur.
          wrap
          style={compact ? null : styles.alignStart}
        />
      )}

      <View style={styles.row}>
        <ScoreTile label="mBESS sol ferme" value={firm === null ? '—' : `${firm}/30`} />
        {m.foam ? <ScoreTile label="mBESS sol instable" value={foam === null ? '—' : `${foam}/30`} /> : null}
      </View>

      <Scat6Card ref={target('normal')} highlight={showMissing && m.normal === null}>
        <Scat6YesNo
          label="Examen de l’équilibre normal ?"
          hint="Étape suivante, la marche sur une ligne, uniquement si l’équilibre est normal (Oui)."
          value={m.normal}
          onChange={(normal) => exam.patchTests({ mbess: { ...m, normal } })}
        />
      </Scat6Card>
    </>
  );
};

/* ===================== 4 · MARCHE EN TANDEM ===================== */

/**
 * Ligne de 3 m : 1 essai d'entraînement puis 3 essais chronométrés (meilleur temps et moyenne).
 * Échec : sortie de la ligne, écart talon-orteils, appui sur l'examinateur ou un objet.
 */
export const TandemStep: React.FC<StepProps> = ({ exam, data, showMissing, target }) => {
  const td = data.tests.tandem;
  const nextEmpty = td.trials.findIndex((v) => v === null);
  // Téléphone : les 3 essais sur une ligne (colonnes étroites) plutôt que l'un sous l'autre.
  const { compact } = useScat6Layout();
  const result = tandemGait(td.trials);

  // Double tâche : 3 essais, chacun avec son temps et ses erreurs de calcul (nombres manqués de 88, 81…).
  // Essai retenu : le moins d'erreurs, puis le plus rapide (dualTaskBest).
  const dualTrials = td.dualTrials ?? [null, null, null];
  const wrongBy = td.dualWrongByTrial ?? [td.dualWrong ?? [], [], []];
  const dualNext = dualTrials.findIndex((v) => v === null);
  const lastTimed = dualTrials.reduce<number>((acc, v, i) => (v !== null ? i : acc), -1);
  const [active, setActive] = useState(lastTimed >= 0 ? lastTimed : 0);
  const best = dualTaskBest(dualTrials, wrongBy);
  const commit = (trials: (number | null)[], wrong: number[][]) => {
    const b = dualTaskBest(trials, wrong);
    exam.patchTests({
      tandem: {
        ...td,
        dualTrials: trials,
        dualWrongByTrial: wrong,
        dualWrong: undefined,
        dualBestTrial: b?.index ?? null,
        dualBest: b?.time ?? null,
        dualErrors: b?.errors ?? null,
      },
    });
  };
  const setDual = (i: number, v: number | null) => {
    const trials = [...dualTrials];
    trials[i] = v;
    const wrong = wrongBy.map((w) => [...w]);
    if (v === null) wrong[i] = []; // « Effacer » : temps et réponses de l'essai
    commit(trials, wrong);
  };
  const toggleWrong = (n: number) => {
    const wrong = wrongBy.map((w) => [...w]);
    wrong[active] = wrong[active].includes(n) ? wrong[active].filter((x) => x !== n) : [...wrong[active], n];
    commit(dualTrials, wrong);
  };

  const setTrial = (i: number, v: number | null) => {
    const trials = [...td.trials];
    trials[i] = v;
    exam.patchTests({ tandem: { ...td, trials, done: trials.some((x) => x !== null) } });
  };

  return (
    <>
      <Scat6Instruction text={INSTRUCTIONS.tandem} />
      <Scat6Notice>Ligne de 3 m (ruban adhésif). Un essai d’entraînement, puis 3 essais chronométrés.</Scat6Notice>

      <Scat6Card ref={target('chrono')} highlight={showMissing && !td.done}>
        <Scat6Stopwatch
          startLabel={nextEmpty >= 0 ? `Démarrer l’essai ${nextEmpty + 1}` : 'Démarrer'}
          onStop={(s) => {
            if (nextEmpty >= 0) setTrial(nextEmpty, s);
          }}
        />
        <View style={styles.trials}>
          {td.trials.map((v, i) => (
            <View key={i} style={[styles.trial, compact && styles.trialCompact]}>
              <Text style={styles.trialLabel}>Essai {i + 1}</Text>
              <Text style={[styles.trialValue, v !== null && v < 0 && { color: SCAT.danger }]}>
                {v === null ? '—' : v < 0 ? 'Échec' : `${v} s`}
              </Text>
              <View style={styles.row}>
                {v === null || v >= 0 ? <Scat6Link title="Échec" onPress={() => setTrial(i, -1)} /> : null}
                {v !== null ? <Scat6Link title="Effacer" danger onPress={() => setTrial(i, null)} /> : null}
              </View>
            </View>
          ))}
        </View>
      </Scat6Card>

      {result && (
        <View style={styles.row}>
          <ScoreTile label="Meilleur temps" value={`${result.best} s`} />
          <ScoreTile label="Moyenne" value={`${result.mean} s`} />
          {result.failed ? <ScoreTile label="Essais échoués" value={String(result.failed)} muted /> : null}
        </View>
      )}

      <Scat6Card>
        <Scat6SectionTitle title="Double tâche (facultative)" />
        <Scat6Instruction text={INSTRUCTIONS.dualTask} />

        {/* Temps : même chronomètre que la marche simple, rien à taper. */}
        <Scat6Stopwatch
          startLabel={dualNext >= 0 ? `Démarrer l’essai ${dualNext + 1}` : 'Démarrer'}
          onStart={() => {
            // Les réponses suivent l'essai qui démarre.
            if (dualNext >= 0) setActive(dualNext);
          }}
          onStop={(sec) => {
            if (dualNext >= 0) {
              setDual(dualNext, sec);
              setActive(dualNext);
            }
          }}
        />
        {/* Un essai = son temps + ses erreurs ; cliquer un essai pour saisir / revoir ses réponses. */}
        <View style={styles.trials}>
          {dualTrials.map((v, i) => {
            const errors = wrongBy[i]?.length ?? 0;
            const isBest = best?.index === i;
            return (
              <Pressable
                key={i}
                onPress={() => setActive(i)}
                style={({ hovered }: any) => [styles.trial, compact && styles.trialCompact, styles.dualTrial, active === i && styles.dualTrialOn, hovered && active !== i && styles.numberHover]}
                accessibilityRole="button"
                accessibilityState={{ selected: active === i }}
              >
                <View style={styles.dualTrialHead}>
                  <Text style={styles.trialLabel}>Essai {i + 1}</Text>
                  {/* Téléphone : pas de pastille (place) ; l'essai retenu est donné sous les essais. */}
                  {isBest && !compact ? <Text style={styles.bestTag}>Retenu</Text> : null}
                </View>
                <Text style={[styles.trialValue, v !== null && v < 0 && { color: SCAT.danger }]}>
                  {v === null ? '—' : v < 0 ? 'Échec' : `${v} s`}
                </Text>
                {/* Centré sous le temps ; téléphone : « erreur(s) » puis « de calcul » sur deux lignes nettes. */}
                <Text style={[styles.help, styles.dualErrors]}>
                  {errors} erreur{errors > 1 ? 's' : ''}
                  {compact ? '\n' : ' '}de calcul
                </Text>
                <View style={styles.row}>
                  {v === null || v >= 0 ? <Scat6Link title="Échec" onPress={() => setDual(i, -1)} /> : null}
                  {v !== null || errors > 0 ? <Scat6Link title="Effacer" danger onPress={() => setDual(i, null)} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Calcul : la suite attendue ; un clic sur un nombre manqué le compte comme erreur de l'essai choisi. */}
        <View>
          <Text style={styles.dualTitle}>Réponses attendues · essai {active + 1}</Text>
          <Text style={styles.help}>Cliquez sur un nombre si le patient se trompe ou le saute.</Text>
        </View>
        <View style={styles.sequence}>
          {DUAL_TASK_SEQUENCE.map((n) => {
            const wrong = wrongBy[active]?.includes(n) ?? false;
            return (
              <Pressable
                key={n}
                onPress={() => toggleWrong(n)}
                style={({ hovered }: any) => [styles.number, wrong && styles.numberWrong, !wrong && hovered && styles.numberHover]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: wrong }}
                accessibilityLabel={`${n}${wrong ? ' : erreur' : ''}`}
              >
                <Text style={[styles.numberText, wrong && styles.numberTextWrong]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.row}>
          <ScoreTile
            label={best ? `Essai retenu (${best.index + 1}) : moins d’erreurs, puis plus rapide` : 'Essai retenu'}
            value={best ? `${best.time} s · ${best.errors} erreur${best.errors > 1 ? 's' : ''}` : '—'}
          />
        </View>
      </Scat6Card>
    </>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.xs,
  },
  alignStart: {
    alignSelf: 'flex-start',
  },
  help: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: SCAT.muted,
  },
  demo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacings.lg,
  },
  // Taille fixe au rapport 720 × 400 : une largeur souple laisse des bandes vides sur le web.
  demoFrame: {
    width: DEMO_WIDTH,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SCAT.line,
    overflow: 'hidden',
  },
  errors: {
    flexGrow: 1,
    flexBasis: 260,
    gap: Spacings.xs,
  },
  errorsTitle: {
    fontFamily: FONTS.title,
    fontSize: 15,
    color: SCAT.blueInk,
  },
  errorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xs,
  },
  errorText: {
    fontFamily: FONTS.body,
    fontSize: 16,
    color: SCAT.text,
  },

  /* ---- Positions ---- */
  stances: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.md,
  },
  stance: {
    flexGrow: 1,
    flexBasis: 260,
    gap: Spacings.sm,
    padding: Spacings.md,
  },
  // Deux lignes réservées : les chronomètres des trois positions restent alignés.
  stanceHint: {
    minHeight: 44,
    fontSize: 15,
  },
  errorsNote: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: SCAT.text,
    marginTop: Spacings.xs,
  },
  stanceTitle: {
    fontFamily: FONTS.title,
    fontSize: 17,
    color: SCAT.blueInk,
  },

  /* ---- Tandem ---- */
  trials: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.sm,
  },
  trialCompact: {
    flexBasis: 0,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  trial: {
    flexGrow: 1,
    flexBasis: 180,
    borderWidth: 1,
    borderColor: SCAT.line,
    borderRadius: 14,
    padding: Spacings.sm,
    alignItems: 'center',
  },
  trialLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: SCAT.muted,
  },
  trialValue: {
    fontFamily: FONTS.title,
    fontSize: 24,
    color: SCAT.blueInk,
  },
  dualTrial: {
    borderWidth: 1.5,
  },
  dualTrialOn: {
    borderColor: SCAT.blue,
    backgroundColor: SCAT.blueSoft,
  },
  dualErrors: {
    textAlign: 'center',
    lineHeight: 17,
  },
  dualTrialHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xs,
  },
  bestTag: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: SCAT.success,
    backgroundColor: SCAT.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  dualTitle: {
    fontFamily: FONTS.title,
    fontSize: 15,
    color: SCAT.blueInk,
  },
  sequence: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.xs,
  },
  number: {
    minWidth: 52,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: SCAT.blueLine,
    backgroundColor: SCAT.card,
    alignItems: 'center',
  },
  numberHover: {
    backgroundColor: SCAT.blueSoft,
  },
  numberWrong: {
    backgroundColor: SCAT.dangerSoft,
    borderColor: SCAT.danger,
  },
  numberText: {
    fontFamily: FONTS.title,
    fontSize: 18,
    color: SCAT.blueInk,
    fontVariant: ['tabular-nums'],
  },
  numberTextWrong: {
    color: SCAT.dangerDark,
    textDecorationLine: 'line-through',
  },
});
