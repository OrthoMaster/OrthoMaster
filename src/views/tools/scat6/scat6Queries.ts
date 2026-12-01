import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { QueryClient } from '@tanstack/react-query';

/** Clés react-query de l'espace SCAT6. */
export const SCAT6_PATIENTS_KEY = ['scat6', 'patients'];
export const SCAT6_EXAMS_KEY = ['scat6', 'exams'];
export const scat6PatientKey = (id: number) => ['scat6', 'patient', id];
export const scat6ExamKey = (uuid: string) => ['scat6', 'exam', uuid];

/** Après une création, une sauvegarde ou une signature : listes et fiches relues. */
export const invalidateScat6 = (client: QueryClient) => client.invalidateQueries({ queryKey: ['scat6'] });

/**
 * Masque la barre d'onglets flottante pendant qu'un écran a le focus (examen en cours).
 * Compteur plutôt que bascule : le « rétablir » de l'écran quitté peut passer après le « masquer » du suivant.
 */
let hiders = 0;
export const useHideScat6TabBar = (navigation: any) => {
  useFocusEffect(
    useCallback(() => {
      const tabs = navigation.getParent('scat6-tabs');
      hiders += 1;
      tabs?.setOptions({ tabBarStyle: { display: 'none' } });
      return () => {
        hiders = Math.max(0, hiders - 1);
        if (hiders === 0) tabs?.setOptions({ tabBarStyle: undefined });
      };
    }, [navigation])
  );
};

/** Ouvre un écran de la pile Patients depuis n'importe quel onglet de l'espace. */
export const openInPatients = (
  navigation: any,
  screen: 'scat6-patient' | 'scat6-exam' | 'scat6-report' | 'scat6-rts',
  params: object
) => {
  navigation.navigate('scat6-patients-tab', { screen, params, initial: false });
};

/*
 * Retour = remonter d'un niveau dans la pile de l'onglet, jamais « l'écran d'avant » de l'historique.
 *  - Onglet Patients (Patients › Patient › examen / rapport / reprise) : retour à la fiche du patient,
 *    même après un re-test lancé depuis un autre rapport.
 *  - Onglet Examens (Examens › rapport / brouillon) : retour à la liste des examens.
 * popTo revient à l'écran s'il est dans la pile (en dépilant ce qui est au-dessus), sinon il le met
 * à la place de l'écran courant.
 */

/** L'écran est-il dans la pile Patients (et non dans celle de l'onglet Examens) ? */
const inPatientsStack = (navigation: any) => !!navigation.getState?.()?.routeNames?.includes('scat6-patient');

/** Remonter à la liste des patients (ou des examens dans l'onglet Examens). */
export const goUpToPatients = (navigation: any) =>
  inPatientsStack(navigation) ? navigation.popTo('scat6-patients') : navigation.popTo('scat6-exams');

/** Remonter à la fiche du patient (la liste si le patient n'est pas encore connu ; onglet Examens : sa liste). */
export const goUpToPatient = (navigation: any, patientId: number | null | undefined) => {
  if (!inPatientsStack(navigation)) return navigation.popTo('scat6-exams');
  return patientId ? navigation.popTo('scat6-patient', { patientId }) : goUpToPatients(navigation);
};

/** Fiche du patient ou suivi de reprise : dans la pile courante, ou dans l'onglet Patients depuis Examens. */
export const openPatientScreen = (navigation: any, screen: 'scat6-patient' | 'scat6-rts', params: object) => {
  if (!inPatientsStack(navigation)) return openInPatients(navigation, screen, params);
  // Fiche déjà dans la pile : on y revient (popTo) plutôt que d'en empiler une deuxième.
  return screen === 'scat6-patient' ? navigation.popTo(screen, params) : navigation.navigate(screen, params);
};
