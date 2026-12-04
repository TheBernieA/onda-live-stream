import { describe, expect, it } from 'vitest';
import { GRAPH_API } from './graph';
import { grantedPermissions, listPages, whoAmI } from './pages';

function fake(pages: Record<string, unknown>) {
  const urls: string[] = [];
  const fetchFn = (url: string) => {
    urls.push(url);
    const path = url.slice(GRAPH_API.length);
    const body = pages[path];
    return Promise.resolve(
      body === undefined
        ? new Response(JSON.stringify({ error: { code: 100 } }), { status: 400 })
        : new Response(JSON.stringify(body)),
    );
  };
  return { fetchFn, urls };
}

describe('listPages', () => {
  it('lists the Pages this person can go live on, across result pages', async () => {
    const first = '/me/accounts?fields=id,name,access_token,tasks&limit=100';
    const { fetchFn, urls } = fake({
      [first]: {
        data: [
          {
            id: '1',
            name: 'Grace Church',
            access_token: 't1',
            tasks: ['MANAGE', 'CREATE_CONTENT'],
          },
          { id: '2', name: 'Read only', access_token: 't2', tasks: ['ANALYZE'] },
        ],
        paging: { next: `${GRAPH_API}${first}&after=CURSOR` },
      },
      [`${first}&after=CURSOR`]: {
        data: [{ id: '3', name: 'Youth', access_token: 't3', tasks: ['CREATE_CONTENT'] }],
      },
    });
    expect(await listPages(fetchFn, 'user')).toEqual([
      { id: '1', name: 'Grace Church', token: 't1' },
      { id: '3', name: 'Youth', token: 't3' },
    ]);
    expect(urls).toHaveLength(2);
  });

  it('a person with no Pages has none', async () => {
    const { fetchFn } = fake({
      '/me/accounts?fields=id,name,access_token,tasks&limit=100': { data: [] },
    });
    expect(await listPages(fetchFn, 'user')).toEqual([]);
  });
});

describe('whoAmI and grantedPermissions', () => {
  it('reads the person and what they granted', async () => {
    const { fetchFn } = fake({
      '/me?fields=id,name': { id: '42', name: 'Ama Mensah' },
      '/me/permissions': {
        data: [
          { permission: 'publish_video', status: 'granted' },
          { permission: 'pages_show_list', status: 'declined' },
        ],
      },
    });
    expect(await whoAmI(fetchFn, 'user')).toEqual({ id: '42', name: 'Ama Mensah' });
    expect([...(await grantedPermissions(fetchFn, 'user'))]).toEqual(['publish_video']);
  });
});
