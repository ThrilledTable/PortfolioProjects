import React from 'react';
import { NavigationContainer, DarkTheme, Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/theme';

import WorkoutHomeScreen from '../screens/WorkoutHomeScreen';
import ExerciseHistoryScreen from '../screens/ExerciseHistoryScreen';
import MesosListScreen from '../screens/MesosListScreen';
import PlanBuilderScreen from '../screens/PlanBuilderScreen';
import MesoEditorScreen from '../screens/MesoEditorScreen';
import ExercisesListScreen from '../screens/ExercisesListScreen';
import AddExerciseScreen from '../screens/AddExerciseScreen';
import MoreHomeScreen from '../screens/MoreHomeScreen';
import HistoryScreen from '../screens/HistoryScreen';
import SettingsScreen from '../screens/SettingsScreen';
import AccountScreen from '../screens/AccountScreen';
import ToolsScreen from '../screens/ToolsScreen';
import BodyweightScreen from '../screens/BodyweightScreen';
import FoodHomeScreen from '../screens/FoodHomeScreen';
import AddFoodScreen from '../screens/AddFoodScreen';
import RecipesScreen from '../screens/RecipesScreen';
import RecipeEditorScreen from '../screens/RecipeEditorScreen';

import {
  WorkoutStackParamList,
  MesosStackParamList,
  ExercisesStackParamList,
  MoreStackParamList,
  FoodStackParamList,
} from './types';

const Tab = createBottomTabNavigator();
const WorkoutStack = createNativeStackNavigator<WorkoutStackParamList>();
const MesosStack = createNativeStackNavigator<MesosStackParamList>();
const ExercisesStack = createNativeStackNavigator<ExercisesStackParamList>();
const MoreStack = createNativeStackNavigator<MoreStackParamList>();
const FoodStack = createNativeStackNavigator<FoodStackParamList>();

const screenOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.textPrimary,
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.background },
};

function WorkoutStackNavigator() {
  return (
    <WorkoutStack.Navigator screenOptions={screenOptions}>
      <WorkoutStack.Screen name="WorkoutHome" component={WorkoutHomeScreen} options={{ headerShown: false }} />
      <WorkoutStack.Screen name="ExerciseHistory" component={ExerciseHistoryScreen} options={{ title: 'History' }} />
    </WorkoutStack.Navigator>
  );
}

function MesosStackNavigator() {
  return (
    <MesosStack.Navigator screenOptions={screenOptions}>
      <MesosStack.Screen name="MesosList" component={MesosListScreen} options={{ headerShown: false }} />
      <MesosStack.Screen name="PlanBuilder" component={PlanBuilderScreen} options={{ title: 'New Workout Plan' }} />
      <MesosStack.Screen name="MesoEditor" component={MesoEditorScreen} options={{ title: 'Edit Workout Plan' }} />
    </MesosStack.Navigator>
  );
}

function ExercisesStackNavigator() {
  return (
    <ExercisesStack.Navigator screenOptions={screenOptions}>
      <ExercisesStack.Screen name="ExercisesList" component={ExercisesListScreen} options={{ headerShown: false }} />
      <ExercisesStack.Screen name="ExerciseHistory" component={ExerciseHistoryScreen} options={{ title: 'History' }} />
      <ExercisesStack.Screen name="AddExercise" component={AddExerciseScreen} options={{ title: 'New Exercise', presentation: 'modal' }} />
    </ExercisesStack.Navigator>
  );
}

function MoreStackNavigator() {
  return (
    <MoreStack.Navigator screenOptions={screenOptions}>
      <MoreStack.Screen name="MoreHome" component={MoreHomeScreen} options={{ headerShown: false }} />
      <MoreStack.Screen name="History" component={HistoryScreen} options={{ title: 'Workout History' }} />
      <MoreStack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
      <MoreStack.Screen name="Account" component={AccountScreen} options={{ title: 'Account & Backup' }} />
      <MoreStack.Screen name="Tools" component={ToolsScreen} options={{ title: 'Tools' }} />
      <MoreStack.Screen name="Bodyweight" component={BodyweightScreen} options={{ title: 'Body Weight' }} />
    </MoreStack.Navigator>
  );
}

function FoodStackNavigator() {
  return (
    <FoodStack.Navigator screenOptions={screenOptions}>
      <FoodStack.Screen name="FoodHome" component={FoodHomeScreen} options={{ headerShown: false }} />
      <FoodStack.Screen name="AddFood" component={AddFoodScreen} options={{ title: 'Add Food' }} />
      <FoodStack.Screen name="Recipes" component={RecipesScreen} options={{ title: 'Recipes' }} />
      <FoodStack.Screen name="RecipeEditor" component={RecipeEditorScreen} options={{ title: 'Recipe' }} />
    </FoodStack.Navigator>
  );
}

const navTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.textPrimary,
    border: colors.border,
    primary: colors.accent,
  },
};

const tabIcon: Record<string, keyof typeof Ionicons.glyphMap> = {
  Workout: 'calendar-outline',
  Mesos: 'folder-outline',
  Exercises: 'barbell-outline',
  Food: 'nutrition-outline',
  More: 'ellipsis-horizontal-circle-outline',
};

export default function RootNavigator() {
  return (
    <NavigationContainer theme={navTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={tabIcon[route.name]} size={size} color={color} />
          ),
        })}
      >
        <Tab.Screen name="Workout" component={WorkoutStackNavigator} />
        <Tab.Screen name="Mesos" component={MesosStackNavigator} options={{ tabBarLabel: 'Builder' }} />
        <Tab.Screen name="Exercises" component={ExercisesStackNavigator} />
        <Tab.Screen name="Food" component={FoodStackNavigator} />
        <Tab.Screen name="More" component={MoreStackNavigator} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
