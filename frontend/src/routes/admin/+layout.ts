/**
 * The login lives in the browser, so the server cannot know who is asking. Rendering only in the
 * browser also means the password form never exists without the script that submits it.
 */
export const ssr = false;
