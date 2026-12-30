import { fakerCS_CZ as faker } from '@faker-js/faker';
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { Stop } from '../src/lib/api/generated/types.gen';
import { zLoginInput, zStopInput } from '../src/lib/api/generated/zod.gen';

function json(response: ServerResponse, status: number, body?: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

async function body(request: IncomingMessage): Promise<unknown> {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 16_384) throw new Error('Request too large');
  }
  return JSON.parse(text);
}

/** The stop to store, or the 422 body that names the wrong fields like the backend does. */
async function stopInput(request: IncomingMessage) {
  const { data, error } = zStopInput.safeParse(await body(request).catch(() => null));
  if (data)
    return {
      stop: { ...data, image_url: data.image_url ?? null, x: data.x ?? null, y: data.y ?? null }
    };
  return {
    invalid: {
      error: 'Invalid request data',
      details: error.issues.map(({ path, message }) => ({
        field: path.join('.') || 'body',
        message
      }))
    }
  };
}

/** The administrator account the backend seeds, and the logins made since the server started. */
const admin = { username: 'admin', password: 'Th1nk_D1ff3r3nt_Ac4d3my' };
const tokens = new Set<string>();

function bearer(request: IncomingMessage) {
  const [scheme, token, ...rest] = (request.headers.authorization ?? '').trim().split(/\s+/);
  return scheme?.toLowerCase() === 'bearer' && rest.length === 0 ? token : undefined;
}

/** Mirrors the backend: mutations need a login token, reads stay public. */
function authorized(request: IncomingMessage, path: string) {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') {
    return true;
  }
  if (path === '/api/v1/auth/login') return true;
  const token = bearer(request);
  return token !== undefined && tokens.has(token);
}

/** A development-only API: no Spring process, database, or external image service. */
export function devApi(): Plugin {
  return {
    name: 'faker-dev-api',
    apply: 'serve',
    async configureServer(server) {
      const resources = resolve(server.config.root, '../backend/src/main/resources');
      const images = (await readdir(resolve(resources, 'seed/stopsImages')))
        .filter((name) => name.endsWith('.png'))
        .sort();
      faker.seed(20260918);
      // Use the backend's campus seed so stop names match the line network in the UI.
      const [header, ...rows] = (await readFile(resolve(resources, 'seed/v5/stops.csv'), 'utf8'))
        .trim()
        .split('\n')
        .map((line) => line.split(','));
      const column = (row: string[], key: string) => row[header.indexOf(key)];
      const stops: Stop[] = rows.map((row) => ({
        id: Number(column(row, 'id')),
        name: column(row, 'name'),
        image_url: column(row, 'image_url'),
        wheelchair_accessible: column(row, 'wheelchair_accessible') === 'true',
        has_shelter: column(row, 'has_shelter') === 'true',
        has_ticket_machine: column(row, 'has_ticket_machine') === 'true',
        has_bench: column(row, 'has_bench') === 'true',
        has_display: column(row, 'has_display') === 'true',
        is_transfer: column(row, 'is_transfer') === 'true',
        x: Number(column(row, 'x')),
        y: Number(column(row, 'y'))
      }));
      let nextId = stops.length + 1;
      const team = {
        name: faker.company.name(),
        members: [faker.person.fullName(), faker.person.fullName()]
      };
      const assets = new Map<string, { path: string; type: string }>(
        images.map((name) => [
          `/api/v1/stops-images/${encodeURIComponent(name)}`,
          { path: resolve(resources, 'seed/stopsImages', name), type: 'image/png' }
        ])
      );
      for (const [name, type] of [
        ['brand/tda-logo.svg', 'image/svg+xml'],
        ['brand/tda-logo-dark.svg', 'image/svg+xml'],
        ['fonts/dosis-variable.ttf', 'font/ttf']
      ]) {
        assets.set(`/api/v1/assets/${name}`, {
          path: resolve(resources, 'assets', name),
          type
        });
      }

      server.config.logger.info('Faker dev API enabled — no backend or database required.');
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname;
        if (!path.startsWith('/api/')) return next();
        const publicStop = (stop: Stop): Stop => ({
          ...stop,
          image_url: stop.image_url
            ? new URL(stop.image_url, `http://${request.headers.host}`).href
            : null
        });

        void (async () => {
          if (!authorized(request, path)) {
            response.setHeader('WWW-Authenticate', 'Bearer');
            return json(response, 401, { error: 'Unauthorized' });
          }
          const asset = assets.get(path);
          if (asset && (request.method === 'GET' || request.method === 'HEAD')) {
            const bytes = await readFile(asset.path);
            response.writeHead(200, { 'Content-Type': asset.type });
            response.end(request.method === 'HEAD' ? undefined : bytes);
            return;
          }
          if (request.method === 'GET') {
            if (path === '/api/v1/health') return json(response, 200, { status: 'ok' });
            if (path === '/api/v1/team') return json(response, 200, team);
            if (path === '/api/v1/stops') return json(response, 200, stops.map(publicStop));
          }
          if (path === '/api/v1/auth/login' && request.method === 'POST') {
            const data = zLoginInput.safeParse(await body(request).catch(() => null)).data;
            if (!data)
              return json(response, 400, { error: 'Missing or malformed username or password' });
            if (data.username !== admin.username || data.password !== admin.password)
              return json(response, 401, { error: 'Invalid username or password' });
            const token = randomBytes(32).toString('base64url');
            tokens.add(token);
            return json(response, 200, { token, token_type: 'Bearer', expires_in: 28_800 });
          }
          if (path === '/api/v1/auth/me' || path === '/api/v1/auth/logout') {
            const token = bearer(request);
            if (!token || !tokens.has(token)) return json(response, 401, { error: 'Unauthorized' });
            if (request.method === 'GET')
              return json(response, 200, { id: 1, username: admin.username });
            tokens.delete(token);
            return json(response, 204);
          }
          if (path === '/api/v1/stops' && request.method === 'POST') {
            const data = await stopInput(request);
            if (data.invalid) return json(response, 422, data.invalid);
            const stop = { ...data.stop, id: nextId++, is_transfer: false };
            stops.push(stop);
            response.setHeader('Location', `/api/v1/stops/${stop.id}`);
            return json(response, 201, stop);
          }
          const match = /^\/api\/v1\/stops\/([^/]+)$/.exec(path);
          if (match) {
            if (
              !/^\d+$/.test(match[1]) ||
              !Number.isSafeInteger(Number(match[1])) ||
              Number(match[1]) < 1
            ) {
              return json(response, 400, { error: 'Invalid stop ID' });
            }
            const index = stops.findIndex((stop) => stop.id === Number(match[1]));
            if (index < 0) return json(response, 404, { error: 'Stop not found' });
            if (request.method === 'GET') return json(response, 200, publicStop(stops[index]));
            if (request.method === 'DELETE') {
              stops.splice(index, 1);
              return json(response, 204);
            }
            if (request.method === 'PUT') {
              const data = await stopInput(request);
              if (data.invalid) return json(response, 422, data.invalid);
              stops[index] = { ...stops[index], ...data.stop };
              return json(response, 200, publicStop(stops[index]));
            }
          }
          json(response, 404, { error: 'Unknown dev API route' });
        })().catch(next);
      });
    }
  };
}
