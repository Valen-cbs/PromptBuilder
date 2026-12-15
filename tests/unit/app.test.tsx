// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { saveLanguage } from '../../src/i18n';

vi.mock('react-dom/client', { spy: true });
vi.mock('../../src/Home', () => ({ Home: () => <h1>Workspace route</h1>, Appearance: () => null }));
vi.mock('../../src/Account', () => ({ Account: () => <h1>Account route</h1>, hasAccountCallback: () => false }));
vi.mock('../../src/Community', () => ({ Community: () => <h1>Community route</h1> }));
vi.mock('../../src/PromptEditor', () => ({ PromptEditor: () => null }));
vi.mock('../../src/supabase', () => ({ supabase: null }));

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('js');
  localStorage.clear();
  history.replaceState(null, '', '/');
});

it('routes from the home screen to Community with child views isolated', async () => {
  const dialogPrototype = HTMLDialogElement.prototype;
  const needsDialogStub = typeof dialogPrototype.close !== 'function';
  if (needsDialogStub) {
    Object.defineProperty(dialogPrototype, 'close', { configurable: true, value: vi.fn() });
  }
  const receiveApp = vi.fn<(node: ReactNode) => void>();
  vi.mocked(createRoot).mockReturnValueOnce({ render: receiveApp, unmount: vi.fn() } satisfies Root);
  saveLanguage('en');
  const root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  try {
    await import('../../src/main');
    expect(receiveApp).toHaveBeenCalledTimes(1);
    render(receiveApp.mock.calls[0][0]);
    await screen.findByRole('heading', { name: 'Workspace route' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Community', exact: true }));
    await screen.findByRole('heading', { name: 'Community route' });
    expect(location.hash).toBe('#community/');
  } finally {
    cleanup();
    root.remove();
    if (needsDialogStub) Reflect.deleteProperty(dialogPrototype, 'close');
  }
});
