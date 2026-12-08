import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

// Asks for a Play Store / App Store rating with the stores' own rating box, now and then,
// at happy moments. Store rules: no question or "5 stars" wording before the box, and the
// stores themselves may decide not to show it. So we ask rarely and never interrupt.
const KEY = 'atl.review.prompt.v1';
export const REVIEW_RULES = {minDays: 3, fallbackDays: 7, gapDays: 90, maxAsks: 3};
type State = {days: string[]; askedAt: number; asks: number};
const DAY = 86400000;
const today = (now: number) => new Date(now).toISOString().slice(0, 10);

async function read(): Promise<State> {
  try {const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}'); return {days: Array.isArray(saved.days) ? saved.days.slice(-30) : [], askedAt: Number(saved.askedAt) || 0, asks: Number(saved.asks) || 0};}
  catch {return {days: [], askedAt: 0, asks: 0};}
}
const write = (state: State) => AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});

export function reviewAllowed(state: State, now: number, minDays = REVIEW_RULES.minDays) {
  return state.days.length >= minDays && state.asks < REVIEW_RULES.maxAsks && now - state.askedAt >= REVIEW_RULES.gapDays * DAY;
}

let asking = false;
async function ask(minDays: number, delay: number, now = Date.now()) {
  if (asking) return false;
  asking = true;
  try {
    const state = await read();
    if (!reviewAllowed(state, now, minDays)) return false;
    if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return false;
    await write({...state, askedAt: now, asks: state.asks + 1});
    // Let the happy moment (a "Paid" or "Thank you" message) be seen first.
    await new Promise(resolve => setTimeout(resolve, delay));
    await StoreReview.requestReview();
    return true;
  } catch {return false;}
  finally {asking = false;}
}

// Counts the different days the app is used; on a well-used phone, asks once in a while.
export async function noteAppDay(now = Date.now()) {
  const state = await read(), day = today(now);
  if (!state.days.includes(day)) await write({...state, days: [...state.days, day].slice(-30)});
  return ask(REVIEW_RULES.fallbackDays, 8000, now);
}

// After a paid order or a 4-5 star review the person gave: a good moment to ask.
export const askForReviewAfterHappyMoment = (delay = 2500) => ask(REVIEW_RULES.minDays, delay);
