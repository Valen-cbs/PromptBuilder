import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Layers, LayoutGrid, Star, Folder, FileText, Plus, ChevronRight, ChevronDown, Check, Copy, Braces, AlignLeft, MoreHorizontal, PanelLeft, Search, X, ArrowUp, ArrowDown, Trash2, Pencil, Settings, LogIn } from 'lucide-react';
import { assemble, block, key, load, task, uid, type Task, type Block } from './model';
import { languages, loadLanguage, messages, saveLanguage, type Language } from './i18n';
import '../style.css';
type Screen = 'editor' | 'all' | 'favorites' | 'project' | 'search' | 'settings' | 'sign-in' | 'sign-up';
type Form = 'project' | 'prompt' | 'edit' | null;
function App() {
  const [projects, setProjects] = useState(load);
  const [language, setLanguage] = useState(loadLanguage);
  const t = messages[language];
  const [route, setRoute] = useState(() => decodeURIComponentSafe(location.hash.slice(1)));
  const [mode, id] = route.split('/');
  const project = projects.find(p => p.id === id || p.tasks.some(t => t.id === id)) || projects[0];
  const selected = project.tasks.find(t => t.id === id) || project.tasks[0];
  const screen: Screen = ['all', 'favorites', 'search', 'project', 'settings', 'sign-in', 'sign-up'].includes(mode) ? mode as Screen : selected ? 'editor' : 'project';
  const [form, setForm] = useState<Form>(null);
  const [draft, setDraft] = useState('');
  const [description, setDescription] = useState('');
  const [destination, setDestination] = useState(project.id);
  const [query, setQuery] = useState('');
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState('');
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [editing, setEditing] = useState('');
  const [saved, setSaved] = useState(true);
  const [copyState, setCopyState] = useState<'' | 'copied' | 'error'>('');
  const dialog = useRef<HTMLDialogElement>(null);
  const focusTarget = useRef<string>(null);
  useEffect(() => saveLanguage(language), [language]);
  useEffect(() => {
    const change = () => {
      setRoute(decodeURIComponentSafe(location.hash.slice(1)));
      setMobile(false);
      setMenu('');
      setInsertAt(null);
      setEditing('');
      setCopyState('');
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(projects));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [projects]);
  useEffect(() => {
    if (form) dialog.current?.showModal(); else dialog.current?.close();
  }, [form]);
  useEffect(() => {
    if (focusTarget.current) {
      document.getElementById(focusTarget.current)?.focus();
      focusTarget.current = null;
    }
  }, [selected?.blocks, editing]);
  useEffect(() => {
    if (insertAt !== null) document.querySelector<HTMLButtonElement>('.insert-choices button')?.focus();
  }, [insertAt]);
  useEffect(() => {
    if (!copyState) return;
    const timer = setTimeout(() => setCopyState(''), 2500);
    return () => clearTimeout(timer);
  }, [copyState]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!e.composedPath().some(node => node instanceof HTMLElement && node.classList.contains('options'))) {
        setMenu('');
        setInsertAt(null);
      }
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        document.querySelector<HTMLButtonElement>('.options > button[aria-expanded="true"]')?.focus();
        setMenu('');
        setInsertAt(null);
        setMobile(false);
      }
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  function go(view: Screen, target = '') {
    location.hash = view + '/' + target;
    setMobile(false);
  }
  function changeTask(edit: (t: Task) => Task) {
    setProjects(ps => ps.map(p => p.id !== project.id ? p : {
      ...p,
      tasks: p.tasks.map(t => t.id !== selected.id ? t : edit(t))
    }));
    setCopyState('');
  }
  function open(f: Form) {
    setForm(f);
    setDraft(f === 'edit' ? selected.title : '');
    setDescription(f === 'edit' ? selected.description : '');
    setDestination(project.id);
    setMenu('');
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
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
      const t = task(draft.trim(), description.trim());
      setProjects(ps => ps.map(p => p.id === destination ? {
        ...p,
        tasks: [...p.tasks, t]
      } : p));
      go('editor', t.id);
    }
    if (form === 'edit') changeTask(t => ({
      ...t,
      title: draft.trim(),
      description: description.trim()
    }));
    setForm(null);
  }
  const blocks = selected?.blocks || [];
  const output = assemble(blocks);
  const entries = projects.flatMap(p => p.tasks.map(t => ({
    p,
    t
  })));
  const results = entries.filter(({
    p,
    t
  }) => (screen !== 'favorites' || t.favorite) && (screen !== 'project' || p.id === project.id) && (screen !== 'search' || (p.title + ' ' + t.title + ' ' + t.description).toLowerCase().includes(query.toLowerCase())));
  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  }
  function toggleMenu(id: string) {
    setInsertAt(null);
    setMenu(menu === id ? '' : id);
  }
  function addBlock(kind: Block['kind'], index: number) {
    const newBlock = block(kind);
    focusTarget.current = newBlock.id;
    if (kind === 'static') setEditing(newBlock.id);
    changeTask(t => ({
      ...t,
      blocks: [...t.blocks.slice(0, index), newBlock, ...t.blocks.slice(index)]
    }));
    setMenu('');
    setInsertAt(null);
  }
  function updateText(id: string, text: string) {
    changeTask(t => ({ ...t, blocks: t.blocks.map(b => b.id === id ? { ...b, text } : b) }));
  }
  function updateVariableName(id: string, name: string) {
    changeTask(task => ({
      ...task,
      blocks: task.blocks.map(b => b.id === id && b.kind === 'variable' ? { ...b, name } : b)
    }));
  }
  function editBlock(b: Block) {
    setMenu('');
    if (b.kind === 'variable' || editing === b.id) {
      document.getElementById(b.id)?.focus();
      return;
    }
    focusTarget.current = b.id;
    setEditing(b.id);
  }
  function deleteBlock(b: Block) {
    setMenu('');
    if ((b.text.trim() || (b.kind === 'variable' && b.name?.trim())) && !confirm(t.deleteConfirm)) {
      document.getElementById('options-' + b.id)?.focus();
      return;
    }
    if (editing === b.id) setEditing('');
    focusTarget.current = 'add-block';
    changeTask(t => ({ ...t, blocks: t.blocks.filter(x => x.id !== b.id) }));
  }
  function blockChoices(index: number) {
    return <div className="pop insert-choices">
      <button onClick={() => addBlock('static', index)}><AlignLeft />{t.staticText}</button>
      <button onClick={() => addBlock('variable', index)}><Braces />{t.variableText}</button>
    </div>;
  }
  function reorder(index: number, step: number) {
    changeTask(t => {
      const next = [...t.blocks];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return {
        ...t,
        blocks: next
      };
    });
    setMenu('');
  }
  const variables = blocks.filter(b => b.kind === 'variable');
  const headings = {
    editor: selected?.title,
    all: t.allPrompts,
    favorites: t.favorites,
    search: t.searchPrompts,
    project: project.title,
    settings: t.settings,
    'sign-in': t.signIn,
    'sign-up': t.signUp
  };
  const heading = headings[screen];
  const accountScreen = screen === 'sign-in' || screen === 'sign-up';
  return <div className="shell">
    {mobile && <button className="scrim" aria-label={t.closeNav} onClick={() => setMobile(false)} />}
    <aside className={'sidebar ' + (mobile ? 'opened' : '')}>
      <div className="brand">
        <span><Layers size={22} /></span>Promptfold</div>
      <button className="new" onClick={() => open('prompt')}><Plus size={17} /> {t.newPrompt}</button>
      <div className="navgroup">
        {([['all', LayoutGrid, t.allPrompts], ['favorites', Star, t.favorites], ['search', Search, t.search]] as const).map(([view, Icon, label]) => <button className={'navitem ' + (view === screen ? 'active' : '')} key={view} onClick={() => go(view)}><Icon />{label}</button>)}
      </div>
      <div className="navgroup projects">
        <div className="navlabel flex items-center justify-between">{t.projects}<button title={t.newProject} aria-label={t.newProject} onClick={() => open('project')}><Plus size={16} /></button>
        </div>
        {projects.map((p) => <div key={p.id}>
          <button className="navitem projectlink" onClick={() => go('project', p.id)}><Folder />{p.title}{p.id === project.id ? <ChevronDown className="arrow" /> : <ChevronRight className="arrow" />}</button>
          {p.id === project.id && <div className="tree">{p.tasks.map(t => <button key={t.id} className={'navitem ' + (selected?.id === t.id && screen === 'editor' ? 'active' : '')} onClick={() => go('editor', t.id)}><FileText />{t.title}</button>)}</div>}</div>)}</div>
      <div className="account-nav">
        <button className={'navitem ' + (screen === 'settings' ? 'active' : '')} onClick={() => go('settings')}><Settings />{t.settings}</button>
        <button className={'navitem ' + (accountScreen ? 'active' : '')} onClick={() => go('sign-in')}><LogIn />{t.signIn}</button>
      </div>
    </aside>
    <main>
      <div className="workspace">
        <div className="context">
          <button className="mobiletoggle iconbutton" aria-label={t.openNav} onClick={() => setMobile(true)}><PanelLeft size={19} /></button>
          {screen === 'editor' && <button className="project-context" onClick={() => go('project', project.id)}><Folder size={15} />{project.title}</button>}
          {!saved && <span role="status" className="save-error">{t.storageUnavailable}</span>}
        </div>
        {screen === 'editor' ? <>
          <header className="prompt-header">
            <div>
              <h1>{selected.title}</h1>
              {selected.description && <p>{selected.description}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button className={'iconbutton ' + (selected.favorite ? 'favorite' : '')} aria-label={t.favorite} title={t.favorite} aria-pressed={selected.favorite} onClick={() => changeTask(t => ({ ...t, favorite: !t.favorite }))}><Star size={17} /></button>
              <button className="iconbutton" aria-label={t.editDetails} title={t.editDetails} onClick={() => open('edit')}><Pencil size={16} /></button>
            </div>
          </header>
          <div className="columns">
            <section aria-labelledby="variables-heading">
              <div className="sectionhead"><h2 id="variables-heading">Variables</h2></div>
              {variables.map((b, index) => {
                const numberedLabel = t.variable.replace('{n}', String(index + 1));
                return (
                  <div className="variable-field" key={b.id}>
                    <input
                      className="variable-name"
                      aria-label={`${t.variableName}, ${numberedLabel}`}
                      placeholder={t.variableName}
                      maxLength={100}
                      value={b.name ?? ''}
                      onChange={e => updateVariableName(b.id, e.target.value)}
                    />
                    <textarea
                      className="text-box variable-input"
                      id={b.id}
                      aria-label={b.name?.trim() || numberedLabel}
                      placeholder={t.pasteContext}
                      value={b.text}
                      onChange={e => updateText(b.id, e.target.value)}
                    />
                  </div>
                );
              })}
              {variables.length === 0 && <p className="empty-preview">{t.noVariables}</p>}
            </section>
            <section className="previewcol" aria-labelledby="preview-heading">
              <div className="sectionhead">
                <h2 id="preview-heading">{t.preview}</h2>
                <button disabled={!output} className="primary" onClick={copy}>
                  {copyState === 'copied' ? <Check /> : <Copy />}{copyState === 'copied' ? t.copied : t.copyPrompt}
                </button>
              </div>
              <div className="paper">
                {blocks.map((b, index) => (
                  <div className={`preview-block ${b.kind}`} key={b.id}>
                    {editing === b.id ? (
                      <div className="static-editor">
                        <textarea
                          className="text-box"
                          id={b.id}
                          aria-label={t.staticBlock.replace('{n}', String(index + 1))}
                          placeholder={t.staticPlaceholder}
                          value={b.text}
                          onChange={e => updateText(b.id, e.target.value)}
                        />
                        <button className="lightbtn" onClick={() => {
                          focusTarget.current = 'options-' + b.id;
                          setEditing('');
                        }}>{t.done}</button>
                      </div>
                    ) : (
                      <p className={b.text.trim() ? undefined : 'empty-preview'}>
                        {b.text.trim() || (b.kind === 'static' ? t.emptyStatic : t.emptyVariable)}
                      </p>
                    )}
                    <div className="options">
                      <button
                        id={'options-' + b.id}
                        aria-label={t.blockOptions.replace('{n}', String(index + 1))}
                        aria-expanded={menu === b.id}
                        onClick={() => toggleMenu(b.id)}
                      ><MoreHorizontal size={17} /></button>
                      {menu === b.id && (insertAt !== null ? blockChoices(insertAt) : (
                        <div className="pop">
                          <button onClick={() => editBlock(b)}><Pencil />{t.editText}</button>
                          <button onClick={() => setInsertAt(index)}><Plus />{t.insertAbove}</button>
                          <button onClick={() => setInsertAt(index + 1)}><Plus />{t.insertBelow}</button>
                          <button disabled={index === 0} onClick={() => reorder(index, -1)}><ArrowUp />{t.moveUp}</button>
                          <button disabled={index === blocks.length - 1} onClick={() => reorder(index, 1)}><ArrowDown />{t.moveDown}</button>
                          <button onClick={() => deleteBlock(b)}><Trash2 />{t.deleteBlock}</button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {blocks.length === 0 && <p className="empty-preview">{t.noBlocks}</p>}
              </div>
              <div className="options add-control">
                <button id="add-block" className="lightbtn" aria-expanded={menu === 'add-block'} onClick={() => toggleMenu('add-block')}>
                  <Plus size={16} />{t.addBlock}<ChevronDown size={14} />
                </button>
                {menu === 'add-block' && blockChoices(blocks.length)}
              </div>
              <p role="status" className={copyState === 'error' ? 'copy-error' : 'sr-only'}>{copyState === 'copied' ? t.copied : copyState === 'error' ? t.copyError : ''}</p>
            </section>
          </div>
        </> : screen === 'settings' ? (
          <section className="settings-page">
            <h1>{heading}</h1>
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
              <p className="empty-preview">{t.accountPending}</p>
              <div className="account-actions">
                <button className="lightbtn" onClick={() => go('sign-in')}>{t.signIn}</button>
                <button className="lightbtn" onClick={() => go('sign-up')}>{t.signUp}</button>
              </div>
            </section>
          </section>
        ) : accountScreen ? (
          <section className="settings-page account-page">
            <h1>{heading}</h1>
            <p className="empty-preview" id="account-status">{t.accountPending}</p>
            <fieldset disabled className="account-fields" aria-describedby="account-status">
              {screen === 'sign-up' && <label className="settings-field">
                {t.name}<input className="field" autoComplete="name" />
              </label>}
              <label className="settings-field">
                {t.email}<input className="field" type="email" autoComplete="email" />
              </label>
              <label className="settings-field">
                {t.password}<input className="field" type="password" autoComplete={screen === 'sign-up' ? 'new-password' : 'current-password'} />
              </label>
              <button type="button" className="primary" disabled>{heading}</button>
            </fieldset>
            <button className="lightbtn" onClick={() => go(screen === 'sign-in' ? 'sign-up' : 'sign-in')}>
              {screen === 'sign-in' ? t.signUp : t.signIn}
            </button>
          </section>
        ) : <section className="library">
        <div className="sectionhead">
          <h1>{heading}</h1>
          <button className="lightbtn" onClick={() => open('prompt')}><Plus size={16} />{t.newPrompt}</button>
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
        </div><label>{t.name}<input autoFocus required maxLength={100} value={draft} onChange={e => setDraft(e.target.value)} /></label>{form === 'prompt' && <label>{t.project}<select value={destination} onChange={e => setDestination(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}{(form === 'prompt' || form === 'edit') && <label>{t.description}<input value={description} onChange={e => setDescription(e.target.value)} maxLength={240} /></label>}<button disabled={!draft.trim()} className="primary">{form === 'edit' ? t.saveChanges : form === 'project' ? t.createProject : t.createPrompt}</button>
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
