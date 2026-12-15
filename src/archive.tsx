import { createRoot } from 'react-dom/client';
import { loadLanguage } from './i18n';
import { load } from './model';
import { workspaceBackupText } from './workspaceBackup';
import '../style.css';

const language = loadLanguage();
const { heading, moved, openApp, download, empty } = workspaceBackupText[language];
const projects = load();
document.documentElement.lang = language;

function downloadBackup() {
  const backup = projects.map(project => ({
    ...project,
    tasks: project.tasks.map(task => ({ ...task, favorite: task.favorite === true }))
  }));
  const data = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'promptfold-workspace.json';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

createRoot(document.getElementById('root')!).render(
  <main className="workspace">
    <section className="settings-page" aria-labelledby="archive-heading">
      <img src="/fold.svg" alt="" width="36" height="36" />
      <h1 id="archive-heading">{heading}</h1>
      <p>{projects.length ? moved : empty}</p>
      <div className="account-actions">
        <a className="primary" href="https://promptfold.onrender.com">{openApp}</a>
        {projects.length > 0 && <button type="button" className="lightbtn" onClick={downloadBackup}>{download}</button>}
      </div>
    </section>
  </main>
);
