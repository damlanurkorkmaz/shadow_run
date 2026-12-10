import * as SecureStore from 'expo-secure-store';
import { ApiError, createAccount, deleteMe, fetchMe, reportOffline, updateMe } from './net/api';
import { isOffensive } from './net/nameFilter';
import type { Profile } from './net/protocol';
import { getStore, setStore } from './store';
import { t } from './i18n';

/** The sign-in token lives in the keychain; only the public profile goes to the normal store. */
const TOKEN_KEY = 'shadowrun.token';
let token: string | null = null;

export const getToken = () => token;

/** Reads the saved token and refreshes the profile from the server when online. */
export const loadAccount = async () => {
  try {
    token = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    token = null;
  }
  if (!token) {
    if (getStore().profile) setStore({ profile: null });
    return;
  }
  try {
    const { profile } = await fetchMe(token);
    applyProfile(profile);
  } catch (e) {
    // the account was deleted elsewhere: forget it; any other error keeps the cached profile
    if (e instanceof ApiError && e.status === 401) await forget();
  }
};

const applyProfile = (profile: Profile) => {
  setStore({ profile, kacakChar: profile.kacakChar, golgeChar: profile.golgeChar });
};

export const signUp = async (name: string) => {
  if (isOffensive(name)) throw new ApiError(t.errors['name-bad'], 400);
  const { kacakChar, golgeChar } = getStore();
  const res = await createAccount(name, kacakChar, golgeChar);
  token = res.token;
  await SecureStore.setItemAsync(TOKEN_KEY, res.token);
  applyProfile(res.profile);
  return res.profile;
};

export const rename = async (name: string) => {
  if (!token) throw new ApiError(t.errors.auth, 401);
  if (isOffensive(name)) throw new ApiError(t.errors['name-bad'], 400);
  const { profile } = await updateMe(token, { name });
  applyProfile(profile);
  return profile;
};

/** Keeps the server's character choice in step with the local one. Failures are silent. */
export const syncCharacters = (kacakChar: string, golgeChar: string) => {
  if (!token) return;
  updateMe(token, { kacakChar, golgeChar })
    .then(({ profile }) => setStore({ profile }))
    .catch(() => {});
};

export const syncOfflineRound = (points: number) => {
  if (!token || points <= 0) return;
  reportOffline(token, points)
    .then(({ profile }) => setStore({ profile }))
    .catch(() => {});
};

const forget = async () => {
  token = null;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // nothing stored
  }
  setStore({ profile: null });
};

/** Deletes the account on the server, then everything about it on this phone. */
export const deleteAccount = async () => {
  if (token) {
    try {
      await deleteMe(token);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) throw e;
    }
  }
  await forget();
};
