import type { Handle } from '@sveltejs/kit';

/**
 * SvelteKit names every script and stylesheet of a page in a `Link` header. With enough of them
 * the headers outgrow the 4 KB that the proxy in front of the deployed app accepts, and the page
 * ends as 502 Bad Gateway. The same hints work as tags in the HTML, where stylesheets already are.
 */
export const handle: Handle = ({ event, resolve }) => {
  const scripts: string[] = [];
  return resolve(event, {
    preload: ({ type, path }) => {
      if (type === 'js') scripts.push(path);
      return false;
    },
    transformPageChunk: ({ html }) =>
      html.replace('</head>', (end) =>
        [...scripts.map((path) => `<link rel="modulepreload" href="${path}">`), end].join('\n')
      )
  });
};
