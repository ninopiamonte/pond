export function stopAssistant(
  chatId: string | null,
  requestId: string | null,
): Promise<{ ok: boolean; error?: string } | undefined> {
  if (!chatId) return Promise.resolve(undefined);
  return window.pond
    .query("agent.stop", { chatId, requestId: requestId ?? "" })
    .catch(() => undefined);
}
