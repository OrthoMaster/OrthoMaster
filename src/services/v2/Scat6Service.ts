import { AxiosError } from 'axios';
import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Buffer } from 'buffer';
import axiosInstance, { baseUrl } from './axiosInstance';

import type { Diagnosis, ExamKind, ListId, Neuro, Scat6Data, Scat6Step, Scat6Summary, SportId } from '../../scat6/core/types';
import type { PatientStatus, RtsSetback, RtsStepNumber, RtsStepState } from '../../scat6/core/rts';
import type { SelfBaselineQr } from '../../scat6/selfBaseline/payload';

/**
 * API SCAT6 (Outils › SCAT6, médecins seulement). Routes : orthomaster-cms › Scat6Controller.
 * Enveloppe { success, data } ; les erreurs remontent avec le message du serveur (Scat6Error).
 */

export interface Scat6LastAssessment {
  uuid: string;
  exam_kind: ExamKind;
  status: 'draft' | 'completed';
  diagnosis: Diagnosis | null;
  updated_at: string;
}

export interface Scat6Patient {
  id: number;
  name: string;
  birth_year: number;
  age: number | null;
  sport: SportId;
  notes: string | null;
  created_at: string | null;
  assessments_count: number;
  has_baseline: boolean;
  drafts_count: number;
  last_assessment: Scat6LastAssessment | null;
  /** État déduit des décisions du médecin (examens signés, suivi de reprise). */
  status: PatientStatus;
}

export interface Scat6AssessmentRow {
  uuid: string;
  patient_id: number;
  patient_name: string | null;
  patient_sport: SportId | null;
  exam_kind: ExamKind;
  status: 'draft' | 'completed';
  step: Scat6Step | 'resultat' | null;
  word_list: ListId;
  diagnosis: Diagnosis | null;
  neuro: Neuro | null;
  summary: Scat6Summary | null;
  signed_by: string | null;
  injury_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string | null;
}

export interface Scat6Rts {
  id: number;
  patient_id: number;
  assessment_uuid: string | null;
  injury_at: string;
  current_step: RtsStepNumber;
  status: 'active' | 'completed' | 'closed';
  steps: Partial<Record<string, RtsStepState>>;
  setbacks: RtsSetback[];
  notes: string | null;
  min_competition_days: number | null;
  earliest_competition: string | null;
  completed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Scat6RtsDetail extends Scat6Rts {
  exams_since_injury: { uuid: string; exam_kind: ExamKind; diagnosis: Diagnosis | null; completed_at: string | null }[];
}

/**
 * Baseline envoyée par le patient (application patient, QR « SCAT6:2: » scanné ou PDF importé).
 * Indicative : jamais comparée aux examens SCAT6 du médecin.
 */
export interface Scat6SelfBaseline {
  id: number;
  patient_id: number;
  qr_id: string;
  content_version: string;
  completed_at: string | null;
  imported_at: string | null;
  payload: SelfBaselineQr;
}

export interface Scat6PatientDetail extends Scat6Patient {
  assessments: Scat6AssessmentRow[];
  /** Suivis de reprise, le plus récent en tête. */
  rts: Scat6Rts[];
  /** Baselines envoyées par le patient, la plus récente en tête (absent avec un ancien serveur). */
  self_baselines?: Scat6SelfBaseline[];
}

export interface Scat6AssessmentDetail extends Scat6AssessmentRow {
  content_version: string;
  data: Scat6Data;
  notes: string | null;
  patient: Scat6Patient;
  /** Dernière baseline signée du patient (hors cet examen). */
  baseline: Scat6AssessmentRow | null;
}

export interface Scat6PatientInput {
  name: string;
  birth_year: number;
  sport: SportId;
  notes?: string | null;
}

export interface Scat6DraftInput {
  patient_id: number;
  exam_kind: ExamKind;
  injury_at: string | null;
  word_list: ListId;
  step: Scat6Step;
  started_at?: string;
  data: Scat6Data;
}

export class Scat6Error extends Error {
  status: number | null;
  constructor(message: string, status: number | null) {
    super(message);
    this.status = status;
  }
}

/** Message lisible : erreur métier du serveur, première erreur de validation, ou message générique. */
const toError = (e: AxiosError<any>) => {
  const body = e.response?.data;
  const validation = body?.errors ? (Object.values(body.errors)[0] as string[] | undefined)?.[0] : null;
  const message = body?.error ?? validation ?? body?.message ?? 'Erreur de connexion. Réessayez.';
  return new Scat6Error(message, e.response?.status ?? null);
};

const unwrap = <T,>(promise: Promise<{ data: { success?: boolean; data: T } }>) =>
  promise
    .then((response) => response.data.data)
    .catch((e: AxiosError) => {
      throw toError(e);
    });

/* ---- Patients ---- */

export const getScat6Patients = (q?: string) =>
  unwrap<Scat6Patient[]>(axiosInstance.get(`${baseUrl}/scat/patients`, { params: q ? { q } : undefined }));

export const getScat6Patient = (id: number) => unwrap<Scat6PatientDetail>(axiosInstance.get(`${baseUrl}/scat/patients/${id}`));

export const createScat6Patient = (input: Scat6PatientInput) =>
  unwrap<Scat6Patient>(axiosInstance.post(`${baseUrl}/scat/patients`, input));

export const updateScat6Patient = (id: number, input: Scat6PatientInput) =>
  unwrap<Scat6Patient>(axiosInstance.put(`${baseUrl}/scat/patients/${id}`, input));

export const deleteScat6Patient = (id: number) =>
  unwrap<undefined>(axiosInstance.delete(`${baseUrl}/scat/patients/${id}`));

/* ---- Baselines envoyées par le patient ---- */

/** Erreur 409 : cette baseline est déjà dans le dossier du patient. */
export const isScat6Duplicate = (e: unknown) => e instanceof Scat6Error && e.status === 409;

export const importScat6SelfBaseline = (patientId: number, payload: SelfBaselineQr) =>
  unwrap<Scat6SelfBaseline>(axiosInstance.post(`${baseUrl}/scat/patients/${patientId}/self-baselines`, { payload }));

export const deleteScat6SelfBaseline = (id: number) =>
  unwrap<undefined>(axiosInstance.delete(`${baseUrl}/scat/self-baselines/${id}`));

/* ---- Examens ---- */

export const getScat6Assessments = () => unwrap<Scat6AssessmentRow[]>(axiosInstance.get(`${baseUrl}/scat/assessments`));

export const getScat6Assessment = (uuid: string) =>
  unwrap<Scat6AssessmentDetail>(axiosInstance.get(`${baseUrl}/scat/assessments/${uuid}`));

/** Sauvegarde automatique (crée l'examen au premier appel). */
export const saveScat6Draft = (uuid: string, input: Scat6DraftInput) =>
  unwrap<Scat6AssessmentRow>(axiosInstance.put(`${baseUrl}/scat/assessments/${uuid}`, input));

export const completeScat6Assessment = (
  uuid: string,
  input: { diagnosis: Diagnosis | null; neuro: Neuro | null; notes: string; attested: boolean }
) => unwrap<Scat6AssessmentDetail>(axiosInstance.post(`${baseUrl}/scat/assessments/${uuid}/complete`, input));

export const deleteScat6Draft = (uuid: string) =>
  unwrap<undefined>(axiosInstance.delete(`${baseUrl}/scat/assessments/${uuid}`));

/* ---- Retour au sport ---- */

export const getScat6Rts = (id: number) => unwrap<Scat6RtsDetail>(axiosInstance.get(`${baseUrl}/scat/rts/${id}`));

export const createScat6Rts = (input: { patient_id: number; injury_at: string }) =>
  unwrap<Scat6RtsDetail>(axiosInstance.post(`${baseUrl}/scat/rts`, input));

export const updateScat6Rts = (
  id: number,
  input: {
    current_step: RtsStepNumber;
    injury_at?: string;
    steps: Partial<Record<string, RtsStepState>>;
    setbacks: RtsSetback[];
    notes: string | null;
    close?: boolean;
  }
) => unwrap<Scat6RtsDetail>(axiosInstance.put(`${baseUrl}/scat/rts/${id}`, input));

export const deleteScat6Rts = (id: number) => unwrap<undefined>(axiosInstance.delete(`${baseUrl}/scat/rts/${id}`));

/**
 * Ouvre un PDF servi par l'API (jeton requis : un simple lien ne porterait pas l'en-tête d'authentification).
 * Web : nouvel onglet, ou téléchargement si l'onglet est bloqué.
 * Mobile : fichier dans le cache puis feuille de partage du système (Aperçu, Fichiers, Mail, imprimer…).
 */
const openPdf = async (url: string, fileName: string) => {
  try {
    if (Platform.OS === 'web') {
      const response = await axiosInstance.get(url, { responseType: 'blob', timeout: 60000 });
      const blobUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const tab = window.open(blobUrl, '_blank');
      if (!tab) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return;
    }

    const response = await axiosInstance.get(url, { responseType: 'arraybuffer', timeout: 60000 });
    // Nom unique : le partage d'un fichier déjà présent dans le cache échouerait à l'écriture.
    const safeName = fileName.replace(/[^\w.\- ]+/g, '_').replace(/\.pdf$/i, '');
    const file = new File(Paths.cache, `${safeName}-${Date.now()}.pdf`);
    file.create();
    file.write(new Uint8Array(response.data));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileName });
    } else {
      throw new Error('Le partage de fichiers n’est pas disponible sur cet appareil.');
    }
  } catch (e) {
    // Réponse d'erreur en blob / octets : on relit le JSON pour garder le message du serveur.
    const err = e as AxiosError<any>;
    const data = err.response?.data;
    try {
      if (typeof Blob !== 'undefined' && data instanceof Blob) {
        err.response!.data = JSON.parse(await data.text());
      } else if (data instanceof ArrayBuffer) {
        err.response!.data = JSON.parse(Buffer.from(data).toString('utf8'));
      }
    } catch {
      // pas du JSON : message générique
    }
    if (!err.isAxiosError) throw e;
    throw toError(err);
  }
};

/** Certificat de reprise : contact (étape 5) ou compétition (étape 6). */
export const openScat6Certificate = (id: number, type: 'contact' | 'competition', fileName: string) =>
  openPdf(`${baseUrl}/scat/rts/${id}/certificate/${type}`, fileName);

/** Rapport PDF d'un examen signé (web : nouvel onglet ; mobile : feuille de partage). */
export const openScat6Report = (uuid: string, fileName: string) =>
  openPdf(`${baseUrl}/scat/assessments/${uuid}/pdf`, fileName);
