import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useStore } from '../store/useStore';
import ScreenContainer from '../components/ScreenContainer';
import { useDialog } from '../components/DialogProvider';
import { colors, radius, spacing } from '../theme/theme';
import { FoodStackParamList } from '../navigation/types';
import { FoodItem, Macros } from '../types';
import { lookupBarcode } from '../utils/openFoodFacts';
import { scanLabel } from '../utils/labelScan';

type Props = NativeStackScreenProps<FoodStackParamList, 'AddFood'>;

type Mode = 'saved' | 'scan' | 'barcode' | 'manual';

const MODES: { key: Mode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'saved', label: 'Saved', icon: 'bookmark-outline' },
  { key: 'scan', label: 'Scan label', icon: 'camera-outline' },
  { key: 'barcode', label: 'Barcode', icon: 'barcode-outline' },
  { key: 'manual', label: 'By hand', icon: 'create-outline' },
];

const EMPTY_DRAFT = { name: '', brand: '', servingLabel: '', calories: '', protein: '', carbs: '', fat: '' };
type Draft = typeof EMPTY_DRAFT;

const toMacros = (d: Draft): Macros => ({
  calories: Math.round(Number(d.calories) || 0),
  protein: Math.round((Number(d.protein) || 0) * 10) / 10,
  carbs: Math.round((Number(d.carbs) || 0) * 10) / 10,
  fat: Math.round((Number(d.fat) || 0) * 10) / 10,
});

export default function AddFoodScreen({ route, navigation }: Props) {
  const { date, meal } = route.params;
  const foods = useStore((s) => s.foods);
  const recipes = useStore((s) => s.recipes);
  const addFood = useStore((s) => s.addFood);
  const logFood = useStore((s) => s.logFood);
  const logRecipe = useStore((s) => s.logRecipe);
  const recipePortionMacros = useStore((s) => s.recipePortionMacros);
  const findFoodByBarcode = useStore((s) => s.findFoodByBarcode);
  const dialog = useDialog();

  const [mode, setMode] = useState<Mode>('saved');
  const [query, setQuery] = useState('');
  const [barcode, setBarcode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [draftBarcode, setDraftBarcode] = useState<string | undefined>();
  const [draftSource, setDraftSource] = useState<FoodItem['source']>('manual');
  const [notice, setNotice] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const scored = foods.filter(
      (f) => !q || f.name.toLowerCase().includes(q) || (f.brand ?? '').toLowerCase().includes(q)
    );
    return [...scored].sort((a, b) => a.name.localeCompare(b.name));
  }, [foods, query]);

  const matchingRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => !q || r.name.toLowerCase().includes(q));
  }, [recipes, query]);

  /** Shared by every path: confirm how many servings, then log it. */
  const confirmAndLog = async (food: FoodItem) => {
    const answer = await dialog.prompt(food.name, {
      message: `${food.servingLabel} · ${food.perServing.calories} kcal, P ${food.perServing.protein} / C ${food.perServing.carbs} / F ${food.perServing.fat}`,
      initialValue: '1',
      placeholder: 'Servings',
      submitLabel: `Add to ${meal}`,
    });
    const servings = Number(answer);
    if (answer === null || !Number.isFinite(servings) || servings <= 0) return;
    logFood(date, meal, food, servings);
    navigation.goBack();
  };

  const startDraft = (seed: Partial<Draft>, source: FoodItem['source'], code?: string) => {
    setDraft({ ...EMPTY_DRAFT, ...seed });
    setDraftSource(source);
    setDraftBarcode(code);
    setMode('manual');
  };

  const runScan = async (source: 'camera' | 'library') => {
    setNotice(null);
    setBusy('Reading the label…');
    const outcome = await scanLabel(source);
    setBusy(null);

    if (outcome.status === 'cancelled') return;
    if (outcome.status === 'no-permission') {
      setNotice('Camera access was declined. You can pick a photo instead, or enter it by hand.');
      return;
    }
    if (outcome.status === 'not-configured') {
      setNotice('Label scanning is not set up yet — it needs an Anthropic API key on the server.');
      return;
    }
    if (outcome.status === 'rate-limited') {
      setNotice('That is a lot of scans in one hour. Try again later, or enter it by hand.');
      return;
    }
    if (outcome.status === 'too-large') {
      setNotice('That photo was too big to send. Try again a little further back.');
      return;
    }
    if (outcome.status === 'failed') {
      setNotice(outcome.message);
      return;
    }

    const label = outcome.label;
    if (!label.readable) {
      setNotice(label.note || 'Could not read a nutrition panel in that photo. Try again, closer and square on.');
      return;
    }
    // Always land in the editable form rather than logging straight off a
    // photo: a misread number you never saw is worse than a bit of typing.
    startDraft(
      {
        name: label.name,
        brand: label.brand,
        servingLabel: label.servingLabel,
        calories: String(label.perServing.calories),
        protein: String(label.perServing.protein),
        carbs: String(label.perServing.carbs),
        fat: String(label.perServing.fat),
      },
      'label'
    );
    setNotice(label.note ? `Check these against the label. ${label.note}` : 'Check these against the label before saving.');
  };

  const runBarcode = async () => {
    const code = barcode.trim();
    if (!code) return;
    setNotice(null);

    const known = findFoodByBarcode(code);
    if (known) {
      await confirmAndLog(known);
      return;
    }

    setBusy('Looking it up…');
    const result = await lookupBarcode(code);
    setBusy(null);

    if (result.status === 'not-found') {
      setNotice(`Nothing in Open Food Facts for ${code}. Scan the label instead, or enter it by hand.`);
      startDraft({}, 'manual', code);
      return;
    }
    if (result.status === 'no-nutrition') {
      setNotice('That product is listed but has no nutrition figures. Scan the label instead.');
      startDraft({}, 'manual', code);
      return;
    }
    if (result.status === 'error') {
      setNotice('Could not reach Open Food Facts. Check your connection, or enter it by hand.');
      return;
    }

    const found = result.food;
    startDraft(
      {
        name: found.name,
        brand: found.brand ?? '',
        servingLabel: found.servingLabel,
        calories: String(found.perServing.calories),
        protein: String(found.perServing.protein),
        carbs: String(found.perServing.carbs),
        fat: String(found.perServing.fat),
      },
      'barcode',
      code
    );
    setNotice(
      result.perHundredGrams
        ? 'Open Food Facts only had per-100 g figures for this, so the serving is 100 g. Adjust if you need to.'
        : 'From Open Food Facts — worth a glance before saving.'
    );
  };

  const saveDraft = async (alsoLog: boolean) => {
    if (!draft.name.trim()) {
      setNotice('Give it a name first.');
      return;
    }
    const food = addFood({
      name: draft.name.trim(),
      brand: draft.brand.trim() || undefined,
      servingLabel: draft.servingLabel.trim() || '1 serving',
      perServing: toMacros(draft),
      barcode: draftBarcode,
      source: draftSource,
    });
    if (alsoLog) await confirmAndLog(food);
    else {
      setNotice(`Saved “${food.name}” to your foods.`);
      setDraft(EMPTY_DRAFT);
      setMode('saved');
    }
  };

  const field = (key: keyof Draft, label: string, placeholder: string, numeric = false) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={draft[key]}
        onChangeText={(v) => setDraft({ ...draft, [key]: v })}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
      />
    </View>
  );

  return (
    <ScreenContainer style={{ padding: spacing.md }}>
      <View style={styles.modeRow}>
        {MODES.map((m) => (
          <Pressable
            key={m.key}
            style={[styles.modeChip, mode === m.key && styles.modeChipSelected]}
            onPress={() => {
              setMode(m.key);
              setNotice(null);
            }}
          >
            <Ionicons
              name={m.icon}
              size={15}
              color={mode === m.key ? colors.textPrimary : colors.textSecondary}
            />
            <Text style={[styles.modeText, mode === m.key && styles.modeTextSelected]}>{m.label}</Text>
          </Pressable>
        ))}
      </View>

      {!!notice && <Text style={styles.notice}>{notice}</Text>}

      {busy && (
        <View style={styles.busyRow}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.busyText}>{busy}</Text>
        </View>
      )}

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: spacing.xl }}>
        {mode === 'saved' && (
          <>
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Search your foods and recipes"
              placeholderTextColor={colors.textMuted}
            />
            {matchingRecipes.map((recipe) => {
              const per = recipePortionMacros(recipe);
              return (
                <Pressable
                  key={recipe.id}
                  style={styles.row}
                  onPress={async () => {
                    const answer = await dialog.prompt(recipe.name, {
                      message: `One portion · ${per.calories} kcal, P ${per.protein} / C ${per.carbs} / F ${per.fat}`,
                      initialValue: '1',
                      placeholder: 'Portions',
                      submitLabel: `Add to ${meal}`,
                    });
                    const portions = Number(answer);
                    if (answer === null || !Number.isFinite(portions) || portions <= 0) return;
                    logRecipe(date, meal, recipe, portions);
                    navigation.goBack();
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowName}>{recipe.name}</Text>
                    <Text style={styles.rowMeta}>Recipe · {per.calories} kcal a portion</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Pressable>
              );
            })}
            {matches.map((food) => (
              <Pressable key={food.id} style={styles.row} onPress={() => confirmAndLog(food)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{food.name}</Text>
                  <Text style={styles.rowMeta}>
                    {food.brand ? `${food.brand} · ` : ''}
                    {food.servingLabel} · {food.perServing.calories} kcal
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
            {matches.length === 0 && matchingRecipes.length === 0 && (
              <Text style={styles.empty}>
                {foods.length === 0
                  ? 'Nothing saved yet. Scan a label or enter something by hand and it will be here next time.'
                  : 'Nothing matches that.'}
              </Text>
            )}
          </>
        )}

        {mode === 'scan' && (
          <View style={{ gap: spacing.sm }}>
            <Text style={styles.help}>
              Photograph the Nutrition Facts panel square on, filling the frame. You get the numbers
              in an editable form before anything is saved.
            </Text>
            <Pressable style={styles.primaryButton} onPress={() => runScan('camera')} disabled={!!busy}>
              <Ionicons name="camera" size={18} color="#fff" />
              <Text style={styles.primaryButtonText}>Take a photo</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => runScan('library')} disabled={!!busy}>
              <Text style={styles.secondaryButtonText}>Choose an existing photo</Text>
            </Pressable>
          </View>
        )}

        {mode === 'barcode' && (
          <View style={{ gap: spacing.sm }}>
            <Text style={styles.help}>
              Type the digits under the barcode. Looked up in Open Food Facts, which is free and
              community-run, so coverage varies — fall back to scanning the label.
            </Text>
            <TextInput
              style={styles.input}
              value={barcode}
              onChangeText={setBarcode}
              placeholder="e.g. 5449000000996"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
            />
            <Pressable style={styles.primaryButton} onPress={runBarcode} disabled={!!busy}>
              <Ionicons name="search" size={18} color="#fff" />
              <Text style={styles.primaryButtonText}>Look it up</Text>
            </Pressable>
          </View>
        )}

        {mode === 'manual' && (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {field('name', 'Name', 'e.g. Greek yoghurt')}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {field('brand', 'Brand (optional)', 'e.g. Fage')}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {field('servingLabel', 'Serving', 'e.g. 170 g pot')}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {field('calories', 'Calories', '0', true)}
              {field('protein', 'Protein (g)', '0', true)}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {field('carbs', 'Carbs (g)', '0', true)}
              {field('fat', 'Fat (g)', '0', true)}
            </View>
            <Pressable style={styles.primaryButton} onPress={() => saveDraft(true)}>
              <Text style={styles.primaryButtonText}>Save & add to {meal}</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => saveDraft(false)}>
              <Text style={styles.secondaryButtonText}>Save to my foods only</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  modeChip: {
    // Four chips never fit on one phone row, so settle them into a 2x2 grid
    // rather than letting the last one wrap alone and stretch full width.
    flexGrow: 1,
    flexBasis: '42%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipSelected: { backgroundColor: colors.accentMuted, borderColor: colors.accent },
  modeText: { color: colors.textSecondary, fontWeight: '600', fontSize: 13 },
  modeTextSelected: { color: colors.textPrimary },
  notice: {
    color: colors.textPrimary,
    backgroundColor: colors.accentMuted,
    borderRadius: radius.sm,
    padding: spacing.sm,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  busyText: { color: colors.textSecondary, fontSize: 13 },
  help: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  fieldLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  input: {
    backgroundColor: colors.inputBackground,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowName: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  empty: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: spacing.md },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: 14,
  },
  primaryButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondaryButton: { alignItems: 'center', paddingVertical: 12 },
  secondaryButtonText: { color: colors.textSecondary, fontWeight: '600', fontSize: 14 },
});
