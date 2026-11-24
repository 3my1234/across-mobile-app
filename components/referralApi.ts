import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

export async function validateSignupReferral(raw: string) {
  const code = raw.trim().toUpperCase();
  if (!code) return;
  if (!/^[A-Z0-9]{4,20}$/.test(code)) throw Error('The invite code must be 4 to 20 letters or numbers. You can also leave it empty.');
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/referrals/validate?code=${encodeURIComponent(code)}`, {cache: 'no-store'}, 12000);
  if (!response.ok) throw Error('Invite codes are not working now. Try later, or remove the code to continue.');
  if (body?.valid !== true) throw Error('This invite code does not work. Check it or leave it empty.');
}

export type ReferralSummary = {code: string; custom_code?: string; custom_code_supported?: boolean; can_customize?: boolean; pending_signups: number; verified_signups: number; paid_providers: number; earned_xp: number; signup_xp: number; paid_provider_total_xp: number; paid_provider_additional_xp: number; minimum_withdrawal_xp: number};
export async function loadReferralSummary(token: string): Promise<ReferralSummary> {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/referrals/me`, {cache: 'no-store', headers: {Authorization: `Bearer ${token}`}}, 12000);
  if (!response.ok) throw Error(response.status === 404 ? 'This is not ready yet. Please check again later.' : 'This page did not load. Please try again.');
  const counters = ['pending_signups', 'verified_signups', 'paid_providers', 'earned_xp', 'signup_xp', 'paid_provider_total_xp', 'paid_provider_additional_xp', 'minimum_withdrawal_xp'];
  if (!/^[A-Z0-9]{12}$/.test(body?.code || '') || counters.some(key => !Number.isSafeInteger(body?.[key]) || body[key] < 0) || body.paid_provider_total_xp !== body.signup_xp + body.paid_provider_additional_xp) throw Error('This page did not load. Please try again.');
  if (body.custom_code_supported === true && (typeof body.custom_code !== 'string' || body.custom_code !== '' && !/^[A-Z0-9]{4,20}$/.test(body.custom_code) || body.can_customize !== (body.custom_code === ''))) throw Error('This page did not load. Please try again.');
  return body;
}

export async function chooseCustomReferralCode(token: string, raw: string): Promise<string> {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,20}$/.test(code)) throw Error('Use 4 to 20 letters or numbers. No spaces.');
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/referrals/me/custom-code`, {method:'POST', headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json'}, body:JSON.stringify({code})}, 12000);
  if (!response.ok) throw Error(response.status === 409 ? 'Someone already has this code, or you already chose yours. Check your code below.' : 'We could not check your code. Refresh before you try again.');
  if (body?.custom_code !== code || body?.can_customize !== false) throw Error('We could not check your code. Refresh before you try again.');
  return body.custom_code;
}
