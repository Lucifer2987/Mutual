/** The single logged-in user. There is no auth in this app. */
export const CURRENT_USER_ID = "me";

export const FEED_DEFAULT_LIMIT = 10;
export const FEED_MAX_LIMIT = 20;
/** Max ids a client may pass in ?exclude= (cards it already holds). */
export const FEED_MAX_EXCLUDE = 50;

export const devEndpointsEnabled = () => process.env.ENABLE_DEV_ENDPOINTS === "true";
