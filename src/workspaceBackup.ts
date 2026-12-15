import type { Language } from './i18n';
import { isPromptContent, type Project, type Task } from './model';

type BackupLabels = {
  heading: string;
  moved: string;
  openApp: string;
  download: string;
  empty: string;
  importFile: string;
  imported: string;
  invalid: string;
};

export const workspaceBackupText: Record<Language, BackupLabels> = {
  en: {
    heading: 'Promptfold has moved',
    moved: 'Download the prompts saved in this browser, then import the file from Settings in the new app while signed out.',
    openApp: 'Open Promptfold', download: 'Download local workspace',
    empty: 'This browser has no local workspace to download.',
    importFile: 'Import local workspace', imported: 'Local workspace imported.',
    invalid: 'Could not read this Promptfold workspace file.'
  },
  es: {
    heading: 'Promptfold cambió de dirección',
    moved: 'Descargá los prompts guardados en este navegador. En la nueva app, importá el archivo desde Configuración sin iniciar sesión.',
    openApp: 'Abrir Promptfold', download: 'Descargar espacio local',
    empty: 'Este navegador no tiene un espacio local para descargar.',
    importFile: 'Importar espacio local', imported: 'Se importó el espacio local.',
    invalid: 'No se pudo leer este archivo de Promptfold.'
  },
  fr: {
    heading: 'Promptfold a changé d’adresse',
    moved: 'Téléchargez les prompts de ce navigateur, puis importez le fichier depuis les paramètres de la nouvelle application, sans vous connecter.',
    openApp: 'Ouvrir Promptfold', download: 'Télécharger l’espace local',
    empty: 'Ce navigateur ne contient aucun espace local à télécharger.',
    importFile: 'Importer un espace local', imported: 'Espace local importé.',
    invalid: 'Impossible de lire ce fichier Promptfold.'
  },
  pt: {
    heading: 'O Promptfold mudou de endereço',
    moved: 'Baixe os prompts deste navegador e importe o arquivo nas configurações do novo aplicativo sem entrar na conta.',
    openApp: 'Abrir Promptfold', download: 'Baixar espaço local',
    empty: 'Este navegador não tem um espaço local para baixar.',
    importFile: 'Importar espaço local', imported: 'Espaço local importado.',
    invalid: 'Não foi possível ler este arquivo do Promptfold.'
  },
  it: {
    heading: 'Promptfold ha cambiato indirizzo',
    moved: 'Scarica i prompt da questo browser e importa il file nelle impostazioni della nuova app senza accedere.',
    openApp: 'Apri Promptfold', download: 'Scarica lo spazio locale',
    empty: 'In questo browser non ci sono spazi locali da scaricare.',
    importFile: 'Importa uno spazio locale', imported: 'Spazio locale importato.',
    invalid: 'Impossibile leggere questo file di Promptfold.'
  },
  de: {
    heading: 'Promptfold ist umgezogen',
    moved: 'Lade die Prompts aus diesem Browser herunter und importiere die Datei in den Einstellungen der neuen App, ohne dich anzumelden.',
    openApp: 'Promptfold öffnen', download: 'Lokalen Arbeitsbereich herunterladen',
    empty: 'In diesem Browser ist kein lokaler Arbeitsbereich gespeichert.',
    importFile: 'Lokalen Arbeitsbereich importieren', imported: 'Lokaler Arbeitsbereich importiert.',
    invalid: 'Diese Promptfold-Datei konnte nicht gelesen werden.'
  },
  ru: {
    heading: 'Promptfold сменил адрес',
    moved: 'Скачайте промпты из этого браузера и импортируйте файл в настройках нового приложения без входа в аккаунт.',
    openApp: 'Открыть Promptfold', download: 'Скачать локальное пространство',
    empty: 'В этом браузере нет локального пространства для скачивания.',
    importFile: 'Импортировать локальное пространство', imported: 'Локальное пространство импортировано.',
    invalid: 'Не удалось прочитать этот файл Promptfold.'
  },
  'zh-Hans': {
    heading: 'Promptfold 已更换网址',
    moved: '下载此浏览器中保存的提示词，然后在未登录状态下，从新应用的设置中导入文件。',
    openApp: '打开 Promptfold', download: '下载本地工作区',
    empty: '此浏览器中没有可下载的本地工作区。',
    importFile: '导入本地工作区', imported: '已导入本地工作区。',
    invalid: '无法读取此 Promptfold 文件。'
  },
  ja: {
    heading: 'Promptfold のアドレスが変わりました',
    moved: 'このブラウザーに保存したプロンプトをダウンロードし、ログインせずに新しいアプリの設定からファイルを読み込んでください。',
    openApp: 'Promptfold を開く', download: 'ローカルワークスペースをダウンロード',
    empty: 'このブラウザーにダウンロードできるローカルワークスペースはありません。',
    importFile: 'ローカルワークスペースを読み込む', imported: 'ローカルワークスペースを読み込みました。',
    invalid: 'この Promptfold ファイルを読み込めませんでした。'
  }
};

const validId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,100}$/.test(value);

export function readWorkspaceBackup(raw: string): Project[] {
  const projects: unknown = JSON.parse(raw);
  if (!Array.isArray(projects) || !projects.every(project => validId(project?.id) &&
    typeof project.title === 'string' && Array.isArray(project.tasks) && project.tasks.every((task: Task) =>
      validId(task?.id) && typeof task.title === 'string' && typeof task.description === 'string' &&
      typeof task.favorite === 'boolean' && isPromptContent(task.content)
    ))) throw new Error('Invalid workspace backup');
  return projects;
}

export function mergeWorkspaceBackup(current: Project[], backup: Project[]): Project[] {
  const projects = new Map(current.map(project => [project.id, project]));
  const tasks = new Set(current.flatMap(project => project.tasks.map(task => task.id)));
  for (const source of backup) {
    const existing = projects.get(source.id);
    const newTasks = [];
    for (const task of source.tasks) {
      if (tasks.has(task.id)) continue;
      tasks.add(task.id);
      newTasks.push(task);
    }
    projects.set(source.id, { ...(existing ?? source), tasks: [...(existing?.tasks ?? []), ...newTasks] });
  }
  return [...projects.values()];
}
