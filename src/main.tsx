import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Layers, LayoutGrid, Star, Folder, FileText, Plus, ChevronRight, ChevronDown, Check, CheckCheck, Copy, Braces, AlignLeft, MoreHorizontal, PanelLeft, Search, X, ArrowUp, ArrowDown, Trash2, Pencil, Eye, Terminal, NotebookPen } from 'lucide-react';
import { assemble, block, key, load, task, uid, type Task, type Block } from './model';
import '../style.css';
type Screen = 'editor' | 'all' | 'favorites' | 'project' | 'search';
type Form = 'project' | 'prompt' | 'edit' | 'add' | null;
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
  const [kind, setKind] = useState<Block['kind']>('static');
  const [query, setQuery] = useState('');
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState('');
  const [saved, setSaved] = useState(true);
  const [copyState, setCopyState] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const change = () => {
      setRoute(decodeURIComponentSafe(location.hash.slice(1)));
      setMobile(false);
      setMenu('');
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
    if (!copyState) return;
    const timer = setTimeout(() => setCopyState(''), 2500);
    return () => clearTimeout(timer);
  }, [copyState]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.options')) setMenu('');
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu('');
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
    setKind('static');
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
    if (form === 'add') changeTask(t => ({
      ...t,
      blocks: [...t.blocks, block(kind, draft.trim())]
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
  const heading = screen === 'editor' ? selected.title : screen === 'all' ? 'All prompts' : screen === 'favorites' ? 'Favorites' : screen === 'search' ? 'Search prompts' : project.title;
  const projectIcon = (index: number) => ['blue', 'amber', 'mint'][index % 3];
  return <div className="shell">
    {mobile && <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className={'sidebar ' + (mobile ? 'opened' : '')}>
      <div className="brand">
        <span><Layers size={22} /></span>Promptfold</div>
      <button className="new" onClick={() => open('prompt')}><Plus size={17} /> New prompt</button>
      <div className="navgroup">
        <div className="navlabel">Workspace</div>
        {([['all', LayoutGrid, 'All prompts'], ['favorites', Star, 'Favorites'], ['search', Search, 'Search']] as const).map(([view, Icon, label]) => <button className={'navitem ' + (view === screen ? 'active' : '')} key={view} onClick={() => go(view)}><Icon />{label}</button>)}
      </div>
      <div className="navgroup projects">
        <div className="navlabel flex items-center justify-between">Projects<button title="New project" aria-label="New project" onClick={() => open('project')}><Plus size={16} /></button>
        </div>
        {projects.map((p, index) => <div key={p.id}>
          <button className="navitem projectlink" onClick={() => go('project', p.id)}><Folder className={projectIcon(index)} />{p.title}{p.id === project.id ? <ChevronDown className="arrow" /> : <ChevronRight className="arrow" />}</button>
          {p.id === project.id && <div className="tree">{p.tasks.map(t => <button key={t.id} className={'navitem ' + (selected?.id === t.id && screen === 'editor' ? 'active' : '')} onClick={() => go('editor', t.id)}><FileText />{t.title}</button>)}</div>}</div>)}</div>
      <div className="profile">
        <span className="avatar">P</span>
        <div><strong>Personal workspace</strong>
          <small>Stored on this device</small>
        </div>
      </div>
    </aside>
    <main>
      <header className="topbar">
        <button className="mobiletoggle" aria-label="Open navigation" onClick={() => setMobile(true)}><PanelLeft /></button>
        <span className="crumb"><LayoutGrid size={15} /> Workspace</span><ChevronRight size={13} />{screen === 'editor' ? <>
          <button onClick={() => go('project', project.id)}>{project.title}</button><ChevronRight size={13} /></> : null}<b>{heading}</b>
        <span className="saved"><CheckCheck size={16} />{saved ? 'Saved locally' : 'Storage unavailable'}</span></header>
      <div className="workspace">{screen === 'editor' ? <>
        <section className="banner">
          <div className="banner-content">
            <span className="project-tag"><Folder size={13} />{project.title}</span>
            <h1>{selected.title}</h1>
            <p>{selected.description || 'Compose your prompt from reusable blocks.'}</p>
          </div>
          <div className="blueprint" aria-hidden="true">
            <div className="sheet lower">
            </div>
            <div className="sheet middle">
            </div>
            <div className="sheet face">
              <span>{'{ }'}</span><i /><i /><i />
            </div>
          </div>
        </section>
        <div className="toolbar">
          <div className="tab"><NotebookPen size={17} />Prompt builder</div>
          <div className="flex items-center gap-2">
            <button className={'iconbutton ' + (selected.favorite ? 'favorite' : '')} aria-label="Toggle favorite" aria-pressed={selected.favorite} onClick={() => changeTask(t => ({
              ...t,
              favorite: !t.favorite
            }))}><Star size={17} /></button>
            <button className="iconbutton" aria-label="Edit prompt details" onClick={() => open('edit')}><Pencil size={16} /></button>
          </div>
        </div>
        <div className="columns">
          <section>
            <div className="sectionhead">
              <h2>Prompt blocks <small>{blocks.length}</small></h2>
              <button className="lightbtn" onClick={() => open('add')}><Plus size={15} />Add block</button>
            </div>
            {blocks.map((b, i) => <article className="block" key={b.id}>
              <div className="blockhead">
                <span className="index">{String(i + 1).padStart(2, '0')}</span>
                <input aria-label={'Block ' + (i + 1) + ' name'} value={b.title} onChange={e => changeTask(t => ({
                  ...t,
                  blocks: t.blocks.map(x => x.id === b.id ? {
                    ...x,
                    title: e.target.value
                  } : x)
                }))} />
                <span className={'chip ' + b.kind}>{b.kind === 'static' ? <AlignLeft /> : <Braces />}{b.kind === 'static' ? 'Static' : 'Variable'}</span>
                <div className="options">
                  <button aria-label={'Options for ' + b.title} aria-expanded={menu === b.id} onClick={() => setMenu(menu === b.id ? '' : b.id)}><MoreHorizontal size={17} /></button>{menu === b.id && <div className="pop">
                    <button disabled={!i} onClick={() => reorder(i, -1)}><ArrowUp />Move up</button>
                    <button disabled={i === blocks.length - 1} onClick={() => reorder(i, 1)}><ArrowDown />Move down</button>
                    <button onClick={() => {
                      if (confirm('Delete this block?')) changeTask(t => ({
                        ...t,
                        blocks: t.blocks.filter(x => x.id !== b.id)
                      }));
                      setMenu('');
                    }}><Trash2 />Delete block</button>
                  </div>}</div>
              </div>
              <textarea aria-label={b.title + ' text'} className={b.kind} placeholder={b.kind === 'variable' ? 'Paste task-specific context…' : 'Write reusable instructions…'} value={b.text} onChange={e => changeTask(t => ({
                ...t,
                blocks: t.blocks.map(x => x.id === b.id ? {
                  ...x,
                  text: e.target.value
                } : x)
              }))} />
            </article>)}
            <button className="addline" onClick={() => open('add')}><Plus size={16} />Add a block</button>
          </section>
          <section className="previewcol">
            <div className="sectionhead">
              <h2><Eye size={18} />Live preview</h2>
            </div>
            <div className="preview">
              <div className="paperhead"><Terminal size={15} />Assembled prompt</div>
              <div className="paper">{blocks.filter(b => b.text.trim()).map(b => <p key={b.id} className={b.kind}>{b.text.trim()}</p>)}{!output && <p>Add text to a block to see your prompt here.</p>}</div>
              <div className="copyfoot">
                <small>{output ? output.split(/\s+/).length : 0} words <span>/</span> {output.length} characters</small>
                <button disabled={!output} className="primary" onClick={copy}>{copyState === 'Copied!' ? <Check /> : <Copy />}{copyState === 'Copied!' ? 'Copied!' : 'Copy prompt'}</button>
                <span role="status" className={copyState.length > 10 ? '' : 'sr-only'}>{copyState}</span>
              </div>
            </div>
            <div className="legend">
              <span><i />Static text</span>
              <span><i />Variable text</span>
            </div>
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
          <h2>{form === 'add' ? 'Add a block' : form === 'edit' ? 'Edit prompt' : form === 'project' ? 'New project' : 'New prompt'}</h2>
          <button type="button" aria-label="Close dialog" onClick={() => setForm(null)}><X size={18} /></button>
        </div>{form === 'add' && <label>Block type<select value={kind} onChange={e => setKind(e.target.value as Block['kind'])}><option value="static">Static / reusable instructions</option><option value="variable">Variable / task-specific text</option></select></label>}<label>Name<input autoFocus required maxLength={100} value={draft} onChange={e => setDraft(e.target.value)} /></label>{form === 'prompt' && <label>Project<select value={destination} onChange={e => setDestination(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}{(form === 'prompt' || form === 'edit') && <label>Description<input value={description} onChange={e => setDescription(e.target.value)} maxLength={240} /></label>}<button disabled={!draft.trim()} className="primary">{form === 'add' ? 'Add block' : form === 'edit' ? 'Save changes' : form === 'project' ? 'Create project' : 'Create prompt'}</button>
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
