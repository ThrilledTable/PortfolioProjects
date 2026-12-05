import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useStore } from '../store/useStore';
import ScreenContainer from '../components/ScreenContainer';
import { useDialog } from '../components/DialogProvider';
import { colors, radius, spacing } from '../theme/theme';
import { FoodStackParamList } from '../navigation/types';
import { EMPTY_MACROS, Macros, RecipeIngredient } from '../types';

type Props = NativeStackScreenProps<FoodStackParamList, 'RecipeEditor'>;

export default function RecipeEditorScreen({ route, navigation }: Props) {
  const recipeId = route.params?.recipeId;
  const recipes = useStore((s) => s.recipes);
  const foods = useStore((s) => s.foods);
  const addRecipe = useStore((s) => s.addRecipe);
  const updateRecipe = useStore((s) => s.updateRecipe);
  const dialog = useDialog();

  const existing = recipes.find((r) => r.id === recipeId);
  const [name, setName] = useState(existing?.name ?? '');
  const [makes, setMakes] = useState(String(existing?.makes ?? 1));
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(existing?.ingredients ?? []);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const foodById = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const totals = useMemo<Macros>(
    () =>
      ingredients.reduce((acc, ing) => {
        const food = foodById.get(ing.foodId);
        if (!food) return acc;
        return {
          calories: acc.calories + food.perServing.calories * ing.servings,
          protein: acc.protein + food.perServing.protein * ing.servings,
          carbs: acc.carbs + food.perServing.carbs * ing.servings,
          fat: acc.fat + food.perServing.fat * ing.servings,
        };
      }, EMPTY_MACROS),
    [ingredients, foodById]
  );

  const portions = Math.max(1, Math.round(Number(makes) || 1));
  const per = {
    calories: Math.round(totals.calories / portions),
    protein: Math.round((totals.protein / portions) * 10) / 10,
    carbs: Math.round((totals.carbs / portions) * 10) / 10,
    fat: Math.round((totals.fat / portions) * 10) / 10,
  };

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return foods
      .filter((f) => !q || f.name.toLowerCase().includes(q) || (f.brand ?? '').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [foods, query]);

  const save = () => {
    if (!name.trim()) {
      setError('Give the recipe a name first.');
      return;
    }
    if (ingredients.length === 0) {
      setError('Add at least one ingredient.');
      return;
    }
    const payload = { name: name.trim(), makes: portions, ingredients };
    if (existing) updateRecipe(existing.id, payload);
    else addRecipe(payload);
    navigation.goBack();
  };

  return (
    <ScreenContainer style={{ padding: spacing.md }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: spacing.xl, gap: spacing.sm }}>
        {!!error && <Text style={styles.error}>{error}</Text>}

        <Text style={styles.fieldLabel}>Name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Sunday chilli"
          placeholderTextColor={colors.textMuted}
        />

        <Text style={styles.fieldLabel}>Makes (portions)</Text>
        <TextInput
          style={styles.input}
          value={makes}
          onChangeText={setMakes}
          placeholder="4"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
        />

        <Text style={styles.fieldLabel}>Ingredients</Text>
        {ingredients.length === 0 && (
          <Text style={styles.hint}>
            Ingredients come from your saved foods. Scan or enter anything missing on the Add screen
            first, and it will show up here.
          </Text>
        )}
        {ingredients.map((ing, index) => {
          const food = foodById.get(ing.foodId);
          return (
            <View key={`${ing.foodId}-${index}`} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{food ? food.name : 'Deleted food'}</Text>
                <Text style={styles.rowMeta}>
                  {ing.servings} × {food ? food.servingLabel : '—'}
                  {food ? ` · ${Math.round(food.perServing.calories * ing.servings)} kcal` : ''}
                </Text>
              </View>
              <Pressable
                hitSlop={8}
                onPress={async () => {
                  const answer = await dialog.prompt(food ? food.name : 'Ingredient', {
                    message: 'How many servings go in the whole recipe?',
                    initialValue: String(ing.servings),
                    placeholder: 'Servings',
                    submitLabel: 'Update',
                  });
                  const next = Number(answer);
                  if (answer === null || !Number.isFinite(next) || next <= 0) return;
                  setIngredients(ingredients.map((v, i) => (i === index ? { ...v, servings: next } : v)));
                }}
              >
                <Ionicons name="create-outline" size={19} color={colors.textMuted} />
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() => setIngredients(ingredients.filter((_, i) => i !== index))}
              >
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
          );
        })}

        {!picking ? (
          <Pressable style={styles.secondaryButton} onPress={() => setPicking(true)}>
            <Ionicons name="add" size={17} color={colors.accent} />
            <Text style={styles.secondaryButtonText}>Add an ingredient</Text>
          </Pressable>
        ) : (
          // Inline rather than a modal: react-native-web stacks modals in mount
          // order, so one opened from here can land under what opened it.
          <View style={styles.picker}>
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Search your foods"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            {matches.length === 0 && <Text style={styles.hint}>Nothing matches that.</Text>}
            {matches.slice(0, 12).map((food) => (
              <Pressable
                key={food.id}
                style={styles.pickRow}
                onPress={() => {
                  setIngredients([...ingredients, { foodId: food.id, servings: 1 }]);
                  setPicking(false);
                  setQuery('');
                  setError(null);
                }}
              >
                <Text style={styles.rowName}>{food.name}</Text>
                <Text style={styles.rowMeta}>
                  {food.brand ? `${food.brand} · ` : ''}
                  {food.servingLabel} · {food.perServing.calories} kcal
                </Text>
              </Pressable>
            ))}
            <Pressable style={styles.secondaryButton} onPress={() => setPicking(false)}>
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.totals}>
          <Text style={styles.totalsLine}>
            Whole recipe · {Math.round(totals.calories)} kcal · P {Math.round(totals.protein)} / C{' '}
            {Math.round(totals.carbs)} / F {Math.round(totals.fat)}
          </Text>
          <Text style={styles.totalsStrong}>
            A portion · {per.calories} kcal · P {per.protein} / C {per.carbs} / F {per.fat}
          </Text>
        </View>

        <Pressable style={styles.primaryButton} onPress={save}>
          <Text style={styles.primaryButtonText}>{existing ? 'Save changes' : 'Save recipe'}</Text>
        </Pressable>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: spacing.sm,
  },
  input: {
    backgroundColor: colors.inputBackground,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
  },
  hint: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  error: {
    color: colors.textPrimary,
    backgroundColor: colors.accentMuted,
    borderRadius: radius.sm,
    padding: spacing.sm,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowName: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  picker: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  pickRow: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  totals: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
    marginTop: spacing.sm,
  },
  totalsLine: { color: colors.textSecondary, fontSize: 13 },
  totalsStrong: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: 14,
    marginTop: spacing.sm,
  },
  primaryButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11 },
  secondaryButtonText: { color: colors.accent, fontWeight: '700', fontSize: 14 },
});
