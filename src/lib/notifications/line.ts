import { logger } from "@/lib/logger";

export interface LinePushResult {
  delivered: boolean;
  mode: "line" | "skipped";
}

export interface SendOwnerLinePushOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

const LINE_PUSH_ENDPOINT = "https://api.line.me/v2/bot/message/push";

export async function sendOwnerLinePush(
  text: string,
  options: SendOwnerLinePushOptions = {},
): Promise<LinePushResult> {
  const env = options.env ?? process.env;
  const accessToken = (env.LINE_CHANNEL_ACCESS_TOKEN ?? "").trim();
  const ownerUserId = (env.LINE_OWNER_USER_ID ?? "").trim();

  if (!accessToken || !ownerUserId) {
    logger.info(
      { event: "notification.line_owner_skipped" },
      "LINE owner push skipped because credentials are not configured",
    );
    return { delivered: false, mode: "skipped" };
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const res = await fetchFn(LINE_PUSH_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      to: ownerUserId,
      messages: [{ type: "text", text }],
    }),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(
      `LINE Messaging API push failed (${res.status}): ${bodyText.slice(0, 200)}`,
    );
  }

  logger.info(
    { event: "notification.line_owner_sent" },
    "LINE owner push notification sent",
  );
  return { delivered: true, mode: "line" };
}
