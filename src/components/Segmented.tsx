import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, F } from '../theme';

type Option<T extends string> = { id: T; label: string };

/** A small row of mutually exclusive choices, e.g. game mode or bot difficulty. */
export const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  compact,
}: {
  label: string;
  /** Narrow screens: no visible label (screen readers still hear it). */
  compact?: boolean;
  options: Option<T>[];
  value: T;
  onChange: (id: T) => void;
  disabled?: boolean;
}) => (
  <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
    {!compact && (
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {label}
      </Text>
    )}
    <View style={[styles.row, disabled && { opacity: 0.5 }]}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled }}
            disabled={disabled}
            onPress={() => {
              if (on) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(o.id);
            }}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[styles.opt, on && styles.optOn]}
          >
            <Text style={[styles.txt, on && styles.txtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  </View>
);

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: C.muted, fontFamily: F.medium, fontSize: 12 },
  row: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 14, padding: 3 },
  opt: { minHeight: 34, paddingHorizontal: 12, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  optOn: { backgroundColor: C.gold },
  txt: { color: C.soft, fontFamily: F.bold, fontSize: 13 },
  txtOn: { color: C.goldInk },
});
