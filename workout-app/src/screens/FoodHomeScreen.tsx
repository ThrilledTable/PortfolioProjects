import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useStore } from '../store/useStore';
import ScreenContainer from '../components/ScreenContainer';
import { useDialog } from '../components/DialogProvider';
import { colors, radius, spacing } from '../theme/theme';
import { FoodStackParamList } from '../navigation/types';
import { FoodLogEntry, MEAL_SLOTS, Macros, MealSlot } from '../types';
import { describeDay, shiftDay, todayKey } from '../utils/day';

type Props = NativeStackScreenProps<FoodStackParamList, 'FoodHome'>;

const MACRO_ROWS: { key: keyof Macros; label: string; unit: string; color: string }[] = [
  { key: 'calories', label: 'Calories', unit: '', color: '#7c6cf6' },
  { key: 'protein', label: 'Protein', unit: 'g', color: '#5c9bf6' },
  { key: 'carbs', label: 'Carbs', unit: 'g', color: '#f6a35c' },
  { key: 'fat', label: 'Fat', unit: 'g', color: '#f6e05c' },
];

function MacroBar({
  label,
  unit,
  color,
  eaten,
  target,
}: {
  label: string;
  unit: string;
  color: string;
  eaten: number;
  target: number;
}) {
  const tracked = target > 0;
  const pct = tracked ? Math.min(1, eaten / target) : 0;
  const over = tracked && eaten > target;
  return (
    <View style={styles.macroRow}>
      <View style={styles.macroHeader}>
        <Text style={styles.macroLabel}>{label}</Text>
        <Text style={styles.macroValue}>
          {Math.round(eaten)}
          {unit}
          {tracked && (
            <Text style={styles.macroTarget}>
              {' / '}
              {target}
              {unit}
            </Text>
          )}
        </Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${pct * 100}%`, backgroundColor: over ? colors.danger : color },
          ]}
        />
      </View>
      {over && (
        <Text style={styles.overText}>
          {Math.round(eaten - target)}
          {unit} over
        </Text>
      )}
    </View>
  );
}

export default function FoodHomeScreen({ navigation }: Props) {
  const [date, setDate] = useState(todayKey());
  const foodLog = useStore((s) => s.foodLog);
  const targets = useStore((s) => s.settings.macroTargets);
  const deleteLogEntry = useStore((s) => s.deleteLogEntry);
  const updateLogEntry = useStore((s) => s.updateLogEntry);
  const dialog = useDialog();

  const entries = useMemo(() => foodLog.filter((e) => e.date === date), [foodLog, date]);

  const totals = useMemo(
    () =>
      entries.reduce(
        (sum, e) => ({
          calories: sum.calories + e.macros.calories,
          protein: Math.round((sum.protein + e.macros.protein) * 10) / 10,
          carbs: Math.round((sum.carbs + e.macros.carbs) * 10) / 10,
          fat: Math.round((sum.fat + e.macros.fat) * 10) / 10,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 } as Macros
      ),
    [entries]
  );

  const openEntry = async (entry: FoodLogEntry) => {
    const action = await dialog.choose(
      entry.name,
      [
        { value: 'servings', label: 'Change servings' },
        { value: 'delete', label: 'Remove', style: 'destructive' },
        { value: 'cancel', label: 'Cancel', style: 'cancel' },
      ],
      `${entry.servings} × · ${entry.macros.calories} kcal`
    );
    if (action === 'delete') {
      deleteLogEntry(entry.id);
      return;
    }
    if (action === 'servings') {
      const next = await dialog.prompt('Servings', {
        initialValue: String(entry.servings),
        submitLabel: 'Save',
      });
      const parsed = Number(next);
      if (next !== null && Number.isFinite(parsed) && parsed > 0) {
        updateLogEntry(entry.id, parsed);
      }
    }
  };

  return (
    <ScreenContainer insetTop extraTop={spacing.md} style={{ paddingHorizontal: spacing.md }}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{describeDay(date)}</Text>
          <Text style={styles.subtitle}>{totals.calories} kcal logged</Text>
        </View>
        <Pressable
          onPress={() => setDate(shiftDay(date, -1))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          style={{ marginRight: spacing.sm }}
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Pressable
          onPress={() => setDate(shiftDay(date, 1))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Next day"
        >
          <Ionicons name="chevron-forward" size={22} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: spacing.xl }}>
        <View style={styles.card}>
          {MACRO_ROWS.map((row) => (
            <MacroBar
              key={row.key}
              label={row.label}
              unit={row.unit}
              color={row.color}
              eaten={totals[row.key]}
              target={targets[row.key]}
            />
          ))}
        </View>

        {MEAL_SLOTS.map((meal) => {
          const mealEntries = entries.filter((e) => e.meal === meal);
          const mealCalories = mealEntries.reduce((sum, e) => sum + e.macros.calories, 0);
          return (
            <View key={meal} style={styles.mealBlock}>
              <View style={styles.mealHeader}>
                <Text style={styles.mealName}>{meal}</Text>
                <Text style={styles.mealCalories}>{mealCalories} kcal</Text>
              </View>

              {mealEntries.map((entry) => (
                <Pressable key={entry.id} style={styles.entryRow} onPress={() => openEntry(entry)}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.entryName}>{entry.name}</Text>
                    <Text style={styles.entryMeta}>
                      {entry.servings} × · P {entry.macros.protein} · C {entry.macros.carbs} · F{' '}
                      {entry.macros.fat}
                    </Text>
                  </View>
                  <Text style={styles.entryCalories}>{entry.macros.calories}</Text>
                </Pressable>
              ))}

              <Pressable
                style={styles.addRow}
                onPress={() => navigation.navigate('AddFood', { date, meal: meal as MealSlot })}
              >
                <Ionicons name="add" size={16} color={colors.accent} />
                <Text style={styles.addText}>Add to {meal.toLowerCase()}</Text>
              </Pressable>
            </View>
          );
        })}

        <Pressable style={styles.recipesRow} onPress={() => navigation.navigate('Recipes')}>
          <Ionicons name="restaurant-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.recipesText}>Recipes</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  title: { color: colors.textPrimary, fontSize: 28, fontWeight: '800' },
  subtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  macroRow: { gap: 6 },
  macroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  macroLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  macroValue: { color: colors.textPrimary, fontSize: 15, fontWeight: '800' },
  macroTarget: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.inputBackground, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  overText: { color: colors.danger, fontSize: 11, fontWeight: '600' },
  mealBlock: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  mealHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  mealName: { color: colors.textPrimary, fontSize: 16, fontWeight: '800' },
  mealCalories: { color: colors.textSecondary, fontSize: 13 },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  entryName: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  entryMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  entryCalories: { color: colors.textPrimary, fontSize: 16, fontWeight: '800' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 10 },
  addText: { color: colors.accent, fontWeight: '600', fontSize: 13 },
  recipesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  recipesText: { flex: 1, color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
});
