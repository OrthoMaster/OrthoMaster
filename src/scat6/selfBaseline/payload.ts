/**
 * Baseline envoyée par le patient — QR « SCAT6:2: » de l'application patient (repo orthomaster-scat,
 * scat-app › src/share/qr-payload.ts ; spec : SCAT6_QR_Baseline_Dac_ta_SCAT6-2.md, D35–D40).
 * TypeScript pur, sans React. Le décodage et les scores doivent rester identiques à ceux de l'application patient :
 * même préfixe, mêmes contrôles, mêmes règles de calcul (le PDF du patient affiche les mêmes scores).
 *
 * Indicatif : une baseline auto-évaluée n'est jamais comparée aux examens SCAT6 du médecin (« pas de mélange »).
 */
import type { SportId } from '../core/types';

export const QR_PREFIX = 'SCAT6:2:';
export const QR_KIND_BASELINE = 'b';

/** Versions de contenu que l'application sait lire (champ `cv`). Nouvelle version patient → l'ajouter ici. */
export const QR_KNOWN_CONTENT_VERSIONS: readonly string[] = ['scat6-fr-proto-2026.11'];

export const QR_SKIPPABLE_STEPS = ['orientation', 'memoire', 'concentration', 'memoire-differee'] as const;
export type QrSkippableStep = (typeof QR_SKIPPABLE_STEPS)[number];
export const QR_SKIP_REASONS = ['Je ne peux pas le faire maintenant', 'Je préfère le faire avec un médecin'] as const;
export const QR_STEP_LABEL: Record<QrSkippableStep, string> = {
  orientation: 'Orientation',
  memoire: 'Mémoire immédiate',
  concentration: 'Concentration',
  'memoire-differee': 'Mémoire différée',
};

const SYMPTOM_COUNT = 22;
const SYMPTOM_MAX = 6;

export type SelfBaselineQr = {
  k: typeof QR_KIND_BASELINE;
  id: string;
  cv: string;
  /** Fin de la baseline chez le patient (ISO). */
  d: string;
  by: number | null;
  /** Sport de l'application patient (liste plus large que celle d'OrthoMaster). */
  sp: [string, string | null] | null;
  l: 'A' | 'B' | 'C';
  /** S.1 → S.22 : « 0 »–« 6 », « - » = sans réponse. */
  sy: string;
  o: string | null;
  m: [number, number, number] | null;
  cd: number | null;
  cm: [number, number] | null;
  dr: number | null;
  sk: Partial<Record<QrSkippableStep, number | null>>;
};

export type QrError = 'not_scat6' | 'unreadable' | 'unknown_kind' | 'unknown_version';

export const QR_ERROR_MESSAGES: Record<QrError, string> = {
  not_scat6: 'QR non reconnu',
  unreadable: 'QR illisible',
  unknown_kind: 'Type de données non pris en charge',
  unknown_version: 'Version non prise en charge',
};

/** Explication affichée sous le titre de l'erreur. */
export const QR_ERROR_DETAILS: Record<QrError, string> = {
  not_scat6: 'Ce QR code ne vient pas de l’application SCAT6 du patient.',
  unreadable: 'Les données de ce QR code sont incomplètes ou abîmées.',
  unknown_kind: 'Ce QR code contient un autre type de données que la baseline.',
  unknown_version: 'Cette baseline vient d’une version de l’application patient que cette version d’OrthoMaster ne sait pas lire. Mettez OrthoMaster à jour.',
};

export type DecodeResult = { ok: true; data: SelfBaselineQr } | { ok: false; error: QrError };

const isInt = (x: unknown, min: number, max: number) => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const isIntOrNull = (x: unknown, min: number, max: number) => x === null || isInt(x, min, max);

/** Contrôles 1 à 5 de la spec ; 6 (déjà importée) côté serveur, 7 (année de naissance) à l'écran. */
export function decodeSelfBaselineQr(text: string): DecodeResult {
  const raw = (text ?? '').trim();
  if (!raw.startsWith(QR_PREFIX)) return { ok: false, error: 'not_scat6' };
  let q: Record<string, unknown>;
  try {
    q = JSON.parse(raw.slice(QR_PREFIX.length));
  } catch {
    return { ok: false, error: 'unreadable' };
  }
  if (!q || typeof q !== 'object' || Array.isArray(q)) return { ok: false, error: 'unreadable' };
  if (q.k !== QR_KIND_BASELINE) return { ok: false, error: 'unknown_kind' };
  if (typeof q.cv !== 'string' || !QR_KNOWN_CONTENT_VERSIONS.includes(q.cv)) return { ok: false, error: 'unknown_version' };
  return isValid(q) ? { ok: true, data: q as SelfBaselineQr } : { ok: false, error: 'unreadable' };
}

function isValid(q: Record<string, unknown>): boolean {
  const year = new Date().getFullYear();
  const { sp, m, cm, sk } = q as any;
  return (
    typeof q.id === 'string' &&
    q.id.length > 0 &&
    q.id.length <= 64 &&
    typeof q.d === 'string' &&
    !Number.isNaN(Date.parse(q.d)) &&
    isIntOrNull(q.by, 1900, year) &&
    (sp === null || (Array.isArray(sp) && sp.length === 2 && typeof sp[0] === 'string' && (sp[1] === null || typeof sp[1] === 'string'))) &&
    ['A', 'B', 'C'].includes(q.l as string) &&
    typeof q.sy === 'string' &&
    new RegExp(`^[0-6-]{${SYMPTOM_COUNT}}$`).test(q.sy) &&
    (q.o === null || (typeof q.o === 'string' && /^[01]{5}$/.test(q.o))) &&
    (m === null || (Array.isArray(m) && m.length === 3 && m.every((n: unknown) => isInt(n, 0, 10)))) &&
    isIntOrNull(q.cd, 0, 4) &&
    (cm === null || (Array.isArray(cm) && cm.length === 2 && isInt(cm[0], 0, 99) && typeof cm[1] === 'number' && cm[1] >= 0 && cm[1] < 3600)) &&
    isIntOrNull(q.dr, 0, 10) &&
    !!sk &&
    typeof sk === 'object' &&
    // {} vide relu depuis le serveur PHP peut revenir en [] : accepté.
    Object.entries(sk).every(
      ([step, r]) => QR_SKIPPABLE_STEPS.includes(step as QrSkippableStep) && isIntOrNull(r, 0, QR_SKIP_REASONS.length - 1)
    )
  );
}

// ── Scores (mêmes règles que l'application patient et que son PDF) ─────────────────────────────

export type Score = { score: number; max: number } | null;

export type SelfBaselineSummary = {
  symptoms: { count: number; countMax: number; severity: number; severityMax: number; missing: number } | null;
  orientation: Score;
  immediate: Score;
  concentration: Score;
  delayed: Score;
  total: Score;
};

export function selfBaselineSummary(q: SelfBaselineQr): SelfBaselineSummary {
  const answered = [...q.sy].filter((c) => c !== '-').map(Number);
  const symptoms = answered.length
    ? {
        count: answered.filter((v) => v > 0).length,
        countMax: SYMPTOM_COUNT,
        severity: answered.reduce((s, v) => s + v, 0),
        severityMax: SYMPTOM_COUNT * SYMPTOM_MAX,
        missing: SYMPTOM_COUNT - answered.length,
      }
    : null;
  const orientation: Score = q.o === null ? null : { score: [...q.o].filter((c) => c === '1').length, max: 5 };
  const immediate: Score = q.m === null ? null : { score: q.m.reduce((s, n) => s + n, 0), max: 30 };
  // Concentration /5 = chiffres à l'envers /4 + mois à l'envers /1 (sans erreur et en moins de 30 s).
  const concentration: Score =
    q.cd === null || q.cm === null ? null : { score: q.cd + (q.cm[0] === 0 && q.cm[1] < 30 ? 1 : 0), max: 5 };
  const delayed: Score = q.dr === null ? null : { score: q.dr, max: 10 };
  const parts = [orientation, immediate, concentration, delayed];
  const total: Score = parts.some((p) => p === null) ? null : { score: parts.reduce((s, p) => s + p!.score, 0), max: 50 };
  return { symptoms, orientation, immediate, concentration, delayed, total };
}

/** Sport du formulaire « Nouveau patient » : celui du QR s'il existe dans OrthoMaster, sinon « Général ». */
export function sportFromQr(sp: SelfBaselineQr['sp']): SportId {
  const id = sp?.[0];
  return id === 'football' || id === 'judo' || id === 'hockey_glace' ? id : 'general';
}

/** Libellé du sport déclaré dans l'application patient (pour information). */
export function qrSportLabel(sp: SelfBaselineQr['sp']): string | null {
  if (!sp) return null;
  const labels: Record<string, string> = {
    football: 'Football',
    rugby: 'Rugby',
    judo: 'Judo',
    hockey_glace: 'Hockey sur glace',
    hockey_gazon: 'Hockey sur gazon',
    general: 'Autre sport',
  };
  return labels[sp[0]] ?? sp[0];
}

/** Étapes passées, avec la raison donnée par le patient. */
export function skippedLabels(q: SelfBaselineQr): string[] {
  return Object.entries(q.sk ?? {}).map(([step, r]) => {
    const label = QR_STEP_LABEL[step as QrSkippableStep] ?? step;
    const reason = typeof r === 'number' ? QR_SKIP_REASONS[r] : null;
    return reason ? `${label} : ${reason}` : label;
  });
}
