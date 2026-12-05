import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '@/services/apiClient';
import { useNetworkStore } from '@/state/networkStore';
import { FONT, palette, radius, spacing } from '@/theme';
import type { LocalAttachment } from '@/types';
import { formatFileSize } from '@/utils/format';

interface AttachmentTileProps {
  attachment: LocalAttachment;
  onPress?: () => void;
}

const STATUS_META: Record<
  LocalAttachment['uploadStatus'],
  { label: string; icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  PENDING: { label: 'Pending sync', icon: 'cloud-upload-outline', color: palette.accent },
  UPLOADING: { label: 'Uploading to Azure...', icon: 'sync-outline', color: palette.info },
  UPLOADED: { label: 'Uploaded', icon: 'checkmark-circle', color: palette.success },
  FAILED: { label: 'Upload failed - retry', icon: 'alert-circle', color: palette.danger },
};

function isImage(attachment: LocalAttachment): boolean {
  return attachment.fileType.startsWith('image/');
}

export function AttachmentTile({ attachment, onPress }: AttachmentTileProps) {
  const isOnline = useNetworkStore((s) => s.isOnline);
  const meta = STATUS_META[attachment.uploadStatus];
  const [signedUri, setSignedUri] = useState<string | null>(null);

  useEffect(() => {
    if (
      attachment.localUri ||
      !isImage(attachment) ||
      attachment.uploadStatus !== 'UPLOADED' ||
      !isOnline
    ) {
      return;
    }

    let cancelled = false;
    void apiClient
      .getAttachmentDownloadUrl(attachment.id)
      .then((url) => {
        if (!cancelled) setSignedUri(url);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [attachment, isOnline]);

  const imageUri = attachment.localUri ?? signedUri;

  return (
    <View style={styles.tile}>
      {isImage(attachment) ? (
        imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.thumb} resizeMode="cover" />
        ) : (
          <View style={[styles.thumb, styles.fileThumb]}>
            <Ionicons name="image-outline" size={22} color={palette.textSecondary} />
          </View>
        )
      ) : (
        <View style={[styles.thumb, styles.fileThumb]}>
          <Ionicons name="document-text-outline" size={22} color={palette.textSecondary} />
        </View>
      )}

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {attachment.fileName}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name={meta.icon} size={12} color={meta.color} />
          <Text style={[styles.status, { color: meta.color }]}>{meta.label}</Text>
          <Text style={styles.size}>· {formatFileSize(attachment.fileSize)}</Text>
        </View>
      </View>

      {onPress ? <Ionicons name="chevron-forward" size={16} color={palette.textMuted} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: palette.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.sm + 2,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: radius.sm + 2,
    backgroundColor: palette.surfaceElevated,
  },
  fileThumb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 13.5,
    color: palette.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  status: {
    fontFamily: FONT.bodyMedium,
    fontSize: 11.5,
  },
  size: {
    fontFamily: FONT.body,
    fontSize: 11,
    color: palette.textMuted,
  },
});
