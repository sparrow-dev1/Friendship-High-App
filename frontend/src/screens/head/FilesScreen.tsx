import React, { useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import { headApi } from '../../api/endpoints';
import { HeadDocumentResponse, HeadFolderResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { OfflineBanner } from '../../components/OfflineBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileTypeBadge(contentType: string, fileName: string): string {
  const lower = fileName.toLowerCase();
  if (contentType.includes('pdf') || lower.endsWith('.pdf')) return 'PDF';
  if (contentType.includes('wordprocessingml') || lower.endsWith('.docx')) return 'DOCX';
  if (contentType.startsWith('image/')) return 'IMG';
  return 'FILE';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function FilesScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const isDeputy = user?.primaryRole === 'DEPUTY_HEAD';

  const [selectedFolder, setSelectedFolder] = useState<HeadFolderResponse | null>(null);
  const [documents, setDocuments] = useState<HeadDocumentResponse[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: folders, loading, refreshing, error, isOffline, refresh } = useApi(
    () => headApi.listFolders(),
    [],
    'head-files'
  );

  const openFolder = async (folder: HeadFolderResponse) => {
    setSelectedFolder(folder);
    setActionError(null);
    setNotice(null);
    setDocsLoading(true);
    try {
      const list = await headApi.listFolderDocuments(folder.id);
      setDocuments(list);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load folder documents.');
    } finally {
      setDocsLoading(false);
    }
  };

  const handleCreateFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setActionError('Enter a folder name.');
      return;
    }
    setActionError(null);
    setNotice(null);
    setCreatingFolder(true);
    try {
      const created = await headApi.createFolder(trimmed, newFolderDesc.trim() || undefined);
      setNewFolderName('');
      setNewFolderDesc('');
      setCreateModalVisible(false);
      setNotice(`Folder "${created.name}" created.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create folder.');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleUploadFile = async () => {
    if (!selectedFolder) return;
    setActionError(null);
    setNotice(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      if (asset.size && asset.size > 10 * 1024 * 1024) {
        setActionError('Selected file exceeds the 10 MB upload limit.');
        return;
      }
      setUploading(true);
      const saved = await headApi.uploadFolderDocument(selectedFolder.id, {
        uri: asset.uri,
        name: asset.name || 'document.pdf',
        type: asset.mimeType || 'application/octet-stream',
        file: (asset as unknown as { file?: Blob }).file,
      });
      setDocuments((prev) => [saved, ...prev]);
      setNotice(`Uploaded "${saved.title}" to ${selectedFolder.name}.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploading(false);
    }
  };

  const handleScanLetterToPdf = async () => {
    if (!selectedFolder) return;
    setActionError(null);
    setNotice(null);
    try {
      let res: ImagePicker.ImagePickerResult;
      if (Platform.OS === 'web') {
        res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.6,
        });
      } else {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setActionError('Camera permission is required to scan a letter.');
          return;
        }
        res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.6,
          base64: true,
        });
      }
      if (res.canceled || !res.assets?.[0]) {
        return;
      }

      const asset = res.assets[0];
      setUploading(true);

      const dateTag = new Date().toISOString().slice(0, 10);
      const pdfFileName = `scanned-letter-${dateTag}.pdf`;

      let pdfUri: string | null = null;
      if (Platform.OS !== 'web' && asset.base64) {
        try {
          const mime = asset.mimeType || 'image/jpeg';
          const html = `
            <html>
              <body style="margin:0;padding:16px;font-family:sans-serif;">
                <div style="text-align:center;margin-bottom:8px;font-size:11px;color:#555;">
                  Friendship High School · ${escapeHtml(selectedFolder.name)} · ${dateTag}
                </div>
                <img src="data:${mime};base64,${asset.base64}" style="width:100%;height:auto;" />
              </body>
            </html>
          `;
          const printed = await Print.printToFileAsync({ html });
          pdfUri = printed.uri;
        } catch {
          pdfUri = null;
        }
      }

      if (pdfUri) {
        const saved = await headApi.uploadFolderDocument(
          selectedFolder.id,
          {
            uri: pdfUri,
            name: pdfFileName,
            type: 'application/pdf',
          },
          `Scanned Letter (${dateTag})`
        );
        setDocuments((prev) => [saved, ...prev]);
        setNotice(`Scanned PDF saved to ${selectedFolder.name}.`);
        await refresh();
        return;
      }

      const saved = await headApi.uploadFolderDocument(
        selectedFolder.id,
        {
          uri: asset.uri,
          name: asset.fileName || `scanned-letter-${dateTag}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          file: (asset as unknown as { file?: Blob }).file,
        },
        `Scanned Letter (${dateTag})`
      );
      setDocuments((prev) => [saved, ...prev]);
      setNotice(`Scanned letter saved to ${selectedFolder.name}.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to scan letter.');
    } finally {
      setUploading(false);
    }
  };

  const handlePrintOrOpenDocument = async (doc: HeadDocumentResponse) => {
    setActionError(null);
    const url = headApi.getDocumentDownloadUrl(doc.id);
    try {
      if (doc.contentType.includes('pdf') || doc.contentType.startsWith('image/')) {
        await Print.printAsync({
          html: `
            <html>
              <body style="font-family:sans-serif;padding:24px;color:#111;">
                <h2 style="margin:0 0 4px;">Friendship High School</h2>
                <p style="margin:0 0 16px;color:#555;">Office of the Headmaster · ${escapeHtml(doc.folderName)}</p>
                <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
                <h3 style="margin:0 0 8px;">${escapeHtml(doc.title)}</h3>
                <p style="margin:0 0 6px;"><strong>File:</strong> ${escapeHtml(doc.fileName)}</p>
                <p style="margin:0 0 6px;"><strong>Size:</strong> ${escapeHtml(formatFileSize(doc.fileSize))}</p>
                <p style="margin:0 0 16px;"><strong>Filed by:</strong> ${escapeHtml(doc.uploadedByName)}</p>
                <p style="font-size:12px;color:#666;">Archive link: ${escapeHtml(url)}</p>
              </body>
            </html>
          `,
        });
      } else {
        await Linking.openURL(url);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to open or print document.');
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void refresh();
            if (selectedFolder) {
              void openFolder(selectedFolder);
            }
          }}
        />
      }
    >
      {/* Header */}
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          {selectedFolder ? (
            <Pressable onPress={() => setSelectedFolder(null)} style={styles.backRow}>
              <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
              <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>All Folders</Text>
            </Pressable>
          ) : null}
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
            {selectedFolder ? selectedFolder.name : 'Files'}
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            {selectedFolder
              ? selectedFolder.description || 'Stored letters, PDFs, DOCX files, and scans.'
              : isDeputy
                ? 'Deputy Head operations folders & directives from the Head.'
                : 'Headmaster digital filing cabinet.'}
          </Text>
        </View>

        {!selectedFolder ? (
          <Pressable
            onPress={() => {
              setActionError(null);
              setCreateModalVisible(true);
            }}
            style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
              + Create Folder
            </Text>
          </Pressable>
        ) : null}
      </View>

      {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {actionError ? (
        <ErrorBanner message={actionError} onRetry={() => setActionError(null)} />
      ) : null}
      {notice ? (
        <View
          style={[
            styles.notice,
            { backgroundColor: colors.successBg, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
        </View>
      ) : null}

      {/* Folder Grid View */}
      {!selectedFolder ? (
        loading && !folders ? (
          <View style={styles.grid}>
            <SkeletonCard height={112} style={styles.gridItem} />
            <SkeletonCard height={112} style={styles.gridItem} />
          </View>
        ) : !folders || folders.length === 0 ? (
          <EmptyState
            icon="folder-outline"
            title="No folders yet"
            description="Create a folder to organize staff memos, letters, and circulars."
            actionLabel="Create Folder"
            onAction={() => setCreateModalVisible(true)}
          />
        ) : (
          <View style={styles.grid}>
            {folders.map((folder) => (
              <Pressable
                key={folder.id}
                onPress={() => void openFolder(folder)}
                style={({ pressed }) => [
                  styles.folderCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons name="folder" size={28} color={colors.activeTab} />
                <Text
                  style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}
                  numberOfLines={2}
                >
                  {folder.name}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {folder.documentCount} {folder.documentCount === 1 ? 'file' : 'files'}
                  {folder.readOnly ? ' · Read-only' : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        )
      ) : (
        /* Folder Documents View */
        <View style={styles.docsSection}>
          {selectedFolder.readOnly && isDeputy ? (
            <View
              style={[
                styles.notice,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Read-only folder — directives sent down by the School Head.
              </Text>
            </View>
          ) : (
            <View style={styles.actionRow}>
              <Pressable
                disabled={uploading}
                onPress={() => void handleScanLetterToPdf()}
                style={[
                  styles.primaryBtn,
                  styles.flexCenter,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: uploading ? 0.6 : 1,
                  },
                ]}
              >
                <Ionicons name="scan-outline" size={16} color={colors.primaryButtonText} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                  {uploading ? 'Saving...' : 'Scan Letter to PDF'}
                </Text>
              </Pressable>

              <Pressable
                disabled={uploading}
                onPress={() => void handleUploadFile()}
                style={[
                  styles.secondaryBtn,
                  styles.flexCenter,
                  { borderColor: colors.border, opacity: uploading ? 0.6 : 1 },
                ]}
              >
                <Ionicons name="cloud-upload-outline" size={16} color={colors.textPrimary} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Upload File</Text>
              </Pressable>
            </View>
          )}

          {docsLoading ? (
            <SkeletonCard height={96} />
          ) : documents.length === 0 ? (
            <EmptyState
              icon="document-outline"
              title="Folder is empty"
              description="Scan a letter to PDF or upload a PDF, DOCX, or image file."
            />
          ) : (
            documents.map((doc) => (
              <View
                key={doc.id}
                style={[
                  styles.docCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {doc.title}
                    </Text>
                    <Text
                      style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                      numberOfLines={1}
                    >
                      {doc.fileName} · {formatFileSize(doc.fileSize)}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>
                      {getFileTypeBadge(doc.contentType, doc.fileName)}
                    </Text>
                  </View>
                </View>

                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Filed by {doc.uploadedByName}
                  </Text>
                  <Pressable
                    onPress={() => void handlePrintOrOpenDocument(doc)}
                    style={[styles.secondaryBtn, { borderColor: colors.border }]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                      Open / Print
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Create Folder Modal */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCreateModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Create New Folder
            </Text>
            <TextInput
              value={newFolderName}
              onChangeText={setNewFolderName}
              placeholder="Folder name (e.g. Staff, SDC Minutes)"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <TextInput
              value={newFolderDesc}
              onChangeText={setNewFolderDesc}
              placeholder="Optional description"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => setCreateModalVisible(false)}
                style={[styles.secondaryBtn, styles.flexCenter, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={creatingFolder}
                onPress={() => void handleCreateFolder()}
                style={[
                  styles.primaryBtn,
                  styles.flexCenter,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: creatingFolder ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                  {creatingFolder ? 'Creating...' : 'Create'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  gridItem: {
    width: '47%',
  },
  folderCard: {
    width: '47%',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  docsSection: {
    gap: SPACING.md,
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  flexCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  docCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.sm,
  },
  primaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADII.md,
  },
  secondaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalSheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
});
