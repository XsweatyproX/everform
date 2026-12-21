import React from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  GraduationCap,
  Headphones,
  Heart,
  Leaf,
  Moon,
  PenLine,
  Smartphone,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react';
import type { HabitIconName } from '../core';

const ICON_MAP: Record<HabitIconName, React.FC<{ className?: string; strokeWidth?: number }>> = {
  'book-open': BookOpen,
  dumbbell: Dumbbell,
  droplets: Droplets,
  'pen-line': PenLine,
  brain: Brain,
  moon: Moon,
  sun: Sun,
  clock: Clock,
  target: Target,
  sparkles: Sparkles,
  heart: Heart,
  footprints: Footprints,
  headphones: Headphones,
  code: Code2,
  compass: Compass,
  leaf: Leaf,
  flame: Flame,
  'check-circle': CheckCircle2,
  'smartphone-off': Smartphone,
  'graduation-cap': GraduationCap,
};

export const HABIT_ICON_OPTIONS: Array<{ name: HabitIconName; label: string }> = [
  { name: 'book-open', label: 'Reading' },
  { name: 'dumbbell', label: 'Training' },
  { name: 'droplets', label: 'Water' },
  { name: 'pen-line', label: 'Journal' },
  { name: 'brain', label: 'Study' },
  { name: 'graduation-cap', label: 'School' },
  { name: 'target', label: 'Focus' },
  { name: 'compass', label: 'Plan' },
  { name: 'footprints', label: 'Walk' },
  { name: 'moon', label: 'Sleep' },
  { name: 'sun', label: 'Morning' },
  { name: 'smartphone-off', label: 'Digital' },
  { name: 'clock', label: 'Time' },
  { name: 'leaf', label: 'Calm' },
  { name: 'heart', label: 'Care' },
  { name: 'code', label: 'Build' },
  { name: 'headphones', label: 'Audio' },
  { name: 'flame', label: 'Energy' },
  { name: 'sparkles', label: 'Create' },
  { name: 'check-circle', label: 'Check' },
];

export const HabitIcon: React.FC<{
  name: HabitIconName;
  className?: string;
  strokeWidth?: number;
}> = ({ name, className = 'w-5 h-5', strokeWidth = 1.75 }) => {
  const Icon = ICON_MAP[name] ?? Target;
  return <Icon className={className} strokeWidth={strokeWidth} />;
};
