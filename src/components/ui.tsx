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
  /** Left-aligned content with a fixed-width icon slot, so icons line up across a stack of buttons. */
  align?: 'center' | 'left';
};

export const Btn = ({ label, onPress, kind = 'dark', disabled, style, icon, leading, align = 'center' }: BtnProps) => (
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
      align === 'left' && styles.left,
      pressed && { transform: [{ scale: 0.97 }], ...(kind === 'gold' ? { shadowOffset: { width: 0, height: 2 } } : null) },
      style,
    ]}
  >
    {align === 'left' ? (
      <View style={styles.slot}>
        {leading}
        {icon && <Ionicons name={icon} size={kind === 'gold' ? 24 : 22} color={kind === 'gold' ? C.goldInk : C.gold} />}
      </View>
    ) : (
      <>
        {leading}
        {icon && <Ionicons name={icon} size={kind === 'gold' ? 24 : 20} color={kind === 'gold' ? C.goldInk : C.gold} />}
      </>
    )}
    {/* one line always: a long label (or a large system text size) shrinks instead of spilling out */}
    <Text
      style={[styles.label, kind === 'gold' && styles.goldLabel]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      maxFontSizeMultiplier={1.2}
    >
      {label}
    </Text>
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
  left: { justifyContent: 'flex-start', paddingLeft: 8 },
  slot: { width: 64, alignItems: 'center', justifyContent: 'center' },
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
  label: { flexShrink: 1, color: C.ink, fontFamily: F.display, fontSize: 17 },
  goldLabel: { color: C.goldInk, fontSize: 20 },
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
