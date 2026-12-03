import { readScat6Data } from '../../../../scat6/selfBaseline/pdfData';

const MAX_BYTES = 20 * 1024 * 1024;

export type PickedPdf = { ok: true; text: string } | { ok: false; title: string; message: string } | null;

/**
 * Web : le médecin choisit le PDF de baseline du patient (fichier reçu par mail…). Le texte SCAT6:2: est lu dans
 * les informations du fichier, sans envoyer le PDF nulle part. null : aucun fichier choisi.
 */
export const pickPatientPdf = (): Promise<PickedPdf> =>
  new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve(null);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (file.size > MAX_BYTES) {
        return resolve({ ok: false, title: 'Fichier trop volumineux', message: 'Choisissez le PDF de baseline créé par l’application du patient.' });
      }
      const text = await readScat6Data(new Uint8Array(await file.arrayBuffer()));
      resolve(
        text
          ? { ok: true, text }
          : {
              ok: false,
              title: 'Aucune baseline dans ce PDF',
              message:
                'Ce fichier ne contient pas la baseline du patient. Utilisez le PDF d’origine envoyé par l’application patient (un PDF imprimé puis scanné ne la contient plus), ou scannez son QR code depuis l’application mobile OrthoMaster.',
            }
      );
    };
    input.click();
  });
