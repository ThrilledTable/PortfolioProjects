import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useStore } from '../store/useStore';
import ScreenContainer from '../components/ScreenContainer';
import { useDialog } from '../components/DialogProvider';
import { colors, radius, spacing } from '../theme/theme';
import { FoodStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<FoodStackParamList, 'Recipes'>;

export default function RecipesScreen({ navigation }: Props) {
  const recipes = useStore((s) => s.recipes);
  const deleteRecipe = useStore((s) => s.deleteRecipe);
  const recipePortionMacros = useStore((s) => s.recipePortionMacros);
  const dialog = useDialog();

  return (
    <ScreenContainer style={{ padding: spacing.md }}>
      <Pressable style={styles.newButton} onPress={() => navigation.navigate('RecipeEditor', {})}>
        <Ionicons name="add" size={18} color="#fff" />
        <Text style={styles.newButtonText}>New recipe</Text>
      </Pressable>

      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl }}>
        {recipes.length === 0 && (
          <Text style={styles.empty}>
            A recipe is a set of saved foods with a number of portions. Build one once — chilli for
            four, say — and log a portion in a tap.
          </Text>
        )}
        {recipes.map((recipe) => {
          const per = recipePortionMacros(recipe);
          return (
            <View key={recipe.id} style={styles.row}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => navigation.navigate('RecipeEditor', { recipeId: recipe.id })}
              >
                <Text style={styles.rowName}>{recipe.name}</Text>
                <Text style={styles.rowMeta}>
                  Makes {recipe.makes} · {recipe.ingredients.length}{' '}
                  {recipe.ingredients.length === 1 ? 'ingredient' : 'ingredients'} · {per.calories} kcal
                  a portion
                </Text>
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={async () => {
                  const ok = await dialog.confirm(
                    `Delete “${recipe.name}”?`,
                    'Portions you have already logged keep their numbers.',
                    { confirmLabel: 'Delete', destructive: true }
                  );
                  if (ok) deleteRecipe(recipe.id);
                }}
              >
                <Ionicons name="trash-outline" size={19} color={colors.textMuted} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: 13,
    marginBottom: spacing.md,
  },
  newButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowName: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  empty: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
});
