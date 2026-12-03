import React from 'react';

/**
 * Web : pas de scan du QR (la baseline du patient s'importe depuis son PDF, voir pickPatientPdf).
 * Fichier séparé pour ne pas inclure expo-camera dans le bundle web : son module web lance, dès le
 * chargement de l'application, un worker qui télécharge jsQR depuis un CDN externe (cdn.jsdelivr.net).
 */
export const Scat6QrCamera: React.FC<{ active: boolean; onScanned: (text: string) => void; onCancel: () => void }> = () => null;
