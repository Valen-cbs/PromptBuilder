import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Layers, LayoutGrid, Star, Folder, FileText, Plus, ChevronRight, ChevronDown, Check, Copy, Braces, AlignLeft, MoreHorizontal, PanelLeft, Search, X, ArrowUp, ArrowDown, Trash2, Pencil } from 'lucide-react';
import { assemble, block, key, load, task, uid, type Task, type Block } from './model';
import '../style.css';
type Screen = 'editor' | 'all' | 'favorites' | 'project' | 'search';
type Form = 'project' | 'prompt' | 'edit' | null;
function App() {
  const [projects, setProjects] = useState(load);
  const [route, setRoute] = useState(() => decodeURIComponentSafe(location.hash.slice(1)));
  const [mode, id] = route.split('/');
  const project = projects.find(p => p.id === id || p.tasks.some(t => t.id === id)) || projects[0];
  const selected = project.tasks.find(t => t.id === id) || project.tasks[0];
  const screen: Screen = ['all', 'favorites', 'search', 'project'].includes(mode) ? mode as Screen : selected ? 'editor' : 'project';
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
  const [copyState, setCopyState] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const focusTarget = useRef<string>(null);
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
      setCopyState('Copied!');
    } catch {
      setCopyState('Select the preview text to copy manually.');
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
    if (b.text.trim() && !confirm('Delete this block?')) {
      document.getElementById('options-' + b.id)?.focus();
      return;
    }
    if (editing === b.id) setEditing('');
    focusTarget.current = 'add-block';
    changeTask(t => ({ ...t, blocks: t.blocks.filter(x => x.id !== b.id) }));
  }
  function blockChoices(index: number) {
    return <div className="pop insert-choices">
      <button onClick={() => addBlock('static', index)}><AlignLeft />Static text</button>
      <button onClick={() => addBlock('variable', index)}><Braces />Variable text</button>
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
  const heading = screen === 'editor' ? selected.title : screen === 'all' ? 'All prompts' : screen === 'favorites' ? 'Favorites' : screen === 'search' ? 'Search prompts' : project.title;
  return <div className="shell">
    {mobile && <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className={'sidebar ' + (mobile ? 'opened' : '')}>
      <div className="brand">
        <span><Layers size={22} /></span>Promptfold</div>
      <button className="new" onClick={() => open('prompt')}><Plus size={17} /> New prompt</button>
      <div className="navgroup">
        {([['all', LayoutGrid, 'All prompts'], ['favorites', Star, 'Favorites'], ['search', Search, 'Search']] as const).map(([view, Icon, label]) => <button className={'navitem ' + (view === screen ? 'active' : '')} key={view} onClick={() => go(view)}><Icon />{label}</button>)}
      </div>
      <div className="navgroup projects">
        <div className="navlabel flex items-center justify-between">Projects<button title="New project" aria-label="New project" onClick={() => open('project')}><Plus size={16} /></button>
        </div>
        {projects.map((p) => <div key={p.id}>
          <button className="navitem projectlink" onClick={() => go('project', p.id)}><Folder />{p.title}{p.id === project.id ? <ChevronDown className="arrow" /> : <ChevronRight className="arrow" />}</button>
          {p.id === project.id && <div className="tree">{p.tasks.map(t => <button key={t.id} className={'navitem ' + (selected?.id === t.id && screen === 'editor' ? 'active' : '')} onClick={() => go('editor', t.id)}><FileText />{t.title}</button>)}</div>}</div>)}</div>
    </aside>
    <main>
      <div className="workspace">
        <div className="context">
          <button className="mobiletoggle iconbutton" aria-label="Open navigation" onClick={() => setMobile(true)}><PanelLeft size={19} /></button>
          {screen === 'editor' && <button className="project-context" onClick={() => go('project', project.id)}><Folder size={15} />{project.title}</button>}
          {!saved && <span role="status" className="save-error">Storage unavailable</span>}
        </div>
        {screen === 'editor' ? <>
          <header className="prompt-header">
            <div>
              <h1>{selected.title}</h1>
              {selected.description && <p>{selected.description}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button className={'iconbutton ' + (selected.favorite ? 'favorite' : '')} aria-label="Toggle favorite" title="Favorite" aria-pressed={selected.favorite} onClick={() => changeTask(t => ({ ...t, favorite: !t.favorite }))}><Star size={17} /></button>
              <button className="iconbutton" aria-label="Edit prompt details" title="Edit prompt details" onClick={() => open('edit')}><Pencil size={16} /></button>
            </div>
          </header>
          <div className="columns">
            <section aria-labelledby="variables-heading">
              <div className="sectionhead"><h2 id="variables-heading">Variables</h2></div>
              {variables.map((b, index) => (
                <textarea
                  className="text-box variable-input"
                  id={b.id}
                  key={b.id}
                  aria-label={`Variable ${index + 1}`}
                  placeholder={variables.length > 1 ? `Paste variable ${index + 1}` : 'Paste task-specific context'}
                  value={b.text}
                  onChange={e => updateText(b.id, e.target.value)}
                />
              ))}
              {variables.length === 0 && <p className="empty-preview">Add a variable block for text that changes between runs.</p>}
            </section>
            <section className="previewcol" aria-labelledby="preview-heading">
              <div className="sectionhead">
                <h2 id="preview-heading">Preview</h2>
                <button disabled={!output} className="primary" onClick={copy}>
                  {copyState === 'Copied!' ? <Check /> : <Copy />}{copyState === 'Copied!' ? 'Copied!' : 'Copy prompt'}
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
                          aria-label={`Static text, block ${index + 1}`}
                          placeholder="Write reusable instructions"
                          value={b.text}
                          onChange={e => updateText(b.id, e.target.value)}
                        />
                        <button className="lightbtn" onClick={() => {
                          focusTarget.current = 'options-' + b.id;
                          setEditing('');
                        }}>Done</button>
                      </div>
                    ) : (
                      <p className={b.text.trim() ? undefined : 'empty-preview'}>
                        {b.text.trim() || (b.kind === 'static' ? 'Empty static block' : 'Empty variable')}
                      </p>
                    )}
                    <div className="options">
                      <button
                        id={'options-' + b.id}
                        aria-label={`Options for block ${index + 1}`}
                        aria-expanded={menu === b.id}
                        onClick={() => toggleMenu(b.id)}
                      ><MoreHorizontal size={17} /></button>
                      {menu === b.id && (insertAt !== null ? blockChoices(insertAt) : (
                        <div className="pop">
                          <button onClick={() => editBlock(b)}><Pencil />Edit text</button>
                          <button onClick={() => setInsertAt(index)}><Plus />Insert above</button>
                          <button onClick={() => setInsertAt(index + 1)}><Plus />Insert below</button>
                          <button disabled={index === 0} onClick={() => reorder(index, -1)}><ArrowUp />Move up</button>
                          <button disabled={index === blocks.length - 1} onClick={() => reorder(index, 1)}><ArrowDown />Move down</button>
                          <button onClick={() => deleteBlock(b)}><Trash2 />Delete block</button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {blocks.length === 0 && <p className="empty-preview">Add a block to start your prompt.</p>}
              </div>
              <div className="options add-control">
                <button id="add-block" className="lightbtn" aria-expanded={menu === 'add-block'} onClick={() => toggleMenu('add-block')}>
                  <Plus size={16} />Add block<ChevronDown size={14} />
                </button>
                {menu === 'add-block' && blockChoices(blocks.length)}
              </div>
              <p role="status" className={copyState.length > 10 ? 'copy-error' : 'sr-only'}>{copyState}</p>
            </section>
          </div>
        </> : <section className="library">
        <div className="sectionhead">
          <h1>{heading}</h1>
          <button className="lightbtn" onClick={() => open('prompt')}><Plus size={16} />New prompt</button>
        </div>{screen === 'search' && <input autoFocus className="field" aria-label="Search prompts" placeholder="Search by project or prompt name…" value={query} onChange={e => setQuery(e.target.value)} />}<div className="list">{results.map(({
          p,
          t
        }) => <button key={t.id} onClick={() => go('editor', t.id)}><FileText />
            <span><strong>{t.title}</strong>
              <small>{p.title}</small></span><ChevronRight /></button>)}{!results.length && <p>{screen === 'favorites' ? 'Star a prompt in the builder to keep it here.' : screen === 'search' ? 'No matching prompts. Try another name.' : 'Create a prompt to start this project.'}</p>}</div>
      </section>}</div>
    </main>
    <dialog ref={dialog} onCancel={() => setForm(null)} onClick={e => {
      if (e.target === dialog.current) setForm(null);
    }}>
      <form onSubmit={submit}>
        <div className="sectionhead">
          <h2>{form === 'edit' ? 'Edit prompt' : form === 'project' ? 'New project' : 'New prompt'}</h2>
          <button type="button" aria-label="Close dialog" onClick={() => setForm(null)}><X size={18} /></button>
        </div><label>Name<input autoFocus required maxLength={100} value={draft} onChange={e => setDraft(e.target.value)} /></label>{form === 'prompt' && <label>Project<select value={destination} onChange={e => setDestination(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}{(form === 'prompt' || form === 'edit') && <label>Description<input value={description} onChange={e => setDescription(e.target.value)} maxLength={240} /></label>}<button disabled={!draft.trim()} className="primary">{form === 'edit' ? 'Save changes' : form === 'project' ? 'Create project' : 'Create prompt'}</button>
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
