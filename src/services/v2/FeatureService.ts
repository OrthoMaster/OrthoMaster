import axiosInstance, { baseUrl } from './axiosInstance';

/**
 * Modules activés côté serveur (Voyager › Paramètres › System) :
 *  - booking : Formations › Tutorat
 *  - scat6   : Outils › SCAT6 (en plus : réservé aux médecins)
 */
export interface AppFeatures {
  booking: boolean;
  scat6: boolean;
}

export const getAppFeatures = async (): Promise<AppFeatures> => {
  const response = await axiosInstance.get(`${baseUrl}/features`);
  const data = response.data?.data ?? {};
  return { booking: data.booking === true, scat6: data.scat6 === true };
};
