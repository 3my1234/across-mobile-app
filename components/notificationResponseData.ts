// The details of a tapped notification (which chat, order or ticket it is about).
// Normally they are in content.data. When Android starts the app from fully closed,
// some versions leave content.data empty and keep the details only in the raw push
// message (trigger.remoteMessage.data, often as a JSON string in "body"), so look there too.
export function notificationResponseData(response: any): Record<string, any> {
  const content = response?.notification?.request?.content?.data;
  if (content && typeof content === 'object' && Object.keys(content).length) return content;
  const raw = response?.notification?.request?.trigger?.remoteMessage?.data;
  if (!raw || typeof raw !== 'object') return {};
  for (const key of ['body', 'data']) {
    if (typeof raw[key] === 'string') {
      try {
        const parsed = JSON.parse(raw[key]);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.keys(parsed).length) return parsed;
      } catch { /* Not JSON: fall through to the plain fields. */ }
    }
  }
  const plain = {...raw};
  delete plain.body; delete plain.title; delete plain.message; delete plain.experienceId; delete plain.scopeKey; delete plain.projectId;
  return plain;
}
