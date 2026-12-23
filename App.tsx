import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  EXERCISES,
  ExerciseId,
  getWorkoutStats,
  getWorkoutTrend,
  WorkoutEntry,
} from './src/analytics';

const STORAGE_KEY = 'calisthenics-workouts-v1';
type Tab = 'overview' | 'log' | 'history';

const colors = {
  background: '#F3F4EC',
  surface: '#FFFFFF',
  ink: '#1D2B23',
  muted: '#7C897F',
  line: '#E4E9E0',
  green: '#B9E6A7',
  greenDark: '#37644A',
  orange: '#F17B52',
  paleGreen: '#E7F1E3',
};

function isWorkoutEntry(value: unknown): value is WorkoutEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<WorkoutEntry>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.date === 'string' &&
    typeof entry.exercise === 'string' &&
    EXERCISES.some((exercise) => exercise.id === entry.exercise) &&
    Number.isInteger(entry.sets) &&
    Number.isInteger(entry.reps) &&
    (entry.addedWeightKg === undefined ||
      (typeof entry.addedWeightKg === 'number' && entry.addedWeightKg >= 0))
  );
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(dateKey: string): string {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function exerciseName(id: ExerciseId): string {
  return EXERCISES.find((exercise) => exercise.id === id)?.name ?? id;
}

export default function App() {
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [selectedExercise, setSelectedExercise] = useState<ExerciseId>('push-ups');
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('10');
  const [addedWeight, setAddedWeight] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (!saved) return;
        const parsed: unknown = JSON.parse(saved);
        if (!Array.isArray(parsed) || !parsed.every(isWorkoutEntry)) {
          throw new Error('Saved workout data has an unexpected format.');
        }
        if (active) setWorkouts(parsed);
      })
      .catch(() => {
        Alert.alert(
          'Could not load workouts',
          'Your saved workout data could not be read. It has not been changed.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => getWorkoutStats(workouts), [workouts]);
  const trend = useMemo(
    () => getWorkoutTrend(workouts, selectedExercise),
    [workouts, selectedExercise],
  );

  async function saveWorkout() {
    const setsValue = Number(sets);
    const repsValue = Number(reps);
    const weightValue = addedWeight.trim() ? Number(addedWeight) : undefined;
    if (
      !Number.isInteger(setsValue) ||
      setsValue < 1 ||
      !Number.isInteger(repsValue) ||
      repsValue < 1 ||
      (weightValue !== undefined &&
        (!Number.isFinite(weightValue) || weightValue < 0))
    ) {
      Alert.alert(
        'Check your workout',
        'Sets and reps must be whole numbers greater than zero. Added weight must be zero or more.',
      );
      return;
    }

    const entry: WorkoutEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: getLocalDateKey(new Date()),
      exercise: selectedExercise,
      sets: setsValue,
      reps: repsValue,
      ...(weightValue === undefined ? {} : { addedWeightKg: weightValue }),
    };

    setIsSaving(true);
    try {
      const next = [entry, ...workouts];
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setWorkouts(next);
      setActiveTab('overview');
      Keyboard.dismiss();
      Alert.alert('Workout saved', `${exerciseName(entry.exercise)} added to your progress.`);
    } catch {
      Alert.alert(
        'Could not save workout',
        'Your workout was not saved. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.app}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkText}>R</Text>
        </View>
        <Text style={styles.brand}>REPFORM</Text>
        <View style={styles.localBadge}>
          <View style={styles.localDot} />
          <Text style={styles.localBadgeText}>PRIVATE</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'overview' && (
          <Overview
            workouts={workouts}
            stats={stats}
            trend={trend}
            selectedExercise={selectedExercise}
            onSelectExercise={setSelectedExercise}
            onLog={() => setActiveTab('log')}
            isLoading={isLoading}
          />
        )}
        {activeTab === 'log' && (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <LogWorkout
              selectedExercise={selectedExercise}
              onSelectExercise={setSelectedExercise}
              sets={sets}
              reps={reps}
              addedWeight={addedWeight}
              onSetsChange={setSets}
              onRepsChange={setReps}
              onWeightChange={setAddedWeight}
              onSave={saveWorkout}
              isSaving={isSaving}
            />
          </KeyboardAvoidingView>
        )}
        {activeTab === 'history' && <History workouts={workouts} isLoading={isLoading} />}
      </ScrollView>

      <View style={styles.tabBar}>
        <TabButton
          label="Overview"
          icon="◫"
          active={activeTab === 'overview'}
          onPress={() => setActiveTab('overview')}
        />
        <TabButton
          label="Log"
          icon="+"
          active={activeTab === 'log'}
          onPress={() => setActiveTab('log')}
          prominent
        />
        <TabButton
          label="History"
          icon="↗"
          active={activeTab === 'history'}
          onPress={() => setActiveTab('history')}
        />
      </View>
    </SafeAreaView>
  );
}

type OverviewProps = {
  workouts: WorkoutEntry[];
  stats: ReturnType<typeof getWorkoutStats>;
  trend: ReturnType<typeof getWorkoutTrend>;
  selectedExercise: ExerciseId;
  onSelectExercise: (exercise: ExerciseId) => void;
  onLog: () => void;
  isLoading: boolean;
};

function Overview({
  workouts,
  stats,
  trend,
  selectedExercise,
  onSelectExercise,
  onLog,
  isLoading,
}: OverviewProps) {
  const recent = workouts.slice(0, 3);

  return (
    <>
      <View style={styles.eyebrowRow}>
        <Text style={styles.eyebrow}>YOUR TRAINING, IN THE NUMBERS</Text>
        <Text style={styles.eyebrowDot}>●</Text>
      </View>
      <Text style={styles.heroTitle}>Progress{"\n"}you can feel.</Text>
      <Text style={styles.heroCopy}>
        Small reps add up. Here&apos;s the story your training is telling.
      </Text>

      <View style={styles.statsGrid}>
        <StatCard label="SESSIONS" value={isLoading ? '—' : String(stats.sessions)} helper="all time" />
        <StatCard
          label="TOTAL REPS"
          value={isLoading ? '—' : stats.totalReps.toLocaleString()}
          helper="logged reps"
          dark
        />
        <StatCard label="THIS WEEK" value={isLoading ? '—' : String(stats.sessionsThisWeek)} helper="sessions" />
        <StatCard
          label="BEST SET"
          value={isLoading ? '—' : stats.bestSet ? String(stats.bestSet.reps) : '—'}
          helper={stats.bestSet ? `${exerciseName(stats.bestSet.exercise)} reps` : 'log to set a best'}
        />
      </View>

      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Your momentum</Text>
          <Text style={styles.sectionSub}>REPS PER SESSION · LAST 7 LOGS</Text>
        </View>
        <Text style={styles.chartSpark}>↗</Text>
      </View>
      <View style={styles.chartCard}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.exerciseFilters}>
            {EXERCISES.map((exercise) => (
              <Pressable
                key={exercise.id}
                onPress={() => onSelectExercise(exercise.id)}
                style={[
                  styles.filterChip,
                  selectedExercise === exercise.id && styles.filterChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    selectedExercise === exercise.id && styles.filterTextActive,
                  ]}
                >
                  {exercise.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        {trend.length === 0 ? (
          <View style={styles.chartEmpty}>
            <Text style={styles.chartEmptyIcon}>〰</Text>
            <Text style={styles.chartEmptyTitle}>Your line starts here</Text>
            <Text style={styles.chartEmptyCopy}>Log a workout to see your reps trend over time.</Text>
          </View>
        ) : (
          <View style={styles.chart}>
            {trend.map((point) => (
              <View key={point.id} style={styles.barGroup}>
                <Text style={styles.barValue}>{point.totalReps}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      { height: `${Math.max(8, (point.totalReps / trend[trend.length - 1].max) * 100)}%` },
                      point.isLatest && styles.barLatest,
                    ]}
                  />
                </View>
                <Text style={styles.barLabel}>{formatDate(point.date)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Recent sessions</Text>
          <Text style={styles.sectionSub}>YOUR WORK, DAY BY DAY</Text>
        </View>
        <Pressable onPress={onLog}>
          <Text style={styles.textLink}>+ Add</Text>
        </Pressable>
      </View>
      {recent.length > 0 ? (
        <View style={styles.recentCard}>
          {recent.map((workout, index) => (
            <WorkoutRow key={workout.id} workout={workout} last={index === recent.length - 1} />
          ))}
        </View>
      ) : (
        <View style={styles.firstWorkoutCard}>
          <View style={styles.firstWorkoutIcon}>
            <Text style={styles.firstWorkoutIconText}>↗</Text>
          </View>
          <View style={styles.firstWorkoutBody}>
            <Text style={styles.firstWorkoutTitle}>Ready when you are</Text>
            <Text style={styles.firstWorkoutCopy}>Your first workout is the start of your progress story.</Text>
          </View>
          <Pressable onPress={onLog} style={styles.smallArrowButton} accessibilityLabel="Log your first workout">
            <Text style={styles.smallArrowText}>→</Text>
          </Pressable>
        </View>
      )}
      <Text style={styles.privacyNote}>Your workout history stays on this device.</Text>
    </>
  );
}

function StatCard({
  label,
  value,
  helper,
  dark = false,
}: {
  label: string;
  value: string;
  helper: string;
  dark?: boolean;
}) {
  return (
    <View style={[styles.statCard, dark && styles.statCardDark]}>
      <Text style={[styles.statLabel, dark && styles.statLabelDark]}>{label}</Text>
      <Text style={[styles.statValue, dark && styles.statValueDark]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.statHelper, dark && styles.statHelperDark]} numberOfLines={1}>
        {helper}
      </Text>
    </View>
  );
}

function LogWorkout({
  selectedExercise,
  onSelectExercise,
  sets,
  reps,
  addedWeight,
  onSetsChange,
  onRepsChange,
  onWeightChange,
  onSave,
  isSaving,
}: {
  selectedExercise: ExerciseId;
  onSelectExercise: (exercise: ExerciseId) => void;
  sets: string;
  reps: string;
  addedWeight: string;
  onSetsChange: (value: string) => void;
  onRepsChange: (value: string) => void;
  onWeightChange: (value: string) => void;
  onSave: () => void;
  isSaving: boolean;
}) {
  return (
    <>
      <Text style={styles.eyebrow}>SHOW UP. WRITE IT DOWN.</Text>
      <Text style={styles.heroTitle}>Log a{"\n"}workout.</Text>
      <Text style={styles.heroCopy}>One entry at a time. Your progress takes care of itself.</Text>

      <View style={styles.formCard}>
        <Text style={styles.fieldLabel}>PICK AN EXERCISE</Text>
        <View style={styles.exerciseGrid}>
          {EXERCISES.map((exercise) => (
            <Pressable
              key={exercise.id}
              onPress={() => onSelectExercise(exercise.id)}
              style={[
                styles.exerciseOption,
                selectedExercise === exercise.id && styles.exerciseOptionActive,
              ]}
            >
              <Text style={styles.exerciseEmoji}>{exercise.emoji}</Text>
              <Text
                style={[
                  styles.exerciseOptionText,
                  selectedExercise === exercise.id && styles.exerciseOptionTextActive,
                ]}
              >
                {exercise.name}
              </Text>
              {selectedExercise === exercise.id && <Text style={styles.exerciseCheck}>✓</Text>}
            </Pressable>
          ))}
        </View>

        <View style={styles.formDivider} />
        <Text style={styles.fieldLabel}>HOW MUCH DID YOU DO?</Text>
        <View style={styles.numberRow}>
          <NumberField label="SETS" value={sets} onChange={onSetsChange} />
          <Text style={styles.multiply}>×</Text>
          <NumberField label="REPS PER SET" value={reps} onChange={onRepsChange} />
        </View>
        <View style={styles.weightField}>
          <Text style={styles.fieldLabel}>ADDED WEIGHT <Text style={styles.optional}>(OPTIONAL · KG)</Text></Text>
          <TextInput
            style={styles.weightInput}
            value={addedWeight}
            onChangeText={onWeightChange}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Added weight in kilograms"
          />
        </View>
        <View style={styles.repSummary}>
          <Text style={styles.repSummaryLabel}>TOTAL REPS</Text>
          <Text style={styles.repSummaryValue}>
            {(Number(sets) || 0) * (Number(reps) || 0)}
          </Text>
        </View>
        <Pressable
          onPress={onSave}
          disabled={isSaving}
          style={({ pressed }) => [
            styles.saveButton,
            pressed && styles.saveButtonPressed,
            isSaving && styles.saveButtonDisabled,
          ]}
        >
          <Text style={styles.saveButtonText}>{isSaving ? 'Saving…' : 'Save workout'}</Text>
          <Text style={styles.saveButtonArrow}>→</Text>
        </Pressable>
      </View>
      <Text style={styles.privacyNote}>Saved locally on your device. No account needed.</Text>
    </>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.numberField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.numberInput}
        value={value}
        onChangeText={(text) => onChange(text.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        selectTextOnFocus
        accessibilityLabel={label.toLowerCase()}
      />
    </View>
  );
}

function History({ workouts, isLoading }: { workouts: WorkoutEntry[]; isLoading: boolean }) {
  return (
    <>
      <Text style={styles.eyebrow}>THE WORK YOU PUT IN</Text>
      <Text style={styles.heroTitle}>Your{"\n"}history.</Text>
      <Text style={styles.heroCopy}>Every session counts. Look how far you&apos;ve come.</Text>
      {isLoading ? (
        <View style={styles.emptyHistory}>
          <Text style={styles.chartEmptyCopy}>Loading your workouts…</Text>
        </View>
      ) : workouts.length === 0 ? (
        <View style={styles.emptyHistory}>
          <Text style={styles.chartEmptyIcon}>↗</Text>
          <Text style={styles.chartEmptyTitle}>A clean slate</Text>
          <Text style={styles.chartEmptyCopy}>Your logged workouts will show up here.</Text>
        </View>
      ) : (
        <View style={styles.historyList}>
          {workouts.map((workout) => (
            <WorkoutRow key={workout.id} workout={workout} last={false} />
          ))}
        </View>
      )}
    </>
  );
}

function WorkoutRow({ workout, last }: { workout: WorkoutEntry; last: boolean }) {
  const exercise = EXERCISES.find((item) => item.id === workout.exercise);
  const totalReps = workout.sets * workout.reps;
  return (
    <View style={[styles.workoutRow, last && styles.workoutRowLast]}>
      <View style={styles.workoutIcon}>
        <Text style={styles.workoutEmoji}>{exercise?.emoji ?? '✦'}</Text>
      </View>
      <View style={styles.workoutInfo}>
        <Text style={styles.workoutName}>{exercise?.name ?? workout.exercise}</Text>
        <Text style={styles.workoutMeta}>
          {formatDate(workout.date)} · {workout.sets} × {workout.reps}
          {workout.addedWeightKg ? ` · +${workout.addedWeightKg} kg` : ''}
        </Text>
      </View>
      <View style={styles.workoutTotal}>
        <Text style={styles.workoutTotalValue}>{totalReps}</Text>
        <Text style={styles.workoutTotalLabel}>REPS</Text>
      </View>
    </View>
  );
}

function TabButton({
  label,
  icon,
  active,
  onPress,
  prominent = false,
}: {
  label: string;
  icon: string;
  active: boolean;
  onPress: () => void;
  prominent?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.tabButton}>
      <View
        style={[
          styles.tabIconWrap,
          prominent && styles.tabIconProminent,
          active && !prominent && styles.tabIconActive,
        ]}
      >
        <Text
          style={[
            styles.tabIcon,
            prominent && styles.tabIconProminentText,
            active && !prominent && styles.tabIconActiveText,
          ]}
        >
          {icon}
        </Text>
      </View>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  topBar: {
    height: 58,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  brandMark: {
    width: 27,
    height: 27,
    borderRadius: 9,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  brandMarkText: { color: colors.green, fontWeight: '900', fontSize: 15 },
  brand: { color: colors.ink, fontWeight: '900', fontSize: 12, letterSpacing: 2.2 },
  localBadge: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.paleGreen,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 9,
  },
  localDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.greenDark },
  localBadgeText: { color: colors.greenDark, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 22, paddingTop: 26, paddingBottom: 34 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  eyebrow: { color: colors.greenDark, fontSize: 10, fontWeight: '800', letterSpacing: 1.65 },
  eyebrowDot: { color: colors.orange, fontSize: 8 },
  heroTitle: {
    color: colors.ink,
    fontSize: 43,
    lineHeight: 47,
    letterSpacing: -1.9,
    fontWeight: '800',
    marginTop: 14,
  },
  heroCopy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 310,
    marginTop: 10,
    marginBottom: 25,
  },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    width: '48.2%',
    minHeight: 104,
    backgroundColor: colors.surface,
    borderRadius: 17,
    padding: 14,
    justifyContent: 'space-between',
  },
  statCardDark: { backgroundColor: colors.ink },
  statLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.25 },
  statLabelDark: { color: '#A8B6AA' },
  statValue: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -1 },
  statValueDark: { color: colors.green },
  statHelper: { color: colors.muted, fontSize: 11 },
  statHelperDark: { color: '#A8B6AA' },
  sectionHeader: {
    marginTop: 29,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  sectionSub: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.1, marginTop: 4 },
  chartSpark: { color: colors.orange, fontSize: 25, fontWeight: '600' },
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    minHeight: 192,
    overflow: 'hidden',
  },
  exerciseFilters: { flexDirection: 'row', gap: 7, paddingBottom: 5 },
  filterChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.background },
  filterChipActive: { backgroundColor: colors.ink },
  filterText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  filterTextActive: { color: colors.green },
  chartEmpty: { alignItems: 'center', justifyContent: 'center', minHeight: 130, paddingHorizontal: 15 },
  chartEmptyIcon: { color: colors.greenDark, fontSize: 27, marginBottom: 5 },
  chartEmptyTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  chartEmptyCopy: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17, marginTop: 5 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 130, paddingTop: 15, gap: 11 },
  barGroup: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end', minWidth: 28 },
  barValue: { color: colors.muted, fontSize: 9, marginBottom: 4, fontWeight: '700' },
  barTrack: { height: 79, width: 16, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 7, backgroundColor: '#DDE8D7' },
  barLatest: { backgroundColor: colors.orange },
  barLabel: { color: colors.muted, fontSize: 8, marginTop: 6 },
  textLink: { color: colors.greenDark, fontSize: 12, fontWeight: '800' },
  recentCard: { backgroundColor: colors.surface, borderRadius: 17, paddingHorizontal: 13 },
  firstWorkoutCard: {
    backgroundColor: colors.surface,
    borderRadius: 17,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  firstWorkoutIcon: {
    width: 37,
    height: 37,
    borderRadius: 13,
    backgroundColor: colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  firstWorkoutIconText: { color: colors.greenDark, fontSize: 22, fontWeight: '700' },
  firstWorkoutBody: { flex: 1, marginHorizontal: 11 },
  firstWorkoutTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  firstWorkoutCopy: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  smallArrowButton: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallArrowText: { color: colors.ink, fontSize: 16 },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  workoutRowLast: { borderBottomWidth: 0 },
  workoutIcon: {
    height: 36,
    width: 36,
    borderRadius: 12,
    backgroundColor: colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutEmoji: { fontSize: 16 },
  workoutInfo: { flex: 1, marginLeft: 10 },
  workoutName: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  workoutMeta: { color: colors.muted, fontSize: 10, marginTop: 4 },
  workoutTotal: { alignItems: 'flex-end' },
  workoutTotalValue: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  workoutTotalLabel: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.8, marginTop: 2 },
  privacyNote: { color: colors.muted, textAlign: 'center', fontSize: 10, marginTop: 18 },
  formCard: { backgroundColor: colors.surface, borderRadius: 19, padding: 16 },
  fieldLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  exerciseGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 11 },
  exerciseOption: {
    width: '48%',
    minHeight: 49,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  exerciseOptionActive: { borderColor: colors.greenDark, backgroundColor: colors.paleGreen },
  exerciseEmoji: { fontSize: 17 },
  exerciseOptionText: { color: colors.ink, fontSize: 11, fontWeight: '700', flex: 1 },
  exerciseOptionTextActive: { color: colors.greenDark },
  exerciseCheck: { color: colors.greenDark, fontSize: 12, fontWeight: '900' },
  formDivider: { height: 1, backgroundColor: colors.line, marginVertical: 18 },
  numberRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 12 },
  numberField: { flex: 1 },
  numberInput: {
    height: 54,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: colors.ink,
    fontSize: 24,
    fontWeight: '800',
    marginTop: 7,
  },
  multiply: { color: colors.muted, fontSize: 19, marginBottom: 15 },
  weightField: { marginTop: 16 },
  optional: { color: colors.muted, fontSize: 8, fontWeight: '600' },
  weightInput: {
    height: 45,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: colors.ink,
    fontSize: 15,
    marginTop: 7,
  },
  repSummary: {
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
    marginTop: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  repSummaryLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  repSummaryValue: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  saveButton: {
    backgroundColor: colors.ink,
    borderRadius: 13,
    height: 51,
    marginTop: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  saveButtonPressed: { opacity: 0.85 },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: colors.green, fontSize: 13, fontWeight: '800' },
  saveButtonArrow: { color: colors.green, fontSize: 20 },
  emptyHistory: {
    minHeight: 230,
    backgroundColor: colors.surface,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },
  historyList: { backgroundColor: colors.surface, borderRadius: 17, paddingHorizontal: 13 },
  tabBar: {
    minHeight: 72,
    paddingBottom: Platform.OS === 'ios' ? 12 : 7,
    paddingTop: 8,
    borderTopColor: colors.line,
    borderTopWidth: 1,
    backgroundColor: colors.background,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  tabButton: { width: 76, alignItems: 'center', gap: 3 },
  tabIconWrap: {
    width: 35,
    height: 31,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconActive: { backgroundColor: colors.paleGreen },
  tabIconProminent: { backgroundColor: colors.ink, width: 38, height: 33 },
  tabIcon: { color: colors.muted, fontSize: 18, fontWeight: '700' },
  tabIconActiveText: { color: colors.greenDark },
  tabIconProminentText: { color: colors.green, fontSize: 22 },
  tabLabel: { color: colors.muted, fontSize: 9, fontWeight: '600' },
  tabLabelActive: { color: colors.ink, fontWeight: '800' },
});
