import { useQuery } from '@tanstack/react-query';

import { AppFeatures, getAppFeatures } from '../services/v2/FeatureService';

export const APP_FEATURES_KEY = ['app-features'];

/**
 * Modules activés (Tutorat, SCAT6). Tant que la réponse n'est pas arrivée, ou en cas d'erreur :
 * modules masqués (un bouton qui apparaît vaut mieux qu'un bouton qui disparaît sous le doigt).
 * Revérifié à chaque ouverture d'un écran qui l'utilise, au plus une fois par minute.
 */
export const useAppFeatures = (): AppFeatures & { loaded: boolean } => {
  const { data } = useQuery({
    queryKey: APP_FEATURES_KEY,
    queryFn: getAppFeatures,
    staleTime: 60 * 1000,
    refetchOnMount: true,
    retry: 1,
  });
  return { booking: data?.booking ?? false, scat6: data?.scat6 ?? false, loaded: !!data };
};
