import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, FileText, MessageCircle, Users } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { communityRequest, RequestError } from './api';
import { communityText } from './communityText';
import { messages, type Language } from './i18n';
import type { PromptContent, Task } from './model';

type Profile = { _id: string; name: string; handle: string };
type Publication = { _id: string; title: string; description: string; authorId: string; authorName: string;
  authorHandle: string; visibility: 'public' | 'friends'; tags: string[] };
type Detail = Publication & { body: string; variables: string[] };
type Page<T> = { items: T[]; cursor: string | null };
type Comment = { _id: string; authorName: string; text: string };
type Link = { peer: string; profile: Profile | null; state: 'pending' | 'accepted' | 'blocked'; incoming: boolean };
type Message = { _id: string; authorId: string; text: string };
type Tab = 'public' | 'friends' | 'mine' | 'people' | 'profile' | 'publish';
type Notice = 'loading' | 'offline' | 'failed' | 'reported' | 'taken' | '';
const emptyPage = { items: [], cursor: null };

export function Community({ language, user, id, draft, open, signIn, importPrompt }: {
  language: Language; user: User | null; id: string; draft: Task | null;
  open: (id?: string) => void; signIn: () => void;
  importPrompt: (title: string, description: string, content: PromptContent) => void;
}) {
  const t = messages[language];
  const [community, publicFeed, friends, mine, publish, visibility, profileLabel, handleLabel, offline,
    loading, empty, failed, more, add, withdraw, preview, commentsLabel, send, report, reason, findFriend, addFriend,
    pending, accept, remove, block, unblock, chat, messageLabel, confirmWithdraw, reported, handleTaken,
    tagsLabel, refresh, previewNote, commentLabel, earlier] = communityText[language];
  const [tab, setTab] = useState<Tab>(draft ? 'publish' : 'public');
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
  const publicationKey = useRef(crypto.randomUUID());
  const messageKey = useRef<{ text: string; peer: string; id: string } | null>(null);
  const scope = tab === 'friends' || tab === 'mine' ? tab : 'public';
  const showFeed = ['public', 'friends', 'mine'].includes(tab);

  function failure(error: unknown): Notice {
    if (error instanceof RequestError) {
      if (error.message === 'cluster_not_configured') return 'offline';
      if (error.message === 'handle_taken') return 'taken';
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
      } else if (tab === 'profile' || tab === 'publish') {
        const result = await communityRequest<{ profile: Profile | null }>('profile');
        if (active) setProfile(result.profile);
      } else if (tab === 'people') {
        const result = await communityRequest<{ items: Link[] }>('relationships');
        if (active) setLinks(result.items);
      }
      if (active) setNotice('');
    }
    void load().catch(error => { if (active) setNotice(failure(error)); });
    return () => { active = false; };
  }, [id, tab, revision, scope, showFeed]);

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
    if (id) open();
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
      {notice === 'failed' && <button className="lightbtn" onClick={formRefresh}>{refresh}</button>}
    </header>
    <div className="community-tabs">
      <button type="button" aria-pressed={tab === 'public'} onClick={() => choose('public')}>{publicFeed}</button>
      {user && <>
        <button type="button" aria-pressed={tab === 'friends'} onClick={() => choose('friends')}>{friends}</button>
        <button type="button" aria-pressed={tab === 'mine'} onClick={() => choose('mine')}>{mine}</button>
        <button type="button" aria-pressed={tab === 'people'} aria-label={chat} onClick={() => choose('people')}><Users size={17} />{chat}</button>
        <button type="button" aria-pressed={tab === 'profile'} onClick={() => choose('profile')}>{profileLabel}</button>
        {draft && <button type="button" aria-pressed={tab === 'publish'} onClick={() => choose('publish')}>{publish}</button>}
      </>}
    </div>
    {notice && <p role="status" className="account-notice">{{ loading, offline, failed, reported, taken: handleTaken }[notice]}</p>}
    {id ? <>
      <button className="lightbtn" onClick={() => open()} aria-label={community}><ChevronLeft size={18} />{community}</button>
      {detail && <article className="community-card">
        <h2>{detail.title}</h2><small>{detail.authorName} · @{detail.authorHandle}</small>
        {detail.description && <p>{detail.description}</p>}
        <pre>{detail.body}</pre>
        <div className="community-tabs">
          <button className="primary" onClick={() => user ? importPrompt(detail.title, detail.description, {
            body: detail.body, variables: detail.variables.map(name => ({ name, value: '' }))
          }) : signIn()}>{user ? add : t.signIn}</button>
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
        <FileText size={18} /><span><strong>{item.title}</strong><small>{item.authorName} · @{item.authorHandle}</small>
          {item.description && <span>{item.description}</span>}</span>
      </button>)}</div>
      {!feed.items.length && !notice && <p>{empty}</p>}
      {feed.cursor && <button className="lightbtn" disabled={busy} onClick={() => void run(async () => {
        const page = await communityRequest<Page<Publication>>('feed', { scope, cursor: feed.cursor! });
        setFeed({ items: [...feed.items, ...page.items], cursor: page.cursor });
      })}>{more}</button>}
    </> : (notice === '' || notice === 'failed' || notice === 'taken') && tab === 'profile' ? profileForm('profile')
      : (notice === '' || notice === 'failed' || notice === 'taken') && tab === 'publish' && draft ? (
        profile ? <form className="community-card community-form" onSubmit={event => post(event, async fields => {
          const { publication } = await communityRequest<{ publication: Detail }>('publication', {}, {
            title: draft.title, description: draft.description, body: draft.content.body,
            visibility: fields.get('visibility'), tags: String(fields.get('tags') ?? '').split(',').map(tag => tag.trim()).filter(Boolean),
            clientId: publicationKey.current
          });
          publicationKey.current = crypto.randomUUID();
          setTab('mine');
          open(publication._id);
        })}>
          <h2>{preview}</h2><p>{previewNote}</p><strong>{draft.title}</strong>
          <small>{profile.name} · @{profile.handle}</small>
          {draft.description && <p>{draft.description}</p>}<pre>{draft.content.body}</pre>
          <label>{visibility}<select className="field" name="visibility" required defaultValue="">
            <option value="" disabled>{visibility}</option><option value="public">{publicFeed}</option><option value="friends">{friends}</option>
          </select></label>
          <label>{tagsLabel}<input className="field" name="tags" maxLength={240} /></label>
          <button className="primary" disabled={busy || !draft.content.body.trim()}>{publish}</button>
        </form> : profileForm('publish')
      ) : (notice === '' || notice === 'failed') && tab === 'people' && <>
        <form className="community-form" onSubmit={event => post(event, async fields => {
          setPerson(null);
          const result = await communityRequest<{ profile: Profile }>('profile', { handle: String(fields.get('handle')) });
          setPerson(result.profile);
        })}>
          <label>{findFriend}<input className="field" name="handle" minLength={3} maxLength={28} required /></label>
          <button className="lightbtn" disabled={busy}>{t.search}</button>
        </form>
        {person && person._id !== user?.id && <div className="community-card community-tabs">
          <strong>{person.name} · @{person.handle}</strong><button onClick={() => friendship('request', person._id)} disabled={busy}>{addFriend}</button>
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
      </>}
  </section>;
}
