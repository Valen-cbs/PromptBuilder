import React, { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { createRoot } from 'react-dom/client';
import { LayoutGrid, Star, Folder, FileText, Plus, ChevronRight, ChevronDown, PanelLeft, Search, X, Pencil, Settings, LogIn, Users, Share } from 'lucide-react';
import { Home, Appearance } from './Home';
import { Account, hasAccountCallback } from './Account';
import { PromptEditor } from './PromptEditor';
import { Community } from './Community';
import { communityText, sharingText } from './communityText';
import { interfaceText } from './interfaceText';
import { key, load, task, uid, type Project, type PromptContent, type Task } from './model';
import { languages, loadLanguage, messages, saveLanguage, type Language } from './i18n';
import { supabase } from './supabase';
import { loadCloudLanguage, loadCloudWorkspace, saveCloudWorkspace } from './workspaceSync';
import { mergeWorkspaceBackup, readWorkspaceBackup, workspaceBackupText } from './workspaceBackup';
import '../style.css';
type Screen = 'home' | 'editor' | 'all' | 'favorites' | 'project' | 'search' | 'settings' | 'sign-in' | 'sign-up' | 'community';
type Form = 'project' | 'prompt' | 'edit' | null;
const communityReturnKey = 'promptfold.community-return';
function App() {
  const [projects, setProjects] = useState(load);
  const [language, setLanguage] = useState(loadLanguage);
  const t = messages[language];
  const text = interfaceText[language];
  const [communityLabel] = communityText[language];
  const [shareLabel] = sharingText[language];
  const [route, setRoute] = useState(() => hasAccountCallback() ? 'sign-in/' : decodeURIComponentSafe(location.hash.slice(1)));
  const [mode, id, shareProjectId = '', shareItem = ''] = route.split('/');
  const project = projects.find(p => p.id === id || p.tasks.some(t => t.id === id)) || projects[0];
  const selected = project?.tasks.find(t => t.id === id);
  const screen: Screen = mode === 'editor' && selected ? 'editor'
    : ['all', 'favorites', 'search', 'project', 'settings', 'sign-in', 'sign-up', 'community'].includes(mode) ? mode as Screen : 'home';
  const [form, setForm] = useState<Form>(null);
  const [draft, setDraft] = useState('');
  const [description, setDescription] = useState('');
  const [destination, setDestination] = useState(project?.id ?? '');
  const [query, setQuery] = useState('');
  const [mobile, setMobile] = useState(false);
  const [saved, setSaved] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [cloudReadyUserId, setCloudReadyUserId] = useState('');
  const workspaceLocked = !!user && cloudReadyUserId !== user.id;
  const [syncMessage, setSyncMessage] = useState<'' | 'loading' | 'loadError' | 'saveError' | 'signOutError'>('');
  const [importStatus, setImportStatus] = useState<'imported' | 'invalid' | ''>('');
  const [importing, setImporting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const authUserId = useRef<string | null>(null);
  const cloudBaseline = useRef({ userId: '', projects, language });
  const saveQueue = useRef(Promise.resolve());
  useEffect(() => saveLanguage(language), [language]);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      if (authUserId.current !== (nextUser?.id ?? null)) {
        authUserId.current = nextUser?.id ?? null;
        setCloudReadyUserId('');
        setUser(nextUser);
        if (!nextUser) {
          setProjects(load());
          setSyncMessage('');
        }
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    const change = () => {
      if (!location.hash && hasAccountCallback()) return;
      setRoute(decodeURIComponentSafe(location.hash.slice(1)));
      setMobile(false);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(key, JSON.stringify(projects));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [projects, user]);
  useEffect(() => {
    if (!user || !supabase) return;
    let active = true;
    setCloudReadyUserId('');
    setSyncMessage('loading');
    (async () => {
      try {
        const [cloudProjects, cloudLanguage] = await Promise.all([
          loadCloudWorkspace(user),
          loadCloudLanguage(user)
        ]);
        if (!active) return;
        const loadedProjects = cloudProjects ?? [];
        const loadedLanguage = languages.find(item => item.code === cloudLanguage)?.code;
        cloudBaseline.current = { userId: user.id, projects: loadedProjects, language: loadedLanguage ?? language };
        setProjects(loadedProjects);
        if (loadedLanguage) setLanguage(loadedLanguage);
        setSyncMessage('');
        setCloudReadyUserId(user.id);
      } catch {
        if (active) setSyncMessage('loadError');
      }
    })();
    return () => { active = false; };
  }, [user?.id]);
  function queueSave() {
    if (!user) return Promise.resolve();
    const job = saveQueue.current.then(async () => {
      const baseline = cloudBaseline.current;
      if (authUserId.current !== user.id || baseline.userId !== user.id) return;
      await saveCloudWorkspace(user, projects, language, baseline.projects, baseline.language);
      cloudBaseline.current = { userId: user.id, projects, language };
    });
    saveQueue.current = job.catch(() => {});
    return job;
  }
  useEffect(() => {
    if (!user || !supabase || cloudReadyUserId !== user.id) return;
    const timer = window.setTimeout(async () => {
      try {
        await queueSave();
        if (authUserId.current !== user.id) return;
        setSaved(true);
        setSyncMessage('');
      } catch {
        if (authUserId.current !== user.id) return;
        setSaved(false);
        setSyncMessage('saveError');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [projects, language, user, cloudReadyUserId]);
  useEffect(() => {
    if (form) dialog.current?.showModal(); else dialog.current?.close();
  }, [form]);
  useEffect(() => {
    if (!mobile) return;
    document.querySelector<HTMLButtonElement>('.brand')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobile(false);
        document.querySelector<HTMLButtonElement>('.mobiletoggle')?.focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [mobile]);
  function go(view: Screen, target = '') {
    const next = view + '/' + target;
    location.hash = next;
    setRoute(next);
    setMobile(false);
    if (view !== 'sign-in' && view !== 'sign-up') {
      try { sessionStorage.removeItem(communityReturnKey); } catch { /* Navigation still works. */ }
    }
  }
  function communitySignIn(target: string) {
    try { sessionStorage.setItem(communityReturnKey, target); } catch { /* Sign-in still works. */ }
    go('sign-in');
  }
  function finishAccount() {
    let next: string | null = null;
    try { next = sessionStorage.getItem(communityReturnKey); } catch { /* Open the workspace. */ }
    if (next && (next === 'share' || /^[a-f0-9]{24}$/i.test(next))) go('community', next);
    else go('home');
  }
  function shareFrom(project: Project, item = 'project') {
    if (user) go('community', ['share', project.id, item].join('/'));
    else communitySignIn('share');
  }
  async function signOut() {
    if (!supabase) return;
    if (user && !workspaceLocked) {
      try {
        await queueSave();
      } catch {
        setSyncMessage('saveError');
        return;
      }
    }
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error && authUserId.current) setSyncMessage('signOutError');
    else go('sign-in');
  }
  function changeTask(edit: (t: Task) => Task) {
    if (workspaceLocked || !project || !selected) return;
    setProjects(ps => ps.map(p => p.id !== project.id ? p : {
      ...p,
      tasks: p.tasks.map(t => t.id !== selected.id ? t : edit(t))
    }));
  }
  function open(f: Form) {
    if (workspaceLocked) return;
    setForm(f);
    setDraft(f === 'edit' ? selected?.title ?? '' : '');
    setDescription(f === 'edit' ? selected?.description ?? '' : '');
    setDestination(project?.id ?? '');
  }
  function createPrompt(title: string, projectId = '', initial?: { description: string; content: PromptContent }) {
    if (workspaceLocked) return;
    const prompt = { ...task(title), ...initial };
    const target = projectId || projects[0]?.id;
    const newProject = { id: uid(), title: text.personal, tasks: [prompt] };
    setProjects(current => current.some(item => item.id === target)
      ? current.map(item => item.id === target ? { ...item, tasks: [...item.tasks, prompt] } : item)
      : [...current, newProject]);
    go('editor', prompt.id);
  }
  function copyProject(title: string, templates: Pick<Task, 'title' | 'description' | 'content'>[]) {
    if (workspaceLocked || !user) return;
    const imported = {
      id: uid(), title,
      tasks: templates.map(template => ({ ...task(template.title, template.description), content: template.content }))
    };
    setProjects(current => [...current, imported]);
    go('project', imported.id);
  }
  async function importLocalWorkspace(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || authUserId.current || importing) return;
    setImporting(true);
    setImportStatus('');
    try {
      const backup = readWorkspaceBackup(await file.text());
      if (authUserId.current) return;
      setProjects(current => mergeWorkspaceBackup(current, backup));
      setImportStatus('imported');
    } catch {
      setImportStatus('invalid');
    } finally {
      setImporting(false);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (workspaceLocked || !draft.trim()) return;
    if (form === 'project') {
      const p = {
        id: uid(),
        title: draft.trim(),
        tasks: []
      };
      setProjects(ps => [...ps, p]);
      go('project', p.id);
    }
    if (form === 'prompt') {
      createPrompt(draft.trim(), destination);
    }
    if (form === 'edit') changeTask(t => ({
      ...t,
      title: draft.trim(),
      description: description.trim()
    }));
    setForm(null);
  }
  const entries = projects.flatMap(p => p.tasks.map(t => ({
    p,
    t
  })));
  const results = entries.filter(({
    p,
    t
  }) => (screen !== 'favorites' || t.favorite) && (screen !== 'project' || p.id === project?.id) && (screen !== 'search' || (p.title + ' ' + t.title + ' ' + t.description).toLowerCase().includes(query.toLowerCase())));
  const headings = {
    home: text.home,
    editor: selected?.title,
    all: t.allPrompts,
    favorites: t.favorites,
    search: t.searchPrompts,
    project: project?.title ?? t.projects,
    settings: t.settings,
    community: communityLabel,
    'sign-in': t.signIn,
    'sign-up': t.signUp
  };
  const heading = headings[screen];
  const accountScreen = screen === 'sign-in' || screen === 'sign-up';
  return <div className="shell">
    {mobile && <button className="scrim" aria-label={t.closeNav} onClick={() => setMobile(false)} />}
    <aside id="workspace-navigation" className={'sidebar ' + (mobile ? 'opened' : '')}>
      <button className="brand" aria-label={'Promptfold · ' + text.home} onClick={() => go('home')}><img src="/fold.svg" alt="" width="30" height="30" />Promptfold</button>
      <button className="new" disabled={workspaceLocked} onClick={() => open('prompt')}><Plus size={17} /> {t.newPrompt}</button>
      <nav className="navgroup">
        {([['all', LayoutGrid, t.allPrompts], ['favorites', Star, t.favorites], ['search', Search, t.search]] as const).map(([view, Icon, label]) => <button className={'navitem ' + (view === screen ? 'active' : '')} aria-current={view === screen ? 'page' : undefined} key={view} onClick={() => go(view)}><Icon />{label}</button>)}
        <button className={'navitem ' + (screen === 'community' ? 'active' : '')} onClick={() => go('community')}
          aria-current={screen === 'community' ? 'page' : undefined}><Users />{communityLabel}</button>
      </nav>
      <div className="navgroup projects">
        <div className="navlabel flex items-center justify-between">{t.projects}<button title={t.newProject} aria-label={t.newProject} onClick={() => open('project')}><Plus size={16} /></button>
        </div>
        {!workspaceLocked && projects.map((p) => <div key={p.id}>
          <button className={'navitem projectlink ' + (screen === 'project' && p.id === id ? 'active' : '')} title={p.title} onClick={() => go('project', p.id)}><Folder /><span className="nav-title">{p.title}</span>{p.id === project?.id ? <ChevronDown className="arrow" /> : <ChevronRight className="arrow" />}</button>
          {p.id === project?.id && <div className="tree">{p.tasks.map(t => <button key={t.id} title={t.title} className={'navitem ' + (selected?.id === t.id && screen === 'editor' ? 'active' : '')} onClick={() => go('editor', t.id)}><FileText /><span className="nav-title">{t.title}</span></button>)}</div>}</div>)}</div>
      <div className="account-nav">
        <button className={'navitem ' + (screen === 'settings' ? 'active' : '')} onClick={() => go('settings')}><Settings />{t.settings}</button>
        <button className={'navitem ' + (accountScreen ? 'active' : '')} onClick={() => user ? go('settings') : go('sign-in')}><LogIn /><span className="nav-title">{user?.email || t.signIn}</span></button>
      </div>
    </aside>
    <main>
      <div className="workspace">
        <div className="context">
          <button className="mobiletoggle iconbutton" aria-label={t.openNav} aria-controls="workspace-navigation" aria-expanded={mobile} onClick={() => setMobile(value => !value)}><PanelLeft size={19} /></button>
          {screen === 'editor' && project && !workspaceLocked && <button className="project-context" onClick={() => go('project', project.id)}><Folder size={15} />{project.title}</button>}
          {user && syncMessage && <span role="status" className={syncMessage === 'loading' ? 'save-status' : 'save-error'}>{text[syncMessage]}</span>}
          {!saved && !user && <span role="status" className="save-error">{t.storageUnavailable}</span>}
        </div>
        {screen === 'home' ? <Home language={language} create={createPrompt} disabled={workspaceLocked} recent={workspaceLocked ? [] : entries.slice(-4).reverse().map(({ p, t }) => ({ id: t.id, title: t.title, project: p.title }))} open={id => go('editor', id)} />
        : screen === 'editor' && selected && !workspaceLocked ? <>
          <header className="prompt-header">
            <div>
              <h1>{selected.title}</h1>
              {selected.description && <p>{selected.description}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button className={'iconbutton ' + (selected.favorite ? 'favorite' : '')} aria-label={t.favorite} title={t.favorite} aria-pressed={selected.favorite} onClick={() => changeTask(t => ({ ...t, favorite: !t.favorite }))}><Star size={17} /></button>
              <button className="iconbutton" aria-label={t.editDetails} title={t.editDetails} onClick={() => open('edit')}><Pencil size={16} /></button>
              {project && <button className="iconbutton" aria-label={shareLabel} title={shareLabel} onClick={() => shareFrom(project, selected.id)}><Share size={17} /></button>}
            </div>
          </header>
          <PromptEditor key={selected.id} content={selected.content} language={language} onChange={content => changeTask(task => ({ ...task, content }))} />
        </> : screen === 'community' ? (
          <Community key={(user?.id ?? 'guest') + (id === 'share' ? ':' + shareProjectId + ':' + shareItem : '')}
            language={language} user={user} id={id === 'share' ? '' : id ?? ''} sharing={id === 'share'}
            selection={{ project: shareProjectId, item: shareItem }} projects={workspaceLocked ? [] : projects}
            workspaceLocked={workspaceLocked} open={target => go('community', target)} signIn={communitySignIn}
            importPrompt={(title, description, content) => createPrompt(title, '', { description, content })} importProject={copyProject} />
        ) : screen === 'settings' ? (
          <section className="settings-page">
            <h1>{heading}</h1>
            <Appearance language={language} />
            <section className="settings-section" aria-labelledby="language-heading">
              <h2 id="language-heading">{t.language}</h2>
              <label className="settings-field">
                {t.interfaceLanguage}
                <select className="field" value={language} onChange={event => setLanguage(event.target.value as Language)}>
                  {languages.map(({ code, name }) => <option key={code} value={code} lang={code}>{name}</option>)}
                </select>
              </label>
            </section>
            <section className="settings-section" aria-labelledby="account-heading">
              <h2 id="account-heading">{t.account}</h2>
              {user?.email && <p className="account-address">{user.email}</p>}
              {user && <button className="lightbtn" onClick={signOut}>{text.signOut}</button>}
              {!user && <div className="account-actions">
                <button className="lightbtn" onClick={() => go('sign-in')}>{t.signIn}</button>
                <button className="lightbtn" onClick={() => go('sign-up')}>{t.signUp}</button>
              </div>}
            </section>
            {!user && <section className="settings-section">
              <label className="settings-field">
                {workspaceBackupText[language].importFile}
                <input className="field" type="file" accept=".json,application/json" onChange={importLocalWorkspace} disabled={importing} />
              </label>
              {importStatus && <p role="status">{workspaceBackupText[language][importStatus]}</p>}
            </section>}
          </section>
        ) : accountScreen ? (
          <Account language={language} signUp={screen === 'sign-up'} user={user}
            onHome={finishAccount} onSwitch={() => go(screen === 'sign-in' ? 'sign-up' : 'sign-in')} onSignOut={signOut} />
        ) : workspaceLocked ? null : <section className="library">
        <div className="sectionhead">
          <h1>{heading}</h1>
          <div className="library-actions">
            {screen === 'project' && project && <button className="lightbtn" onClick={() => shareFrom(project)}><Share size={16} />{shareLabel}</button>}
            <button className="lightbtn" onClick={() => open('prompt')}><Plus size={16} />{t.newPrompt}</button>
          </div>
        </div>{screen === 'search' && <input autoFocus className="field" aria-label={t.searchPrompts} placeholder={t.searchPlaceholder} value={query} onChange={e => setQuery(e.target.value)} />}<div className="list">{results.map(({
          p,
          t
        }) => <button key={t.id} onClick={() => go('editor', t.id)}><FileText />
            <span><strong>{t.title}</strong>
              <small>{p.title}</small></span><ChevronRight /></button>)}{!results.length && <p>{screen === 'favorites' ? t.noFavorites : screen === 'search' ? t.noSearch : t.noPrompts}</p>}</div>
      </section>}</div>
    </main>
    <dialog ref={dialog} onCancel={() => setForm(null)} onClick={e => {
      if (e.target === dialog.current) setForm(null);
    }}>
      <form onSubmit={submit}>
        <div className="sectionhead">
          <h2>{form === 'edit' ? t.editPrompt : form === 'project' ? t.newProject : t.newPrompt}</h2>
          <button type="button" aria-label={t.closeDialog} onClick={() => setForm(null)}><X size={18} /></button>
        </div>
        <label>{t.name}<input autoFocus required maxLength={100} value={draft} onChange={e => setDraft(e.target.value)} /></label>
        {form === 'prompt' && projects.length > 0 && <label>{t.project}
          <select value={destination} onChange={e => setDestination(e.target.value)}>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>}
        {form === 'edit' && <label>{t.description}<input value={description} onChange={e => setDescription(e.target.value)} maxLength={240} /></label>}
        <button disabled={workspaceLocked || !draft.trim()} className="primary">{form === 'edit' ? t.saveChanges : form === 'project' ? t.createProject : t.createPrompt}</button>
      </form>
    </dialog>
  </div>;
}
function decodeURIComponentSafe(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}
document.documentElement.classList.add('js');
createRoot(document.getElementById('root')!).render(<App />);
