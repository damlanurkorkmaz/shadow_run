import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { C, F } from '../theme';

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'gold' | 'dark' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Drawn before the label in place of an icon, e.g. small character pictures. */
  leading?: ReactNode;
};

export const Btn = ({ label, onPress, kind = 'dark', disabled, style, icon, leading }: BtnProps) => (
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
    {leading}
    {icon && <Ionicons name={icon} size={kind === 'gold' ? 24 : 20} color={kind === 'gold' ? C.goldInk : C.gold} />}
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
    flexDirection: 'row',
    gap: 10,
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
  label: { color: C.ink, fontFamily: F.display, fontSize: 18, letterSpacing: 0.3 },
  goldLabel: { color: C.goldInk, fontSize: 22 },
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
