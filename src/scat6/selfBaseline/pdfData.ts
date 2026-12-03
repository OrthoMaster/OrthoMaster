/**
 * PDF de baseline de l'application patient : le texte du QR (SCAT6:2:…) y est aussi écrit dans les informations
 * du document (clé /SCAT6Data, invisible sur la page). Import du PDF du patient (OrthoMaster web) sans lire
 * l'image du QR. Copie du lecteur de scat-app › src/share/pdf-data.ts.
 * Absente si le PDF a été imprimé puis scanné, ou réimprimé en PDF : il faut alors scanner le QR.
 *
 * pdf-lib est chargé seulement à l'import d'un PDF, et depuis son paquet autonome (dist, tslib inclus) : importé
 * normalement, son tslib casse le bundle (« Cannot destructure property '__extends' », écran blanc au démarrage).
 */
export const PDF_DATA_KEY = 'SCAT6Data';

/** Le texte trouvé, ou null (pas un PDF, pas de donnée, illisible). Ne lève jamais d'erreur. */
export async function readScat6Data(pdf: Uint8Array | ArrayBuffer): Promise<string | null> {
  try {
    const lib: typeof import('pdf-lib') = require('pdf-lib/dist/pdf-lib.min.js');
    const { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } = lib;
    const doc = await PDFDocument.load(pdf, { updateMetadata: false, ignoreEncryption: true });
    const ctx = doc.context;
    const info = ctx.trailerInfo.Info ? ctx.lookupMaybe(ctx.trailerInfo.Info, PDFDict) : undefined;
    const value = info?.lookup(PDFName.of(PDF_DATA_KEY));
    if (value instanceof PDFHexString || value instanceof PDFString) return value.decodeText();
    return null;
  } catch {
    return null;
  }
}
