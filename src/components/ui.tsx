import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { C, F } from '../theme';

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'gold' | 'dark' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
};

export const Btn = ({ label, onPress, kind = 'dark', disabled, style }: BtnProps) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={() => {
      Haptics.selectionAsync().catch(() => {});
      onPress();
    }}
    style={({ pressed }) => [
      styles.btn,
      kind === 'gold' && styles.gold,
      kind === 'dark' && styles.dark,
      kind === 'ghost' && styles.ghost,
      disabled && { opacity: 0.45 },
      pressed && { transform: [{ scale: 0.97 }], ...(kind === 'gold' ? { shadowOffset: { width: 0, height: 2 } } : null) },
      style,
    ]}
  >
    <Text style={[styles.label, kind === 'gold' && styles.goldLabel]}>{label}</Text>
  </Pressable>
);

export const Chip = ({ children, tone = 'dark' }: { children: React.ReactNode; tone?: 'dark' | 'danger' }) => (
  <View style={[styles.chip, tone === 'danger' && { backgroundColor: C.dangerBg }]}>{children}</View>
);

const styles = StyleSheet.create({
  btn: {
    minHeight: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  gold: {
    backgroundColor: C.gold,
    shadowColor: C.goldDark,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  dark: { backgroundColor: C.panel2 },
  ghost: { borderWidth: 1.5, borderColor: C.line, borderStyle: 'dashed' },
  label: { color: C.ink, fontFamily: F.bold, fontSize: 16 },
  goldLabel: { color: C.goldInk, fontFamily: F.display, fontSize: 17 },
  chip: {
    height: 40,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(18,26,43,0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
