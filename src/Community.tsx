import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, FileText, Folder, MessageCircle, Share, Users } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { communityRequest, RequestError } from './api';
import { communityText, sharingControls, sharingText } from './communityText';
import { messages, type Language } from './i18n';
import type { Project, PromptContent, Task } from './model';

type Profile = { _id: string; name: string; handle: string };
type Visibility = 'public' | 'friends' | 'private';
type Template = { title: string; description: string; body: string; variables: string[] };
type Publication = { _id: string; title: string; description: string; authorId: string; authorName: string;
  authorHandle: string; visibility: Visibility; tags: string[]; kind?: 'project' | 'prompt' };
type Detail = Publication & ({ kind: 'project'; prompts: Template[] } | (Template & { kind?: 'prompt' }));
type Page<T> = { items: T[]; cursor: string | null };
type Comment = { _id: string; authorName: string; text: string };
type Link = { peer: string; profile: Profile | null; state: 'pending' | 'accepted' | 'blocked'; incoming: boolean };
type Message = { _id: string; authorId: string; text: string };
type Tab = 'public' | 'friends' | 'mine' | 'people' | 'profile';
type Notice = 'loading' | 'offline' | 'failed' | 'reported' | 'taken' | 'copied' | 'unavailable' | 'oversized' | '';
const emptyPage = { items: [], cursor: null };
const templateContent = (template: Template): PromptContent => ({
  body: template.body, variables: template.variables.map(name => ({ name, value: '' }))
});

export function Community({ language, user, id, sharing, selection, projects, open, signIn, importPrompt, importProject, workspaceLocked }: {
  language: Language; user: User | null; id: string; sharing: boolean;
  selection: { project: string; item: string }; projects: Project[]; workspaceLocked: boolean;
  open: (id?: string) => void; signIn: (target: string) => void;
  importPrompt: (title: string, description: string, content: PromptContent) => void;
  importProject: (title: string, prompts: Pick<Task, 'title' | 'description' | 'content'>[]) => void;
}) {
  const t = messages[language];
  const [community, publicFeed, friends, mine, publish, visibility, profileLabel, handleLabel, offline,
    loading, empty, failed, more, add, withdraw, preview, commentsLabel, send, report, reason, findFriend, addFriend,
    pending, accept, remove, block, unblock, chat, messageLabel, confirmWithdraw, reported, handleTaken,
    tagsLabel, refresh, , commentLabel, earlier] = communityText[language];
  const [share, entireProject, personOnly, selectFriend, noFriends, allFriends, copyLink, copied, signedOut,
    unavailable, emptyProject, tooLarge, , profileToAdd] = sharingText[language];
  const [peopleLabel, contentLabel, copyNote] = sharingControls[language];
  const [tab, setTab] = useState<Tab>('public');
  const [projectId, setProjectId] = useState(selection.project);
  const [item, setItem] = useState(selection.item);
  const [audience, setAudience] = useState<Visibility>('friends');
  const [notice, setNotice] = useState<Notice>('loading');
  const [busy, setBusy] = useState(false);
  const [feed, setFeed] = useState<Page<Publication>>(emptyPage);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [comments, setComments] = useState<Page<Comment>>(emptyPage);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [links, setLinks] = useState<Link[]>([]);
  const [person, setPerson] = useState<Profile | null>(null);
  const [peer, setPeer] = useState<Link | null>(null);
  const [messagesPage, setMessagesPage] = useState<Page<Message>>(emptyPage);
  const [revision, setRevision] = useState(0);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const publicationKey = useRef<{ fingerprint: string; id: string } | null>(null);
  const messageKey = useRef<{ text: string; peer: string; id: string } | null>(null);
  const scope = tab === 'friends' || tab === 'mine' ? tab : 'public';
  const showFeed = !sharing && ['public', 'friends', 'mine'].includes(tab);
  const project = projects.find(candidate => candidate.id === projectId);
  const selectedPrompt = project?.tasks.find(task => task.id === item);
  const selectedProject = item === 'project' ? project : undefined;
  const templates = selectedProject?.tasks ?? (selectedPrompt ? [selectedPrompt] : []);
  const accepted = links.filter(link => link.state === 'accepted' && link.profile);
  const audiences = { public: publicFeed, friends: allFriends, private: personOnly };

  function failure(error: unknown): Notice {
    if (error instanceof RequestError) {
      if (error.message === 'cluster_not_configured') return 'offline';
      if (error.message === 'handle_taken') return 'taken';
      if (error.message === 'publication_not_found') return 'unavailable';
      if (error.message === 'body_too_large') return 'oversized';
    }
    return 'failed';
  }

  useEffect(() => {
    let active = true;
    setNotice('loading');
    setFeed(emptyPage);
    setDetail(null);
    setComments(emptyPage);
    setReportTarget(null);
    async function load() {
      if (id) {
        const [{ publication }, page] = await Promise.all([
          communityRequest<{ publication: Detail }>('publication', { id }),
          communityRequest<Page<Comment>>('comments', { id })
        ]);
        if (active) {
          setDetail(publication);
          setComments(page);
        }
      } else if (showFeed) {
        const result = await communityRequest<Page<Publication>>('feed', { scope });
        if (active) setFeed(result);
      } else if (user && (sharing || tab === 'people')) {
        const [account, connections] = await Promise.all([
          communityRequest<{ profile: Profile | null }>('profile'),
          communityRequest<{ items: Link[] }>('relationships')
        ]);
        if (active) {
          setProfile(account.profile);
          setLinks(connections.items);
        }
      } else if (tab === 'profile') {
        const result = await communityRequest<{ profile: Profile | null }>('profile');
        if (active) setProfile(result.profile);
      }
      if (active) setNotice('');
    }
    void load().catch(error => { if (active) setNotice(failure(error)); });
    return () => { active = false; };
  }, [id, tab, revision, scope, showFeed, sharing, user?.id]);

  useEffect(() => {
    setMessagesPage(emptyPage);
    if (!peer) return;
    let active = true;
    let newest = '';
    let requesting = false;
    async function loadMessages() {
      if (!peer || requesting || document.hidden) return;
      requesting = true;
      try {
        const result = await communityRequest<Page<Message>>('messages', newest ? { peer: peer.peer, after: newest } : { peer: peer.peer });
        if (!active || !result.items.length) return;
        if (!newest) {
          newest = result.items[0]._id;
          setMessagesPage(result);
        } else {
          newest = result.items.at(-1)!._id;
          setMessagesPage(current => ({ ...current, items: [...result.items.reverse(), ...current.items] }));
        }
      } catch {
        if (active) {
          setPeer(null);
          setNotice('failed');
        }
      } finally {
        requesting = false;
      }
    }
    void loadMessages();
    const timer = window.setInterval(loadMessages, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [peer, revision]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(failure(error)); }
    finally { setBusy(false); }
  }

  function post(event: FormEvent<HTMLFormElement>, action: (fields: FormData) => Promise<void>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      await action(fields);
      form.reset();
    });
  }

  function choose(next: Tab) {
    setPeer(null);
    setTab(next);
    if (id || sharing) open();
  }

  function friendship(operation: string, member: string) {
    void run(async () => {
      await communityRequest('relationships', {}, { operation, peer: member });
      if (peer?.peer === member) setPeer(null);
      setPerson(null);
      setRevision(value => value + 1);
    });
  }

  function profileForm(after: Tab) {
    return <form className="community-form" onSubmit={event => post(event, async fields => {
      const result = await communityRequest<{ profile: Profile }>('profile', {}, {
        handle: fields.get('handle'), name: fields.get('name')
      });
      setProfile(result.profile);
      setTab(after);
      formRefresh();
    })}>
      <h2>{profileLabel}</h2>
      {!profile && <p>{profileToAdd}</p>}
      <label>{t.name}<input className="field" name="name" defaultValue={profile?.name} maxLength={70} required /></label>
      <label>{handleLabel}<input className="field" name="handle" defaultValue={profile?.handle}
        pattern="[a-zA-Z0-9][a-zA-Z0-9_]{2,27}" maxLength={28} required /></label>
      <button className="primary" disabled={busy}>{t.saveChanges}</button>
    </form>;
  }

  function formRefresh() {
    setRevision(value => value + 1);
  }

  return <section className="community-page" aria-labelledby="community-heading">
    <header className="sectionhead">
      <h1 id="community-heading">{community}</h1>
      {!sharing && <button type="button" className="primary" onClick={() => user ? open('share') : signIn('share')}><Share size={17} aria-hidden="true" />{share}</button>}
      {notice === 'failed' && <button className="lightbtn" onClick={formRefresh}>{refresh}</button>}
    </header>
    <div className="community-tabs">
      <button type="button" aria-pressed={!sharing && tab === 'public'} onClick={() => choose('public')}>{publicFeed}</button>
      {user && <>
        <button type="button" aria-pressed={!sharing && tab === 'friends'} onClick={() => choose('friends')}>{friends}</button>
        <button type="button" aria-pressed={!sharing && tab === 'mine'} onClick={() => choose('mine')}>{mine}</button>
        <button type="button" aria-pressed={!sharing && tab === 'people'} onClick={() => choose('people')}><Users size={17} aria-hidden="true" />{peopleLabel}</button>
        <button type="button" aria-pressed={!sharing && tab === 'profile'} onClick={() => choose('profile')}>{profileLabel}</button>
      </>}
    </div>
    {notice && <p role="status" className={'account-notice ' + (notice === 'copied' || notice === 'reported' ? 'success' : '')}>
      {{ loading, offline, failed, reported, taken: handleTaken, copied, unavailable: !user ? signedOut : unavailable, oversized: tooLarge }[notice]}
    </p>}
    {id ? <>
      <button className="lightbtn" onClick={() => open()} aria-label={community}><ChevronLeft size={18} />{community}</button>
      {notice === 'unavailable' && !user && <button className="lightbtn" onClick={() => signIn(id)}>{t.signIn}</button>}
      {detail && <article className="community-card">
        <h2>{detail.title}</h2><small>{detail.authorName} (@{detail.authorHandle}) <span className="community-visibility">{audiences[detail.visibility]}</span></small>
        {detail.description && <p>{detail.description}</p>}
        {detail.kind === 'project' ? detail.prompts.map((prompt, index) => <details key={index}>
          <summary>{prompt.title}</summary>
          {prompt.description && <p>{prompt.description}</p>}<pre>{prompt.body}</pre>
        </details>) : <pre>{detail.body}</pre>}
        <div className="community-tabs">
          <button className="primary" disabled={workspaceLocked} onClick={() => {
            if (!user) signIn(id);
            else if (detail.kind === 'project') importProject(detail.title, detail.prompts.map(prompt => ({
              title: prompt.title, description: prompt.description, content: templateContent(prompt)
            })));
            else importPrompt(detail.title, detail.description, templateContent(detail));
          }}>{user ? add : t.signIn}</button>
          <button className="lightbtn" disabled={busy} onClick={() => void run(async () => {
            await navigator.clipboard.writeText(new URL('/#community/' + detail._id, location.origin).href);
            setNotice('copied');
          })}>{copyLink}</button>
          {user && detail.authorId === user.id && <button onClick={() => {
            if (window.confirm(confirmWithdraw)) void run(async () => {
              await communityRequest('withdraw', {}, { id });
              open();
            });
          }} disabled={busy}>{withdraw}</button>}
          {user && <button type="button" aria-pressed={reportTarget === id} onClick={() => setReportTarget(value => value === id ? null : id)}>{report}</button>}
        </div>
        <h3>{commentsLabel}</h3>
        {comments.items.map(comment => <div className="community-comment" key={comment._id}>
          <strong>{comment.authorName}</strong><p>{comment.text}</p>
          {user && <button type="button" className="lightbtn community-report" aria-pressed={reportTarget === comment._id}
            onClick={() => setReportTarget(value => value === comment._id ? null : comment._id)}>{report}</button>}
        </div>)}
        {reportTarget && <form className="community-form" onSubmit={event => post(event, async fields => {
          await communityRequest('report', {}, { id, commentId: reportTarget === id ? undefined : reportTarget, reason: fields.get('reason') });
          setReportTarget(null);
          setNotice('reported');
        })}>
          <label>{reason}<textarea className="field" name="reason" maxLength={400} required /></label>
          <button className="lightbtn" disabled={busy}>{send}</button>
        </form>}
        {comments.cursor && <button disabled={busy} onClick={() => void run(async () => {
          const page = await communityRequest<Page<Comment>>('comments', { id, cursor: comments.cursor! });
          setComments({ items: [...comments.items, ...page.items], cursor: page.cursor });
        })}>{more}</button>}
        {user && <form className="community-form" onSubmit={event => post(event, async fields => {
          if (!profile && !(await communityRequest<{ profile: Profile | null }>('profile')).profile) {
            choose('profile');
            return;
          }
          await communityRequest('comment', {}, { id, text: fields.get('comment') });
          formRefresh();
        })}>
          <label>{commentLabel}<textarea className="field" name="comment" maxLength={1500} required /></label>
          <button className="lightbtn" disabled={busy}>{send}</button>
        </form>}
      </article>}
    </> : showFeed && notice !== 'offline' && notice !== 'loading' ? <>
      <div className="community-feed">{feed.items.map(item => <button type="button" className="community-card community-row" key={item._id} onClick={() => open(item._id)}>
        {item.kind === 'project' ? <Folder size={18} /> : <FileText size={18} />}<span><strong>{item.title}</strong><small>{item.authorName} (@{item.authorHandle}) <span className="community-visibility">{audiences[item.visibility]}</span></small>
          {item.description && <span>{item.description}</span>}</span>
      </button>)}</div>
      {!feed.items.length && !notice && <p>{empty}</p>}
      {feed.cursor && <button className="lightbtn" disabled={busy} onClick={() => void run(async () => {
        const page = await communityRequest<Page<Publication>>('feed', { scope, cursor: feed.cursor! });
        setFeed({ items: [...feed.items, ...page.items], cursor: page.cursor });
      })}>{more}</button>}
    </> : (notice === '' || notice === 'failed' || notice === 'taken') && tab === 'profile' ? profileForm('profile')
      : sharing && !user ? <>
        <p>{signedOut}</p><button className="primary" onClick={() => signIn('share')}>{t.signIn}</button>
      </> : sharing && notice !== 'loading' && notice !== 'offline' && !workspaceLocked ? (
        profile ? <form className="community-form share-form" onSubmit={event => post(event, async fields => {
          const selected = selectedProject ?? selectedPrompt;
          if (!selected) return;
          const promptFields = ({ title, description, content }: Task) => ({ title, description, body: content.body });
          const payload = {
            ...('tasks' in selected ? { kind: 'project', title: selected.title, prompts: selected.tasks.map(promptFields) }
              : { kind: 'prompt', ...promptFields(selected) }),
            visibility: audience, recipientId: audience === 'private' ? fields.get('recipient') : undefined,
            tags: String(fields.get('tags') ?? '').split(',').map(tag => tag.trim()).filter(Boolean)
          };
          const fingerprint = JSON.stringify(payload);
          if (publicationKey.current?.fingerprint !== fingerprint) {
            publicationKey.current = { fingerprint, id: crypto.randomUUID() };
          }
          const body = { ...payload, clientId: publicationKey.current.id };
          if (templates.length > 100 || new TextEncoder().encode(JSON.stringify(body)).length > 256_000) {
            throw new RequestError('body_too_large');
          }
          const { publication } = await communityRequest<{ publication: Detail }>('publication', {}, body);
          publicationKey.current = null;
          open(publication._id);
        })}>
          <h2>{share}</h2>
          {!projects.length && <p>{t.noPrompts}</p>}
          <label>{t.project}<select className="field" value={project?.id ?? ''} required onChange={event => {
            setProjectId(event.target.value);
            setItem('');
          }}>
            <option value="" disabled>{t.project}</option>
            {projects.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}
          </select></label>
          {project && !project.tasks.length && <p>{emptyProject}</p>}
          {!!project?.tasks.length && <label>{contentLabel}<select className="field" value={item} required onChange={event => setItem(event.target.value)}>
            <option value="" disabled>{contentLabel}</option>
            <option value="project">{entireProject}</option>
            {project.tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
          </select></label>}
          {templates.length > 0 && <>
            <p className="share-note">{copyNote}</p>
            <label>{visibility}<select className="field" value={audience} onChange={event => setAudience(event.target.value as Visibility)}>
              <option value="friends">{allFriends}</option><option value="private">{personOnly}</option><option value="public">{publicFeed}</option>
            </select></label>
            {audience === 'private' && (accepted.length ? (
              <label>{selectFriend}<select className="field" name="recipient" required defaultValue="">
                <option value="" disabled>{selectFriend}</option>
                {accepted.map(friend => <option key={friend.peer} value={friend.peer}>{friend.profile!.name} (@{friend.profile!.handle})</option>)}
              </select></label>
            ) : <p>{noFriends}</p>)}
            <label>{tagsLabel}<input className="field" name="tags" maxLength={240} /></label>
            <details>
              <summary>{preview}</summary>
              {templates.map(task => <div key={task.id}><strong>{task.title}</strong>
                {task.description && <p>{task.description}</p>}<pre>{task.content.body}</pre>
              </div>)}
            </details>
            <button className="primary" disabled={busy || audience === 'private' && !accepted.length ||
              !!selectedPrompt && !selectedPrompt.content.body.trim()}>{publish}</button>
          </>}
        </form> : profileForm(tab)
      ) : (notice === '' || notice === 'failed' || notice === 'taken') && tab === 'people' && (
        !profile ? profileForm('people') : <>
        <form className="community-form" onSubmit={event => post(event, async fields => {
          setPerson(null);
          const result = await communityRequest<{ profile: Profile }>('profile', { handle: String(fields.get('handle')) });
          setPerson(result.profile);
        })}>
          <label>{findFriend}<input className="field" name="handle" minLength={3} maxLength={28} required /></label>
          <button className="lightbtn" disabled={busy}>{t.search}</button>
        </form>
        {person && person._id !== user?.id && !links.some(link => link.peer === person._id) && <div className="community-card community-tabs">
          <strong>{person.name} (@{person.handle})</strong><button onClick={() => friendship('request', person._id)} disabled={busy}>{addFriend}</button>
        </div>}
        {links.map(link => <div className="community-card community-tabs" key={link.peer}>
          <strong>{link.profile?.name || link.peer}</strong>
          {link.state === 'accepted' && <button type="button" onClick={() => setPeer(link)}><MessageCircle size={16} />{chat}</button>}
          {link.state === 'pending' && (link.incoming ? <button onClick={() => friendship('accept', link.peer)} disabled={busy}>{accept}</button> : <span>{pending}</span>)}
          {link.state !== 'blocked' && <button onClick={() => friendship('remove', link.peer)} disabled={busy}>{remove}</button>}
          <button onClick={() => friendship(link.state === 'blocked' ? 'unblock' : 'block', link.peer)} disabled={busy}>
            {link.state === 'blocked' ? unblock : block}
          </button>
        </div>)}
        {peer && <section className="community-card">
          <h2>{peer.profile?.name || chat}</h2>
          {messagesPage.cursor && <button disabled={busy} onClick={() => void run(async () => {
            const page = await communityRequest<Page<Message>>('messages', { peer: peer.peer, cursor: messagesPage.cursor! });
            setMessagesPage(current => ({ items: [...current.items, ...page.items], cursor: page.cursor }));
          })}>{earlier}</button>}
          {[...messagesPage.items].reverse().map(message => <p className="community-comment" key={message._id}>
            <strong>{message.authorId === user?.id ? profile?.name || mine : peer.profile?.name}</strong>{message.text}
          </p>)}
          <form className="community-form" onSubmit={event => post(event, async fields => {
            const text = String(fields.get('message')).trim();
            if (!messageKey.current || messageKey.current.text !== text || messageKey.current.peer !== peer.peer) {
              messageKey.current = { text, peer: peer.peer, id: crypto.randomUUID() };
            }
            await communityRequest('message', {}, { peer: peer.peer, text, clientId: messageKey.current.id });
            messageKey.current = null;
            formRefresh();
          })}>
            <label>{messageLabel}<textarea className="field" name="message" maxLength={2000} required /></label>
            <button className="primary" disabled={busy}>{send}</button>
          </form>
        </section>}
      </>)}
  </section>;
}
