import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store/useStore';
import ScreenContainer from '../components/ScreenContainer';
import { useDialog } from '../components/DialogProvider';
import { colors, radius, spacing } from '../theme/theme';
import { Macros, WeightUnit } from '../types';
import { exportBackup, importBackup } from '../utils/backup';

function ToggleSetting({
  title,
  hint,
  value,
  onValueChange,
}: {
  title: string;
  hint: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={[styles.actionRow, styles.toggleRow]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionRowText}>{title}</Text>
        <Text style={styles.toggleHint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.accent }}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const getBackupData = useStore((s) => s.getBackupData);
  const restoreFromBackup = useStore((s) => s.restoreFromBackup);
  const dialog = useDialog();

  const [restText, setRestText] = useState(String(settings.defaultRestSeconds));
  const [macroText, setMacroText] = useState({
    calories: String(settings.macroTargets.calories),
    protein: String(settings.macroTargets.protein),
    carbs: String(settings.macroTargets.carbs),
    fat: String(settings.macroTargets.fat),
  });
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  const commitRestSeconds = () => {
    const seconds = Math.max(0, Number(restText) || 0);
    updateSettings({ defaultRestSeconds: seconds });
    setRestText(String(seconds));
  };

  const selectUnit = (unit: WeightUnit) => updateSettings({ unit });

  const commitMacro = (key: keyof Macros) => {
    const value = Math.max(0, Math.round(Number(macroText[key]) || 0));
    updateSettings({ macroTargets: { ...settings.macroTargets, [key]: value } });
    setMacroText({ ...macroText, [key]: String(value) });
  };

  const macroField = (key: keyof Macros, label: string) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.macroLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={macroText[key]}
        onChangeText={(v) => setMacroText({ ...macroText, [key]: v.replace(/[^0-9]/g, '') })}
        onBlur={() => commitMacro(key)}
        keyboardType="number-pad"
      />
    </View>
  );

  const handleExport = async () => {
    setExporting(true);
    const result = await exportBackup(getBackupData());
    setExporting(false);
    if (!result.success) {
      dialog.alert('Export Failed', result.message ?? 'Something went wrong.');
    }
  };

  const handleImport = async () => {
    setImporting(true);
    const result = await importBackup();
    setImporting(false);
    if (!result.success || !result.data) {
      if (result.message && result.message !== 'Cancelled.') {
        dialog.alert('Import Failed', result.message);
      }
      return;
    }
    const data = result.data;
    const confirmed = await dialog.confirm(
      'Replace All Data?',
      'This will overwrite every exercise, workout plan, and logged workout currently on this device with the contents of the backup file.',
      { confirmLabel: 'Replace', destructive: true }
    );
    if (!confirmed) return;
    restoreFromBackup(data);
    // Read back from the store rather than the file: a backup written before a
    // setting existed has no value for it, and the store fills in the default.
    const restored = useStore.getState().settings;
    setRestText(String(restored.defaultRestSeconds));
    setMacroText({
      calories: String(restored.macroTargets.calories),
      protein: String(restored.macroTargets.protein),
      carbs: String(restored.macroTargets.carbs),
      fat: String(restored.macroTargets.fat),
    });
  };

  return (
    <ScreenContainer style={{ padding: spacing.md }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: spacing.xl }}>
      <Text style={styles.label}>Weight Unit</Text>
      <View style={styles.unitRow}>
        {(['lbs', 'kg'] as WeightUnit[]).map((u) => (
          <Pressable
            key={u}
            style={[styles.unitChip, settings.unit === u && styles.unitChipSelected]}
            onPress={() => selectUnit(u)}
          >
            <Text style={[styles.unitChipText, settings.unit === u && styles.unitChipTextSelected]}>
              {u.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Default Rest Time (seconds)</Text>
      <TextInput
        style={styles.input}
        value={restText}
        onChangeText={(v) => setRestText(v.replace(/[^0-9]/g, ''))}
        onBlur={commitRestSeconds}
        keyboardType="number-pad"
      />
      <Text style={styles.hint}>Used as the starting rest time when you add a new set to a template or day.</Text>

      <Text style={styles.label}>During a Workout</Text>
      <ToggleSetting
        title="Rest Timer Alerts"
        hint="Send a notification when rest is up, so you can put your phone away between sets."
        value={settings.restTimerNotifications}
        onValueChange={(restTimerNotifications) => updateSettings({ restTimerNotifications })}
      />
      <ToggleSetting
        title="Keep Screen On"
        hint="Stop the screen locking while a workout is in progress."
        value={settings.keepAwakeDuringWorkout}
        onValueChange={(keepAwakeDuringWorkout) => updateSettings({ keepAwakeDuringWorkout })}
      />

      <Text style={styles.label}>Daily Macro Targets</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {macroField('calories', 'Calories')}
        {macroField('protein', 'Protein (g)')}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        {macroField('carbs', 'Carbs (g)')}
        {macroField('fat', 'Fat (g)')}
      </View>
      <Text style={styles.hint}>
        What the bars on the Food tab are measured against. Nothing is calculated for you — set them
        to whatever you or your coach decided on.
      </Text>

      <Text style={styles.label}>Backup</Text>
      <Pressable style={styles.actionRow} onPress={handleExport} disabled={exporting}>
        <Ionicons name="download-outline" size={20} color={colors.textPrimary} />
        <Text style={styles.actionRowText}>{exporting ? 'Exporting…' : 'Export Data'}</Text>
      </Pressable>
      <Pressable style={styles.actionRow} onPress={handleImport} disabled={importing}>
        <Ionicons name="cloud-upload-outline" size={20} color={colors.textPrimary} />
        <Text style={styles.actionRowText}>{importing ? 'Importing…' : 'Import Data'}</Text>
      </Pressable>
      <Text style={styles.hint}>
        Export saves a JSON backup of everything on this device. Import replaces all current data with the
        contents of a previously exported file.
      </Text>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
  },
  unitRow: { flexDirection: 'row', gap: spacing.sm },
  unitChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unitChipSelected: { backgroundColor: colors.accentMuted, borderColor: colors.accent },
  unitChipText: { color: colors.textSecondary, fontWeight: '700' },
  unitChipTextSelected: { color: colors.textPrimary },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: spacing.xs },
  macroLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  actionRowText: { color: colors.textPrimary, fontWeight: '600', fontSize: 15 },
  toggleRow: { gap: spacing.md },
  toggleHint: { color: colors.textMuted, fontSize: 12, marginTop: 2, lineHeight: 16 },
});
