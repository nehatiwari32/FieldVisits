import React, {useState} from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ImagePickerResponse,
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import {
  NewVisitInput,
  OUTCOME_OPTIONS,
  VisitOutcome,
} from '../types/visit';

interface LogVisitScreenProps {
  isOnline: boolean;
  onCancel: () => void;
  onSave: (input: NewVisitInput) => Promise<void>;
}

export function LogVisitScreen({
  isOnline,
  onCancel,
  onSave,
}: LogVisitScreenProps) {
  const [shopName, setShopName] = useState('');
  const [outcome, setOutcome] = useState<VisitOutcome>('sale_made');
  const [note, setNote] = useState('');
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [shopNameError, setShopNameError] = useState<string | undefined>(
    undefined,
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleImageResponse = (response: ImagePickerResponse) => {
    if (response.didCancel) {
      return;
    }
    if (response.errorCode) {
      const friendly =
        response.errorCode === 'camera_unavailable'
          ? 'Camera is not available on this device/simulator. Try choosing a photo from your library instead.'
          : response.errorMessage || 'Could not attach photo.';
      Alert.alert('Photo unavailable', friendly);
      return;
    }
    const uri = response.assets?.[0]?.uri;
    if (uri) {
      setPhotoUri(uri);
    }
  };

  const handleTakePhoto = async () => {
    const response = await launchCamera({
      mediaType: 'photo',
      quality: 0.7,
      saveToPhotos: false,
    });
    handleImageResponse(response);
  };

  const handleChoosePhoto = async () => {
    const response = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.7,
      selectionLimit: 1,
    });
    handleImageResponse(response);
  };

  const handleSubmit = async () => {
    if (shopName.trim().length === 0) {
      setShopNameError('Please enter the shop name');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        shopName: shopName.trim(),
        outcome,
        note: note.trim(),
        photoUri,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable
          onPress={onCancel}
          style={styles.backButton}
          accessibilityRole="button">
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Log a Visit</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        {!isOnline ? (
          <View style={styles.offlineNotice}>
            <Text style={styles.offlineNoticeText}>
              No signal right now — this visit will be saved on your phone and
              synced automatically once connected.
            </Text>
          </View>
        ) : null}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Shop Name *</Text>
          <TextInput
            value={shopName}
            onChangeText={text => {
              setShopName(text);
              if (shopNameError && text.trim().length > 0) {
                setShopNameError(undefined);
              }
            }}
            placeholder="e.g. Patel General Store"
            placeholderTextColor="#94A3B8"
            style={[
              styles.input,
              shopNameError ? styles.inputError : undefined,
            ]}
            returnKeyType="next"
            autoFocus
          />
          {shopNameError ? (
            <Text style={styles.errorText}>{shopNameError}</Text>
          ) : null}
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Visit Outcome</Text>
          <View style={styles.chipsGrid}>
            {OUTCOME_OPTIONS.map(option => {
              const selected = outcome === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setOutcome(option.value)}
                  style={[styles.chip, selected && styles.chipSelected]}
                  accessibilityRole="button"
                  accessibilityState={{selected}}>
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Note</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="What happened? Stock levels, order request, owner feedback..."
            placeholderTextColor="#94A3B8"
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Shop Front Photo (Optional)</Text>
          {photoUri ? (
            <View style={styles.photoCard}>
              <Image
                source={{uri: photoUri}}
                style={styles.photoPreview}
                resizeMode="cover"
              />
              <Pressable
                onPress={() => setPhotoUri(undefined)}
                style={styles.removePhotoBtn}
                accessibilityRole="button">
                <Text style={styles.removePhotoText}>Remove photo</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.photoActionsRow}>
              <Pressable
                onPress={handleTakePhoto}
                style={styles.secondaryBtn}
                accessibilityRole="button">
                <Text style={styles.secondaryBtnText}>Take Photo</Text>
              </Pressable>
              <Pressable
                onPress={handleChoosePhoto}
                style={styles.secondaryBtn}
                accessibilityRole="button">
                <Text style={styles.secondaryBtnText}>Choose from Library</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={handleSubmit}
          disabled={isSaving}
          style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          accessibilityRole="button">
          <Text style={styles.saveButtonText}>
            {isSaving ? 'Saving...' : 'Save Visit'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    paddingVertical: 4,
    paddingRight: 8,
    minWidth: 70,
  },
  backButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563EB',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSpacer: {
    minWidth: 70,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 18,
  },
  offlineNotice: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  offlineNoticeText: {
    color: '#991B1B',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#0F172A',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
  },
  textArea: {
    minHeight: 100,
    paddingTop: 12,
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipSelected: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  photoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  photoPreview: {
    width: '100%',
    height: 170,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  removePhotoBtn: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  removePhotoText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  saveButton: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
