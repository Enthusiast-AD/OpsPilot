import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PressableScale } from '@/components/PressableScale';
import { attachmentRepository } from '@/repositories/attachmentRepository';
import { compressPhoto } from '@/services/mediaService';
import { syncEngine } from '@/services/syncEngine';
import { FONT, palette } from '@/theme';

export default function CameraScreen() {
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [flash, setFlash] = useState<'on' | 'off'>('off');
  const [capturing, setCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  if (!permission) return null;

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionWrap}>
        <View style={styles.permissionIcon}>
          <Ionicons name="camera-outline" size={28} color={palette.accent} />
        </View>
        <Text style={styles.permissionTitle}>Camera access required</Text>
        <Text style={styles.permissionText}>
          OpsPilot uses the camera to capture photo evidence for your tasks.
        </Text>
        <PressableScale onPress={() => void requestPermission()} style={styles.permissionButton}>
          <Text style={styles.permissionButtonText}>Grant camera access</Text>
        </PressableScale>
        <PressableScale onPress={() => router.back()} scaleTo={0.95}>
          <Text style={styles.cancelText}>Cancel</Text>
        </PressableScale>
      </SafeAreaView>
    );
  }

  async function handleCapture() {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri && taskId) {
        const media = await compressPhoto(photo.uri);
        await attachmentRepository.addPending({ taskId, ...media });
        syncEngine.scheduleSync();
        router.back();
      }
    } catch {
      // ignore - stay on camera so the technician can retry
    } finally {
      setCapturing(false);
    }
  }

  return (
    <View style={styles.root}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash={flash}
      />

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <PressableScale onPress={() => router.back()} style={styles.circle}>
            <Ionicons name="close" size={22} color={palette.textPrimary} />
          </PressableScale>
          <Text style={styles.title}>Capture evidence</Text>
          <PressableScale onPress={() => setFlash((f) => (f === 'on' ? 'off' : 'on'))} style={styles.circle}>
            <Ionicons
              name={flash === 'on' ? 'flash' : 'flash-off-outline'}
              size={20}
              color={palette.textPrimary}
            />
          </PressableScale>
        </View>

        <View style={styles.guideRow}>
          <View style={styles.guide}>
            <View style={styles.guideCornerTL} />
            <View style={styles.guideCornerTR} />
            <View style={styles.guideCornerBL} />
            <View style={styles.guideCornerBR} />
          </View>
        </View>

        <View style={styles.hintWrap}>
          <Text style={styles.hint}>
            Photos are compressed on-device before they are uploaded.
          </Text>
        </View>

        <View style={styles.bottomBar}>
          <View style={styles.spacer} />
          <PressableScale onPress={() => void handleCapture()} scaleTo={0.9} disabled={capturing}>
            <View style={styles.shutterOuter}>
              {capturing ? (
                <ActivityIndicator color={palette.accent} />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </View>
          </PressableScale>
          <View style={styles.spacer} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  overlay: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  title: {
    fontFamily: FONT.displayMedium,
    fontSize: 16,
    color: palette.textPrimary,
  },
  guideRow: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guide: {
    width: 240,
    height: 240,
  },
  guideCornerTL: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 44,
    height: 44,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderColor: palette.accent,
    borderTopLeftRadius: 14,
    opacity: 0.9,
  },
  guideCornerTR: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 44,
    height: 44,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderColor: palette.accent,
    borderTopRightRadius: 14,
    opacity: 0.9,
  },
  guideCornerBL: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 44,
    height: 44,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderColor: palette.accent,
    borderBottomLeftRadius: 14,
    opacity: 0.9,
  },
  guideCornerBR: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 44,
    height: 44,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderColor: palette.accent,
    borderBottomRightRadius: 14,
    opacity: 0.9,
  },
  hintWrap: {
    alignItems: 'center',
    paddingBottom: 8,
  },
  hint: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.75)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 40,
    paddingBottom: 24,
  },
  spacer: {
    width: 44,
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: palette.accent,
  },
  permissionWrap: {
    flex: 1,
    backgroundColor: palette.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  permissionIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  permissionTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 18,
    color: palette.textPrimary,
    marginTop: 4,
  },
  permissionText: {
    fontFamily: FONT.body,
    fontSize: 13.5,
    lineHeight: 20,
    color: palette.textSecondary,
    textAlign: 'center',
  },
  permissionButton: {
    marginTop: 12,
    backgroundColor: palette.accent,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  permissionButtonText: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 15,
    color: palette.textOnAccent,
  },
  cancelText: {
    fontFamily: FONT.bodyMedium,
    fontSize: 14,
    color: palette.textSecondary,
    padding: 8,
  },
});
