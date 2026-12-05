import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { useSyncStore } from '@/state/syncStore';
import { FONT, palette } from '@/theme';

export default function TabsLayout() {
  const conflictCount = useSyncStore((s) => s.conflictCount);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: palette.bgSunken,
          borderTopColor: palette.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 60,
          paddingTop: 6,
        },
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarLabelStyle: {
          fontFamily: FONT.bodyMedium,
          fontSize: 10.5,
          letterSpacing: 0.2,
        },
        tabBarItemStyle: {
          paddingBottom: 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'flash' : 'flash-outline'} size={21} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks/index"
        options={{
          title: 'Tasks',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'list' : 'list-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="copilot"
        options={{
          title: 'Copilot',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'sparkles' : 'sparkles-outline'} size={21} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="sync"
        options={{
          title: 'Sync',
          tabBarBadge: conflictCount > 0 ? conflictCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: palette.danger,
            color: '#ffffff',
            fontFamily: FONT.monoBold,
            fontSize: 10,
          },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'sync' : 'sync-outline'} size={21} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
