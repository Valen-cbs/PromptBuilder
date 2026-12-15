// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Account } from '../../src/Account';
import { Community } from '../../src/Community';
import { Appearance, Home } from '../../src/Home';
import { PromptEditor } from '../../src/PromptEditor';
import { communityRequest, RequestError } from '../../src/api';

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  getAuthProviders: vi.fn()
}));

vi.mock('../../src/supabase', () => ({
  supabase: { auth: { signInWithPassword: auth.signInWithPassword } },
  getAuthProviders: auth.getAuthProviders,
  authRedirect: vi.fn()
}));

vi.mock('../../src/api', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/api')>(),
  communityRequest: vi.fn()
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.mode;
  delete document.documentElement.dataset.accent;
});

describe('Home', () => {
  it('submits a trimmed title and opens a recent prompt by ID', async () => {
    const user = userEvent.setup();
    const create = vi.fn();
    const open = vi.fn();
    render(<Home language="en" create={create} disabled={false} open={open}
      recent={[{ id: 'prompt-1', title: 'Weekly review', project: 'Notes' }]} />);

    const submit = screen.getByRole('button', { name: 'Create prompt' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: 'New prompt' }), '  New draft  ');
    await user.click(submit);
    expect(create).toHaveBeenCalledExactlyOnceWith('New draft');
    await user.click(screen.getByRole('button', { name: /Weekly review/ }));
    expect(open).toHaveBeenCalledExactlyOnceWith('prompt-1');
  });
});

describe('Appearance', () => {
  it('applies and persists the selected theme and accent', async () => {
    const user = userEvent.setup();
    render(<Appearance language="en" />);

    const theme = screen.getByRole('button', { name: 'Light' });
    const accent = screen.getByRole('button', { name: 'Blue' });
    await user.click(theme);
    await user.click(accent);
    expect(theme.getAttribute('aria-pressed')).toBe('true');
    expect(accent.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset.mode).toBe('light');
    expect(document.documentElement.dataset.accent).toBe('blue');
    expect(localStorage.getItem('promptfold.theme')).toBe('light');
    expect(localStorage.getItem('promptfold.accent')).toBe('blue');
  });
});

describe('PromptEditor', () => {
  it('creates pasted brace variables and keeps existing values for repeated names', () => {
    Object.defineProperty(document, 'execCommand', { configurable: true, value: () => false });
    const onChange = vi.fn();
    render(<PromptEditor language="en" content={{ body: '{{name}}', variables: [{ name: 'name', value: 'Ada' }] }} onChange={onChange} />);
    const editor = screen.getByRole('textbox', { name: 'Prompt' });
    fireEvent.paste(editor, { clipboardData: { getData: () => ' {name} {topic}' } });
    Reflect.deleteProperty(document, 'execCommand');
    expect(onChange).toHaveBeenLastCalledWith({
      body: '{{name}} {{name}} {{topic}}',
      variables: [expect.objectContaining({ name: 'name', value: 'Ada' }), expect.objectContaining({ name: 'topic', value: '' })]
    });
  });

  it('shows the filled prompt and emits edits to the variable value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const content = { body: 'Hello {{name}}', variables: [{ name: 'name', value: 'Ada' }] };
    const view = render(<PromptEditor language="en" content={content} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Fill in' }));
    expect(screen.getByText('Ada', { selector: 'mark' }).textContent).toBe('Ada');
    await user.clear(screen.getByRole('textbox', { name: 'name' }));
    expect(onChange).toHaveBeenLastCalledWith({
      body: 'Hello {{name}}', variables: [expect.objectContaining({ name: 'name', value: '' })]
    });
    view.rerender(<PromptEditor language="en"
      content={{ ...content, variables: [{ name: 'name', value: 'Taylor' }] }} onChange={onChange} />);
    expect(screen.getByText('Taylor', { selector: 'mark' }).textContent).toBe('Taylor');
  });
});

describe('Account', () => {
  it('submits email and password through the auth client and returns on success', async () => {
    const user = userEvent.setup();
    auth.getAuthProviders.mockResolvedValue({ google: true, azure: false, yahoo: false });
    auth.signInWithPassword.mockResolvedValue({ error: null });
    const onHome = vi.fn();
    render(<Account language="en" signUp={false} user={null}
      onHome={onHome} onSwitch={vi.fn()} onSignOut={vi.fn()} />);

    await user.type(screen.getByLabelText('Email'), 'tester@example.com');
    await user.type(screen.getByLabelText('Password'), 'test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in', exact: true }));
    await waitFor(() => expect(onHome).toHaveBeenCalled());
    expect(auth.signInWithPassword).toHaveBeenCalledExactlyOnceWith({
      email: 'tester@example.com', password: 'test-password'
    });
  });
});

describe('Community', () => {
  const props = () => ({
    language: 'en' as const,
    user: null, id: '', sharing: false, selection: { project: '', item: '' }, projects: [],
    workspaceLocked: false, open: vi.fn(), signIn: vi.fn(), importPrompt: vi.fn(), importProject: vi.fn()
  });

  it('loads the anonymous public catalog and asks guests to sign in before sharing', async () => {
    const user = userEvent.setup();
    vi.mocked(communityRequest).mockResolvedValue({ items: [], cursor: null });
    const communityProps = props();
    render(<Community {...communityProps} />);

    await screen.findByText('No posts yet.');
    expect(communityRequest).toHaveBeenCalledExactlyOnceWith('feed', { scope: 'public' });
    await user.click(screen.getByRole('button', { name: 'Share', exact: true }));
    expect(communityProps.signIn).toHaveBeenCalledExactlyOnceWith('share');
  });

  it('shows the database unavailable state when settings are missing', async () => {
    vi.mocked(communityRequest).mockRejectedValue(new RequestError('cluster_not_configured'));
    render(<Community {...props()} />);
    await waitFor(() => expect(screen.getByRole('status').textContent)
      .toContain('The community is unavailable until its database is connected.'));
  });
});
