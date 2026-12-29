import React, { useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import { aiApi } from '../../api/endpoints';
import { UploadFileAsset } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface ChatMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  attachmentName?: string;
  contextScopesUsed?: string[];
  model?: string;
  printable?: boolean;
  suggestedDocumentTitle?: string | null;
  savedDocumentFileName?: string | null;
  savedFolderName?: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br/>');
}

interface AiChatScreenProps {
  reportMode?: boolean;
  initialPrompt?: string | null;
  onExitReportMode?: () => void;
}

const REPORT_TEMPLATES = [
  {
    label: 'Term Progress Report',
    prompt:
      'Draft an official Term Progress Report summarizing school-wide marks progress by Form and save to Official Letters folder.',
  },
  {
    label: 'Attendance Summary Letter',
    prompt:
      'Draft an official Attendance Summary Letter for this term covering student and staff attendance and save to Official Letters folder.',
  },
  {
    label: 'Staff Brief',
    prompt:
      'Draft a concise Staff Performance & Marks Completion memo and save to Staff folder.',
  },
];

const DEPUTY_TEMPLATES = [
  {
    label: 'Relief Cover Notice',
    prompt:
      'Draft a Relief Cover Notice for today assigning available teachers to uncovered classes and save to Relief Rosters folder.',
  },
  {
    label: 'Overdue Marks Reminder',
    prompt:
      'Draft an overdue-marks reminder memo to teachers and HODs with pending assessments and save to Department Memos folder.',
  },
  {
    label: 'Academic Term Report',
    prompt:
      'Draft an Academic Term Report summarizing marks submission by Form and unmarked registers, and save to Academic Reports folder.',
  },
];

/**
 * Shared AI chat screen:
 * - HEAD: Full executive assistant + report-generation mode + document filing + Print/Export & .docx letters
 * - DEPUTY_HEAD: Academic operations assistant (marks, registers, relief, memos; NO finance/BEAM/contracts)
 * - RECEPTIONIST: Safe-mode assistant (strictly NO fees, BEAM, or marks)
 */
export function AiChatScreen({
  reportMode = false,
  initialPrompt = null,
  onExitReportMode,
}: AiChatScreenProps = {}) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const isHead = user?.primaryRole === 'HEAD';
  const isDeputy = user?.primaryRole === 'DEPUTY_HEAD';
  const canFileAndPrint = isHead || isDeputy;
  const isReceptionist = user?.primaryRole === 'RECEPTIONIST';

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState(initialPrompt ?? '');
  const [attachedFile, setAttachedFile] = useState<UploadFileAsset | null>(null);
  const [attachModalVisible, setAttachModalVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
    }
  }, [initialPrompt]);

  const handlePickDocument = async () => {
    setAttachModalVisible(false);
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setAttachedFile({
          uri: asset.uri,
          name: asset.name || 'document.pdf',
          type: asset.mimeType || 'application/octet-stream',
          file: (asset as unknown as { file?: Blob }).file,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to select document.');
    }
  };

  const handleScanAttachment = async () => {
    setAttachModalVisible(false);
    setError(null);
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
          setError('Camera permission is required to scan a document.');
          return;
        }
        res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.6,
        });
      }
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setAttachedFile({
          uri: asset.uri,
          name: asset.fileName || `scan-${new Date().toISOString().slice(0, 10)}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          file: (asset as unknown as { file?: Blob }).file,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to capture scan.');
    }
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if ((!trimmed && !attachedFile) || sending) return;

    const currentAttachment = attachedFile;
    const promptText = trimmed || `Save "${currentAttachment?.name}" to Official Letters folder`;

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: promptText,
      attachmentName: currentAttachment?.name,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAttachedFile(null);
    setError(null);
    setSending(true);

    try {
      const response = currentAttachment
        ? await aiApi.chatWithDocument(promptText, currentAttachment)
        : await aiApi.chat(promptText);

      const aiMsg: ChatMessageItem = {
        id: `a-${Date.now()}`,
        sender: 'assistant',
        text: response.reply,
        contextScopesUsed: response.contextScopesUsed ?? [],
        model: response.model,
        printable: response.printable ?? canFileAndPrint,
        suggestedDocumentTitle: response.suggestedDocumentTitle,
        savedDocumentFileName: response.savedDocumentFileName,
        savedFolderName: response.savedFolderName,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setSending(false);
    }
  };

  const handlePrintMessage = async (item: ChatMessageItem) => {
    setError(null);
    try {
      const title = item.suggestedDocumentTitle || 'Friendship High School — Executive Brief';
      await Print.printAsync({
        html: `
          <html>
            <body style="font-family:sans-serif;padding:28px;color:#111;line-height:1.5;">
              <div style="text-align:center;margin-bottom:20px;">
                <h2 style="margin:0;">FRIENDSHIP HIGH SCHOOL</h2>
                <div style="font-size:12px;color:#555;">OFFICE OF THE HEADMASTER</div>
              </div>
              <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
              <h3 style="margin:0 0 12px;">${escapeHtml(title)}</h3>
              <div style="font-size:14px;">${escapeHtml(item.text)}</div>
              <div style="margin-top:28px;font-size:11px;color:#666;">
                Generated ${new Date().toLocaleDateString()} · ${escapeHtml(user?.fullName || 'Headmaster')}
              </div>
            </body>
          </html>
        `,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open print preview.');
    }
  };

  const renderMessage = ({ item }: { item: ChatMessageItem }) => {
    const isUser = item.sender === 'user';
    return (
      <View
        style={[
          styles.bubble,
          isUser ? styles.userBubble : styles.assistantBubble,
          {
            backgroundColor: isUser ? colors.primaryButtonBg : colors.card,
            borderColor: isUser ? colors.primaryButtonBg : colors.border,
          },
        ]}
      >
        {item.attachmentName ? (
          <View style={styles.attachmentRow}>
            <Ionicons
              name="document-attach-outline"
              size={14}
              color={isUser ? colors.primaryButtonText : colors.textSecondary}
            />
            <Text
              style={[
                TYPOGRAPHY.caption,
                { color: isUser ? colors.primaryButtonText : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {item.attachmentName}
            </Text>
          </View>
        ) : null}

        <Text
          style={[
            TYPOGRAPHY.body,
            { color: isUser ? colors.primaryButtonText : colors.textPrimary },
          ]}
        >
          {item.text}
        </Text>

        {!isUser && item.savedFolderName ? (
          <View style={[styles.filedBanner, { backgroundColor: colors.successBg }]}>
            <Ionicons name="folder-outline" size={14} color={colors.successText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText, flex: 1 }]}>
              Saved to {item.savedFolderName}
              {item.savedDocumentFileName ? ` · ${item.savedDocumentFileName}` : ''}
            </Text>
          </View>
        ) : null}

        {!isUser && item.contextScopesUsed && item.contextScopesUsed.length > 0 ? (
          <View style={styles.pillsRow}>
            {item.contextScopesUsed.map((scope) => (
              <View key={scope} style={[styles.pill, { backgroundColor: colors.pillBg }]}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>{scope}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {!isUser && (item.printable || canFileAndPrint) ? (
          <Pressable
            onPress={() => void handlePrintMessage(item)}
            style={[styles.printButton, { borderColor: colors.border }]}
          >
            <Ionicons name="print-outline" size={15} color={colors.textPrimary} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
              Print / Export
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
          {isReceptionist
            ? 'Front Desk Assistant'
            : reportMode && canFileAndPrint
              ? isDeputy
                ? 'Draft Operations Document'
                : 'Create Report (AI)'
              : isDeputy
                ? 'Deputy Operations AI'
                : 'Executive AI'}
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          {isReceptionist
            ? 'Safe-mode enquiries only (general school info; no fees, BEAM, or marks).'
            : isDeputy
              ? 'Query marks progress, unmarked registers, teacher loads, or draft relief & department memos.'
              : isHead
                ? 'Query teachers, students, or marks, draft .docx letters, or attach a file to save into a folder.'
                : 'Role-scoped school insights powered by POST /api/v1/ai/chat.'}
        </Text>
      </View>

      {reportMode && canFileAndPrint ? (
        <View
          style={[
            styles.reportBanner,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.reportBannerHeader}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
              {isDeputy ? 'DEPUTY TEMPLATES' : 'REPORT GENERATION MODE'}
            </Text>
            {onExitReportMode ? (
              <Pressable onPress={onExitReportMode}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Dismiss</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.reportChipsRow}>
            {(isDeputy ? DEPUTY_TEMPLATES : REPORT_TEMPLATES).map((tpl) => (
              <Pressable
                key={tpl.label}
                onPress={() => setInput(tpl.prompt)}
                style={[
                  styles.reportChip,
                  { backgroundColor: colors.primaryButtonBg },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                  {tpl.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorWrap}>
          <ErrorBanner message={error} onRetry={() => setError(null)} />
        </View>
      ) : null}

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            icon={isReceptionist ? 'chatbubble-ellipses-outline' : 'sparkles-outline'}
            title={isReceptionist ? 'Ask a general school question' : 'Ask the Executive Assistant'}
            description={
              isReceptionist
                ? 'Get help with enrolment procedures, school calendar, and visitor enquiries.'
                : isHead
                  ? 'Try "Show Form 1 marks progress", "Draft a parents meeting letter", or attach a scan and say "save to Staff folder".'
                  : 'Ask about attendance trends, assessment approvals, or school operations.'
            }
          />
        }
        ListFooterComponent={
          sending ? <SkeletonCard height={78} style={styles.loadingCard} /> : undefined
        }
      />

      {attachedFile ? (
        <View
          style={[
            styles.attachedPreview,
            { backgroundColor: colors.card, borderTopColor: colors.border },
          ]}
        >
          <Ionicons name="attach" size={16} color={colors.activeTab} />
          <Text
            style={[TYPOGRAPHY.caption, { color: colors.textPrimary, flex: 1 }]}
            numberOfLines={1}
          >
            {attachedFile.name}
          </Text>
          <Pressable onPress={() => setAttachedFile(null)}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      <View
        style={[
          styles.composer,
          { backgroundColor: colors.background, borderTopColor: colors.border },
        ]}
      >
        {canFileAndPrint ? (
          <Pressable
            disabled={sending}
            onPress={() => setAttachModalVisible(true)}
            accessibilityLabel="Attach document or scan"
            style={[
              styles.attachButton,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="attach-outline" size={20} color={colors.textPrimary} />
          </Pressable>
        ) : null}

        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={
            isReceptionist
              ? 'Ask a safe-mode enquiry...'
              : attachedFile
                ? 'e.g. Save to Staff folder'
                : 'Ask about teachers, students, marks, or letters...'
          }
          placeholderTextColor={colors.textSecondary}
          multiline
          maxLength={2000}
          style={[
            styles.input,
            {
              backgroundColor: colors.inputBg,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />
        <Pressable
          disabled={sending || (!input.trim() && !attachedFile)}
          onPress={() => void sendMessage()}
          style={[
            styles.sendButton,
            {
              backgroundColor: colors.primaryButtonBg,
              opacity: sending || (!input.trim() && !attachedFile) ? 0.5 : 1,
            },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>Send</Text>
        </Pressable>
      </View>

      {/* Attachment source picker modal for HEAD */}
      <Modal
        visible={attachModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAttachModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAttachModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Attach Document or Scan
            </Text>
            <Pressable
              onPress={() => void handlePickDocument()}
              style={[styles.modalOption, { borderColor: colors.border }]}
            >
              <Ionicons name="document-outline" size={18} color={colors.textPrimary} />
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                Choose PDF, DOCX, or Image
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleScanAttachment()}
              style={[styles.modalOption, { borderColor: colors.border }]}
            >
              <Ionicons name="camera-outline" size={18} color={colors.textPrimary} />
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                Scan Document with Camera
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  reportBanner: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  reportBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reportChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  reportChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.full,
  },
  errorWrap: {
    paddingHorizontal: SPACING.lg,
  },
  listContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
    flexGrow: 1,
  },
  bubble: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
    maxWidth: '90%',
  },
  userBubble: {
    alignSelf: 'flex-end',
  },
  assistantBubble: {
    alignSelf: 'flex-start',
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  filedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.sm,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  pill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  printButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
  },
  loadingCard: {
    marginTop: SPACING.sm,
  },
  attachedPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderTopWidth: 1,
  },
  attachButton: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    maxHeight: 100,
    fontSize: 14,
  },
  sendButton: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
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
    gap: SPACING.sm,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
});
