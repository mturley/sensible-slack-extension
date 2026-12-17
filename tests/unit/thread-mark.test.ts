import { describe, it, expect } from 'vitest';
import { isMarkAsReadBody, extractParams, resolveMarkUrl } from '../../src/shared/thread-mark';

describe('isMarkAsReadBody', () => {
  // Slack changed the flag from read=1 to read=true some time after May 2026.
  // Both must be recognised, or auto-mark-as-read is never intercepted.
  it('accepts read=true in a urlencoded string body', () => {
    expect(isMarkAsReadBody('token=x&channel=C1&read=true')).toBe(true);
  });

  it('accepts read=1 in a urlencoded string body (legacy)', () => {
    expect(isMarkAsReadBody('token=x&channel=C1&read=1')).toBe(true);
  });

  it('accepts read=true in FormData (what Slack sends today)', () => {
    const fd = new FormData();
    fd.set('token', 'x');
    fd.set('channel', 'C1');
    fd.set('read', 'true');
    expect(isMarkAsReadBody(fd)).toBe(true);
  });

  it('accepts read=1 in URLSearchParams', () => {
    expect(isMarkAsReadBody(new URLSearchParams({ read: '1' }))).toBe(true);
  });

  it('rejects mark-as-UNREAD so the user can still unread a thread', () => {
    expect(isMarkAsReadBody('read=false')).toBe(false);
    expect(isMarkAsReadBody('read=0')).toBe(false);
    const fd = new FormData();
    fd.set('read', 'false');
    expect(isMarkAsReadBody(fd)).toBe(false);
  });

  it('rejects bodies with no read flag at all', () => {
    expect(isMarkAsReadBody('channel=C1')).toBe(false);
    expect(isMarkAsReadBody(null)).toBe(false);
    expect(isMarkAsReadBody(undefined)).toBe(false);
  });
});

describe('extractParams', () => {
  it('pulls the mark params out of FormData', () => {
    const fd = new FormData();
    fd.set('token', 'xoxc-abc');
    fd.set('channel', 'C05SMJ09DD2');
    fd.set('thread_ts', '1797525217.188519');
    fd.set('ts', '1797530079.062749');
    fd.set('read', 'true');
    expect(extractParams(fd)).toEqual({
      token: 'xoxc-abc',
      channel: 'C05SMJ09DD2',
      thread_ts: '1797525217.188519',
      ts: '1797530079.062749',
      read: 'true',
    });
  });

  it('pulls the mark params out of a urlencoded string', () => {
    expect(extractParams('token=t&channel=C1&read=true')).toEqual({
      token: 't',
      channel: 'C1',
      read: 'true',
    });
  });
});

describe('resolveMarkUrl', () => {
  // On Enterprise Grid, Slack posts to e.g. redhat.enterprise.slack.com while the
  // page sits on app.slack.com. That host answers with Access-Control-Allow-Origin: *,
  // which a credentialed XHR may not use -> the replay dies as "network_error".
  // The page's own origin accepts the same credentialed request and routes correctly.
  it('rewrites an enterprise host to the page origin', () => {
    expect(
      resolveMarkUrl(
        'https://redhat.enterprise.slack.com/api/subscriptions.thread.mark?_x_id=abc&fp=20',
        'https://app.slack.com',
      ),
    ).toBe('https://app.slack.com/api/subscriptions.thread.mark');
  });

  it('leaves a same-origin URL on that origin', () => {
    expect(
      resolveMarkUrl('https://app.slack.com/api/subscriptions.thread.mark', 'https://app.slack.com'),
    ).toBe('https://app.slack.com/api/subscriptions.thread.mark');
  });

  it('works when the page itself is on the enterprise host', () => {
    expect(
      resolveMarkUrl(
        'https://redhat.enterprise.slack.com/api/subscriptions.thread.mark',
        'https://redhat.enterprise.slack.com',
      ),
    ).toBe('https://redhat.enterprise.slack.com/api/subscriptions.thread.mark');
  });

  it('falls back to the page origin when given a junk URL', () => {
    expect(resolveMarkUrl('', 'https://app.slack.com')).toBe(
      'https://app.slack.com/api/subscriptions.thread.mark',
    );
  });
});
