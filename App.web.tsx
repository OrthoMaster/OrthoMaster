// App.web.tsx
import React, { useEffect, useState, useRef } from 'react';
import { Dimensions, Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient } from '@tanstack/react-query';
import * as Linking from "expo-linking";
import { webDocumentTitle } from "./src/navigation/webTitles";
const prefix = Linking.createURL('/');

import { Animated } from 'react-native';

import { AppTab } from './src/navigation/AppTab';
import { AuthStack } from './src/navigation/stacks/AuthStack';
import { navigationRef } from './src/navigation/RootNavigation';

import { GlobalProvider } from './src/component/GlobalContext';
import { Provider } from 'react-native-paper';
import { UseCaptureGuard } from './src/component/captureGuard/useCaptureGuard';
import * as Font from 'expo-font';
import CustomSplashScreen from './src/views/splash/CustomSplashScreen';
import { useGetUser } from './src/hooks/auth.hook';
import { authEvents, sendError } from './src/services/v2/AuthService';

import SessionExpiredScreen from './src/views/auth/components/SessionExpiredScreen';
import DownloadPage from './src/views/download/DownloadPage';

const queryClient = new QueryClient();

export default function App({ navigation }) {
  const [windowWidth, setWindowWidth] = useState(Dimensions.get('window').width);

  const [showSplash, setShowSplash] = useState(true);
  const [appIsReady, setAppIsReady] = useState(false);
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const [showOverlay, setShowOverlay] = useState(false);

  const { data: user } = useGetUser();
  const [showSessionExpired, setShowSessionExpired] = useState(false);
  const previousUserRef = useRef(null);

  // Listen to window resize
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setWindowWidth(window.width);
    });

    return () => subscription?.remove();
  }, []);

  // Check if should show mobile download page
  const shouldShowDownloadPage = Platform.OS === 'web' && windowWidth < 900;

  // Font loading and initialization
  useEffect(() => {
    async function prepare() {
      try {
        await Font.loadAsync({
          Roboto: require('./assets/fonts/Roboto-VariableFont_wdth,wght.ttf'),
          'Poppins-Bold': require('./assets/fonts/Poppins-Bold.ttf'),
          'Poppins-Light': require('./assets/fonts/Poppins-Light.ttf'),
          'Poppins-Medium': require('./assets/fonts/Poppins-Medium.ttf'),
          'Poppins-Regular': require('./assets/fonts/Poppins-Regular.ttf'),
        });

        // WEB: Use localStorage
        const savedUser = localStorage.getItem('user');
        if (!savedUser) {
          queryClient.clear();
        } else {
          queryClient.setQueryData(['current-user'], JSON.parse(savedUser));
        }
      } catch (error) {
        sendError('prepare-app', error);
      } finally {
        setAppIsReady(true);
      }
    }

    prepare();
  }, []);

  // Safety timeout for splash
  useEffect(() => {
    if (appIsReady) {
      const timeout = setTimeout(() => {
        if (showSplash) setShowSplash(false);
      }, 5000);
      return () => clearTimeout(timeout);
    }
  }, [appIsReady]);

  // Save user id
  useEffect(() => {
    if (user && previousUserRef.current !== user?.id) {
      setShowSessionExpired(false);
    }
    previousUserRef.current = user?.id || null;
  }, [user]);

  // Force login on unauthorized
  useEffect(() => {
    const handleUnauthorized = () => {
      if (user) {
        setShowSessionExpired(true);
      }
    };

    authEvents.on('unauthorized', handleUnauthorized);
    return () => {
      authEvents.off('unauthorized', handleUnauthorized);
    };
  }, [queryClient, user]);

  const handleLoginPress = () => {
    setShowSessionExpired(false);
    queryClient.clear();
  };

  // Redirect to app if mobile device
  useEffect(() => {
    if (!appIsReady) return;

    const isTouchDevice = /iPhone|iPad|Android/i.test(navigator.userAgent) ||
      (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!isTouchDevice || windowWidth >= 1024) return;

    const path = window.location.pathname;
    const search = window.location.search;

    // Products
    if (path.includes('/products')) {
      window.location.href = `orthomaster://products${search}`;
      return;
    }

    // Podcast
    const podcastMatch = path.match(/open\/podcast\/([^/]+)/);
    if (podcastMatch) {
      window.location.href = `orthomaster://open/podcast/${podcastMatch[1]}`;
      return;
    }

    // Daily question
    const questionMatch = path.match(/open\/daily-question\/([^/]+)/);
    if (questionMatch) {
      window.location.href = `orthomaster://open/daily-question/${questionMatch[1]}`;
      return;
    }

    // Infographic
    const ipMatch = path.match(/open\/infographic\/([^/]+)/);
    if (ipMatch) {
      window.location.href = `orthomaster://open/infographic/${ipMatch[1]}`;
      return;
    }

    // Mes formations
    if (path.includes('open/training-list')) {
      window.location.href = `orthomaster://open/training-list`;
      return;
    }

    // Outils
    if (path.includes('open/tools')) {
      window.location.href = `orthomaster://open/tools`;
      return;
    }

    // Profil
    if (/open\/profile\/?$/.test(path)) {
      window.location.href = `orthomaster://open/profile`;
      return;
    }

    // Espace pro
    if (path.includes('open/company')) {
      window.location.href = `orthomaster://open/company`;
      return;
    }

    // Tutorat : l'espace, une demande, un rendez-vous
    const tutoratMatch = path.match(/open\/tutorat(\/(demande|rendez-vous)\/[^/?#]+)?/);
    if (tutoratMatch) {
      window.location.href = `orthomaster://${tutoratMatch[0]}`;
      return;
    }

    // Media preview
    const mediaMatch = path.match(/open\/media-preview\/([^/]+)/);
    if (mediaMatch) {
      window.location.href = `orthomaster://open/media-preview/${mediaMatch[1]}`;
      return;
    }

    // Event
    const eventMatch = path.match(/open\/event\/([^/]+)/);
    if (eventMatch) {
      window.location.href = `orthomaster://open/event/${eventMatch[1]}`;
      return;
    }

    // Tout autre lien open/… (open/training, open/training/e-learning, open/training/diplome,
    // open/training/tutorat/…, open/media-preview, open/profile-view/…) : même chemin dans l'application.
    const openMatch = path.match(/open\/[^?#]*/);
    if (openMatch) {
      window.location.href = `orthomaster://${openMatch[0].replace(/\/+$/, '')}${search}`;
      return;
    }
  }, [appIsReady, windowWidth]);

  const pendingNavigation = useRef<(() => void) | null>(null);

  // Event Media
  const openMediaHome = (params: Record<string, any>): boolean => {
    const nav = navigationRef.current;
    if (!nav?.isReady()) return false;

    nav.navigate('media' as never, { screen: 'flash-media-home', params } as never);
    return true;
  };

  const runOrQueue = (fn: () => void) => {
    if (navigationRef.current?.isReady()) {
      fn();
    } else {
      pendingNavigation.current = fn;
    }
  };

  const handleWebDeepLink = () => {
    const match = window.location.pathname.match(/open\/event\/([^/?#]+)/);
    if (!match) return;

    const id = String(match[1]);
    runOrQueue(() => openMediaHome({ eventId: id, id: undefined }));
  };

  // Link to screen
  const routeNameRef = React.useRef<string | undefined>(null);
  const linking = {
    prefixes: [prefix],
    config: {
      screens: {
        home: {
          screens: {
            'home': 'home',
            'podcast': 'open/podcast/:podcastId',
            'daily-question': 'open/daily-question/:questionId',
            'infographic': 'open/infographic/:infographicId',
            'invoice-view': 'open/invoice/:invoiceId',
          }
        },
        training: {
          path: 'training',
          // Ouvert par un lien direct, un écran garde l'accueil Formations en dessous.
          initialRouteName: 'training-home',
          screens: {
            // Liens open/training/… : mêmes chemins que l'application (anciens open/training-list, open/tutorat/… gardés).
            'training-home': { path: '', alias: [{ path: 'open/training', exact: true }] },
            'training-list': {
              path: 'e-learning',
              alias: [{ path: 'open/training/e-learning', exact: true }, { path: 'open/training-list', exact: true }],
            },
            'training-diploma': { path: 'diplome', alias: [{ path: 'open/training/diplome', exact: true }] },
            // Liens directs open/tutorat/… (e-mails) : mêmes chemins que l'application.
            booking: {
              path: 'tutorat',
              alias: [
                { path: 'open/training/tutorat', exact: true },
                { path: 'open/training/tutorat/demande/:requestId', exact: true },
                { path: 'open/training/tutorat/rendez-vous/:appointmentId', exact: true },
                { path: 'open/tutorat', exact: true },
                { path: 'open/tutorat/demande/:requestId', exact: true },
                { path: 'open/tutorat/rendez-vous/:appointmentId', exact: true },
              ],
              screens: {
                'booking-experts': {
                  screens: {
                    // Thème : seuls les identifiants dans l'URL (rechargement : thème relu) ;
                    // l'offre et l'expert passés en paramètres n'y figurent pas.
                    'expert-offer': {
                      path: 'theme/:expertId/:offerId',
                      parse: { expertId: Number, offerId: Number },
                      stringify: { offer: () => 'undefined', expert: () => 'undefined' },
                    },
                  },
                },
              },
            },
          }
        },
        media: {
          screens: {
            'flash-media-home': 'open/media-preview/:id?',
          }
        },
        tools: {
          screens: {
            'tools-home': { path: 'tools', alias: ['open/tools'] },
            // SCAT6 : les écrans se rechargent depuis les identifiants de l'URL.
            'tools-scat6': {
              path: 'tools/scat6',
              screens: {
                'scat6-patients-tab': {
                  path: '',
                  screens: {
                    'scat6-patients': '',
                    'scat6-patient': { path: 'patient/:patientId', parse: { patientId: Number } },
                    'scat6-exam': { path: 'examen/:uuid?', parse: { patientId: Number } },
                    'scat6-report': 'rapport/:uuid',
                    'scat6-rts': { path: 'reprise/:rtsId?', parse: { rtsId: Number, patientId: Number } },
                  },
                },
                // Rapport / brouillon ouverts depuis Examens : dans la pile Examens (le retour y revient).
                'scat6-exams-tab': {
                  path: 'examens',
                  screens: {
                    'scat6-exams': '',
                    'scat6-exam': { path: 'examen/:uuid?', parse: { patientId: Number } },
                    'scat6-report': 'rapport/:uuid',
                  },
                },
                'scat6-guide-tab': 'protocole',
              },
            },
            'products-view': 'tools/products-view',
          }
        },
        company: {
          screens: {
            'company-view': 'open/company',
          }
        },
        profile: { path: 'profile', alias: ['open/profile'] },
      }
    }
  };

  // Show download page for mobile screens
  if (shouldShowDownloadPage && appIsReady && !showSplash) {
    return <DownloadPage />;
  }

  return (
    <>
      {(!appIsReady || showSplash) && (
        <CustomSplashScreen
          appIsReady={appIsReady}
          onFinish={() => {
            setShowOverlay(true);

            Animated.timing(overlayOpacity, {
              toValue: 1,
              duration: 1000,
              useNativeDriver: true,
            }).start(() => {
              setShowSplash(false);

              setTimeout(() => {
                Animated.timing(overlayOpacity, {
                  toValue: 0,
                  duration: 400,
                  useNativeDriver: true,
                }).start();
              }, 100);
            });
          }}
        />
      )}

      {appIsReady && !showSplash && (
        <NavigationContainer
          linking={linking}
          documentTitle={{ formatter: webDocumentTitle }}
          ref={navigationRef}
          onReady={() => {
            routeNameRef.current = navigationRef.current?.getCurrentRoute()?.name;

            if (pendingNavigation.current) {
              const run = pendingNavigation.current;
              pendingNavigation.current = null;
              run();
            }

            handleWebDeepLink();
          }}
          onStateChange={async () => {
            const currentRouteName = navigationRef.current.getCurrentRoute().name;
            routeNameRef.current = currentRouteName;
          }}
        >
          <GlobalProvider>
            <Provider>
              {user ?
                <UseCaptureGuard>
                  <AppTab />
                  <SessionExpiredScreen
                    visible={showSessionExpired}
                    onLoginPress={handleLoginPress}
                  />
                </UseCaptureGuard>
                :
                <AuthStack />
              }
            </Provider>
          </GlobalProvider>
        </NavigationContainer>
      )}

      {showOverlay && (
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: '#000',
            opacity: overlayOpacity,
            zIndex: 10000,
          }}
          pointerEvents="none"
        />
      )}
    </>
  );
}