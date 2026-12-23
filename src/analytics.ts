export const EXERCISES = [
  { id: 'push-ups', name: 'Push-ups', emoji: '↗' },
  { id: 'pull-ups', name: 'Pull-ups', emoji: '↑' },
  { id: 'dips', name: 'Dips', emoji: '⌁' },
  { id: 'squats', name: 'Squats', emoji: '↓' },
  { id: 'plank', name: 'Plank', emoji: '—' },
  { id: 'other', name: 'Other', emoji: '✦' },
] as const;

export type ExerciseId = (typeof EXERCISES)[number]['id'];

export type WorkoutEntry = {
  id: string;
  date: string;
  exercise: ExerciseId;
  sets: number;
  reps: number;
  addedWeightKg?: number;
};

export function getWorkoutStats(
  workouts: WorkoutEntry[],
  today = new Date(),
) {
  const startOfWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const day = startOfWeek.getDay();
  startOfWeek.setDate(startOfWeek.getDate() - (day === 0 ? 6 : day - 1));
  const startKey = toDateKey(startOfWeek);
  const todayKey = toDateKey(today);
  const sessionsThisWeek = new Set(
    workouts
      .filter((workout) => workout.date >= startKey && workout.date <= todayKey)
      .map((workout) => workout.date),
  ).size;
  const bestSet = workouts.reduce<Pick<WorkoutEntry, 'exercise' | 'reps'> | undefined>(
    (best, workout) => (!best || workout.reps > best.reps ? workout : best),
    undefined,
  );

  return {
    sessions: new Set(workouts.map((workout) => workout.date)).size,
    sessionsThisWeek,
    totalReps: workouts.reduce((total, workout) => total + workout.sets * workout.reps, 0),
    bestSet,
  };
}

export type TrendPoint = {
  id: string;
  date: string;
  totalReps: number;
  max: number;
  isLatest: boolean;
};

export function getWorkoutTrend(
  workouts: WorkoutEntry[],
  exercise: ExerciseId,
): TrendPoint[] {
  const filtered = workouts
    .filter((workout) => workout.exercise === exercise)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(-7);
  const max = Math.max(1, ...filtered.map((workout) => workout.sets * workout.reps));
  return filtered.map((workout, index) => ({
    id: workout.id,
    date: workout.date,
    totalReps: workout.sets * workout.reps,
    max,
    isLatest: index === filtered.length - 1,
  }));
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
