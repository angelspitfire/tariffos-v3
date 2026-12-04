import { localDev, vercelOidc } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";
import { projectEveChannelMessage } from "../lib/channel-message";
import { createSupabaseChannelAuth } from "../lib/supabase-auth";

export default eveChannel({
  auth: [createSupabaseChannelAuth(), vercelOidc(), localDev()],
  onMessage: projectEveChannelMessage,
  ...(process.env.NODE_ENV !== "production" ? { cors: true as const } : {}),
});
