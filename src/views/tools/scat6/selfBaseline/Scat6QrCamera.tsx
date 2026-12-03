import React from 'react';
import { View, Text, StyleSheet, Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { Ionicons } from '@expo/vector-icons';

import Spacings from '../../../../../constants/Spacings';
import { Scat6Button } from '../components/Scat6UI';
import { SCAT, FONTS } from '../scat6Theme';

const FRAME = 250;

/**
 * expo-camera n'est chargé que si son module natif est dans l'application installée : un `import` direct
 * lève une erreur au démarrage (écran blanc) sur une version construite sans la caméra. Web : pas de scan.
 */
const cameraModule: typeof import('expo-camera') | null =
  Platform.OS !== 'web' && requireOptionalNativeModule('ExpoCamera') ? require('expo-camera') : null;

type Props = { active: boolean; onScanned: (text: string) => void; onCancel: () => void };

/**
 * Caméra arrière qui lit les QR codes (mobile). Le QR « SCAT6:2: » s'affiche dans l'application patient
 * (bouton QR) et en haut à droite de son PDF. `active` : la caméra ne tourne que sur cette étape.
 */
export const Scat6QrCamera: React.FC<Props> = (props) => {
  if (Platform.OS === 'web') {
    return (
      <Message icon="desktop-outline" text="Le scan se fait depuis l’application mobile. Sur le web, importez le PDF du patient.">
        <Scat6Button title="Fermer" variant="secondary" onPress={props.onCancel} />
      </Message>
    );
  }
  if (!cameraModule) {
    return (
      <Message
        icon="cloud-download-outline"
        text="Cette version de l’application ne peut pas encore utiliser la caméra. Mettez OrthoMaster à jour pour scanner le QR code."
      >
        <Scat6Button title="Fermer" variant="secondary" onPress={props.onCancel} />
      </Message>
    );
  }
  return <Scanner {...props} camera={cameraModule} />;
};

const Scanner: React.FC<Props & { camera: typeof import('expo-camera') }> = ({ active, onScanned, onCancel, camera }) => {
  const { CameraView, useCameraPermissions } = camera;
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) return <View style={styles.dark} />;
  if (!permission.granted) {
    return (
      <Message icon="camera-outline" text="OrthoMaster a besoin de la caméra pour lire le QR code de la baseline du patient.">
        {permission.canAskAgain ? (
          <Scat6Button title="Autoriser la caméra" icon="camera-outline" onPress={requestPermission} />
        ) : (
          <Scat6Button title="Ouvrir les réglages" icon="settings-outline" onPress={() => Linking.openSettings()} />
        )}
        <Scat6Button title="Annuler" variant="secondary" onPress={onCancel} />
      </Message>
    );
  }

  return (
    <View style={styles.dark}>
      {active ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => data && onScanned(data)}
        />
      ) : null}
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.frame} />
        <Text style={styles.hint}>
          Placez dans le cadre le QR code de la baseline : bouton QR de l’application du patient, ou en haut à droite de son
          PDF.
        </Text>
      </View>
    </View>
  );
};

const Message: React.FC<{ icon: React.ComponentProps<typeof Ionicons>['name']; text: string; children: React.ReactNode }> = ({
  icon,
  text,
  children,
}) => (
  <View style={styles.message}>
    <Ionicons name={icon} size={44} color={SCAT.blue} />
    <Text style={styles.messageText}>{text}</Text>
    <View style={styles.messageButtons}>{children}</View>
  </View>
);

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: '#000' },
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: Spacings.lg, padding: Spacings.lg },
  frame: { width: FRAME, height: FRAME, borderRadius: 20, borderWidth: 3, borderColor: '#FFFFFF' },
  hint: {
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: '#FFFFFF',
    textAlign: 'center',
    maxWidth: 340,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: Spacings.md,
    paddingVertical: Spacings.xs,
    borderRadius: 12,
    overflow: 'hidden',
  },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacings.lg, gap: Spacings.md },
  messageText: { fontFamily: FONTS.regular, fontSize: 16, color: SCAT.text, textAlign: 'center', maxWidth: 360 },
  messageButtons: { gap: Spacings.sm, alignSelf: 'stretch', maxWidth: 360, width: '100%', alignItems: 'stretch' },
});
