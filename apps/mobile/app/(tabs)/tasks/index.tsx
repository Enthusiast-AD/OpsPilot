import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Chip } from '@/components/Chip';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { EmptyState } from '@/components/EmptyState';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { TaskCard } from '@/components/TaskCard';
import { useTasks } from '@/hooks/useTasks';
import { FONT, palette, radius, spacing } from '@/theme';
import type { TaskStatus } from '@/types';
import { TASK_STATUS_LABEL } from '@/utils/taskStatus';

type Filter = 'ALL' | TaskStatus;

const FILTERS: Filter[] = ['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'ESCALATED'];

export default function TasksScreen() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 200);
    return () => clearTimeout(timer);
  }, [search]);

  const { data } = useTasks({
    statuses: filter === 'ALL' ? undefined : [filter],
    search: debounced.trim() ? debounced.trim() : undefined,
  });

  const tasks = data ?? [];

  return (
    <Screen>
      <ConnectivityBanner />
      <View style={styles.header}>
        <Text style={styles.title}>Task directory</Text>
        <Text style={styles.subtitle}>
          {tasks.length} task{tasks.length === 1 ? '' : 's'} on this device
        </Text>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={17} color={palette.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search local tasks..."
          placeholderTextColor={palette.textMuted}
          style={styles.searchInput}
          autoCorrect={false}
          returnKeyType="search"
        />
        {search.length > 0 ? (
          <PressableScale onPress={() => setSearch('')} scaleTo={0.9}>
            <Ionicons name="close-circle" size={17} color={palette.textMuted} />
          </PressableScale>
        ) : null}
      </View>

      <View style={styles.filters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((f) => (
            <Chip
              key={f}
              label={f === 'ALL' ? 'All' : TASK_STATUS_LABEL[f]}
              active={filter === f}
              onPress={() => setFilter(f)}
            />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={tasks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            title="No tasks match"
            message={search ? 'Try a different search term or filter.' : 'Your assigned tasks will appear here after the next sync.'}
          />
        }
        renderItem={({ item }) => (
          <TaskCard task={item} onPress={() => router.push(`/tasks/${item.id}`)} />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    fontFamily: FONT.display,
    fontSize: 23,
    letterSpacing: -0.5,
    color: palette.textPrimary,
  },
  subtitle: {
    fontFamily: FONT.body,
    fontSize: 13,
    color: palette.textMuted,
    marginTop: 2,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.lg,
    height: 46,
  },
  searchInput: {
    flex: 1,
    color: palette.textPrimary,
    fontFamily: FONT.body,
    fontSize: 15,
  },
  filters: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  filterRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
    paddingTop: spacing.md,
  },
});
