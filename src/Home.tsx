import { useState } from 'react';
import { ArrowRight, Check, FileText, Monitor, Moon, Plus, Sun } from 'lucide-react';
import { messages, type Language } from './i18n';
import { interfaceText } from './interfaceText';

const themeKey = 'promptfold.theme';
type Theme = 'system' | 'light' | 'dark';
const accentKey = 'promptfold.accent';
const accents = ['green', 'blue', 'orange', 'violet', 'graphite'] as const;
type Accent = typeof accents[number];
type AccentLabels = [string, string, string, string, string, string];
const accentLabels = {
  en: ['Accent color', 'Green', 'Blue', 'Orange', 'Violet', 'Gray'],
  es: ['Color de acento', 'Verde', 'Azul', 'Naranja', 'Violeta', 'Gris'],
  fr: ['Couleur d’accentuation', 'Vert', 'Bleu', 'Orange', 'Violet', 'Gris'],
  pt: ['Cor de destaque', 'Verde', 'Azul', 'Laranja', 'Violeta', 'Cinza'],
  it: ['Colore di accento', 'Verde', 'Blu', 'Arancione', 'Viola', 'Grigio'],
  de: ['Akzentfarbe', 'Grün', 'Blau', 'Orange', 'Violett', 'Grau'],
  ru: ['Цвет акцента', 'Зелёный', 'Синий', 'Оранжевый', 'Фиолетовый', 'Серый'],
  'zh-Hans': ['强调色', '绿色', '蓝色', '橙色', '紫色', '灰色'],
  ja: ['アクセントカラー', 'グリーン', 'ブルー', 'オレンジ', 'バイオレット', 'グレー']
} satisfies Record<Language, AccentLabels>;

const legalLabels = {
  en: ['Privacy policy', 'Terms of use'],
  es: ['Política de privacidad', 'Términos de uso'],
  fr: ['Politique de confidentialité', 'Conditions d’utilisation'],
  pt: ['Política de privacidade', 'Termos de uso'],
  it: ['Informativa sulla privacy', 'Condizioni d’uso'],
  de: ['Datenschutzerklärung', 'Nutzungsbedingungen'],
  ru: ['Политика конфиденциальности', 'Условия использования'],
  'zh-Hans': ['隐私政策', '使用条款'],
  ja: ['プライバシーポリシー', '利用規約']
} satisfies Record<Language, [string, string]>;

export function Appearance({ language }: { language: Language }) {
  const text = interfaceText[language];
  const [accentLabel, ...colorNames] = accentLabels[language];
  const [accent, setAccent] = useState<Accent>(() =>
    accents.find(color => color === document.documentElement.dataset.accent) ?? 'green'
  );
  const [theme, setTheme] = useState<Theme>(() => {
    const mode = document.documentElement.dataset.mode;
    return mode === 'system' || mode === 'light' ? mode : 'dark';
  });
  function choose(next: Theme) {
    setTheme(next);
    document.documentElement.dataset.mode = next;
    try { localStorage.setItem(themeKey, next); } catch { /* The choice still applies in this tab. */ }
  }
  function chooseAccent(next: Accent) {
    setAccent(next);
    document.documentElement.dataset.accent = next;
    try { localStorage.setItem(accentKey, next); } catch { /* The choice still applies in this tab. */ }
  }
  return <section className="settings-section" id="appearance" aria-labelledby="appearance-heading">
    <h2 id="appearance-heading">{text.appearance}</h2>
    <div className="appearance-group" role="group" aria-labelledby="theme-heading">
      <h3 id="theme-heading">{text.theme}</h3>
      <div className="theme-options">
        {([{ value: 'dark', Icon: Moon }, { value: 'light', Icon: Sun }, { value: 'system', Icon: Monitor }] as const).map(({ value, Icon }) =>
          <button type="button" key={value} aria-pressed={theme === value} onClick={() => choose(value)}>
            <Icon size={16} aria-hidden="true" /><span>{text[value]}</span>
          </button>
        )}
      </div>
    </div>
    <div className="appearance-group" role="group" aria-labelledby="accent-heading">
      <h3 id="accent-heading">{accentLabel}</h3>
      <div className="accent-options">
        {accents.map((color, index) => <button type="button" key={color} data-accent={color}
          aria-pressed={accent === color} onClick={() => chooseAccent(color)}>
          <span className="accent-swatch" aria-hidden="true">{accent === color && <Check size={13} />}</span>
          <span>{colorNames[index]}</span>
        </button>)}
      </div>
    </div>
  </section>;
}

export function Home({ language, create, disabled, recent, open }: {
  language: Language;
  create: (title: string) => void;
  disabled: boolean;
  recent: { id: string; title: string; project: string }[];
  open: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const text = interfaceText[language];
  const t = messages[language];
  return <section className="home-page" aria-labelledby="home-heading">
    <h1 id="home-heading">{t.newPrompt}</h1>
    <form className="home-composer" onSubmit={event => {
      event.preventDefault();
      if (!disabled && title.trim()) create(title.trim());
    }}>
      <label className="sr-only" htmlFor="home-title">{t.newPrompt}</label>
      <div>
        <input id="home-title" placeholder={text.placeholder} required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} />
        <button className="primary" type="submit" disabled={disabled || !title.trim()} aria-label={t.createPrompt}><Plus size={18} /><span>{t.createPrompt}</span></button>
      </div>
    </form>
    {recent.length > 0 && <section className="home-recent" aria-labelledby="continue-heading">
      <h2 id="continue-heading">{text.recent}</h2>
      {recent.map(prompt => <button key={prompt.id} onClick={() => open(prompt.id)}><FileText size={16} /><span>{prompt.title}</span><small>{prompt.project}</small><ArrowRight size={15} /></button>)}
    </section>}
    <div className="home-legal">
      <a href="/privacidad.html" hrefLang="es">{legalLabels[language][0]}</a>
      <a href="/terminos.html" hrefLang="es">{legalLabels[language][1]}</a>
    </div>
  </section>;
}
