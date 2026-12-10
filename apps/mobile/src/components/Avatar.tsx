import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { InitialAvatar } from './InitialAvatar';
import { SmartImage } from './SmartImage';

export type AvatarSize = 28 | 40 | 96;

/** Owners show no photo or initials circle; everyone else shows theirs. */
export function hidesAvatar(role: string | null | undefined): boolean {
  return role === 'owner';
}

/** Ring colour per agency role: manager emerald, data entry faint, broker muted. */
export function useRoleRing(role: string | null | undefined): string {
  const { colors } = useTheme();
  // The theme's ok colour: the raw emerald is 2.5:1 on white, below the 3:1 for a ring.
  if (role === 'manager' || role === 'admin') return colors.ok;
  if (role === 'data_entry') return colors.border;
  return colors.muted;
}

/** A person's photo in a circle, or their initials when they have none. `ring` draws the role border; `hidden` draws nothing. */
export function Avatar({ name, uri, size = 40, ring, hidden }: { name: string | null; uri?: string | null; size?: AvatarSize; ring?: string; hidden?: boolean }) {
  if (hidden) return null;
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View testID="avatar" style={[box, styles.clip, ring ? { borderWidth: 2, borderColor: ring } : null]}>
      {uri ? <SmartImage testID="avatar-photo" uri={uri} style={box} /> : <InitialAvatar name={name} size={size} />}
    </View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' } });
