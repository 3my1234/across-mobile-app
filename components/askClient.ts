import AsyncStorage from '@react-native-async-storage/async-storage';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

export type AskLanguage = 'english' | 'pidgin';
export type AskRole = 'customer' | 'provider' | 'driver';
export type AskAction = {label: string; target: string};
export type AskReply = {answer: string; steps: string[]; actions: AskAction[]};
export type AskTurn = {question: string; reply: AskReply};

// Where an answer's button takes the person. The server only sends these names.
export type AskDestination =
  | {kind: 'tab'; tab: 'home' | 'services' | 'messages' | 'account' | 'support'; panel?: 'drivers' | 'jobs'; chats?: 'chats' | 'town-hall'; extra?: 'saved' | 'invite' | 'settings' | 'tour'}
  | {kind: 'business'; view: string};
const business: Record<string, string> = {
  start_business: 'overview', business_overview: 'overview', business_details: 'profile', business_documents: 'verification',
  business_listings: 'catalog', business_products: 'products', business_services: 'listings', business_plan: 'subscription',
  business_adverts: 'promotions', business_driver: 'driver', business_chats: 'messages',
};
export function askDestination(target: string): AskDestination | null {
  if (business[target]) return {kind: 'business', view: business[target]};
  switch (target) {
    case 'home': return {kind: 'tab', tab: 'home'};
    case 'services': return {kind: 'tab', tab: 'services'};
    case 'drivers': return {kind: 'tab', tab: 'services', panel: 'drivers'};
    case 'jobs': return {kind: 'tab', tab: 'services', panel: 'jobs'};
    case 'chats': return {kind: 'tab', tab: 'messages', chats: 'chats'};
    case 'town_hall': return {kind: 'tab', tab: 'messages', chats: 'town-hall'};
    case 'account': return {kind: 'tab', tab: 'account'};
    case 'saved_adverts': return {kind: 'tab', tab: 'account', extra: 'saved'};
    case 'invite': return {kind: 'tab', tab: 'account', extra: 'invite'};
    case 'settings': return {kind: 'tab', tab: 'account', extra: 'settings'};
    case 'show_me_around': return {kind: 'tab', tab: 'home', extra: 'tour'};
    case 'support': return {kind: 'tab', tab: 'support'};
    default: return null;
  }
}

const LANGUAGE_KEY = 'atl:ask-language';
export async function savedAskLanguage(): Promise<AskLanguage> {
  try {return (await AsyncStorage.getItem(LANGUAGE_KEY)) === 'pidgin' ? 'pidgin' : 'english';} catch {return 'english';}
}
export function saveAskLanguage(language: AskLanguage) {void AsyncStorage.setItem(LANGUAGE_KEY, language).catch(() => {});}

// Example questions to start with, for each kind of person, in both languages.
export function askSuggestions(role: AskRole, language: AskLanguage): string[] {
  const pidgin = language === 'pidgin';
  if (role === 'driver') return pidgin
    ? ['How I go online make customers see me?', 'Which documents I need as driver?', 'Why customers no dey see me?', 'How I go chat with customer?']
    : ['How do I go online so customers can see me?', 'Which documents do I need as a driver?', 'Why can customers not see me?', 'How do I reply to a customer?'];
  if (role === 'provider') return pidgin
    ? ['How I go finish my business profile?', 'How I go add product or service?', 'Which documents I need upload?', 'How I go advertise my business?']
    : ['How do I finish my business profile?', 'How do I add a product or service?', 'Which documents must I upload?', 'How do I advertise my business?'];
  return pidgin
    ? ['How I go find driver near me?', 'How I fit buy something safely?', 'Wetin be Town Hall?', 'How I fit start my own business for ATL?']
    : ['How do I find a driver near me?', 'How do I buy something safely?', 'What is Town Hall?', 'How do I start selling on ATL?'];
}

export async function askATL(token: string, question: string, language: AskLanguage, role: AskRole, screen: string, history: AskTurn[]): Promise<AskReply> {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/assistant/ask`, {
    method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
    body: JSON.stringify({question, language, role, screen, history: history.slice(-6).map(turn => ({question: turn.question, answer: [turn.reply.answer, ...turn.reply.steps].join(' ')}))}),
  }, 30000);
  if (response.status === 429) throw Error(language === 'pidgin' ? 'You don ask plenty questions. Wait small, then ask again.' : 'You have asked many questions. Please wait a little and try again.');
  if (!response.ok) throw Error(String(body?.message || body?.error || 'Ask ATL could not answer just now. Please try again.'));
  return {answer: String(body?.answer || ''), steps: Array.isArray(body?.steps) ? body.steps.map(String) : [], actions: Array.isArray(body?.actions) ? body.actions.filter((a: any) => askDestination(a?.target)).map((a: any) => ({label: String(a.label), target: String(a.target)})) : []};
}
